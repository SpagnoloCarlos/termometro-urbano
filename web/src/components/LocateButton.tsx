"use client";

import { useEffect, useRef, useState } from "react";
import { latLngToCell } from "h3-js";
import { fmt, type ThermalData } from "@/lib/thermal";

type Props = {
  data: ThermalData;
  onBarrio: (id: number) => void;
  onPoint: (lat: number, lon: number) => void;
};

const MAX_ACCURACY_M = 1000; // con más error que esto, el barrio encontrado puede no ser el correcto

/** Busca el barrio donde está la persona. La posición se usa en el navegador y no se envía ni se guarda. */
export default function LocateButton({ data, onBarrio, onPoint }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const request = useRef(0); // invalida respuestas que llegan después de salir de la página

  useEffect(
    () => () => {
      request.current++;
      setBusy(false);
    },
    [],
  );

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(t);
  }, [message]);

  const locate = () => {
    setMessage(null);
    if (!("geolocation" in navigator)) {
      setMessage("Tu navegador no permite obtener la ubicación.");
      return;
    }
    const id = ++request.current;
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== request.current) return;
        setBusy(false);
        const cell = latLngToCell(coords.latitude, coords.longitude, data.meta.h3Res);
        const hex = data.hexes.find((h) => h.h === cell);
        if (!hex) {
          setMessage("Tu ubicación está fuera de la zona urbana que medimos.");
          return;
        }
        const barrio = hex.b !== null ? data.barrioById.get(hex.b) : undefined;
        if (barrio) onBarrio(barrio.id);
        else onPoint(coords.latitude, coords.longitude);

        if (coords.accuracy > MAX_ACCURACY_M) setMessage("Tu ubicación es aproximada: puede que este no sea tu barrio.");
        else if (!barrio) setMessage(`No tenemos un barrio cargado en tu zona. El suelo ahí llega a ${fmt(hex.t)} °C.`);
      },
      (err) => {
        if (id !== request.current) return;
        setBusy(false);
        setMessage(
          err.code === err.PERMISSION_DENIED
            ? "No diste permiso para usar tu ubicación. Podés buscar tu barrio por nombre."
            : "No pudimos obtener tu ubicación. Probá de nuevo o buscá tu barrio por nombre.",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  return (
    <>
      <button
        onClick={locate}
        disabled={busy}
        aria-label="Usar mi ubicación"
        title="Usar mi ubicación"
        className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-panel/85 backdrop-blur-md transition-colors hover:border-heat disabled:text-mist"
      >
        <svg viewBox="0 0 20 20" className={`size-5 ${busy ? "animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <circle cx="10" cy="10" r="5.25" />
          <circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" />
          <path d="M10 1.75v3M10 15.25v3M1.75 10h3M15.25 10h3" />
        </svg>
      </button>
      <div role="status" className="absolute inset-x-0 top-full mt-2">
        {message && (
          <p className="rounded-2xl border border-line bg-panel/95 px-4 py-2.5 text-sm leading-snug backdrop-blur-md">{message}</p>
        )}
      </div>
    </>
  );
}
