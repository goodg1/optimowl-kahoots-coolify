FROM oven/bun:1 AS builder
WORKDIR /app

COPY package.json ./
RUN bun install

COPY . .

RUN bun run build


FROM oven/bun:1-slim
WORKDIR /app

COPY --from=builder /app/.output ./

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["bun", "server/index.mjs"]
