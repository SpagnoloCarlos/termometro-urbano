import { thermalColor, type Barrio, type Meta } from "@/lib/thermal";

/** Serie de veranos del barrio contra la mediana de la ciudad. */
export default function History({ barrio, meta }: { barrio: Barrio; meta: Meta }) {
  const { years, cityMedian } = meta;
  const city = years.map((y) => cityMedian[String(y)]);
  const vals = barrio.y.map((v, i) => v ?? city[i]);
  const all = [...vals, ...city];
  const min = Math.floor(Math.min(...all) - 1);
  const max = Math.ceil(Math.max(...all) + 1);
  const W = 300;
  const H = 72;
  const px = (i: number) => (i / (years.length - 1)) * W;
  const py = (v: number) => H - ((v - min) / (max - min)) * H;
  const line = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join("");
  const [r, g, b] = thermalColor(barrio.t, meta);

  return (
    <figure className="mt-5">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[72px] w-full overflow-visible" role="img"
        aria-label={`Temperatura de verano de ${barrio.name} entre ${years[0]} y ${years[years.length - 1]}, comparada con la mediana de la ciudad`}>
        <path d={line(city)} fill="none" stroke="#a89cc4" strokeWidth="1.25" strokeDasharray="3 4" />
        <path d={line(vals)} fill="none" stroke={`rgb(${r} ${g} ${b})`} strokeWidth="2.25" strokeLinejoin="round" />
        <circle cx={px(vals.length - 1)} cy={py(vals[vals.length - 1])} r="3.5" fill={`rgb(${r} ${g} ${b})`} />
      </svg>
      <figcaption className="mt-1.5 flex justify-between text-xs text-mist">
        <span>{years[0]}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5" style={{ background: `rgb(${r} ${g} ${b})` }} />
            {barrio.kind === "localidad" ? "Localidad" : "Barrio"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3.5 border-t border-dashed border-mist" />
            Ciudad
          </span>
        </span>
        <span>{years[years.length - 1]}</span>
      </figcaption>
    </figure>
  );
}
