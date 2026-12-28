// Datos del sitio usados en metadatos, sitemap y datos estructurados.
import { years } from "../../public/data/meta.json";

// Definí NEXT_PUBLIC_SITE_URL en Vercel si el dominio final es otro.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://termometro-tucuman.vercel.app").replace(/\/$/, "");

export const SITE_NAME = "Termómetro Urbano Tucumán";

export const SITE_SHORT_NAME = "Termómetro Urbano";

export const SITE_TITLE = `Mapa de calor de Tucumán por barrio | ${SITE_SHORT_NAME}`;

export const SITE_DESCRIPTION =
  `Mapa de calor del Gran San Miguel de Tucumán con ${years.length} veranos de imágenes satelitales. ` +
  "Buscá tu barrio, mirá cuánto calor acumula y dónde conviene plantar.";

// Las páginas que definen su propio openGraph no heredan la imagen de app/opengraph-image.jpg
export const SOCIAL_IMAGE = {
  url: "/opengraph-image.jpg",
  width: 1200,
  height: 630,
  alt: "Mapa 3D del Gran Tucumán con hexágonos coloreados según la temperatura del suelo en verano.",
};

export const AUTHOR = { name: "Carlos Spagnolo", url: "https://carlos-spagnolo.vercel.app/" };
