import type { NextConfig } from "next";

// GLSL files are imported as strings. Next has no `?raw` query, so a loader
// rule does the same job for both Turbopack (dev/build) and webpack (analyze).
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.glsl": { loaders: ["raw-loader"], as: "*.js" },
    },
  },
  webpack(config) {
    config.module.rules.push({ test: /\.glsl$/, type: "asset/source" });
    return config;
  },
};

export default nextConfig;
