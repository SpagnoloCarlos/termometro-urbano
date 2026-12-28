import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import RankingTable, { type RankingRow } from "@/components/RankingTable";
import { CSV_PATH } from "@/lib/open-data";
import { SITE_NAME, SITE_URL, SOCIAL_IMAGE } from "@/lib/site";
import { barrios, intro, meta } from "@/lib/static-data";
import { cssGradient, fmt, type Barrio } from "@/lib/thermal";

const TITLE = "Ranking de calor por barrio en Tucumán";
const DESCRIPTION =
  `Los ${meta.barrioCount} barrios del Gran San Miguel de Tucumán ordenados por temperatura del suelo en verano, ` +
  "vegetación y falta de árboles. Buscá el tuyo.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/barrios" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/barrios", type: "website", locale: "es_AR", siteName: SITE_NAME, images: [SOCIAL_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [SOCIAL_IMAGE] },
};

// Solo los campos que usa la tabla, para no mandar al navegador las series por año
const rowsOf = (kind: Barrio["kind"]): RankingRow[] =>
  barrios.filter((b) => b.kind === kind).map(({ slug, name, town, t, n, tr, p, rank }) => ({
    slug,
    name,
    town,
    t,
    n,
    tr,
    p,
    unranked: kind === "barrio" && rank === undefined,
  }));

const barrioRows = rowsOf("barrio");
const rankedRows = barrioRows.filter((b) => !b.unranked);
const townRows = rowsOf("localidad");

export default function Ranking() {
  return (
    <div className="min-h-full bg-night">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: TITLE,
          description: DESCRIPTION,
          url: `${SITE_URL}/barrios`,
          numberOfItems: rankedRows.length,
          itemListOrder: "https://schema.org/ItemListOrderDescending",
          itemListElement: rankedRows.map((b, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: b.name,
            url: `${SITE_URL}/barrio/${b.slug}`,
          })),
        }}
      />
      <div aria-hidden className="h-1.5 w-full" style={{ background: cssGradient(meta, "to right") }} />

      <main className="mx-auto max-w-[56rem] px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <Link href="/" className="text-sm text-mist underline decoration-line underline-offset-4 hover:text-ash">
          Volver al mapa
        </Link>
        <h1 className="mt-6 max-w-2xl font-display text-5xl font-bold leading-none text-balance sm:text-6xl">
          ¿En qué puesto está tu barrio?
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ash/90">
          Entre {intro.hot.name} y {intro.cool.name} hay {fmt(intro.hot.t - intro.cool.t)}&nbsp;°C de diferencia en el
          suelo, en una mañana típica de verano. Ordená los barrios por calor, vegetación, tendencia o falta de árboles.
          También podés{" "}
          <Link href="/comparar" className="underline decoration-line underline-offset-4 hover:decoration-heat">
            comparar dos barrios
          </Link>{" "}
          o{" "}
          <a href={CSV_PATH} download className="underline decoration-line underline-offset-4 hover:decoration-heat">
            descargar los datos
          </a>
          .
        </p>

        <div className="mt-10">
          <RankingTable rows={barrioRows} caption="Barrios del Gran San Miguel de Tucumán" searchable />
        </div>

        <h2 className="mt-14 font-display text-3xl font-bold leading-tight">Localidades</h2>
        <p className="mb-5 mt-3 max-w-2xl leading-[1.7] text-ash/90">
          Se miden aparte porque cada una abarca varios barrios de la lista anterior.
        </p>
        <RankingTable rows={townRows} caption="Localidades del Gran San Miguel de Tucumán" />

        <div className="mt-10 max-w-2xl space-y-3 text-sm leading-relaxed text-mist">
          <p>
            Calor: temperatura de superficie a media mañana, promedio de los veranos {meta.recent[0]} a{" "}
            {meta.recent[meta.recent.length - 1]}. No es la temperatura del aire. Tendencia: cuánto cambió por década frente
            al resto de la ciudad. Prioridad de arbolado: de 0 a 100, más alta donde hay mucho calor y poco verde.
          </p>
          <p>
            Los límites de los barrios son aproximados: una diferencia de pocas décimas o de pocos puestos no es
            significativa. Al final, y sin puesto, hay {barrioRows.length - rankedRows.length} barrios que no se pueden
            comparar bien: son muy chicos para el detalle del satélite o están rodeados de campo, fuera de la mancha urbana.{" "}
            <Link href="/como-se-hizo" className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
              Cómo se hizo
            </Link>
            {" · "}
            <Link href="/como-se-hizo#descarga" className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
              Qué trae la descarga y su licencia
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
