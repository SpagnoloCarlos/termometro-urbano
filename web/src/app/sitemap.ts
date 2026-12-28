import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { barrios } from "@/lib/static-data";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/barrios`, changeFrequency: "yearly", priority: 0.8 },
    { url: `${SITE_URL}/comparar`, changeFrequency: "yearly", priority: 0.7 },
    { url: `${SITE_URL}/como-se-hizo`, changeFrequency: "yearly", priority: 0.6 },
    ...barrios.map((b) => ({ url: `${SITE_URL}/barrio/${b.slug}`, changeFrequency: "yearly" as const, priority: 0.7 })),
  ];
}
