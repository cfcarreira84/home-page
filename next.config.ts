import type { NextConfig } from "next";

const MEDIA_CACHE_HEADER = {
  key: "Cache-Control",
  value: "public, max-age=2592000, stale-while-revalidate=86400",
};

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [MEDIA_CACHE_HEADER],
      },
      {
        source: "/footages/:path*",
        headers: [MEDIA_CACHE_HEADER],
      },
      {
        source: "/shapes/:path*",
        headers: [MEDIA_CACHE_HEADER],
      },
    ];
  },
};

export default nextConfig;
