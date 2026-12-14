import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@clarivo/contracts"],
  async headers() {
    const sensitiveHeaders = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cache-Control", value: "no-store, max-age=0" },
    ];
    return [
      { source: "/login", headers: sensitiveHeaders },
      { source: "/signup", headers: sensitiveHeaders },
      { source: "/accept-invite", headers: sensitiveHeaders },
      { source: "/connect-developer", headers: sensitiveHeaders },
      { source: "/client/intake", headers: sensitiveHeaders },
      { source: "/api/v1/auth/:path*", headers: sensitiveHeaders },
      { source: "/api/v1/invitations/:path*", headers: sensitiveHeaders },
      { source: "/api/v1/developer/connections/:path*", headers: sensitiveHeaders },
      { source: "/api/v1/public/intake/:path*", headers: sensitiveHeaders },
    ];
  },
  images: {
    unoptimized: false,
  },
};

export default nextConfig;
