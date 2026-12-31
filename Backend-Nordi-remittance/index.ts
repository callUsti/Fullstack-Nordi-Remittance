// ============================================================================
// Nordi-Remittance — Main Entry Point
// ============================================================================
// This file is deliberately minimal.  It wires together:
//   1. Express middleware pipeline
//   2. Health & observability endpoints
//   3. Module registry (route loader)
//   4. Server lifecycle (init-setup.ts)
// ============================================================================

import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import compression from 'compression';

// Configuration
import { env, HttpStatus } from './config/env.config.js';
import Logger from './logs/logger.js';

// Middleware
import {
  corsMiddleware,
  helmetMiddleware,
  ipBlockingMiddleware,
} from './middleware/security.middleware.js';
import { botDdosMiddleware } from './middleware/bot-ddos.middleware.js';
import {
  requestIdMiddleware,
  clientIpMiddleware,
  deviceInfoMiddleware,
  requestLoggingMiddleware,
  errorHandler,
  notFoundHandler,
} from './middleware/core.middleware.js';

// Observability
import { metricsMiddleware, metricsEndpoint } from './logs/prometheus.logs.js';
import { healthCheckEndpoint, livenessProbe, readinessProbe } from './logs/grafana.logs.js';
import { setupSentryExpress } from './logs/sentry.logs.js';

// Module Registry & Lifecycle
import { registerModules, buildEndpointMap } from './module-registry.js';
import {
  bootstrapServices,
  registerProcessHandlers,
  printStartupBanner,
  serviceStatus,
} from './init-setup.js';

// ============================================================================
// EXPRESS APP & HTTP SERVER
// ============================================================================

const app: Express = express();
const server = http.createServer(app);

// Slowloris & stalled-connection protection (matches/exceeds Nginx keepalive_timeout=65s)
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

// ============================================================================
// CONSTANTS
// ============================================================================

const API_PREFIX = '/api/v1';
const PORT = Number(process.env.PORT) || env.PORT || 3000;
const HOST = env.HOST || '0.0.0.0';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve compiled Vite website dist/ regardless of working directory.
// From dist/index.js -> ../../Frontend-Nordi-Remittance/apps/website/dist
const FRONTEND_DIST_PATH = process.env.FRONTEND_DIST_PATH
  ? path.resolve(process.env.FRONTEND_DIST_PATH)
  : path.resolve(__dirname, '../../Frontend-Nordi-Remittance/apps/website/dist');
const FRONTEND_INDEX_HTML = path.join(FRONTEND_DIST_PATH, 'index.html');
const HAS_FRONTEND_BUILD = fs.existsSync(FRONTEND_INDEX_HTML);

// ============================================================================
// MIDDLEWARE PIPELINE
// ============================================================================

// Trust proxy (nginx, ALB, etc.)
app.set('trust proxy', 1);

// Security headers
app.use(helmetMiddleware);

// Bot, crawler, exploit-probe, IP-blacklist & DDoS burst protection
// Placed BEFORE body parsing, cookies, compression, and metrics so abusive
// traffic is dropped in O(1) without burning CPU/RAM.
app.use(botDdosMiddleware);

// Legacy manual IP blocklist check
app.use(ipBlockingMiddleware);

// Serve Vite hashed static bundles BEFORE CORS/body-parsing so same-origin
// assets never trigger CORS errors on preview domains or waste CPU.
if (HAS_FRONTEND_BUILD) {
  app.use(
    '/assets',
    express.static(path.join(FRONTEND_DIST_PATH, 'assets'), {
      index: false,
      maxAge: '1y',
      immutable: true,
    }),
  );
}

// CORS
app.use(corsMiddleware);

// Body parsing (bounded global limit; upload routes use multer with their own limits)
app.use(express.json({ limit: env.JSON_BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: env.JSON_BODY_LIMIT }));

// Cookie parsing
app.use(cookieParser(env.JWT_SECRET));

// Compression (skip tiny payloads where gzip overhead exceeds savings)
app.use(compression({ threshold: 1024 }));

// Request tracking
app.use(requestIdMiddleware);
app.use(clientIpMiddleware);
app.use(deviceInfoMiddleware);

// Request logging (skip during tests)
if (env.NODE_ENV !== 'test') {
  app.use(requestLoggingMiddleware);
}

// Prometheus HTTP metrics
app.use(metricsMiddleware);

// ============================================================================
// HEALTH & OBSERVABILITY ENDPOINTS
// ============================================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(HttpStatus.OK).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: env.NODE_ENV,
  });
});

app.get('/health', (_req: Request, res: Response) => {
  res.status(HttpStatus.OK).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: env.NODE_ENV,
    services: serviceStatus,
  });
});

app.get('/health/live', livenessProbe);
app.get('/health/ready', readinessProbe);
app.get('/health/detailed', healthCheckEndpoint);
app.get('/metrics', metricsEndpoint);

// ============================================================================
// SERVER STARTUP
// ============================================================================

async function startServer(): Promise<void> {
  // 1. Bootstrap infrastructure services (DB, Redis, Kafka, etc.)
  await bootstrapServices(server);

  // 2. Register all API route modules
  const registered = await registerModules(app, API_PREFIX);

  // 3. API index / documentation endpoint (built from registered modules)
  const endpointMap = buildEndpointMap(API_PREFIX, registered);

  app.get(API_PREFIX, (_req: Request, res: Response) => {
    res.status(HttpStatus.OK).json({
      name: 'Nordi Remittance API',
      version: '1.0.0',
      description: 'Online Banking and Remittance Platform API',
      documentation: `${env.FRONTEND_URL}/docs`,
      endpoints: endpointMap,
      healthCheck: '/health',
    });
  });

  // 4. Sentry error handler (must be before custom error handler)
  setupSentryExpress(app);

  // 5. Serve compiled Vite website (unified single-server Hostinger deployment)
  if (HAS_FRONTEND_BUILD) {
    // Long-term immutable caching for Vite hashed bundles
    app.use(
      '/assets',
      express.static(path.join(FRONTEND_DIST_PATH, 'assets'), {
        index: false,
        maxAge: '1y',
        immutable: true,
      }),
    );

    // PWA service worker must never be aggressively cached
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.sendFile(path.join(FRONTEND_DIST_PATH, 'sw.js'));
    });

    // Web app manifest with proper MIME type
    app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.sendFile(path.join(FRONTEND_DIST_PATH, 'manifest.webmanifest'));
    });

    // Other static public assets (icons, offline.html, etc.) — no caching for HTML
    app.use(
      express.static(FRONTEND_DIST_PATH, {
        index: false,
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );

    // Express 5-compatible SPA fallback (never intercepts /api, /socket.io, /health, /metrics, or missing files)
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      const p = req.path;
      if (
        p === '/api' ||
        p.startsWith('/api/') ||
        p.startsWith('/socket.io') ||
        p === '/health' ||
        p.startsWith('/health/') ||
        p === '/metrics' ||
        path.extname(p) !== ''
      ) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(FRONTEND_INDEX_HTML);
    });
  }

  // 6. 404 + global error handler (must be last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  // 7. Wire process-level signal and crash handlers
  registerProcessHandlers(server);

  // 8. Start listening on HOST:PORT
  server.listen(PORT, HOST, () => {
    printStartupBanner(PORT, API_PREFIX);
    if (HAS_FRONTEND_BUILD) {
      Logger.info(`  🌐  Frontend    : serving ${FRONTEND_DIST_PATH}`);
    } else {
      Logger.warn(`  ⚠️  Frontend    : build not found at ${FRONTEND_DIST_PATH} (API-only mode)`);
    }
  });
}

// ============================================================================
// LAUNCH
// ============================================================================

startServer();

// ============================================================================
// EXPORTS (testing)
// ============================================================================

export { app, server };
