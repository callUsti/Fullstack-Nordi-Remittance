// ============================================================================
// SECURITY MIDDLEWARE
// ============================================================================

import { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import type { AuthenticatedRequest } from "../types/index.js";
import { env, constants } from "../config/env.config.js";
import {
  RateLimitExceededError,
  IpBlockedError,
  ValidationError,
} from "../core/errors/AppError.js";
import {
  banIpManually,
  unbanIpManually,
  recordViolation,
} from "./bot-ddos.middleware.js";

// ============================================================================
// CORS CONFIGURATION
// ============================================================================

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, server-to-server)
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.trim().replace(/\/+$/, "");
    const allowedOrigins = env.CORS_ORIGINS.map((o) => o.trim().replace(/\/+$/, ""));
    const isAllowedDomain =
      /^https:\/\/(?:www\.)?quadiancapital\.com$/i.test(normalizedOrigin) ||
      /^https:\/\/remitwave(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalizedOrigin);

    if (
      allowedOrigins.includes(normalizedOrigin) ||
      isAllowedDomain ||
      env.NODE_ENV === "development"
    ) {
      return callback(null, true);
    }

    callback(new Error(`Not allowed by CORS: ${normalizedOrigin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Accept",
    "Origin",
    "Cache-Control",
    "Pragma",
    "X-Requested-With",
    "X-Request-ID",
    "X-Correlation-ID",
    "X-Device-ID",
  ],
  exposedHeaders: [
    "X-Request-ID",
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-RateLimit-Reset",
  ],
  optionsSuccessStatus: 204,
  maxAge: 86400, // 24 hours
});

// ============================================================================
// HELMET SECURITY HEADERS
// ============================================================================

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        "https://*.clerk.accounts.dev",
        "https://*.clerk.dev",
      ],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: [
        "'self'",
        "https:",
        "wss:",
        "https://*.clerk.accounts.dev",
        "https://*.clerk.dev",
      ],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'", "blob:", "https:"],
      frameSrc: ["'self'", "https://*.clerk.accounts.dev", "https://*.clerk.dev"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
});

// ============================================================================
// RATE LIMITING (In-Memory for now, Redis in production)
// ============================================================================

const MAX_RATE_LIMIT_ENTRIES = 10_000;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function cleanupRateLimitStore(now = Date.now()): void {
  for (const [key, entry] of rateLimitStore) {
    if (entry.resetAt < now) {
      rateLimitStore.delete(key);
    }
  }
}

function enforceRateLimitStoreBound(now = Date.now()): void {
  if (rateLimitStore.size < MAX_RATE_LIMIT_ENTRIES) return;
  cleanupRateLimitStore(now);
  if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
    const excess = Math.ceil(MAX_RATE_LIMIT_ENTRIES * 0.1);
    let removed = 0;
    for (const key of rateLimitStore.keys()) {
      rateLimitStore.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

// Cleanup every 5 minutes (unref so timer never blocks graceful shutdown/tests)
const rateLimitCleanupTimer = setInterval(() => cleanupRateLimitStore(), 5 * 60 * 1000);
if (typeof rateLimitCleanupTimer.unref === "function") {
  rateLimitCleanupTimer.unref();
}

export function rateLimit(
  options: {
    windowMs?: number;
    maxRequests?: number;
    keyGenerator?: (req: Request) => string;
    message?: string;
    skipSuccessfulRequests?: boolean;
  } = {},
) {
  const {
    windowMs = env.RATE_LIMIT_WINDOW_MS,
    maxRequests = env.RATE_LIMIT_MAX_REQUESTS,
    keyGenerator = (req: Request) => req.ip || "unknown",
  } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `ratelimit:${keyGenerator(req)}`;
    const now = Date.now();

    let entry = rateLimitStore.get(key);
    if (!entry || entry.resetAt < now) {
      enforceRateLimitStoreBound(now);
      entry = {
        count: 1,
        resetAt: now + windowMs,
      };
      rateLimitStore.set(key, entry);
    } else {
      entry.count++;
    }

    const { count, resetAt } = entry;
    const remaining = Math.max(0, maxRequests - count);
    const retryAfter = Math.ceil((resetAt - now) / 1000);

    // Set rate limit headers
    res.setHeader("X-RateLimit-Limit", maxRequests.toString());
    res.setHeader("X-RateLimit-Remaining", remaining.toString());
    res.setHeader("X-RateLimit-Reset", new Date(resetAt).toISOString());

    if (count > maxRequests) {
      res.setHeader("Retry-After", retryAfter.toString());
      return next(new RateLimitExceededError(retryAfter));
    }

    next();
  };
}

// Predefined rate limiters
export const authRateLimit = rateLimit({
  windowMs: constants.AUTH_RATE_LIMIT.windowMs,
  maxRequests: constants.AUTH_RATE_LIMIT.maxRequests,
  keyGenerator: (req) => `auth:${req.ip}`,
  message: "Too many authentication attempts, please try again later",
});

/** OTP verification rate limiter — very tight to prevent brute-force on 6-digit codes */
export const otpVerifyRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  maxRequests: 3,
  keyGenerator: (req) => `otp-verify:${req.ip}`,
  message: "Too many OTP verification attempts. Please wait 5 minutes before trying again.",
});

/** OTP resend rate limiter — prevents OTP flooding/spam */
export const otpResendRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 3,
  keyGenerator: (req) => `otp-resend:${req.ip}`,
  message: "Too many OTP resend requests. Please wait before requesting another code.",
});

export const transactionRateLimit = rateLimit({
  windowMs: constants.TRANSACTION_RATE_LIMIT.windowMs,
  maxRequests: constants.TRANSACTION_RATE_LIMIT.maxRequests,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    return `txn:${authReq.user?.userId || req.ip}`;
  },
  message: "Too many transaction requests, please slow down",
});

// ============================================================================
// IP BLOCKING (bounded local cache + delegated to Redis-backed bot-ddos layer)
// ============================================================================

const MAX_BLOCKED_IPS = 10_000;
const blockedIPs = new Set<string>();

export function blockIP(ip: string): void {
  if (blockedIPs.size >= MAX_BLOCKED_IPS) {
    const oldest = blockedIPs.values().next().value;
    if (oldest) blockedIPs.delete(oldest);
  }
  blockedIPs.add(ip);
  banIpManually(ip);
}

export function unblockIP(ip: string): void {
  blockedIPs.delete(ip);
  unbanIpManually(ip);
}

export function isIPBlocked(ip: string): boolean {
  return blockedIPs.has(ip);
}

export function recordSuspiciousActivity(ip: string): void {
  void recordViolation({ ip, weight: 1, reason: "suspicious_activity" });
}

export function ipBlockingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const ip = req.ip || req.socket.remoteAddress || "";

  if (isIPBlocked(ip)) {
    return next(new IpBlockedError(ip));
  }

  next();
}

// ============================================================================
// INPUT SANITIZATION
// ============================================================================

export function sanitizeInput(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Sanitize body
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeObject(req.body);
  }

  // Sanitize query params (mutate instead of replace since it's a getter)
  if (req.query && typeof req.query === "object") {
    const sanitizedQuery = sanitizeObject(req.query as Record<string, unknown>);
    for (const key in req.query) {
      delete req.query[key];
    }
    Object.assign(req.query, sanitizedQuery);
  }

  // Sanitize params (mutate instead of replace for consistency)
  if (req.params && typeof req.params === "object") {
    const sanitizedParams = sanitizeObject(
      req.params as Record<string, unknown>,
    );
    for (const key in req.params) {
      delete req.params[key];
    }
    Object.assign(req.params, sanitizedParams);
  }

  next();
}

function sanitizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  for (const key in obj) {
    const value = obj[key];

    if (typeof value === "string") {
      sanitized[key] = sanitizeString(value);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        typeof item === "string" ? sanitizeString(item) : item,
      );
    } else if (value && typeof value === "object") {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

function sanitizeString(str: string): string {
  return str
    .replace(/[<>]/g, "") // Remove potential HTML tags
    .replace(/[\x00-\x1f\x7f]/g, "") // Remove control characters
    .trim();
}

// ============================================================================
// REQUEST SIZE LIMITING
// ============================================================================

export function requestSizeLimit(maxSize: number = 10 * 1024 * 1024) {
  // 10MB default
  return (req: Request, res: Response, next: NextFunction): void => {
    const contentLength = parseInt(req.headers["content-length"] || "0", 10);

    if (contentLength > maxSize) {
      return next(
        new ValidationError(
          `Request body too large. Maximum size is ${maxSize / (1024 * 1024)}MB`,
        ),
      );
    }

    next();
  };
}

// ============================================================================
// HTTPS REDIRECT (for production)
// ============================================================================

export function httpsRedirect(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (
    env.NODE_ENV === "production" &&
    req.headers["x-forwarded-proto"] !== "https"
  ) {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }
  next();
}

// ============================================================================
// NO CACHE FOR SENSITIVE ENDPOINTS
// ============================================================================

export function noCache(req: Request, res: Response, next: NextFunction): void {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate",
  );
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  next();
}

// ============================================================================
// EXPORT DEFAULT
// ============================================================================

export default {
  corsMiddleware,
  helmetMiddleware,
  rateLimit,
  authRateLimit,
  otpVerifyRateLimit,
  otpResendRateLimit,
  transactionRateLimit,
  ipBlockingMiddleware,
  blockIP,
  unblockIP,
  isIPBlocked,
  recordSuspiciousActivity,
  sanitizeInput,
  requestSizeLimit,
  httpsRedirect,
  noCache,
};
