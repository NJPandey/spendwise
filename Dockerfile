FROM node:23-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:23-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000 \
    DB_PATH=/app/data/spendwise.db

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir -p /app/data

COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist-server/index.js"]
