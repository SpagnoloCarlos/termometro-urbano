"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { gridDisk, latLngToCell } from "h3-js";
import Link from "next/link";
import { hexValue, loadThermalData, nearbyGreen, type Intro, type ThermalData } from "@/lib/thermal";
import type { HoverInfo, ViewMode } from "./ThermalMap";
import { patchMapUrl, readMapState } from "@/lib/url-state";
import Search from "./Search";
import LocateButton from "./LocateButton";
import BarrioCard from "./BarrioCard";
import Legend from "./Legend";
import Tooltip from "./Tooltip";
import Timeline from "./Timeline";
import CompareDialog from "./CompareDialog";
import HeatToday from "./HeatToday";
import PlantPanel from "./PlantPanel";

const ThermalMap = dynamic(() => import("./ThermalMap"), { ssr: false });

function NoMapNotice() {
  return (
    <div role="status" className="rounded-2xl border border-line bg-panel/90 p-4 backdrop-blur-md">
      <h2 className="font-display text-xl font-semibold leading-tight">Este navegador no puede mostrar el mapa 3D</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ash/85">
        Necesita WebGL 2, que no está disponible o está desactivado. Los datos están igual: buscá tu barrio o mirá el
        ranking completo.
      </p>
      <Link href="/barrios" className="mt-3 inline-block rounded-full bg-ash px-4 py-2 text-sm text-night">
        Ver el ranking de barrios
      </Link>
    </div>
  );
}

export default function Experience({ intro }: { intro: Intro }) {
  const [data, setData] = useState<ThermalData | null>(null);
  const [error, setError] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [noMap, setNoMap] = useState(false); // el dispositivo no puede dibujar el mapa (sin WebGL 2)
  const [chosenMode, setModeState] = useState<ViewMode>("hex");
  const mode = noMap ? "hex" : chosenMode; // sin mapa no hay vistas para elegir
  const [hover, setHover] = useState<HoverInfo>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [year, setYearState] = useState<number | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [focus, setFocus] = useState<{ lon: number; lat: number; key: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Este efecto también corre al volver desde otra página (Next conserva el estado oculto),
    // y en ese caso la URL manda sobre lo que hubiera quedado seleccionado.
    loadThermalData()
      .then((d) => {
        if (cancelled) return;
        const state = readMapState(window.location.search, d);
        const b = state.selected !== null ? d.barrioById.get(state.selected) : undefined;
        setData(d);
        setModeState(state.mode);
        setYearState(state.year);
        setSelected(state.selected);
        setFocus(b ? { lon: b.lon, lat: b.lat, key: Date.now() } : null);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
      // Al ocultarse la página se desmonta el mapa: deck.gl no se recupera si MapLibre recrea su contexto WebGL
      setData(null);
      setIntroDone(false);
      setHover(null);
    };
  }, []);

  const setMode = useCallback((m: ViewMode) => {
    setModeState(m);
    patchMapUrl({ vista: m });
  }, []);

  const setYear = useCallback(
    (y: number | null) => {
      setYearState(y);
      patchMapUrl({ verano: y === null || !data ? null : data.meta.years[y] });
    },
    [data],
  );

  const selectBarrio = useCallback(
    (id: number | null, fly = true) => {
      setSelected(id);
      const b = id !== null ? data?.barrioById.get(id) : undefined;
      patchMapUrl({ barrio: b?.slug ?? null });
      if (b && fly) setFocus({ lon: b.lon, lat: b.lat, key: Date.now() });
    },
    [data],
  );

  const handleIntroDone = useCallback(() => setIntroDone(true), []);
  const handleUnavailable = useCallback(() => setNoMap(true), []);
  const showPanels = introDone || noMap;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && selectBarrio(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectBarrio]);

  const barrio = selected !== null && data ? data.barrioById.get(selected) : undefined;

  const greenSpaces = useMemo(() => (barrio && data ? nearbyGreen(barrio.slug, data.green) : []), [barrio, data]);

  // Hexágonos a resaltar: los asignados al barrio, o el radio urbano de la localidad
  const highlight = useMemo(() => {
    if (!barrio || !data) return null;
    if (barrio.kind === "localidad") {
      return new Set(gridDisk(latLngToCell(barrio.lat, barrio.lon, data.meta.h3Res), barrio.r ?? 5));
    }
    return new Set(data.hexes.filter((h) => h.b === barrio.id).map((h) => h.h));
  }, [barrio, data]);

  return (
    <main id="mapa" className="relative h-dvh w-full overflow-hidden bg-night text-ash">
      {data && !noMap && (
        <ThermalMap
          data={data}
          mode={mode}
          highlight={highlight}
          greenSpaces={greenSpaces}
          year={mode === "plant" ? null : year}
          focus={focus}
          onHover={setHover}
          onPickBarrio={(id) => selectBarrio(id, false)}
          onIntroDone={handleIntroDone}
          onUnavailable={handleUnavailable}
        />
      )}

      {/* En mobile, degradado arriba para que el título se lea sobre los hexágonos claros */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-night/90 via-night/60 to-transparent sm:hidden" />
      {/* Viñeta para que el texto respire sobre el mapa */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_70%_30%,transparent_45%,rgb(20_11_51/0.85)_100%)]" />

      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-3 p-3 sm:gap-4 sm:p-6">
        <div className="pointer-events-auto">
          <h1>
            <span className="block font-display text-2xl font-bold leading-none tracking-wide sm:text-3xl">Termómetro Urbano</span>{" "}
            <span className="mt-1 block text-sm text-mist">Mapa de calor del Gran San Miguel de Tucumán</span>
          </h1>
          <HeatToday />
        </div>
        {data && (
          <div className="pointer-events-auto relative flex w-full gap-2 sm:w-96">
            <div className="min-w-0 flex-1">
              <Search barrios={data.barrios} onSelect={(id) => selectBarrio(id)} />
            </div>
            <LocateButton
              data={data}
              onBarrio={(id) => selectBarrio(id)}
              onPoint={(lat, lon) => {
                selectBarrio(null);
                setFocus({ lat, lon, key: Date.now() });
              }}
            />
          </div>
        )}
      </header>

      {!data && !error && (
        <p className="absolute inset-0 grid place-items-center font-display text-xl text-mist">Calibrando el sensor térmico…</p>
      )}
      {error && (
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-mist">
          No se pudieron cargar los datos térmicos. Revisá tu conexión y recargá la página.
        </p>
      )}

      {data && !noMap && (
        <div
          className={`absolute right-4 top-32 bottom-[17rem] hidden transition-opacity duration-700 sm:right-6 sm:flex ${
            introDone ? "opacity-100" : "opacity-0"
          }`}
        >
          <Legend
            meta={data.meta}
            kind={mode === "plant" ? "plant" : "heat"}
            highlight={
              mode === "plant"
                ? (hover?.hex.p ?? barrio?.p ?? null)
                : hover
                  ? hexValue(hover.hex, year, data.meta)
                  : (barrio?.t ?? null)
            }
          />
        </div>
      )}

      {(
        // Mobile: una columna abajo (texto o ficha y controles). Escritorio: texto a la izquierda, controles a la derecha.
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3 pb-8 transition-opacity duration-700 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:p-6 ${
            showPanels ? "opacity-100" : "opacity-0 [&_*]:pointer-events-none"
          }`}
        >
          <section className="pointer-events-auto w-full sm:max-w-md">
            {barrio && data ? (
              <BarrioCard key={barrio.id} barrio={barrio} data={data} onClose={() => selectBarrio(null)} />
            ) : mode === "plant" && data ? (
              <PlantPanel data={data} onSelect={(id) => selectBarrio(id)} />
            ) : (
              (
                <div className="rounded-2xl bg-panel/85 p-4 backdrop-blur-md sm:rounded-none sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
                  <p className="font-display text-[1.6rem] font-semibold leading-[1.02] text-balance sm:text-[3.25rem]">
                    En verano, el suelo del {intro.hot.name} llega a {Math.round(intro.hot.t)}&nbsp;°C.
                    <span className="text-mist"> En {intro.cool.name}, a&nbsp;{Math.round(intro.cool.t)}.</span>
                  </p>
                  <p className="mt-2 max-w-sm text-sm leading-relaxed text-ash/85 sm:mt-4 sm:text-[0.95rem]">
                    Medimos cada manzana del Gran Tucumán con {intro.years} veranos de imágenes satelitales.
                    <span className="max-sm:hidden"> {noMap ? "Buscá tu barrio" : "Buscá tu barrio o tocá el mapa"} para ver cuánto calor acumula.</span>{" "}
                    <Link href="/como-se-hizo" className="whitespace-nowrap text-ash underline decoration-mist underline-offset-4 hover:decoration-heat">
                      Cómo se hizo
                    </Link>
                    {" · "}
                    <Link href="/barrios" className="whitespace-nowrap text-ash underline decoration-mist underline-offset-4 hover:decoration-heat">
                      Ranking de barrios
                    </Link>
                    {" · "}
                    <Link href="/juego" className="whitespace-nowrap text-ash underline decoration-mist underline-offset-4 hover:decoration-heat">
                      Jugar
                    </Link>
                    {" · "}
                    <a href="#sobre-el-mapa" className="whitespace-nowrap text-ash underline decoration-mist underline-offset-4 hover:decoration-heat">
                      Más datos
                    </a>
                  </p>
                </div>
              )
            )}
          </section>

          {data && (
          <div className="pointer-events-auto flex w-full shrink-0 flex-col gap-2 sm:w-[25rem]">
            {/* En mobile la línea de tiempo se oculta mientras hay una ficha abierta, para no tapar el mapa */}
            {mode !== "plant" && (
              <div className={barrio ? "max-sm:hidden" : ""}>
                {noMap ? <NoMapNotice /> : <Timeline meta={data.meta} year={year} onChange={setYear} />}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              {!noMap && (
              <div role="radiogroup" aria-label="Vista del mapa" className="flex flex-1 rounded-full bg-panel/85 p-1 text-[0.8rem] backdrop-blur-md sm:text-sm">
                {(
                  [
                    ["hex", "Calor"],
                    ["plant", "Dónde plantar"],
                    ["satellite", "Satélite"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => setMode(value)}
                    className={`flex-1 whitespace-nowrap rounded-full px-2 py-1.5 transition-colors sm:px-2.5 ${
                      mode === value ? "bg-ash text-night" : "text-mist hover:text-ash"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              )}
              <button
                onClick={() => setCompareOpen(true)}
                className="shrink-0 rounded-full border border-line bg-panel/85 px-3 py-2 text-[0.8rem] backdrop-blur-md transition-colors hover:border-heat sm:px-3.5 sm:text-sm"
              >
                Comparar<span className="max-sm:hidden"> veranos</span>
              </button>
            </div>
          </div>
          )}
        </div>
      )}

      {data && <CompareDialog data={data} open={compareOpen} onClose={() => setCompareOpen(false)} onSelect={(id) => selectBarrio(id)} />}

      {data && hover && <Tooltip hover={hover} data={data} mode={mode} year={year} />}
    </main>
  );
}
