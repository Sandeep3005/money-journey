# ── Stage 1: Build client ──────────────────────────────────────────────
FROM node:22-alpine AS client-builder
WORKDIR /app

COPY client/package*.json ./client/
RUN cd client && npm install

COPY client/ ./client/
RUN cd client && npm run build

# ── Stage 2: Build server ──────────────────────────────────────────────
FROM node:22-alpine AS server-builder
WORKDIR /app

# Install build tools for native addons (better-sqlite3)
RUN apk add --no-cache python3 make g++

COPY server/package*.json ./server/
RUN cd server && npm install

COPY server/ ./server/
RUN cd server && npm run build && mkdir -p dist/db/migrations && cp src/db/migrations/*.sql dist/db/migrations/

# ── Stage 3: Runtime ───────────────────────────────────────────────────
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Install build tools for native addon recompilation at runtime install
RUN apk add --no-cache python3 make g++

# Copy server production deps (re-install to get compiled native bindings for this image)
COPY server/package*.json ./
RUN npm install --omit=dev

# Copy compiled server from builder
COPY --from=server-builder /app/server/dist ./dist

# Copy compiled client into Express static path (D-09: Express serves SPA)
COPY --from=client-builder /app/client/dist ./public

# Ensure data directory exists (volume mount target D-03)
RUN mkdir -p /app/data

EXPOSE 3000
CMD ["node", "dist/index.js"]
