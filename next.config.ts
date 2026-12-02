import type { NextConfig } from "next";

/**
 * Exportación estática para GitHub Pages. En Pages la web vive en
 * https://<usuario>.github.io/<repo>/, por eso el workflow define
 * NEXT_PUBLIC_BASE_PATH="/<repo>". En local queda vacío.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
