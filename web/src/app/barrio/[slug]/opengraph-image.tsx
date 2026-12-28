import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/lib/site";
import { barrioBySlug, barrios, meta } from "@/lib/static-data";
import { fmt, thermalColor, versusCity } from "@/lib/thermal";

export const alt = "Temperatura del suelo del barrio en verano, comparada con lo típico en la ciudad.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fontFile = (name: string) => readFile(join(process.cwd(), "assets", "fonts", name));
const [display, text] = await Promise.all([fontFile("BigShoulders-Bold.ttf"), fontFile("PublicSans-Medium.ttf")]);

export function generateStaticParams() {
  return barrios.map((b) => ({ slug: b.slug }));
}

type Rgb = [number, number, number];
const css = (c: Rgb) => `rgb(${c.join(",")})`;
const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as Rgb;
const WHITE: Rgb = [255, 255, 255];
const NIGHT: Rgb = [20, 11, 51];

/** Imagen para redes: el barrio como una columna del mapa, con la altura y el color de su temperatura. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const barrio = barrioBySlug((await params).slug);
  if (!barrio) notFound();

  const color = thermalColor(barrio.t, meta);
  const [lo, hi] = meta.lstRange;
  const heat = Math.min(1, Math.max(0, (barrio.t - lo) / (hi - lo)));
  const base = 560;
  const top = base - 90 - heat * 330;
  const nameSize = barrio.name.length > 24 ? 54 : barrio.name.length > 15 ? 74 : 92;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: css(NIGHT),
          color: "#eee8f6",
          fontFamily: "Public Sans",
        }}
      >
        <svg width="400" height="630" viewBox="0 0 400 630" style={{ position: "absolute", right: 40, top: 0 }}>
          <polygon points={`40,${top} 120,${top + 48} 120,${base + 48} 40,${base}`} fill={css(mix(color, NIGHT, 0.45))} />
          <polygon points={`120,${top + 48} 280,${top + 48} 280,${base + 48} 120,${base + 48}`} fill={css(mix(color, NIGHT, 0.15))} />
          <polygon points={`280,${top + 48} 360,${top} 360,${base} 280,${base + 48}`} fill={css(mix(color, NIGHT, 0.6))} />
          <polygon
            points={`40,${top} 120,${top - 48} 280,${top - 48} 360,${top} 280,${top + 48} 120,${top + 48}`}
            fill={css(mix(color, WHITE, 0.3))}
          />
        </svg>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 760, padding: "48px 0 44px 64px" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Big Shoulders", fontSize: nameSize, lineHeight: 1 }}>{barrio.name}</div>
            <div style={{ fontSize: 30, color: "#a89cc4", marginTop: 12 }}>{barrio.town ?? "Gran San Miguel de Tucumán"}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Big Shoulders", fontSize: 196, lineHeight: 0.85 }}>{`${fmt(barrio.t)}°`}</div>
            <div style={{ fontSize: 32, lineHeight: 1.35, marginTop: 22, maxWidth: 640 }}>
              {`en el suelo, en verano: ${versusCity(barrio)}`}
            </div>
          </div>
          <div style={{ fontSize: 26, color: "#a89cc4" }}>{SITE_NAME}</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Big Shoulders", data: display, weight: 700 },
        { name: "Public Sans", data: text, weight: 500 },
      ],
    },
  );
}
