import { thermalColor, type Barrio, type Meta } from "@/lib/thermal";
import SeriesChart from "./SeriesChart";

/** Serie de veranos del barrio contra la mediana de la ciudad. */
export default function History({ barrio, meta }: { barrio: Barrio; meta: Meta }) {
  const { years } = meta;
  return (
    <SeriesChart
      meta={meta}
      series={[
        {
          label: barrio.kind === "localidad" ? "Localidad" : "Barrio",
          values: barrio.y,
          color: `rgb(${thermalColor(barrio.t, meta).join(" ")})`,
        },
      ]}
      label={`Temperatura de verano de ${barrio.name} entre ${years[0]} y ${years[years.length - 1]}, comparada con la mediana de la ciudad`}
    />
  );
}
