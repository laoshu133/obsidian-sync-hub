FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/protocol/package.json packages/protocol/
COPY packages/core/package.json packages/core/
COPY apps/server/package.json apps/server/
RUN pnpm install --frozen-lockfile --filter @sync-hub/server... \
    --network-concurrency=1 --child-concurrency=1

FROM deps AS build
ENV NODE_OPTIONS=--max-old-space-size=1536
ENV NEXT_PRIVATE_WORKERS=1
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/server ./apps/server
RUN pnpm --filter @sync-hub/server build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY --from=build /app /app
EXPOSE 3000
CMD ["sh", "-c", "pnpm --filter @sync-hub/server start"]
