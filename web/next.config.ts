import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import barrioRedirects from "./src/lib/barrio-redirects.json";

// Huella de los datos publicados: cambia la URL de /data cuando cambian los archivos, para que
// nadie combine una versión nueva del sitio con datos viejos guardados en el navegador.
function dataVersion() {
  const dir = join(process.cwd(), "public", "data");
  const hash = createHash("sha256");
  for (const file of readdirSync(dir).sort()) hash.update(file).update(readFileSync(join(dir, file)));
  return hash.digest("hex").slice(0, 10);
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_DATA_VERSION: dataVersion() },
  // deck.gl en modo intercalado se engancha al contexto WebGL de MapLibre y no tolera
  // el doble montaje de StrictMode en desarrollo ("WebGL context already attached").
  reactStrictMode: false,
  // Título, descripción y URL canónica siempre en el <head>: en /comparar, que se arma en cada visita,
  // Next los mandaría después en el <body> y Google ignora ahí la canónica.
  htmlLimitedBots: /.*/,
  // Las tipografías de la imagen de cada comparación, que se genera en el servidor y no en el build
  outputFileTracingIncludes: { "/comparar/imagen": ["./assets/fonts/*.ttf"] },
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
  // Barrios que cambiaron de nombre o se unieron con otro: los enlaces ya compartidos siguen andando
  async redirects() {
    return Object.entries(barrioRedirects).map(([from, to]) => ({
      source: `/barrio/${from}`,
      destination: `/barrio/${to}`,
      permanent: true,
    }));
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
