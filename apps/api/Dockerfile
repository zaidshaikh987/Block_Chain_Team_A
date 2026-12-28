# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY contracts/package.json ./contracts/package.json

RUN npm ci --no-audit --no-fund

COPY packages/contracts ./packages/contracts
COPY apps/api ./apps/api

RUN npm --workspace=packages/contracts run build \
  && npm --workspace=apps/api run prisma:generate \
  && npm --workspace=apps/api run build

FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache tini openssl \
  && addgroup -S appgroup -g 1001 \
  && adduser -S appuser -u 1001 -G appgroup

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder --chown=appuser:appgroup /app/package.json ./
COPY --from=builder --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --from=builder --chown=appuser:appgroup /app/packages/contracts/package.json ./packages/contracts/package.json
COPY --from=builder --chown=appuser:appgroup /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=builder --chown=appuser:appgroup /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=appuser:appgroup /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=appuser:appgroup /app/apps/api/prisma ./apps/api/prisma

USER appuser
EXPOSE 4000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/api/dist/main.js"]
