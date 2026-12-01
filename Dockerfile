# ---- deps ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# ---- build (SSG) ----
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_PASSPHRASE_HASH=""
ENV NEXT_PUBLIC_PASSPHRASE_HASH=$NEXT_PUBLIC_PASSPHRASE_HASH
RUN npm run build

# ---- runtime: serve static files with Node.js ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN npm install -g serve
COPY --from=build /app/out ./out
USER node
EXPOSE 3000
CMD ["serve", "out", "-l", "3000"]
