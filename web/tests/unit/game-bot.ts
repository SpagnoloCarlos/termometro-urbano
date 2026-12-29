import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEVELS, type Point } from "@/lib/game/levels";
import { findPath } from "@/lib/game/route";
import { drainRate, Simulation, STEP } from "@/lib/game/simulation";
import { World, type LevelData } from "@/lib/game/world";

export const levelData = (id: number): LevelData =>
  JSON.parse(readFileSync(join(process.cwd(), "public", "data", `juego_${id}.json`), "utf-8"));

const worlds = new Map<number, World>();
export function worldOf(id: number) {
  if (!worlds.has(id)) worlds.set(id, new World(levelData(id), LEVELS[id - 1]));
  return worlds.get(id)!;
}

export type Plan = {
  cool: boolean; // busca sombra y suelo fresco en vez del camino más corto
  run: "always" | "never" | "shade"; // "shade": a la sombra y al cruzar
  stops?: { at: Point; until: number }[]; // descansa ahí hasta tener esa vida
  careful?: boolean; // va por la vereda, rodea a la gente y mira antes de cruzar
};

const PATIENCE = 5; // segundos que espera para cruzar
const DODGE = 0.7; // segundos que mantiene el lado por el que esquiva

/** Juega un nivel siguiendo un plan, con las mismas reglas que una persona. */
export function play(id: number, plan: Plan, seed = 1) {
  const world = worldOf(id);
  const sim = new Simulation(world, seed);
  const isRoad = (x: number, y: number) => world.road[world.index(x, y)] === 1;
  const cost = (x: number, y: number) =>
    drainRate(1, world.heatAt(x, y), world.shaded(x, y, sim.sun), true, false) + 0.25 + (plan.careful && isRoad(x, y) ? 0.7 : 0);
  let waited = 0;
  let straightUntil = 0;
  let dodge = { side: 0, until: 0 };
  for (const leg of [...(plan.stops ?? []), { at: world.goal, until: 0 }]) {
    // Al buscar de nuevo, el camino pasa lejos de la gente que tiene alrededor
    const route = (around: { x: number; y: number }[] = []) => {
      const crowded = (x: number, y: number) => (around.some((p) => Math.abs(p.x - x) < 2.6 && Math.abs(p.y - y) < 2.6) ? 10 : 0);
      const found = findPath(world, [sim.x, sim.y], leg.at, plan.cool ? (x, y) => cost(x, y) + crowded(x, y) : undefined);
      if (!found) throw new Error(`Nivel ${id}: no hay camino hasta ${leg.at}`);
      return found;
    };
    let path = route();
    let next = 0;
    let progressAt = sim.time;
    while (sim.status === "playing" && next < path.length) {
      // Sigue el punto más avanzado de los próximos que ya alcanzó, aunque haya pasado por el costado
      let reached = -1;
      for (let k = next; k < Math.min(path.length, next + 6); k++) if (Math.hypot(path[k][0] - sim.x, path[k][1] - sim.y) < 2.2) reached = k;
      if (reached >= 0) {
        next = reached + 1;
        progressAt = sim.time;
        continue;
      }
      if (sim.time - progressAt > 3) {
        // Quedó dando vueltas alrededor de alguien: busca otro camino y lo sigue sin correr
        path = route(sim.crowd.near.filter((p) => Math.hypot(p.x - sim.x, p.y - sim.y) < 14));
        next = 0;
        progressAt = sim.time;
        straightUntil = sim.time + 1.5;
        continue;
      }
      const [tx, ty] = path[next];
      const d = Math.hypot(tx - sim.x, ty - sim.y);
      let ux = (tx - sim.x) / d, uy = (ty - sim.y) / d;
      const onRoad = isRoad(sim.x, sim.y);
      const ahead = [sim.x + ux * 2.5, sim.y + uy * 2.5];
      const danger = plan.careful && !onRoad && waited < PATIENCE && isRoad(ahead[0], ahead[1]) && sim.traffic.busy(ahead[0], ahead[1], 22);
      waited = danger ? waited + STEP : onRoad ? 0 : Math.max(0, waited - STEP / 2);
      let close = false;
      if (plan.careful && !danger && sim.time > straightUntil) {
        for (const p of sim.crowd.near) {
          const px = p.x - sim.x, py = p.y - sim.y;
          const front = px * ux + py * uy, across = py * ux - px * uy;
          if (front < 0 || front > 4 || Math.abs(across) > 1.2) continue;
          close = true;
          if (sim.time > dodge.until) {
            const away = across > 0 ? -1 : 1;
            const free = (s: number) => world.canStand(sim.x - uy * s * 1.8, sim.y + ux * s * 1.8);
            dodge = { side: free(away) ? away : -away, until: sim.time + DODGE };
          }
          break;
        }
        if (sim.time < dodge.until) {
          const n = Math.hypot(1, 0.9);
          [ux, uy] = [(ux - uy * dodge.side * 0.9) / n, (uy + ux * dodge.side * 0.9) / n];
        }
      }
      const run = plan.run === "always" || (plan.run === "shade" && (sim.shaded || onRoad) && !close && sim.time > straightUntil);
      if (danger || sim.held > 0 || sim.slowed > 0) progressAt += STEP;
      sim.step(danger ? { x: 0, y: 0, run: false } : { x: ux, y: uy, run });
      if (sim.time > 900) throw new Error(`Nivel ${id}: trabado en ${sim.x}, ${sim.y}`);
    }
    while (sim.status === "playing" && leg.until > sim.life && sim.resting) sim.step({ x: 0, y: 0, run: false });
  }
  return sim;
}
