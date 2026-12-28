import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import GreenList from "@/components/GreenList";
import History from "@/components/History";
import JsonLd from "@/components/JsonLd";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { barrioBySlug, barrios, green, meta, neighbors } from "@/lib/static-data";
import { comparePath, cssGradient, fmt, greenLabel, HEX_KM2, nearbyGreen, signed, versusCity, type Barrio } from "@/lib/thermal";

const recentLabel = `${meta.recent[0]} a ${meta.recent[meta.recent.length - 1]}`;

export function generateStaticParams() {
  return barrios.map((b) => ({ slug: b.slug }));
}

const placeName = (b: Barrio) => (b.town && b.town !== b.name ? `${b.name}, ${b.town}` : b.name);

export async function generateMetadata({ params }: PageProps<"/barrio/[slug]">): Promise<Metadata> {
  const b = barrioBySlug((await params).slug);
  if (!b) return {};
  const title = `Calor en ${placeName(b)}: ${fmt(b.t)} °C`;
  const description =
    `El suelo de ${placeName(b)} llega a ${fmt(b.t)} °C en verano: ${versusCity(b)}. ` +
    `Mirá su vegetación y su evolución.`;
  const url = `/barrio/${b.slug}`;
  return {
    title: { absolute: title }, // sin el nombre del sitio, para que entre completo en los buscadores
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      locale: "es_AR",
      siteName: SITE_NAME,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-12 font-display text-3xl font-bold leading-tight">{children}</h2>;
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <dt className="text-sm text-mist">{label}</dt>
      <dd className="font-display text-2xl font-semibold tabular-nums">
        {value} {unit && <span className="text-base font-normal text-mist">{unit}</span>}
      </dd>
    </div>
  );
}

export default async function BarrioPage({ params }: PageProps<"/barrio/[slug]">) {
  const barrio = barrioBySlug((await params).slug);
  if (!barrio) notFound();
  const isTown = barrio.kind === "localidad";
  const greenSpaces = nearbyGreen(barrio.slug, green);

  return (
    <div className="min-h-full bg-night">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: `Calor en ${placeName(barrio)}`,
          url: `${SITE_URL}/barrio/${barrio.slug}`,
          inLanguage: "es-AR",
          isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
          about: {
            "@type": "Place",
            name: `${placeName(barrio)}, Tucumán, Argentina`,
            geo: { "@type": "GeoCoordinates", latitude: barrio.lat, longitude: barrio.lon },
          },
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Mapa", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Barrios", item: `${SITE_URL}/barrios` },
            { "@type": "ListItem", position: 3, name: barrio.name },
          ],
        }}
      />
      <div aria-hidden className="h-1.5 w-full" style={{ background: cssGradient(meta, "to right") }} />

      <main className="mx-auto max-w-[42rem] px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <Link href="/" className="text-sm text-mist underline decoration-line underline-offset-4 hover:text-ash">
          Volver al mapa
        </Link>

        <h1 className="mt-6 font-display text-5xl font-bold leading-[0.95] text-balance sm:text-6xl">{barrio.name}</h1>
        <p className="mt-2 text-mist">{isTown ? "Localidad del Gran San Miguel de Tucumán" : barrio.town}</p>

        <p className="mt-8 font-display text-8xl font-bold leading-[0.8] tabular-nums">{fmt(barrio.t)}°</p>
        <p className="mt-4 text-lg leading-relaxed text-ash/90">
          Es la temperatura que alcanza el suelo en una mañana despejada de verano: {versusCity(barrio)}.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href={`/?barrio=${barrio.slug}`}
            className="rounded-full bg-ash px-5 py-2.5 font-medium text-night transition-colors hover:bg-heat"
          >
            Ver en el mapa
          </Link>
          <Link
            href={comparePath(barrio.slug)}
            className="rounded-full border border-line px-5 py-2.5 font-medium transition-colors hover:border-heat"
          >
            Comparar con otro barrio
          </Link>
        </div>

        <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-6 sm:grid-cols-4">
          {barrio.rank && <Stat label="Puesto por calor" value={String(barrio.rank)} unit={`de ${meta.rankedCount}`} />}
          <Stat label="Vegetación" value={greenLabel(barrio.n)} />
          {barrio.p !== null && <Stat label="Prioridad de arbolado" value={String(barrio.p)} unit="de 100" />}
          <Stat label="Zona analizada" value={fmt(barrio.hx * HEX_KM2)} unit="km²" />
        </dl>

        {!isTown && !barrio.rank && (
          <p className="mt-4 text-sm leading-relaxed text-mist">
            {barrio.p === null
              ? "Está fuera de la mancha urbana: el dato refleja sobre todo el campo o el monte que lo rodea, y por eso no entra en el"
              : "Es una zona muy chica para el detalle del satélite: el dato es orientativo y no entra en el"}{" "}
            <Link href="/barrios" className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
              ranking
            </Link>
            .
          </p>
        )}

        <H2>Verano por verano</H2>
        {barrio.tr !== null && (
          <p className="mt-4 leading-[1.7] text-ash/90">
            {Math.abs(barrio.tr) < 0.5
              ? "Su temperatura se mantuvo estable frente al resto de la ciudad."
              : `${barrio.tr > 0 ? "Se calentó" : "Se refrescó"} ${fmt(Math.abs(barrio.tr))} °C por década frente al resto de la ciudad.`}{" "}
            Parte de la diferencia entre un verano y otro se debe al clima de cada año, por eso conviene mirarla contra la
            ciudad.
          </p>
        )}
        <History barrio={barrio} meta={meta} />
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="text-mist">
              <th scope="col" className="pb-2 text-left font-normal">Verano</th>
              <th scope="col" className="pb-2 text-right font-normal">{isTown ? "Localidad" : "Barrio"}</th>
              <th scope="col" className="pb-2 text-right font-normal">Ciudad</th>
              <th scope="col" className="pb-2 text-right font-normal">Diferencia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-y border-line tabular-nums">
            {meta.years.map((year, i) => {
              const value = barrio.y[i];
              const city = meta.cityMedian[String(year)];
              return (
                <tr key={year}>
                  <th scope="row" className="py-1.5 text-left font-normal">{year}</th>
                  <td className="py-1.5 text-right">{value === null ? "Sin dato" : `${fmt(value)}°`}</td>
                  <td className="py-1.5 text-right text-mist">{fmt(city)}°</td>
                  <td className="py-1.5 text-right">{value === null ? "-" : `${signed(value - city)}°`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {greenSpaces.length > 0 && (
          <>
            <H2>Espacios verdes cercanos</H2>
            <p className="mb-5 mt-4 leading-[1.7] text-ash/90">
              Plazas y parques cargados en OpenStreetMap, con la distancia en línea recta desde el centro{" "}
              {isTown ? "de la localidad" : "del barrio"}.
            </p>
            <GreenList items={greenSpaces} linked />
            <p className="mt-3 text-sm leading-relaxed text-mist">
              La diferencia con el entorno es del suelo, a media mañana: no asegura que haya sombra, agua o que el lugar esté
              abierto. Puede haber plazas sin cargar.
            </p>
          </>
        )}

        <H2>{isTown ? "Barrios de la zona" : "Barrios vecinos"}</H2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {neighbors(barrio, 6).map((b) => (
            <li key={b.id}>
              <Link href={`/barrio/${b.slug}`} className="flex items-baseline justify-between gap-3 py-2 transition-colors hover:text-heat">
                <span>
                  {b.name}
                  {b.town && b.town !== barrio.town && b.town !== b.name && <span className="ml-2 text-xs text-mist">{b.town}</span>}
                </span>
                <span className="font-display text-lg font-semibold tabular-nums">{fmt(b.t)}°</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          <Link href="/barrios" className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
            Ver el ranking completo
          </Link>
        </p>

        <p className="mt-10 text-sm leading-relaxed text-mist">
          Temperatura de superficie medida por los satélites Landsat, promedio de los veranos {recentLabel}. No es la
          temperatura del aire. Los límites de los barrios son aproximados.{" "}
          <Link href="/como-se-hizo" className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
            Cómo se hizo
          </Link>
        </p>
      </main>
    </div>
  );
}
