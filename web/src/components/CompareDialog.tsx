"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { dataUrl, signed, type Barrio, type ThermalData } from "@/lib/thermal";

type Props = { data: ThermalData; open: boolean; onClose: () => void; onSelect: (id: number) => void };

const LANDMARKS = ["Centro", "Yerba Buena", "Tafí Viejo", "Banda del Río Salí", "Alderetes", "Los Pocitos"];

type YearKey = number | "hoy"; // índice en meta.years o los veranos recientes

export default function CompareDialog({ data, open, onClose, onSelect }: Props) {
  const { meta } = data;
  const ref = useRef<HTMLDialogElement>(null);
  const [left, setLeft] = useState<YearKey>(0);
  const [right, setRight] = useState<YearKey>("hoy");
  const [split, setSplit] = useState(50);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const [W, S, E, N] = meta.bounds;
  const toPct = (lat: number, lon: number) => ({ left: `${((lon - W) / (E - W)) * 100}%`, top: `${((N - lat) / (N - S)) * 100}%` });

  const landmarks = useMemo(
    () => LANDMARKS.map((n) => data.barrios.find((b) => b.name === n)).filter((b) => b !== undefined),
    [data.barrios],
  );

  // Tendencia relativa de 13 veranos (regresión lineal): más robusta que comparar dos fotos sueltas
  const trends = useMemo(() => {
    const list = data.barrios.filter((b) => b.kind === "barrio" && b.tr !== null && b.hx >= 3);
    list.sort((a, b) => (b.tr ?? 0) - (a.tr ?? 0));
    return { warmer: list.slice(0, 4), cooler: list.slice(-4).reverse() };
  }, [data.barrios]);

  const src = (k: YearKey) => dataUrl(k === "hoy" ? "lst_actual.webp" : `lst_${meta.years[k]}.webp`);
  const name = (k: YearKey) => (k === "hoy" ? "Hoy" : `Verano ${meta.years[k]}`);

  const trendList = (title: string, list: Barrio[]) => (
    <section>
      <h3 className="text-sm text-mist">{title}</h3>
      <ul className="mt-1.5 divide-y divide-line border-t border-line">
        {list.map((b) => (
          <li key={b.id}>
            <button
              onClick={() => {
                onSelect(b.id);
                onClose();
              }}
              className="flex w-full items-baseline justify-between gap-3 py-1.5 text-left transition-colors hover:text-heat"
            >
              <span className="truncate">
                {b.name}
                {b.town && b.town !== b.name && <span className="ml-2 text-xs text-mist">{b.town}</span>}
              </span>
              <span className="shrink-0 font-display text-lg font-semibold tabular-nums">{signed(b.tr ?? 0)}°</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  const select = (value: YearKey, onChange: (k: YearKey) => void, label: string) => (
    <label className="flex flex-col gap-1 text-xs text-mist">
      {label}
      <select
        value={String(value)}
        onChange={(e) => onChange(e.target.value === "hoy" ? "hoy" : Number(e.target.value))}
        className="w-full rounded-full border border-line bg-panel px-3 py-1.5 text-sm text-ash"
      >
        {meta.years.map((y, i) => (
          <option key={y} value={i}>
            Verano {y}
          </option>
        ))}
        <option value="hoy">Hoy ({String(meta.recent[0]).slice(2)}-{String(meta.recent[meta.recent.length - 1]).slice(2)})</option>
      </select>
    </label>
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="compare-title"
      className="m-auto h-dvh max-h-dvh w-screen max-w-none overflow-auto border-line bg-night p-0 [color-scheme:dark] sm:h-auto sm:max-h-[94dvh] sm:w-[min(64rem,94vw)] sm:rounded-3xl sm:border text-ash backdrop:bg-night/80 backdrop:backdrop-blur-sm"
    >
      <div className="p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="compare-title" className="font-display text-[1.75rem] font-bold leading-none sm:text-4xl">
              Cómo cambió la ciudad
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ash/80">
              Arrastrá la línea para comparar dos veranos.
              <span className="max-sm:hidden">
                {" "}Cada imagen está ajustada por el clima de su verano, así lo que cambia es la ciudad: barrios nuevos,
                loteos sobre el campo y verde que se perdió.
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar comparador"
            className="grid size-9 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-ash/10 hover:text-ash"
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:flex sm:items-end">
          {select(left, setLeft, "Izquierda")}
          {select(right, setRight, "Derecha")}
        </div>

        <div className="relative mx-auto mt-4 w-full overflow-hidden sm:max-w-[calc(56dvh*800/667)] rounded-2xl bg-[#0d0828]" style={{ aspectRatio: "800 / 667" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src(right)} alt={`Temperatura de superficie, ${name(right)}`} className="absolute inset-0 size-full" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src(left)}
            alt={`Temperatura de superficie, ${name(left)}`}
            className="absolute inset-0 size-full"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          />
          {landmarks.map((b) => (
            <span
              key={b.id}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-night/70 px-1.5 py-0.5 text-[0.6rem] text-ash backdrop-blur-sm sm:px-2 sm:text-[0.7rem]"
              style={toPct(b.lat, b.lon)}
            >
              {b.name}
            </span>
          ))}
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-ash" style={{ left: `${split}%` }}>
            <div className="absolute top-1/2 left-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ash text-night shadow-lg">
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
                <path d="M6 4L2 8l4 4M10 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-night/80 px-2.5 py-0.5 font-display text-sm font-semibold sm:left-3 sm:top-3 sm:px-3 sm:py-1 sm:text-lg">
            {name(left)}
          </span>
          <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-night/80 px-2.5 py-0.5 font-display text-sm font-semibold sm:right-3 sm:top-3 sm:px-3 sm:py-1 sm:text-lg">
            {name(right)}
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Posición del divisor entre los dos veranos"
            className="absolute inset-0 size-full cursor-ew-resize opacity-0"
          />
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {trendList("Se calentaron más que la ciudad", trends.warmer)}
          {trendList("Se refrescaron frente a la ciudad", trends.cooler)}
        </div>
        <p className="mt-3 text-[0.7rem] leading-snug text-mist">
          Tendencia de {meta.years[0]} a {meta.years[meta.years.length - 1]} en grados por década, relativa al resto de la
          ciudad. Suele subir donde hubo loteos nuevos sobre el campo y bajar donde crecieron los árboles.
        </p>
      </div>
    </dialog>
  );
}
