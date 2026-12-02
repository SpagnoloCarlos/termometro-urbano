import { cssGradient, fmt, PLANT_STOPS, stopsGradient, type Meta } from "@/lib/thermal";

type Props = { meta: Meta; kind: "heat" | "plant"; highlight: number | null };

/** Escala vertical, con un marcador que sigue al hexágono o barrio activo. */
export default function Legend({ meta, kind, highlight }: Props) {
  const heat = kind === "heat";
  const [lo, hi] = heat ? meta.lstRange : [0, 100];
  const step = heat ? 5 : 25;
  const unit = heat ? "°" : "";
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  const pos = (t: number) => `${(1 - (t - lo) / (hi - lo)) * 100}%`;
  const clamped = highlight === null ? null : Math.min(hi, Math.max(lo, highlight));

  return (
    <figure className="flex h-full max-h-[26rem] items-stretch gap-3 self-center">
      <figcaption className="max-w-[7rem] self-end text-right text-xs leading-snug text-mist">
        {heat ? "Temperatura de la superficie en verano" : "Prioridad de arbolado"}
      </figcaption>
      <div
        className="relative w-2.5 rounded-full"
        style={{ background: heat ? cssGradient(meta) : stopsGradient(PLANT_STOPS) }}
      >
        {clamped !== null && (
          <div
            className="absolute -left-1.5 -right-1.5 h-0.5 rounded-full bg-ash transition-[top] duration-200"
            style={{ top: pos(clamped) }}
          />
        )}
      </div>
      <ol className="relative w-9 font-display text-sm tabular-nums text-mist" aria-label={heat ? "Escala en grados" : "Escala de prioridad"}>
        {ticks.map((t) => (
          <li
            key={t}
            className={`absolute -translate-y-1/2 transition-opacity ${
              clamped !== null && Math.abs(clamped - t) < (hi - lo) * 0.07 ? "opacity-0" : ""
            }`}
            style={{ top: pos(t) }}
          >
            {t}
            {unit}
          </li>
        ))}
        {clamped !== null && highlight !== null && (
          <li
            className="absolute -translate-y-1/2 bg-night/90 pr-1 text-base font-bold text-heat transition-[top] duration-200"
            style={{ top: pos(clamped) }}
          >
            {heat ? `${fmt(highlight)}°` : Math.round(highlight)}
          </li>
        )}
      </ol>
    </figure>
  );
}
