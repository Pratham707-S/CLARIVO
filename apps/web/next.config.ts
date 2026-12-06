import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@clarivo/contracts"],
  images: {
    unoptimized: false,
  },
};

export default nextConfig;
