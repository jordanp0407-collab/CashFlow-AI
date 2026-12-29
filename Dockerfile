FROM oven/bun:1

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/cashflow.db

EXPOSE 3000

CMD ["bun", "run", "server/index.ts"]
