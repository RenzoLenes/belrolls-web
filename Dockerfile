FROM node:24-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10.33.4 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm prune --prod

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts ./scripts
# Los scripts panel:* importan desde src/.
COPY --from=build /app/src ./src
USER node
EXPOSE 4321
# GHCR une el paquete a este repositorio y hereda sus permisos.
LABEL org.opencontainers.image.source="https://github.com/RenzoLenes/belrolls-web"
# La imagen no trae curl ni wget: el chequeo usa node. Docker y Coolify esperan «healthy»
# antes de cambiar el contenedor viejo por el nuevo.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4321/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node","scripts/start.mjs"]
