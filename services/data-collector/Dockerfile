FROM node:22-slim

RUN npx playwright install-deps chromium

WORKDIR /app

COPY services/data-collector/package.json ./

RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile || pnpm install

RUN npx playwright install chromium

COPY services/data-collector/src ./src
COPY services/data-collector/tsconfig.json ./

RUN pnpm build

CMD ["node", "dist/main.js", "daemon"]
