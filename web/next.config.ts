import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages read the signed-in user and live seat data on every request, so they render per request.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
