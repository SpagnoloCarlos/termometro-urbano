"use client";

import { useEffect, useId, useState } from "react";
import { yearViews, type Meta } from "@/lib/thermal";

type Props = {
  meta: Meta;
  year: number | null; // índice en meta.years; null = veranos recientes
  onChange: (year: number | null) => void;
};

const STEP_MS = 900;

/** Línea de tiempo de veranos. La última posición es el promedio de los veranos recientes. */
export default function Timeline({ meta, year, onChange }: Props) {
  const id = useId();
  const [playing, setPlaying] = useState(false);
  const last = meta.years.length; // posición extra para "Hoy"
  const pos = year ?? last;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (pos >= last - 1) {
        onChange(null);
        setPlaying(false);
      } else onChange(pos + 1);
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [playing, pos, last, onChange]);

  const label =
    year === null
      ? `Hoy (${meta.recent[0]}-${String(meta.recent[meta.recent.length - 1]).slice(2)})`
      : `Verano ${meta.years[year] - 1}-${String(meta.years[year]).slice(2)}`;
  const { views, few } = yearViews(year, meta);

  return (
    <div className="rounded-2xl bg-panel/85 px-3 py-2 backdrop-blur-md sm:px-4 sm:py-3">
      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            if (!playing && pos >= last) onChange(0);
            setPlaying((p) => !p);
          }}
          aria-label={playing ? "Pausar recorrido por los veranos" : `Recorrer los veranos desde ${meta.years[0]}`}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-ash text-night transition-transform active:scale-95"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
            {playing ? (
              <path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" />
            ) : (
              <path d="M4.5 2.8v10.4L13 8z" fill="currentColor" />
            )}
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="flex items-baseline justify-between gap-2">
            <span className="font-display text-xl font-semibold tabular-nums">{label}</span>
            <span className="shrink-0 text-xs text-mist tabular-nums" title="Veces que el satélite midió sin nubes un lugar típico de la ciudad">
              {views} mediciones
            </span>
          </label>
          <input
            id={id}
            type="range"
            min={0}
            max={last}
            step={1}
            value={pos}
            aria-valuetext={`${label}, ${views} mediciones${few ? ", menos preciso" : ""}`}
            onChange={(e) => {
              setPlaying(false);
              const v = Number(e.target.value);
              onChange(v >= last ? null : v);
            }}
            className="timeline mt-1 w-full"
          />
          <div className="flex justify-between text-[0.7rem] text-mist tabular-nums" aria-hidden>
            <span>{meta.years[0]}</span>
            {few && <span className="text-heat">Pocas mediciones: menos preciso</span>}
            <span>Hoy</span>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs leading-snug text-mist max-sm:hidden">
        Cada verano está ajustado por su clima, así se compara solo lo que cambió en la ciudad.
      </p>
    </div>
  );
}
