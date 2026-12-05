import { createApp } from "./src/app";
import { getSequelize } from "./src/server/database/connection";

// Entry point of the API (what the Docker container runs).
const port = Number(process.env.PORT ?? 3010);

async function main() {
  await getSequelize().authenticate(); // fail fast if the database is not reachable
  const server = createApp().listen(port, () => console.log(`StudioFrame API listening on :${port}`));

  const stop = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => void getSequelize().close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));
}

main().catch((e) => {
  console.error("could not start:", e instanceof Error ? e.message : e);
  process.exit(1);
});
