FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps/web/package.json apps/web/package.json
RUN npm install -g npm@12.2.3 && npm ci
COPY . .
RUN npm run build

FROM node:26-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /app/apps/web/.output ./.output
# 起動時に適用するマイグレーション（DATABASE_AUTO_MIGRATE）
COPY --from=build /app/apps/web/drizzle ./drizzle
EXPOSE 3000
USER node
CMD ["node", ".output/server/index.mjs"]
