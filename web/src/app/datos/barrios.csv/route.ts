import { barriosCsv, DATA_LICENSE } from "@/lib/open-data";
import { barrios } from "@/lib/static-data";

/** Se genera en el build: los datos solo cambian con un deploy. */
export function GET() {
  return new Response(barriosCsv(barrios), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="termometro-urbano-tucuman-barrios.csv"',
      Link: `<${DATA_LICENSE.url}>; rel="license"`,
    },
  });
}
