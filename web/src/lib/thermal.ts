// Tipos y utilidades compartidas para los datos generados por pipeline/build.py

export type Hex = {
  h: string; // índice H3 (solo hexágonos de la mancha urbana)
  t: number; // temperatura de superficie, promedio veranos recientes (°C)
  y: (number | null)[]; // temperatura por verano, alineada con meta.years
  p: number | null; // prioridad de arbolado 0-100
  b: number | null; // id del barrio más cercano
};

export type Barrio = {
  id: number; // cambia al regenerar los datos; para enlaces usar slug
  slug: string;
  name: string;
  kind: "barrio" | "localidad";
  r?: number; // radio en anillos H3 (solo localidades)
  lat: number;
  lon: number;
  town: string | null;
  t: number;
  a: number;
  n: number | null;
  tr: number | null;
  p: number | null;
  y: (number | null)[];
  hx: number; // hexágonos analizados (~0,1 km² cada uno)
  rank?: number; // puesto por calor; no lo tienen las localidades ni los barrios muy chicos o fuera de la mancha urbana
};

export type Meta = {
  bounds: [number, number, number, number];
  years: number[];
  recent: number[];
  lstRange: [number, number];
  palette: [number, [number, number, number]][];
  h3Res: number;
  cityMedian: Record<string, number>;
  recentMedian: number;
  clearViews: Record<string, number>; // por verano, veces que se midió sin nubes un lugar típico de la ciudad
  barrioCount: number;
  rankedCount: number; // barrios con puesto en el ranking
  updated: string; // fecha en que se generaron los datos (AAAA-MM-DD)
  source: string;
};

/** Con menos mediciones que estas, un verano se marca como menos preciso. */
const FEW_VIEWS = 6;

/** Mediciones sin nubes detrás de un verano (índice en meta.years) o, con null, de los veranos recientes juntos. */
export function yearViews(year: number | null, meta: Pick<Meta, "years" | "recent" | "clearViews">) {
  const views = (year === null ? meta.recent : [meta.years[year]]).reduce((sum, y) => sum + meta.clearViews[String(y)], 0);
  return { views, few: views < FEW_VIEWS };
}

/** Plaza o parque de OpenStreetMap. La temperatura solo está en los de 1 hectárea o más. */
export type GreenSpace = {
  name: string | null;
  lat: number;
  lon: number;
  ha: number;
  t?: number;
  d?: number; // diferencia con los 150 metros de alrededor (°C)
};

type GreenRef = [index: number, meters: number]; // índice en places y distancia en línea recta
export type GreenData = {
  places: GreenSpace[];
  near: Record<string, { closest: GreenRef[]; cooler: GreenRef | null }>; // por slug de barrio
};

export type NearbyGreen = { space: GreenSpace; meters: number };

/** Los espacios verdes más cercanos y, si no está entre ellos, el más cercano claramente más fresco que su entorno. */
export function nearbyGreen(slug: string, green: GreenData): NearbyGreen[] {
  const near = green.near[slug];
  if (!near) return [];
  const { closest, cooler } = near;
  const refs = cooler && !closest.some(([i]) => i === cooler[0]) ? [...closest, cooler] : closest;
  return refs.map(([i, meters]) => ({ space: green.places[i], meters }));
}

export const greenSpaceName = (s: GreenSpace) => s.name ?? "Espacio verde sin nombre";

/** Resumen calculado en el servidor para el texto de portada (SEO). */
export type Intro = {
  hot: { name: string; t: number };
  cool: { name: string; t: number };
  years: number;
};

export type ThermalData = {
  meta: Meta;
  hexes: Hex[];
  barrios: Barrio[];
  barrioById: Map<number, Barrio>;
  green: GreenData;
};

/** URL de un archivo de /data, con la versión de los datos (ver next.config.ts). */
export const dataUrl = (file: string) => `/data/${file}?v=${process.env.NEXT_PUBLIC_DATA_VERSION}`;

export async function loadThermalData(): Promise<ThermalData> {
  const [meta, hexes, barrios, green] = await Promise.all([
    fetch(dataUrl("meta.json")).then((r) => r.json() as Promise<Meta>),
    fetch(dataUrl("hexes.json")).then((r) => r.json() as Promise<Hex[]>),
    fetch(dataUrl("barrios.json")).then((r) => r.json() as Promise<Barrio[]>),
    fetch(dataUrl("verdes.json")).then((r) => r.json() as Promise<GreenData>),
  ]);
  return { meta, hexes, barrios, green, barrioById: new Map(barrios.map((b) => [b.id, b])) };
}

/** Color de la paleta térmica para una temperatura dada. */
export function thermalColor(t: number, meta: Meta): [number, number, number] {
  const [lo, hi] = meta.lstRange;
  const x = Math.min(1, Math.max(0, (t - lo) / (hi - lo)));
  const stops = meta.palette;
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, c0] = stops[i];
    const [p1, c1] = stops[i + 1];
    if (x <= p1) {
      const f = (x - p0) / (p1 - p0);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [number, number, number];
    }
  }
  return stops[stops.length - 1][1];
}

export function cssGradient(meta: Meta, direction = "to top"): string {
  return stopsGradient(meta.palette, direction);
}

export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^barrio\s+/, "")
    .trim();
}

export const fmt = (n: number, digits = 1) =>
  n.toLocaleString("es-AR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const signed = (n: number, digits = 1) => {
  const abs = fmt(Math.abs(n), digits);
  const sign = abs === fmt(0, digits) ? "" : n > 0 ? "+" : "−"; // sin signo si redondea a cero
  return `${sign}${abs}`;
};

/**
 * Temperatura de un hexágono para un verano dado (índice en meta.years), ajustada por el clima
 * de ese verano igual que las imágenes por año. Con yearIdx null devuelve el promedio reciente.
 */
export function hexValue(h: Hex, yearIdx: number | null, meta: Meta): number {
  if (yearIdx === null) return h.t;
  const v = h.y[yearIdx];
  if (v === null || v === undefined) return h.t;
  return v - meta.cityMedian[String(meta.years[yearIdx])] + meta.recentMedian;
}

/** Escala de prioridad de arbolado: del violeta de fondo a un verde follaje. */
export const PLANT_STOPS: [number, [number, number, number]][] = [
  [0, [44, 30, 92]],
  [0.45, [38, 96, 88]],
  [0.75, [74, 170, 98]],
  [1, [196, 240, 120]],
];

export function plantColor(p: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, p / 100));
  for (let i = 0; i < PLANT_STOPS.length - 1; i++) {
    const [p0, c0] = PLANT_STOPS[i];
    const [p1, c1] = PLANT_STOPS[i + 1];
    if (x <= p1) {
      const f = (x - p0) / (p1 - p0);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [number, number, number];
    }
  }
  return PLANT_STOPS[PLANT_STOPS.length - 1][1];
}

export function stopsGradient(stops: [number, [number, number, number]][], direction = "to top"): string {
  return `linear-gradient(${direction}, ${stops.map(([p, c]) => `rgb(${c.join(" ")}) ${Math.round(p * 100)}%`).join(", ")})`;
}

export const fmtDistance = (m: number) => (m < 50 ? "a pasos" : m < 1000 ? `${fmt(m, 0)} m` : `${fmt(m / 1000)} km`);

/** Diferencia de un espacio verde con lo que lo rodea, en palabras. */
export function versusSurroundings(d: number) {
  if (Math.abs(d) < 0.5) return "Casi igual que su entorno";
  return `${fmt(Math.abs(d))} °C ${d < 0 ? "más fresco" : "más caliente"} que su entorno`;
}

/** Descripción de la vegetación según el NDVI. */
export function greenLabel(n: number | null) {
  if (n === null) return "Sin dato";
  if (n < 0.2) return "Muy poco";
  if (n < 0.35) return "Poco";
  if (n < 0.5) return "Moderado";
  return "Mucho";
}

/** Diferencia con la mediana urbana, en palabras. */
export function versusCity(b: Barrio) {
  if (b.a === 0) return "igual que lo típico en la ciudad";
  return `${fmt(Math.abs(b.a))} °C ${b.a > 0 ? "más caliente" : "más fresco"} que lo típico en la ciudad`;
}

/** Diferencia entre dos barrios, en una frase. Menos de medio grado no es significativo. */
export function compareTemperature(a: Pick<Barrio, "name" | "t">, b: Pick<Barrio, "name" | "t">) {
  const d = a.t - b.t;
  if (Math.abs(d) < 0.5) return `${a.name} y ${b.name} tienen casi la misma temperatura`;
  const [hot, cool] = d > 0 ? [a, b] : [b, a];
  return `${hot.name} es ${fmt(Math.abs(d))} °C más caliente que ${cool.name}`;
}

export function comparePath(a?: string, b?: string) {
  const query = new URLSearchParams({ ...(a && { a }), ...(b && { b }) }).toString();
  return query ? `/comparar?${query}` : "/comparar";
}

/** Imagen para redes de una comparación, con la versión de los datos para que no quede una vieja en caché. */
export const compareImagePath = (a: string, b: string) =>
  `/comparar/imagen?${new URLSearchParams({ a, b, v: process.env.NEXT_PUBLIC_DATA_VERSION ?? "" })}`;

export const HEX_KM2 = 0.105; // superficie de un hexágono H3 resolución 9
