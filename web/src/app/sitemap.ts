import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { barrios, meta } from "@/lib/static-data";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified: meta.updated },
    { url: `${SITE_URL}/barrios`, lastModified: meta.updated },
    { url: `${SITE_URL}/comparar`, lastModified: meta.updated },
    { url: `${SITE_URL}/juego`, lastModified: meta.updated },
    { url: `${SITE_URL}/como-se-hizo`, lastModified: meta.updated },
    ...barrios.map((b) => ({ url: `${SITE_URL}/barrio/${b.slug}`, lastModified: meta.updated })),
  ];
}
