# ---- Base ----
FROM node:20-alpine AS base
WORKDIR /app

# ---- Dependencies ----
FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

# ---- Builder ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* ditanam ke bundle saat build, jadi harus ada di tahap ini
# (dikirim dari docker-compose build.args, yang membaca .env server)
ARG NEXT_PUBLIC_META_PIXEL_ID
ARG NEXT_PUBLIC_META_SEND_ATTRIBUTION=false
ENV NEXT_PUBLIC_META_PIXEL_ID=$NEXT_PUBLIC_META_PIXEL_ID \
    NEXT_PUBLIC_META_SEND_ATTRIBUTION=$NEXT_PUBLIC_META_SEND_ATTRIBUTION
RUN npm run build

# ---- Runner ----
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=9022

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 9022

CMD ["npm", "start"]