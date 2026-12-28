import type { Meta } from "@/lib/thermal";

export type Series = { label: string; values: (number | null)[]; color: string };

/** Líneas de temperatura por verano contra la mediana de la ciudad. */
export default function SeriesChart({ series, meta, label, tall = false }: { series: Series[]; meta: Meta; label: string; tall?: boolean }) {
  const { years, cityMedian } = meta;
  const city = years.map((y) => cityMedian[String(y)]);
  const lines = series.map((s) => ({ ...s, values: s.values.map((v, i) => v ?? city[i]) }));
  const all = [...city, ...lines.flatMap((s) => s.values)];
  const min = Math.floor(Math.min(...all) - 1);
  const max = Math.ceil(Math.max(...all) + 1);
  const W = tall ? 640 : 300;
  const H = tall ? 200 : 72;
  const px = (i: number) => (i / (years.length - 1)) * W;
  const py = (v: number) => H - ((v - min) / (max - min)) * H;
  const line = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join("");

  return (
    <figure className="mt-5">
      <svg viewBox={`0 0 ${W} ${H}`} className={`w-full overflow-visible ${tall ? "" : "h-[72px]"}`} role="img" aria-label={label}>
        <path d={line(city)} fill="none" stroke="#a89cc4" strokeWidth="1.25" strokeDasharray="3 4" />
        {lines.map((s) => (
          <g key={s.label}>
            <path d={line(s.values)} fill="none" stroke={s.color} strokeWidth="2.25" strokeLinejoin="round" />
            <circle cx={px(s.values.length - 1)} cy={py(s.values[s.values.length - 1])} r="3.5" fill={s.color} />
          </g>
        ))}
      </svg>
      <figcaption className="mt-1.5 flex justify-between gap-3 text-xs text-mist">
        <span>{years[0]}</span>
        <span className="flex flex-wrap items-center justify-center gap-x-3">
          {lines.map((s) => (
            <span key={s.label} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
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
