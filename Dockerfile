# syntax=docker/dockerfile:1
# Cache mount (--mount=type=cache) tetap bertahan walau build pakai --no-cache.
# Untuk mengosongkannya: docker builder prune

# ---- Base ----
FROM node:20-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---- Dependencies ----
FROM base AS deps
# Cypress & Playwright cuma buat testing lokal — jangan download binary/browser-nya
ENV CYPRESS_INSTALL_BINARY=0 \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --prefer-offline --no-audit --no-fund

# ---- Builder ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* ditanam ke bundle saat build. Sebagian besar dibaca dari .env
# (ikut ter-copy di atas); yang di bawah ini bisa di-override lewat docker-compose build.args.
ARG NEXT_PUBLIC_META_PIXEL_ID
ARG NEXT_PUBLIC_META_SEND_ATTRIBUTION=false
ARG NEXT_PUBLIC_GA4_ID
ENV NEXT_PUBLIC_META_PIXEL_ID=$NEXT_PUBLIC_META_PIXEL_ID \
    NEXT_PUBLIC_META_SEND_ATTRIBUTION=$NEXT_PUBLIC_META_SEND_ATTRIBUTION \
    NEXT_PUBLIC_GA4_ID=$NEXT_PUBLIC_GA4_ID
# .next/cache dipertahankan antar build -> compile incremental
RUN --mount=type=cache,target=/app/.next/cache \
    npm run build

# ---- Runner ----
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=9022 \
    HOSTNAME=0.0.0.0

# output: 'standalone' -> cuma file yang benar-benar dipakai server
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 9022

CMD ["node", "server.js"]
