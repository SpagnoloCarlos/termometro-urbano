"use client";

import { useEffect, useRef } from "react";
import type { Simulation } from "@/lib/game/simulation";
import type { World } from "@/lib/game/world";

const SPAN = 360; // metros que abarca el minimapa

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = "#140b33") {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

/** Plano centrado en la persona, con el norte arriba. Los cortes aparecen recién al acercarse. */
export function drawMinimap(canvas: HTMLCanvasElement, map: HTMLCanvasElement, sim: Simulation) {
  const ctx = canvas.getContext("2d")!;
  const size = canvas.width;
  const k = size / SPAN;
  const at = (x: number, y: number) => [(x - sim.x) * k + size / 2, (y - sim.y) * k + size / 2] as const;
  ctx.fillStyle = "#1e1342";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(map, size / 2 - sim.x * k, size / 2 - sim.y * k, map.width * k, map.height * k);
  const { water, closures, goal } = sim.world;
  water.forEach(([x, y], i) => sim.waterLeft[i] && dot(ctx, ...at(x, y), 5 * (size / 300), "#7fe0ff"));
  closures.forEach((c, i) => {
    if (!sim.closuresSeen[i]) return;
    const [x, y] = at(c.x, c.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(c.angle);
    ctx.fillStyle = "#140b33";
    ctx.fillRect(-6, (-c.width * k) / 2, 12, c.width * k);
    ctx.fillStyle = "#eee8f6";
    ctx.fillRect(-3, (-c.width * k) / 2, 6, c.width * k);
    ctx.restore();
  });
  // Si la meta queda afuera, se marca en el borde
  const [gx, gy] = at(goal[0], goal[1]);
  const reach = size / 2 - 12;
  const out = Math.max(Math.abs(gx - size / 2), Math.abs(gy - size / 2)) / reach;
  dot(ctx, size / 2 + (gx - size / 2) / Math.max(1, out), size / 2 + (gy - size / 2) / Math.max(1, out), 8 * (size / 300), "#fce15a");

  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(sim.heading);
  ctx.beginPath();
  const s = size / 300;
  ctx.moveTo(12 * s, 0);
  ctx.lineTo(-8 * s, 8 * s);
  ctx.lineTo(-4 * s, 0);
  ctx.lineTo(-8 * s, -8 * s);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#140b33";
  ctx.stroke();
  ctx.restore();
}

/** Plano completo del nivel, para elegir el camino antes de salir. */
export function LevelMap({ world, map }: { world: World; map: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    ctx?.drawImage(map, 0, 0);
  }, [map]);
  const mark = ([x, y]: readonly [number, number]) => ({ left: `${(x / world.width) * 100}%`, top: `${(y / world.height) * 100}%` });
  const pin = "absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-night font-display font-bold text-night";
  return (
    <div className="relative mx-auto max-w-full overflow-hidden rounded-xl" style={{ aspectRatio: `${world.width} / ${world.height}`, maxHeight: "min(62dvh, 44rem)", width: `min(100%, calc(min(62dvh, 44rem) * ${world.width / world.height}))` }}>
      <canvas
        ref={ref}
        width={map.width}
        height={map.height}
        role="img"
        aria-label={`Plano del recorrido hasta ${world.level.goalName}, con las calles coloreadas según el calor del suelo`}
        className="absolute inset-0 h-full w-full"
      />
      {world.water.map((w) => (
        <span key={w.join()} style={mark(w)} className={`${pin} size-4 bg-[#7fe0ff]`} aria-hidden />
      ))}
      <span style={mark(world.start)} className={`${pin} size-8 bg-ash text-lg`} aria-hidden>A</span>
      <span style={mark(world.goal)} className={`${pin} size-8 bg-heat text-lg`} aria-hidden>B</span>
    </div>
  );
}
