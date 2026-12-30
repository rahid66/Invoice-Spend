import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native SQLite bindings and the Google API client stay outside the Next.js bundle.
  serverExternalPackages: [
    "better-sqlite3",
    "googleapis",
    "html-to-text",
    "mailparser",
    "pdf-to-img",
    "tesseract.js",
    "unpdf",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      {
        source: "/expenses",
        destination: "/",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
