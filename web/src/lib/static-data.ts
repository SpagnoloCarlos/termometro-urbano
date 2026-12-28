import "server-only";
// Datos importados en tiempo de build para renderizar en el servidor (SEO y página "Cómo se hizo").
// El mapa interactivo sigue cargando sus datos en el cliente desde /data.
import barriosJson from "../../public/data/barrios.json";
import metaJson from "../../public/data/meta.json";
import greenJson from "../../public/data/verdes.json";
import barrioRedirects from "./barrio-redirects.json";
import type { Barrio, GreenData, Intro, Meta } from "./thermal";

export const meta = metaJson as unknown as Meta & {
  scenes: Record<string, number>;
  acquisitionLocalTime: string;
};

export const green = greenJson as unknown as GreenData;

export const barrios = barriosJson as unknown as Barrio[];

const ranked = barrios.filter((b) => b.rank !== undefined).sort((a, b) => b.t - a.t);

export const intro: Intro = {
  hot: { name: ranked[0].name, t: ranked[0].t },
  cool: { name: ranked[ranked.length - 1].name, t: ranked[ranked.length - 1].t },
  years: meta.years.length,
};

export const hottest = ranked.slice(0, 8);
export const coolest = ranked.slice(-8).reverse();

const averageTemp = (list: Barrio[]) => list.reduce((sum, b) => sum + b.t, 0) / list.length;
/** Temperatura promedio de los barrios del ranking con mucha vegetación y con poca o muy poca (ver greenLabel). */
export const byVegetation = {
  high: averageTemp(ranked.filter((b) => b.n !== null && b.n >= 0.5)),
  low: averageTemp(ranked.filter((b) => b.n !== null && b.n < 0.35)),
};

const bySlug = new Map(barrios.map((b) => [b.slug, b]));
export const barrioBySlug = (slug: string) => bySlug.get(slug);

/** Barrio pedido por un parámetro de la URL, siguiendo los slugs que cambiaron. */
export function barrioByParam(value: string | string[] | undefined) {
  if (typeof value !== "string") return undefined;
  return barrioBySlug((barrioRedirects as Record<string, string>)[value] ?? value);
}

/** Barrios más cercanos, en línea recta entre sus centros. */
export function neighbors(barrio: Barrio, count: number): Barrio[] {
  const lonScale = Math.cos((barrio.lat * Math.PI) / 180);
  const dist = (b: Barrio) => Math.hypot((b.lon - barrio.lon) * lonScale, b.lat - barrio.lat);
  return barrios
    .filter((b) => b.kind === "barrio" && b.id !== barrio.id)
    .sort((a, b) => dist(a) - dist(b))
    .slice(0, count);
}

export const totalScenes = Object.values(meta.scenes).reduce((a, b) => a + b, 0);
