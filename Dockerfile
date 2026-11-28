# Build- und Laufzeit-Image für Coolify (Astro + @astrojs/node standalone)
FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10 --activate
COPY package.json pnpm-lock.yaml .npmrc ./
# TODO: auf --frozen-lockfile zurückstellen, sobald pnpm-lock.yaml neu erzeugt und committet ist
RUN pnpm install --no-frozen-lockfile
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
