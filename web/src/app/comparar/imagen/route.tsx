import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { SITE_NAME } from "@/lib/site";
import { HeatColumn, NIGHT_CSS, SOCIAL_FONTS, SOCIAL_SIZE } from "@/lib/social-image";
import { barrioByParam } from "@/lib/static-data";
import { compareTemperature, fmt, type Barrio } from "@/lib/thermal";

function Side({ barrio }: { barrio: Barrio }) {
  const nameSize = barrio.name.length > 20 ? 46 : barrio.name.length > 11 ? 58 : 72;
  return (
    <div style={{ display: "flex", position: "relative", width: 600, height: 480 }}>
      <HeatColumn t={barrio.t} width={190} base={425} min={50} range={300} style={{ right: 36 }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 330, padding: "48px 0 24px", marginLeft: 48 }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontFamily: "Big Shoulders", fontSize: nameSize, lineHeight: 1 }}>{barrio.name}</div>
          <div style={{ fontSize: 24, color: "#a89cc4", marginTop: 12 }}>{barrio.kind === "localidad" ? "Localidad" : (barrio.town ?? "")}</div>
        </div>
        <div style={{ fontFamily: "Big Shoulders", fontSize: 150, lineHeight: 0.85 }}>{`${fmt(barrio.t)}°`}</div>
      </div>
    </div>
  );
}

/** Imagen para redes de una comparación. La URL lleva la versión de los datos, por eso se puede guardar mucho tiempo. */
export function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const a = barrioByParam(searchParams.get("a") ?? undefined);
  const b = barrioByParam(searchParams.get("b") ?? undefined);
  if (!a || !b || a === b) return new Response("Hacen falta dos barrios distintos", { status: 404 });

  const summary = compareTemperature(a, b);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: NIGHT_CSS,
          color: "#eee8f6",
          fontFamily: "Public Sans",
        }}
      >
        <div style={{ display: "flex" }}>
          <Side barrio={a} />
          <Side barrio={b} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", padding: "0 48px 34px" }}>
          <div style={{ fontSize: summary.length > 62 ? 28 : 36, lineHeight: 1.2 }}>{summary}</div>
          <div style={{ fontSize: 24, color: "#a89cc4", marginTop: 10 }}>{`En el suelo, en verano. ${SITE_NAME}`}</div>
        </div>
      </div>
    ),
    {
      ...SOCIAL_SIZE,
      fonts: SOCIAL_FONTS,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000" },
    },
  );
}
