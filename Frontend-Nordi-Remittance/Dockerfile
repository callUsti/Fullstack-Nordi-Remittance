# ============================================================================
# NORDI REMITTANCE FRONTEND (WEBSITE) — MONOREPO DOCKERFILE
# Builds apps/website with pnpm workspaces (@nordi/shared) → Nginx static serve
# Build context: ./Frontend-Nordi-Remittance
# ============================================================================

# ── Stage 1: Dependencies ───────────────────────────────────────────────────
FROM node:20-alpine AS deps

RUN corepack enable && corepack prepare pnpm@10.11.0 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json ./
COPY apps/website/package.json ./apps/website/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN pnpm install --frozen-lockfile --filter remitwave...

# ── Stage 2: Builder ────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

RUN corepack enable && corepack prepare pnpm@10.11.0 --activate

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/website/node_modules ./apps/website/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json ./
COPY packages/shared ./packages/shared
COPY apps/website ./apps/website

ARG VITE_API_URL=/api/v1
ARG VITE_WS_URL=
ARG VITE_CLERK_PUBLISHABLE_KEY=
ARG VITE_APP_ENV=production

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_WS_URL=${VITE_WS_URL}
ENV VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY}
ENV VITE_APP_ENV=${VITE_APP_ENV}

RUN pnpm --filter remitwave build

# ── Stage 3: Production Runner (Nginx) ──────────────────────────────────────
FROM nginx:1.27-alpine AS runner

RUN apk add --no-cache curl && \
    rm -rf /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*

COPY apps/website/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/website/dist /usr/share/nginx/html

RUN chown -R nginx:nginx /usr/share/nginx/html && \
    chmod -R 755 /usr/share/nginx/html && \
    chown -R nginx:nginx /var/cache/nginx /var/log/nginx /etc/nginx/conf.d && \
    touch /var/run/nginx.pid && \
    chown -R nginx:nginx /var/run/nginx.pid

USER nginx

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:80/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
