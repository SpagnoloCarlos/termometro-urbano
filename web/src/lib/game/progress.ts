// Estrellas y partidas guardadas en el navegador.
import { LEVELS } from "./levels";

export type Best = { stars: number; time: number; life: number };
export type Progress = { best: Record<number, Best>; muted: boolean };

const KEY = "cruzar-la-siesta";
export const LIFE_FOR_STAR = 50;

export const emptyProgress = (): Progress => ({ best: {}, muted: false });

export function starsFor(life: number, time: number, target: number) {
  return 1 + (life >= LIFE_FOR_STAR ? 1 : 0) + (time <= target ? 1 : 0);
}

export const isUnlocked = (id: number, progress: Progress) => id === 1 || !!progress.best[id - 1];

export const totalStars = (progress: Progress) => Object.values(progress.best).reduce((sum, b) => sum + b.stars, 0);

/** Guarda lo mejor de cada cosa, aunque sea de partidas distintas. */
export function withResult(progress: Progress, id: number, result: Best): Progress {
  const old = progress.best[id];
  const best = old
    ? { stars: Math.max(old.stars, result.stars), time: Math.min(old.time, result.time), life: Math.max(old.life, result.life) }
    : result;
  return { ...progress, best: { ...progress.best, [id]: best } };
}

/** Lee lo guardado e ignora lo que no se entienda. */
export function parseProgress(raw: string | null): Progress {
  const clean = emptyProgress();
  try {
    const saved = JSON.parse(raw ?? "null");
    if (!saved || typeof saved !== "object") return clean;
    clean.muted = saved.muted === true;
    for (const { id } of LEVELS) {
      const b = saved.best?.[id];
      if (!b || ![b.stars, b.time, b.life].every(Number.isFinite)) break; // los niveles se abren en orden
      clean.best[id] = { stars: Math.max(1, Math.min(3, Math.round(b.stars))), time: b.time, life: b.life };
    }
  } catch {
    // guardado dañado: se empieza de nuevo
  }
  return clean;
}

export function loadProgress(): Progress {
  try {
    return parseProgress(window.localStorage.getItem(KEY));
  } catch {
    return emptyProgress(); // almacenamiento bloqueado
  }
}

export function saveProgress(progress: Progress) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // sin almacenamiento se juega igual, pero no se guarda
  }
}
