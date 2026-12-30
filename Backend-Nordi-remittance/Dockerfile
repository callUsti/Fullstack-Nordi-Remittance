# ============================================================================
# NORDI REMITTANCE BACKEND — DOCKERFILE
# Multi-stage build for optimized production images with Alpine Chromium
# ============================================================================

# ── Stage 1: Dependencies ───────────────────────────────────────────────────
FROM node:20-alpine AS deps

RUN apk add --no-cache libc6-compat python3 make g++

WORKDIR /app

# Skip Puppeteer's glibc Chrome download; runner uses Alpine's chromium package
ENV PUPPETEER_SKIP_DOWNLOAD=true

COPY package.json package-lock.json* ./

RUN npm ci --include=dev --legacy-peer-deps

# ── Stage 2: Builder ────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

ENV PUPPETEER_SKIP_DOWNLOAD=true

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Compile TypeScript and copy runtime assets (mail/pdf templates, json data)
RUN npm run build

# Remove devDependencies for leaner runtime image
RUN npm prune --production --legacy-peer-deps

# ── Stage 3: Production Runner ──────────────────────────────────────────────
FROM node:20-alpine AS runner

# Install Chromium + fonts for Puppeteer PDF generation on Alpine
RUN apk add --no-cache \
      chromium \
      nss \
      freetype \
      harfbuzz \
      ca-certificates \
      ttf-freefont \
      wget

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 remit

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

COPY --from=builder --chown=remit:nodejs /app/dist ./dist
COPY --from=builder --chown=remit:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=remit:nodejs /app/package.json ./package.json

RUN mkdir -p /app/logs && chown -R remit:nodejs /app/logs

USER remit

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://localhost:' + (process.env.PORT || 3000) + '/health', (r) => r.statusCode === 200 ? process.exit(0) : process.exit(1))"

CMD ["node", "dist/index.js"]
