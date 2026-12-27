# syntax=docker/dockerfile:1

FROM node:22-slim AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts

# ---- Stage: Full-stack build (React frontend + NestJS backend) ----
FROM deps AS build
WORKDIR /app
COPY . .
RUN npm run build && find backend/dist -name '*.js.map' -delete

# ---- Stage: Dockerized GitHub Pages static bundle builder ----
FROM deps AS pages-build
WORKDIR /app
COPY frontend ./frontend
ARG VITE_DEMO_MODE=true
ARG VITE_BASE_PATH=/spendwise/
ARG VITE_API_BASE_URL=
ENV VITE_DEMO_MODE=${VITE_DEMO_MODE} \
    VITE_BASE_PATH=${VITE_BASE_PATH} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build:pages

FROM scratch AS pages-artifact
COPY --from=pages-build /app/frontend/dist-pages /

# ---- Stage: Production full-stack NestJS + React runtime ----
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000 \
    DB_PATH=/app/data/spendwise.db

COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts && mkdir -p /app/data

COPY --from=build /app/frontend/dist ./frontend/dist
COPY --from=build /app/backend/dist ./backend/dist
RUN test -f backend/dist/db/schema/turso-schema.sql && chown -R node:node /app

USER node

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "backend/dist/main.js"]
