import type { Express, Request as ExpressRequest, Response as ExpressResponse, NextFunction } from "express";
import { errorResponse } from "./api";
import { runInContext, type RequestContext } from "./context";

// Each handler types its own params ({ projectId: string }), so the registry accepts any context shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RouteModule = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", (req: Request, ctx: any) => Promise<Response> | Response>>;
export type RouteEntry = { path: string; module: RouteModule };

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

/** An Express request as a standard Request, so the handlers are plain (Request) => Response functions. */
function toWebRequest(req: ExpressRequest): Request {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) for (const item of v) headers.append(k, item);
    else if (v !== undefined) headers.set(k, v);
  }
  const url = `${req.protocol}://${req.get("host") ?? "localhost"}${req.originalUrl}`;
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.isBuffer(req.body) && req.body.length > 0 ? new Uint8Array(req.body) : undefined;
  return new Request(url, { method: req.method, headers, body });
}

async function send(res: ExpressResponse, response: Response, setCookies: string[]) {
  res.status(response.status);
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value);
  });
  const fromResponse = response.headers.getSetCookie?.() ?? [];
  const cookies = [...fromResponse, ...setCookies];
  if (cookies.length) res.setHeader("Set-Cookie", cookies);
  if (response.body === null || response.status === 204) return void res.end();
  res.end(Buffer.from(await response.arrayBuffer()));
}

/** Mount Next-style route modules (GET/POST/... exports) on an Express app. */
export function mountRoutes(app: Express, entries: RouteEntry[]) {
  for (const { path, module } of entries) {
    for (const method of METHODS) {
      const handler = module[method];
      if (!handler) continue;
      app[method.toLowerCase() as "get"](path, async (req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
        const ctx: RequestContext = { headers: new Headers(), ip: req.ip ?? null, setCookies: [] };
        const web = toWebRequest(req);
        ctx.headers = web.headers;
        try {
          const response = await runInContext(ctx, async () => handler(web, { params: Promise.resolve(req.params as Record<string, string>) }));
          await send(res, response, ctx.setCookies);
        } catch (e) {
          try {
            await send(res, errorResponse(e), ctx.setCookies);
          } catch (inner) {
            next(inner);
          }
        }
      });
    }
  }
}
