"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { duration } from "@/lib/game/clock";
import { LEVELS } from "@/lib/game/levels";
import { emptyProgress, isUnlocked, loadProgress, saveProgress, totalStars, withResult, type Best, type Progress } from "@/lib/game/progress";
import { clockLabel } from "@/lib/game/sun";
import Stars from "./Stars";

const Play = dynamic(() => import("./Play"), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-50 grid place-items-center bg-night font-display text-xl text-mist">Calentando el asfalto…</div>,
});

/** Elección de nivel y progreso. three.js se descarga recién al empezar a jugar. */
export default function Game() {
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [playing, setPlaying] = useState<number | null>(null);

  useEffect(() => {
    // Después de hidratar: el HTML prerenderizado no conoce lo guardado en este navegador
    const t = setTimeout(() => setProgress(loadProgress()));
    return () => {
      clearTimeout(t);
      setPlaying(null); // al ir a otra página, Next la oculta sin desmontarla: la partida termina ahí
    };
  }, []);

  const update = useCallback((change: (p: Progress) => Progress) => {
    const next = change(loadProgress());
    saveProgress(next);
    setProgress(next);
  }, []);
  const handleResult = useCallback((id: number, r: Best) => update((p) => withResult(p, id, r)), [update]);

  const level = LEVELS.find((l) => l.id === playing);
  const stars = totalStars(progress);

  return (
    <>
      <ol className="divide-y divide-line border-y border-line" aria-label="Niveles">
        {LEVELS.map((l) => {
          const open = isUnlocked(l.id, progress);
          const best = progress.best[l.id];
          return (
            <li key={l.id}>
              <button
                disabled={!open}
                onClick={() => setPlaying(l.id)}
                className="group flex w-full items-center gap-4 py-4 text-left transition-colors enabled:hover:bg-panel/70 disabled:text-mist sm:gap-6 sm:px-3"
              >
                <span aria-hidden className={`w-8 shrink-0 text-center font-display text-5xl font-bold leading-none ${open ? "text-heat" : "text-line"}`}>{l.id}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-2xl font-semibold leading-tight">{l.title}</span>
                  <span className="mt-0.5 block text-sm text-mist">
                    {l.zone}, {clockLabel(l.hour)}
                    {best ? `. Mejor tiempo: ${duration(best.time)}` : open ? "" : `. Se abre al completar el nivel ${l.id - 1}`}
                  </span>
                </span>
                {best ? (
                  <Stars count={best.stars} />
                ) : open ? (
                  <span className="shrink-0 rounded-full bg-heat px-4 py-2 text-sm font-medium text-night group-hover:bg-ash">Jugar</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      {stars > 0 && <p className="mt-3 text-sm text-mist">Llevás {stars} de {LEVELS.length * 3} estrellas. Se guardan solo en este navegador.</p>}

      {level && (
        <Play
          key={level.id}
          level={level}
          muted={progress.muted}
          onMuted={(muted) => update((p) => ({ ...p, muted }))}
          onResult={handleResult}
          onExit={() => setPlaying(null)}
          onLevel={setPlaying}
        />
      )}
    </>
  );
}
