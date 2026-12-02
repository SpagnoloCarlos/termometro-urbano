import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "Termómetro Urbano",
    description: SITE_DESCRIPTION,
    lang: "es-AR",
    start_url: "/",
    display: "standalone",
    background_color: "#140b33",
    theme_color: "#140b33",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
