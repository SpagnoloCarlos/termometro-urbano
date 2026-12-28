import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/lib/site";
import { HeatColumn, NIGHT_CSS, SOCIAL_FONTS, SOCIAL_SIZE } from "@/lib/social-image";
import { barrioBySlug, barrios } from "@/lib/static-data";
import { fmt, versusCity } from "@/lib/thermal";

export const alt = "Temperatura del suelo del barrio en verano, comparada con lo típico en la ciudad.";
export const size = SOCIAL_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return barrios.map((b) => ({ slug: b.slug }));
}

/** Imagen para redes: el barrio como una columna del mapa, con la altura y el color de su temperatura. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const barrio = barrioBySlug((await params).slug);
  if (!barrio) notFound();

  const nameSize = barrio.name.length > 24 ? 54 : barrio.name.length > 15 ? 74 : 92;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: NIGHT_CSS,
          color: "#eee8f6",
          fontFamily: "Public Sans",
        }}
      >
        <HeatColumn t={barrio.t} width={320} base={560} min={90} range={330} style={{ right: 80 }} />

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
      fonts: SOCIAL_FONTS,
    },
  );
}
