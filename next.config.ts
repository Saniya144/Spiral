import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (embedded Postgres used for zero-setup local dev) ships WASM and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  images: { unoptimized: true },
};

export default nextConfig;
