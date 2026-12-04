import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Static export for production (GitHub Pages). In `next dev`, leave output
  // unset so arbitrary `/tasks/[id]` params render client-side instead of
  // erroring on missing `generateStaticParams()` entries.
  output: process.env.NODE_ENV === "production" ? "export" : undefined,
  basePath: "/adhd-life-organizer",
  // GitHub Pages serves static files only, so the on-demand image optimizer
  // (_next/image) does not exist. Serve the original files directly.
  images: { unoptimized: true },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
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
