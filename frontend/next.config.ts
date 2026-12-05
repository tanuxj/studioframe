import path from "node:path";
import type { NextConfig } from "next";

// The browser only ever talks to this Next.js server. /api is proxied to the backend (Express, in Docker), so
// cookies stay same-origin and the backend port never needs to be exposed to browsers.
const backend = (process.env.BACKEND_URL ?? "http://localhost:3010").replace(/\/$/, "");

// Headers every page gets. The microphone is allowed for this site only (voice-to-sketch); camera and location are not used.
// script-src is not restricted here: Next.js inlines small scripts and a nonce-based policy needs per-request rendering.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // A few pure modules (screenplay model, permission matrix, date helpers) are shared with the backend source tree
  // instead of copied, so the Turbopack root is the repository root.
  turbopack: { root: path.resolve(__dirname, "..") },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
