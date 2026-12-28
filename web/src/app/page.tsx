import AboutMap from "@/components/AboutMap";
import Experience from "@/components/Experience";
import JsonLd from "@/components/JsonLd";
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME, SITE_SHORT_NAME, SITE_URL } from "@/lib/site";
import { intro } from "@/lib/static-data";

export default function Home() {
  return (
    <>
      {/* El nombre que Google muestra arriba del resultado */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: SITE_NAME,
          alternateName: SITE_SHORT_NAME,
          url: `${SITE_URL}/`,
          inLanguage: "es-AR",
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: SITE_NAME,
          url: SITE_URL,
          description: SITE_DESCRIPTION,
          applicationCategory: "EducationalApplication",
          operatingSystem: "Web",
          inLanguage: "es-AR",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "ARS" },
          author: { "@type": "Person", name: AUTHOR.name, url: AUTHOR.url },
          spatialCoverage: { "@type": "Place", name: "Gran San Miguel de Tucumán, Argentina" },
        }}
      />
      <Experience intro={intro} />
      <AboutMap />
    </>
  );
}
