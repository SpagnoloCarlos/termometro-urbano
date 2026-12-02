import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // deck.gl en modo intercalado se engancha al contexto WebGL de MapLibre y no tolera
  // el doble montaje de StrictMode en desarrollo ("WebGL context already attached").
  reactStrictMode: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Los datos solo cambian al volver a correr el pipeline: un día en el navegador y una semana en la CDN
  async headers() {
    return [
      {
        source: "/data/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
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
