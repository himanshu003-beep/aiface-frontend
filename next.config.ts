import type { NextConfig } from "next";

const backendProxyTarget =
  process.env.BACKEND_INTERNAL_URL?.trim() || "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendProxyTarget}/api/:path*`,
      },
      {
        source: "/attendance/:path*",
        destination: `${backendProxyTarget}/attendance/:path*`,
      },
      {
        source: "/captures/:path*",
        destination: `${backendProxyTarget}/captures/:path*`,
      },
      {
        source: "/employee_photos/:path*",
        destination: `${backendProxyTarget}/employee_photos/:path*`,
      },
    ];
  },
};

export default nextConfig;
