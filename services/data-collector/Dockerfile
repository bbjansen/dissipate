FROM node:22-slim@sha256:7af03b14a13c8cdd38e45058fd957bf00a72bbe17feac43b1c15a689c029c732

RUN apt-get update && apt-get install -y \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
    libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 \
    libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2 \
    libatspi2.0-0 libxshmfence1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY services/data-collector/package.json services/data-collector/pnpm-lock.yaml ./

RUN corepack enable && corepack prepare pnpm@10.10.0 --activate
RUN pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm approve-builds esbuild 2>/dev/null || true

RUN npx playwright install chromium

COPY services/data-collector/src ./src

ENV NODE_ENV=production

# Create a standalone tsconfig (the extends path doesn't resolve in Docker)
RUN echo '{"compilerOptions":{"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","lib":["ES2022","DOM"],"strict":true,"declaration":true,"sourceMap":true,"outDir":"dist","rootDir":"src"},"include":["src/**/*"]}' > tsconfig.json

RUN pnpm build

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "process.exit(0)" || exit 1

CMD ["node", "dist/main.js", "daemon"]
