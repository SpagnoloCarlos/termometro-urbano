import "server-only";
// Piezas compartidas por las imágenes para redes (una por barrio y una por comparación)
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { meta } from "./static-data";
import { thermalColor } from "./thermal";

export const SOCIAL_SIZE = { width: 1200, height: 630 };

const fontFile = (name: string) => readFile(join(process.cwd(), "assets", "fonts", name));
const [display, text] = await Promise.all([fontFile("BigShoulders-Bold.ttf"), fontFile("PublicSans-Medium.ttf")]);
export const SOCIAL_FONTS = [
  { name: "Big Shoulders", data: display, weight: 700 as const },
  { name: "Public Sans", data: text, weight: 500 as const },
];

type Rgb = [number, number, number];
const css = (c: Rgb) => `rgb(${c.join(",")})`;
const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as Rgb;
const WHITE: Rgb = [255, 255, 255];
const NIGHT: Rgb = [20, 11, 51];
export const NIGHT_CSS = css(NIGHT);

/** Un hexágono del mapa como columna, con la altura y el color de su temperatura. */
export function HeatColumn({ t, width, base, min, range, style }: {
  t: number;
  width: number;
  base: number; // altura del suelo, desde arriba
  min: number; // alto de la columna más fría
  range: number; // cuánto más alta es la más caliente
  style: React.CSSProperties;
}) {
  const color = thermalColor(t, meta);
  const [lo, hi] = meta.lstRange;
  const top = base - min - Math.min(1, Math.max(0, (t - lo) / (hi - lo))) * range;
  const d = width * 0.15;
  const [x1, x2] = [width / 4, (width * 3) / 4];
  const height = Math.ceil(base + d);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", top: 0, ...style }}>
      <polygon points={`0,${top} ${x1},${top + d} ${x1},${base + d} 0,${base}`} fill={css(mix(color, NIGHT, 0.45))} />
      <polygon points={`${x1},${top + d} ${x2},${top + d} ${x2},${base + d} ${x1},${base + d}`} fill={css(mix(color, NIGHT, 0.15))} />
      <polygon points={`${x2},${top + d} ${width},${top} ${width},${base} ${x2},${base + d}`} fill={css(mix(color, NIGHT, 0.6))} />
      <polygon
        points={`0,${top} ${x1},${top - d} ${x2},${top - d} ${width},${top} ${x2},${top + d} ${x1},${top + d}`}
        fill={css(mix(color, WHITE, 0.3))}
      />
    </svg>
  );
}
