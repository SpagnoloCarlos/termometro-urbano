"use client";

import { useEffect, useId, useRef, useState } from "react";
import { fmt } from "@/lib/thermal";

type Forecast = {
  now: number;
  feelsNow: number;
  days: { date: string; max: number; min: number; feels: number; uv: number }[];
};

const URL =
  "https://api.open-meteo.com/v1/forecast?latitude=-26.83&longitude=-65.20" +
  "&current=temperature_2m,apparent_temperature" +
  "&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,uv_index_max" +
  "&timezone=America%2FArgentina%2FTucuman&forecast_days=7";

/** Niveles del índice de calor (sensación térmica máxima), según los rangos de NOAA. */
function risk(feels: number) {
  if (feels >= 51) return { level: "Peligro extremo", tone: "bg-[#fff6d5] text-night", advice: "Evitá salir entre las 11 y las 18. Hidratate aunque no tengas sed y cuidá a personas mayores, bebés y mascotas." };
  if (feels >= 39) return { level: "Peligro", tone: "bg-heat text-night", advice: "Evitá la actividad física al sol. Buscá sombra y lugares frescos en las horas centrales." };
  if (feels >= 32) return { level: "Precaución extrema", tone: "bg-[#f59a3c] text-night", advice: "Tomá agua seguido y caminá por la vereda con sombra. Las zonas amarillas del mapa son las que más calor acumulan." };
  if (feels >= 27) return { level: "Precaución", tone: "bg-[#c2448a] text-ash", advice: "Calor normal de verano. Hidratate si vas a estar al sol." };
  return { level: "Sin riesgo por calor", tone: "bg-panel text-ash", advice: "Buen día para estar afuera." };
}

const dayName = (iso: string, i: number) =>
  i === 0 ? "Hoy" : new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { weekday: "short" }).replace(".", "");

export default function HeatToday() {
  const [data, setData] = useState<Forecast | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  // Cerrar al tocar afuera o con Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    fetch(URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) =>
        setData({
          now: j.current.temperature_2m,
          feelsNow: j.current.apparent_temperature,
          days: j.daily.time.map((date: string, i: number) => ({
            date,
            max: j.daily.temperature_2m_max[i],
            min: j.daily.temperature_2m_min[i],
            feels: j.daily.apparent_temperature_max[i],
            uv: j.daily.uv_index_max[i],
          })),
        }),
      )
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="mt-3 text-xs text-mist">El pronóstico de hoy no está disponible.</p>;
  if (!data) return null;

  const today = data.days[0];
  const r = risk(today.feels);
  const maxAll = Math.max(...data.days.map((d) => d.max));
  const minAll = Math.min(...data.days.map((d) => d.min));

  return (
    <div ref={rootRef} className="relative mt-2 sm:mt-3">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex items-center gap-2.5 rounded-full bg-panel/85 py-1 pl-1 pr-3.5 text-sm backdrop-blur-md transition-colors hover:bg-panel"
      >
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.tone}`}>{r.level}</span>
        <span>
          Hoy máx. <b className="font-display text-base">{Math.round(today.max)}°</b>
          <span className="max-sm:hidden">
            , sensación <b className="font-display text-base">{Math.round(today.feels)}°</b>
          </span>
        </span>
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute left-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line bg-panel/95 p-5 backdrop-blur-md"
        >
          <p className="text-sm text-mist">Ahora en San Miguel de Tucumán</p>
          <p className="flex items-end gap-3">
            <span className="font-display text-6xl font-bold leading-none tabular-nums">{fmt(data.now)}°</span>
            <span className="pb-1 text-sm text-ash/85">Sensación {fmt(data.feelsNow)}°</span>
          </p>
          <p className="mt-3 text-sm leading-relaxed">{r.advice}</p>
          {today.uv >= 8 && (
            <p className="mt-2 text-sm leading-relaxed text-ash/85">
              Índice UV {fmt(today.uv, 0)}: muy alto. Usá protector solar y gorra.
            </p>
          )}

          <ol className="mt-4 grid grid-cols-7 gap-1.5 border-t border-line pt-4" aria-label="Pronóstico de 7 días">
            {data.days.map((d, i) => {
              const top = ((maxAll - d.max) / (maxAll - minAll || 1)) * 100;
              const bottom = ((d.min - minAll) / (maxAll - minAll || 1)) * 100;
              return (
                <li key={d.date} className="flex flex-col items-center gap-1 text-xs">
                  <span className="capitalize text-mist">{dayName(d.date, i)}</span>
                  <span className="font-display text-sm font-semibold tabular-nums">{Math.round(d.max)}°</span>
                  <span className="relative h-16 w-1.5 rounded-full bg-night" aria-hidden>
                    <span
                      className="absolute inset-x-0 rounded-full bg-gradient-to-b from-heat to-[#c2448a]"
                      style={{ top: `${top}%`, bottom: `${bottom}%` }}
                    />
                  </span>
                  <span className="tabular-nums text-mist">{Math.round(d.min)}°</span>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[0.7rem] text-mist">
            Temperatura del aire. Pronóstico de Open-Meteo, niveles de riesgo según el índice de calor de NOAA.
          </p>
        </div>
      )}
    </div>
  );
}
