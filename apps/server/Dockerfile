# syntax=docker/dockerfile:1
# The Pocketloom API. Build from the repository root:
#   docker build -f apps/server/Dockerfile -t pocketloom-server .
# It needs DATABASE_URL, REDIS_URL, SESSION_SECRET and CORS_ORIGINS at run time (see apps/server/.env.example).
# Database migrations run when the server starts.
FROM node:26.15.0-slim

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN npm install -g pnpm@12.29.0

WORKDIR /app

# Dependencies first, so editing source does not reinstall them.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/ppm/package.json packages/ppm/package.json
COPY apps/server/package.json apps/server/package.json
RUN pnpm install --frozen-lockfile --filter @pocketloom/server...

COPY packages/ppm packages/ppm
COPY apps/server apps/server

ENV NODE_ENV=production
ENV PORT=8081
EXPOSE 8081
USER node
WORKDIR /app/apps/server
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8081)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node_modules/.bin/tsx", "src/main.ts"]
