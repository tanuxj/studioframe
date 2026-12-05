import express from "express";
import { mountRoutes } from "@/server/http/adapter";
import { routes } from "@/routes";

/** The Express application: every endpoint lives under /api and is a route.ts module (see src/routes). */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // The API sits behind the Next.js server (which proxies /api) and, in production, a reverse proxy.
  app.set("trust proxy", process.env.TRUST_PROXY ?? "loopback, linklocal, uniquelocal");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });

  // Bodies are read whole so route handlers get a standard Request. Script imports are the largest payloads.
  app.use(express.raw({ type: () => true, limit: process.env.MAX_BODY ?? "30mb" }));

  mountRoutes(app, routes);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: { code: "not_found", message: "Not found." } });
  });

  // Body parser failures (too large, aborted) and anything the adapter could not map.
  app.use((err: Error & { status?: number; type?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err.type === "entity.too.large") return void res.status(413).json({ error: { code: "validation", message: "That request is too large." } });
    console.error("unhandled", err);
    res.status(500).json({ error: { code: "internal", message: "Something went wrong." } });
  });

  return app;
}
