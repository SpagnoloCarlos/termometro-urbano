// Datos del sitio usados en metadatos, sitemap y datos estructurados.
// Definí NEXT_PUBLIC_SITE_URL en Vercel si el dominio final es otro.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://termometro-urbano-eight.vercel.app").replace(/\/$/, "");

export const SITE_NAME = "Termómetro Urbano Tucumán";

export const SITE_DESCRIPTION =
  "Mapa térmico del Gran San Miguel de Tucumán hecho con 13 veranos de imágenes satelitales Landsat. " +
  "Buscá tu barrio, mirá cuánto calor acumula, cómo cambió desde 2014 y dónde conviene plantar árboles.";

export const AUTHOR = { name: "Carlos Spagnolo", url: "https://carlos-spagnolo.vercel.app/" };
