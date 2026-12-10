import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";

// `ANALYZE=true next build --webpack` writes .next/analyze/client.html.
const withAnalyzer = bundleAnalyzer({ enabled: process.env.ANALYZE === "true", openAnalyzer: false });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
};

export default withAnalyzer(nextConfig);
