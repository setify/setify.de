# Build- und Laufzeit-Image für Coolify (Astro + @astrojs/node standalone)
FROM node:24-slim AS build
WORKDIR /app
# pnpm-Version kommt aus "packageManager" in package.json
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
# PUBLIC_*-Variablen werden beim Build ins Frontend eingebettet
ARG PUBLIC_TURNSTILE_SITE_KEY
ENV PUBLIC_TURNSTILE_SITE_KEY=$PUBLIC_TURNSTILE_SITE_KEY
RUN pnpm build && pnpm prune --prod

FROM node:24-slim
# curl für den Coolify-Healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
EXPOSE 4321
USER node
CMD ["node", "./dist/server/entry.mjs"]
