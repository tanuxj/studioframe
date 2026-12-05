# StudioFrame API image. Source is bind-mounted by docker-compose.yml in development, so code changes only need
# `docker compose up -d --force-recreate app`; new dependencies need a rebuild (see README).
FROM node:24-bookworm-slim

WORKDIR /app

RUN npm install -g pnpm@8.15.4

COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile || pnpm install

COPY . .

EXPOSE 3010

CMD ["sh", "-c", "pnpm migrate && exec node --import tsx server.ts"]
