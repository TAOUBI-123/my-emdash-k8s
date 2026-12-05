FROM node:26-bookworm-slim AS base
WORKDIR /app

FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG EMDASH_SITE_URL=http://localhost:4321
RUN npm run build

FROM base AS production-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM base AS runner
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4321
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/.emdash ./.emdash
COPY --from=builder /app/seed ./seed
COPY --from=builder /app/package.json ./
COPY --from=production-deps /app/node_modules ./node_modules
RUN install -d -o node -g node /app/uploads /app/node_modules/.astro/sessions

USER node
EXPOSE 4321
CMD ["node", "./dist/server/entry.mjs"]
