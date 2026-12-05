import path from "node:path";
import type { NextConfig } from "next";

// The browser only ever talks to this Next.js server. /api is proxied to the backend (Express, in Docker), so
// cookies stay same-origin and the backend port never needs to be exposed to browsers.
const backend = (process.env.BACKEND_URL ?? "http://localhost:3010").replace(/\/$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // A few pure modules (screenplay model, permission matrix, date helpers) are shared with the backend source tree
  // instead of copied, so the Turbopack root is the repository root.
  turbopack: { root: path.resolve(__dirname, "..") },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
