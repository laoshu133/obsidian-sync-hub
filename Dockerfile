FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/protocol/package.json packages/protocol/
COPY packages/core/package.json packages/core/
COPY apps/server/package.json apps/server/
COPY apps/plugin/package.json apps/plugin/
RUN pnpm install --frozen-lockfile --filter @sync-hub/server... --filter @sync-hub/plugin... \
    --network-concurrency=1 --child-concurrency=1

FROM deps AS runtime
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/server ./apps/server
COPY apps/plugin ./apps/plugin
RUN NODE_OPTIONS=--max-old-space-size=1536 NEXT_PRIVATE_WORKERS=1 pnpm --filter @sync-hub/server build \
    && rm -rf apps/server/.next/cache

ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "pnpm --filter @sync-hub/server start"]
