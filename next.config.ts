import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / dynamic-require packages stay outside the bundle and load from node_modules at runtime.
  serverExternalPackages: ["sequelize", "pg", "pg-hstore", "@node-rs/argon2"],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
