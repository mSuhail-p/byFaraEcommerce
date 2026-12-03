import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  images: {
    localPatterns: [
      { pathname: "/images/**", search: "" },
    ],
  },
};

export default nextConfig;
