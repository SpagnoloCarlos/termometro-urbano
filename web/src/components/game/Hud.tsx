"use client";

import { duration } from "@/lib/game/clock";
import type { Simulation } from "@/lib/game/simulation";
import { clockLabel } from "@/lib/game/sun";
import { fmt, fmtDistance } from "@/lib/thermal";

export type HudState = {
  life: number;
  heat: number;
  place: "sol" | "sombra" | "plaza";
  running: boolean;
  time: number;
  hour: number;
  distance: number;
};

export const readHud = (sim: Simulation): HudState => ({
  life: Math.ceil(sim.life),
  heat: sim.heat,
  place: sim.resting ? "plaza" : sim.shaded ? "sombra" : "sol",
  running: sim.running,
  time: sim.time,
  hour: sim.hour,
  distance: sim.goalDistance,
});

const PLACES = {
  sol: { text: "A pleno sol", className: "bg-[#fa9628] text-night" },
  sombra: { text: "A la sombra", className: "bg-[#6f5bd0] text-white" },
  plaza: { text: "Descansando", className: "bg-[#4aaa62] text-night" },
};

const lifeColor = (life: number) => (life > 55 ? "#c4f078" : life > 28 ? "#fa9628" : "#ff4d4d");

export default function Hud({ state, target, goalName }: { state: HudState; target: number; goalName: string }) {
  const place = PLACES[state.place];
  const color = lifeColor(state.life);
  return (
    <div className="pointer-events-none w-[min(19rem,calc(100vw-10.5rem))] rounded-2xl bg-night/75 p-3 backdrop-blur-md sm:p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-mist">Vida</span>
        <span data-testid="vida" className="font-display text-2xl font-bold leading-none tabular-nums" style={{ color }}>{state.life}</span>
      </div>
      {/* Termómetro acostado: el bulbo queda siempre lleno */}
      <div
        role="meter"
        aria-label="Vida"
        aria-valuenow={state.life}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1.5 flex items-center"
      >
        <span className="z-10 size-5 shrink-0 rounded-full border-2 border-ash" style={{ background: color }} />
        <span className="-ml-1 h-3 flex-1 overflow-hidden rounded-r-full border-2 border-l-0 border-ash bg-night">
          <span className="block h-full origin-left transition-transform duration-150" style={{ background: color, transform: `scaleX(${state.life / 100})` }} />
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span className={`rounded-full px-2.5 py-0.5 font-medium ${place.className}`}>{place.text}</span>
        <span className="tabular-nums">Suelo a {fmt(state.heat, 0)}&nbsp;°C</span>
      </div>
      <p className="mt-2 text-sm tabular-nums text-ash/85 max-sm:hidden">
        {goalName}: {fmtDistance(state.distance)}
      </p>
      <p className="mt-1 text-sm tabular-nums text-mist">
        <span className={state.time > target ? "text-ash" : "text-heat"}>{duration(state.time)}</span> de {duration(target)}
        <span className="max-sm:hidden"> · Son las {clockLabel(state.hour)}</span>
      </p>
    </div>
  );
}
