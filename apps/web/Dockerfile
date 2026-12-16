FROM node:24-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY packages/contracts packages/contracts
COPY apps/web apps/web
ARG NEXT_PUBLIC_SITE_URL=https://liting.example
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
ENV PUBLIC_CONTENT_SNAPSHOT=/app/apps/web/public-content-snapshot.json
RUN pnpm --filter @liting/contracts build && pnpm --filter @liting/web build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN useradd --system --uid 10001 --create-home liting
COPY --from=build --chown=liting:liting /app/apps/web/.next/standalone ./
COPY --from=build --chown=liting:liting /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=liting:liting /app/apps/web/public ./apps/web/public
RUN mkdir -p /app/apps/web/.next/cache && chown -R liting:liting /app/apps/web/.next/cache
USER liting
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
