import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ComparePicker from "@/components/ComparePicker";
import SeriesChart from "@/components/SeriesChart";
import ShareButton from "@/components/ShareButton";
import { SITE_NAME, SOCIAL_IMAGE } from "@/lib/site";
import { barrioByParam, barrios, coolest, green, hottest, meta, neighbors } from "@/lib/static-data";
import {
  compareImagePath,
  comparePath,
  compareTemperature,
  cssGradient,
  fmt,
  fmtDistance,
  greenLabel,
  greenSpaceName,
  HEX_KM2,
  signed,
  type Barrio,
} from "@/lib/thermal";

const TITLE = "Comparar el calor de dos barrios";
const DESCRIPTION =
  "Elegí dos barrios del Gran San Miguel de Tucumán y compará su temperatura del suelo en verano, " +
  "su vegetación y cómo cambiaron desde 2014.";
const COLORS = ["#ffd166", "#6fd3ff"]; // se distinguen entre sí aunque los dos barrios tengan la misma temperatura

type SearchParams = PageProps<"/comparar">["searchParams"];

async function readPair(searchParams: SearchParams) {
  const params = await searchParams;
  const a = barrioByParam(params.a);
  const b = barrioByParam(params.b);
  return { a, b: b === a ? undefined : b };
}

export async function generateMetadata({ searchParams }: PageProps<"/comparar">): Promise<Metadata> {
  const { a, b } = await readPair(searchParams);
  const title = a && b ? `${a.name} o ${b.name}: ¿dónde hace más calor?` : TITLE;
  const description = a && b ? `En verano, el suelo de ${a.name} llega a ${fmt(a.t)} °C y el de ${b.name}, a ${fmt(b.t)} °C.` : DESCRIPTION;
  const images =
    a && b
      ? [{ url: compareImagePath(a.slug, b.slug), width: 1200, height: 630, alt: `${compareTemperature(a, b)}, en el suelo y en verano.` }]
      : [SOCIAL_IMAGE];
  return {
    title: a && b ? { absolute: title } : title,
    description,
    // Hay miles de pares posibles: para los buscadores es una sola página
    alternates: { canonical: "/comparar" },
    openGraph: { title, description, url: comparePath(a?.slug, b?.slug), type: "website", locale: "es_AR", siteName: SITE_NAME, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

const options = barrios.map(({ id, slug, name, kind, t }) => ({ id, slug, name, kind, t }));
const linkClass = "text-ash underline decoration-line underline-offset-4 hover:decoration-heat";

function closestGreen(b: Barrio) {
  const ref = green.near[b.slug]?.closest[0];
  return ref ? `${greenSpaceName(green.places[ref[0]])}, ${fmtDistance(ref[1])}` : "Sin dato";
}

const ROWS: { label: string; value: (b: Barrio) => string }[] = [
  { label: "Frente a la ciudad", value: (b) => `${signed(b.a)}°` },
  { label: "Puesto por calor", value: (b) => (b.rank ? `${b.rank} de ${meta.rankedCount}` : "Sin puesto") },
  { label: "Vegetación", value: (b) => greenLabel(b.n) },
  { label: "Cambio por década frente a la ciudad", value: (b) => (b.tr === null ? "Sin dato" : `${signed(b.tr)}°`) },
  { label: "Prioridad de arbolado", value: (b) => (b.p === null ? "Sin dato" : `${b.p} de 100`) },
  { label: "Espacio verde más cercano", value: closestGreen },
  { label: "Zona analizada", value: (b) => `${fmt(b.hx * HEX_KM2)} km²` },
];

function Suggestions({ a }: { a?: Barrio }) {
  const pairs: [Barrio, Barrio][] = a
    ? [...neighbors(a, 3), hottest[0], coolest[0]].filter((b, i, all) => b.id !== a.id && all.indexOf(b) === i).map((b) => [a, b])
    : [[hottest[0], coolest[0]], [hottest[0], hottest[1]]];
  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl font-bold">{a ? `Comparar ${a.name} con` : "Para empezar"}</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {pairs.map(([x, y]) => (
          <li key={y.id}>
            <Link href={comparePath(x.slug, y.slug)} className="block py-2 transition-colors hover:text-heat">
              {a ? y.name : `${x.name} y ${y.name}`}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Result({ a, b }: { a: Barrio; b: Barrio }) {
  const pair = [a, b];
  const unranked = pair.filter((x) => x.kind === "barrio" && !x.rank);
  const towns = pair.filter((x) => x.kind === "localidad");
  const first = meta.years[0];
  const last = meta.years[meta.years.length - 1];
  return (
    <>
      <h2 className="mt-10 font-display text-3xl font-bold leading-tight text-balance sm:text-4xl">{compareTemperature(a, b)}</h2>

      <table className="mt-8 w-full table-fixed text-sm">
        <caption className="sr-only">
          Datos de {a.name} y {b.name}
        </caption>
        <thead>
          <tr className="align-bottom">
            <td className="w-[30%]" />
            {pair.map((x, i) => (
              <th key={x.id} scope="col" className="pb-4 pl-3 text-left font-normal">
                <span aria-hidden className="mb-2 block h-1 w-8 rounded-full" style={{ background: COLORS[i] }} />
                <Link href={`/barrio/${x.slug}`} className={`text-base font-semibold ${linkClass}`}>
                  {x.name}
                </Link>
                <span className="block text-xs text-mist">{x.kind === "localidad" ? "Localidad" : x.town}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-y border-line align-baseline">
          <tr>
            <th scope="row" className="py-3 text-left font-normal text-mist">Temperatura del suelo</th>
            {pair.map((x) => (
              <td key={x.id} className="py-3 pl-3 font-display text-4xl font-bold tabular-nums sm:text-6xl">{fmt(x.t)}°</td>
            ))}
          </tr>
          {ROWS.map(({ label, value }) => (
            <tr key={label}>
              <th scope="row" className="py-2.5 text-left font-normal text-mist">{label}</th>
              {pair.map((x) => (
                <td key={x.id} className="py-2.5 pl-3 tabular-nums">{value(x)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {(unranked.length > 0 || towns.length > 0) && (
        <p className="mt-4 text-sm leading-relaxed text-mist">
          {unranked.length > 0 &&
            `${unranked.map((x) => x.name).join(" y ")} no ${unranked.length > 1 ? "entran" : "entra"} en el ranking: no se puede medir bien y el dato es orientativo. `}
          {towns.length > 0 && "Las localidades no tienen puesto porque cada una abarca varios barrios."}
        </p>
      )}

      <div className="mt-6">
        <ShareButton title={`${a.name} o ${b.name}: ¿dónde hace más calor?`} path={comparePath(a.slug, b.slug)} />
      </div>

      <h2 className="mt-12 font-display text-3xl font-bold leading-tight">Verano por verano</h2>
      <SeriesChart
        tall
        meta={meta}
        series={pair.map((x, i) => ({ label: x.name, values: x.y, color: COLORS[i] }))}
        label={`Temperatura de verano de ${a.name} y ${b.name} entre ${first} y ${last}. Los valores están en la tabla siguiente.`}
      />
      <table className="mt-6 w-full table-fixed text-sm tabular-nums">
        <thead>
          <tr className="align-bottom text-mist">
            <th scope="col" className="w-[22%] pb-2 text-left font-normal">Verano</th>
            {pair.map((x) => (
              <th key={x.id} scope="col" className="pb-2 pl-3 text-right font-normal">{x.name}</th>
            ))}
            <th scope="col" className="w-[24%] pb-2 pl-3 text-right font-normal">Diferencia</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-y border-line">
          {meta.years.map((year, i) => {
            const [x, y] = [a.y[i], b.y[i]];
            return (
              <tr key={year}>
                <th scope="row" className="py-1.5 text-left font-normal">{year}</th>
                {[x, y].map((v, k) => (
                  <td key={k} className="py-1.5 text-right">{v === null ? "Sin dato" : `${fmt(v)}°`}</td>
                ))}
                <td className="py-1.5 text-right text-mist">{x === null || y === null ? "-" : `${signed(x - y)}°`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

async function Comparison({ searchParams }: { searchParams: SearchParams }) {
  const { a, b } = await readPair(searchParams);
  return (
    <>
      <ComparePicker options={options} a={a?.slug} b={b?.slug} />
      {a && b ? <Result a={a} b={b} /> : <Suggestions a={a ?? b} />}
    </>
  );
}

export default function Compare({ searchParams }: PageProps<"/comparar">) {
  return (
    <div className="min-h-full bg-night">
      <div aria-hidden className="h-1.5 w-full" style={{ background: cssGradient(meta, "to right") }} />
      <main className="mx-auto max-w-[42rem] px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <Link href="/" className="text-sm text-mist underline decoration-line underline-offset-4 hover:text-ash">
          Volver al mapa
        </Link>
        <h1 className="mt-6 font-display text-5xl font-bold leading-[0.95] text-balance sm:text-6xl">¿Dónde hace más calor?</h1>
        <p className="mb-8 mt-5 text-lg leading-relaxed text-ash/90">Elegí dos barrios o localidades para compararlos.</p>
        <Suspense fallback={<p className="text-mist">Cargando la comparación...</p>}>
          <Comparison searchParams={searchParams} />
        </Suspense>
        <p className="mt-10 text-sm leading-relaxed text-mist">
          Temperatura de superficie a media mañana, promedio de los veranos {meta.recent[0]} a {meta.recent[meta.recent.length - 1]}.
          No es la temperatura del aire. Los límites de los barrios son aproximados: una diferencia de pocas décimas no es
          significativa.{" "}
          <Link href="/como-se-hizo" className={linkClass}>
            Cómo se hizo
          </Link>
        </p>
      </main>
    </div>
  );
}
