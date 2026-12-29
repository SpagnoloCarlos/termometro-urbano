import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HOLD, KINDS, type Kind, TREAT_LIFE } from "@/lib/game/encounters";
import { PHONE_PHRASES, PHRASES, phraseBag, SITUATIONS } from "@/lib/game/phrases";
import { LEVELS } from "@/lib/game/levels";
import { emptyProgress, isUnlocked, parseProgress, starsFor, totalStars, withResult } from "@/lib/game/progress";
import { findPath } from "@/lib/game/route";
import { BUMP_LIFE, drainRate, HIT_LIFE, REST_PER_SECOND, Simulation, STEP } from "@/lib/game/simulation";
import { clockLabel, sunAt } from "@/lib/game/sun";
import { levelData, play, worldOf, type Plan } from "./game-bot";

const published: string[] = JSON.parse(readFileSync(join(process.cwd(), "tests", "unit", "published-slugs.json"), "utf-8"));
const SEEDS = [1, 2, 3];
const still = { x: 0, y: 0, run: false };
const degrees = (rad: number) => (rad * 180) / Math.PI;

// Un camino pensado para cada nivel: por dónde pasar y dónde descansar
const water = (id: number, i: number) => ({ at: worldOf(id).water[i], until: 0 });
const PLANS: Record<number, Plan> = {
  1: { cool: true, run: "shade", careful: true, stops: [{ at: [352, 705], until: 90 }] },
  2: { cool: true, run: "shade", careful: true, stops: [{ at: [365, 465], until: 95 }] },
  3: { cool: true, run: "shade", careful: true, stops: [{ at: [870, 730], until: 95 }] },
  4: { cool: true, run: "shade", careful: true, stops: [{ at: [1175, 360], until: 100 }, water(4, 0), water(4, 1)] },
  5: { cool: true, run: "shade", careful: true, stops: [{ at: [660, 805], until: 100 }, water(5, 0), water(5, 1), water(5, 2)] },
};

describe("sol", () => {
  it("está casi arriba a las 13:30 y baja hacia el oeste a la tarde", () => {
    expect(degrees(sunAt(13.5).altitude)).toBeGreaterThan(83);
    const late = sunAt(17.5);
    expect(degrees(late.altitude)).toBeGreaterThan(30);
    expect(degrees(late.altitude)).toBeLessThan(40);
    expect(late.east).toBeLessThan(-0.9);
  });

  it("muestra la hora del reloj", () => {
    expect(clockLabel(16.25)).toBe("16:15");
    expect(clockLabel(14 + 5 / 60)).toBe("14:05");
  });
});

describe("desgaste", () => {
  it("es menor a la sombra, sobre suelo fresco y sin correr", () => {
    const base = drainRate(1, 44, false, true, false);
    expect(base).toBeCloseTo(1);
    expect(drainRate(1, 44, true, true, false)).toBeLessThan(base / 2);
    expect(drainRate(1, 40, false, true, false)).toBeLessThan(base);
    expect(drainRate(1, 44, false, true, true)).toBeGreaterThan(base * 2);
    expect(drainRate(1, 44, true, false, false)).toBe(0);
  });

  it("en una plaza se recupera vida, salvo corriendo", () => {
    const world = worldOf(1);
    const sim = new Simulation(world);
    [sim.x, sim.y] = [352, 705];
    expect(world.greenAt(sim.x, sim.y)).toBeGreaterThanOrEqual(0);
    sim.life = 50;
    for (let i = 0; i < 1 / STEP; i++) sim.step(still);
    expect(sim.life).toBeCloseTo(50 + REST_PER_SECOND, 1);
    const life = sim.life;
    sim.step({ x: 1, y: 0, run: true });
    expect(sim.life).toBeLessThan(life);
  });

  it("sin vida se pierde y la partida no sigue", () => {
    const sim = new Simulation(worldOf(1));
    sim.life = 0.0001;
    for (let i = 0; i < 60 && sim.status === "playing"; i++) sim.step({ x: Math.cos(i), y: Math.sin(i), run: true });
    expect(sim.status).toBe("lost");
    const { time } = sim;
    sim.step(still);
    expect(sim.time).toBe(time);
  });

  it("un choque quita vida una sola vez y deja a la persona fuera de los edificios", () => {
    const world = worldOf(3);
    const sim = new Simulation(world);
    const v = sim.traffic.vehicles.find((o) => world.canStand(o.x + Math.cos(o.angle) * 4, o.y + Math.sin(o.angle) * 4))!;
    [sim.x, sim.y] = [v.x + Math.cos(v.angle) * 4, v.y + Math.sin(v.angle) * 4];
    for (let i = 0; i < 60; i++) sim.step(still);
    expect(sim.events.filter((e) => e === "hit")).toHaveLength(1);
    expect(sim.life).toBeLessThanOrEqual(100 - HIT_LIFE);
    expect(sim.life).toBeGreaterThan(100 - HIT_LIFE * 1.5);
    expect(world.canStand(sim.x, sim.y)).toBe(true);
  });
});

describe("situaciones", () => {
  /** Quien juega, a `gap` metros de una situación de ese tipo, en una vereda sin nadie más. */
  function meeting(kind: Kind, gap: number) {
    const world = worldOf(3);
    const sim = new Simulation(world);
    sim.crowd.people.length = sim.traffic.vehicles.length = 0;
    const clear = (x: number, y: number) => world.canStand(x, y) && !world.road[world.index(x, y)] && world.greenAt(x, y) < 0;
    for (const e of sim.encounters.all.filter((o) => o.kind === kind)) {
      for (const a of [e.angle + Math.PI / 2, e.angle - Math.PI / 2]) {
        const dir = { x: Math.cos(a), y: Math.sin(a) };
        if (![0, 0.25, 0.5, 0.75, 1, 1.5].every((f) => clear(e.x + dir.x * gap * f, e.y + dir.y * gap * f))) continue;
        [sim.x, sim.y] = [e.x + dir.x * gap, e.y + dir.y * gap];
        sim.encounters.all.splice(0, Infinity, e);
        return { sim, e, away: { ...dir, run: true }, towards: { x: -dir.x, y: -dir.y, run: true } };
      }
    }
    throw new Error(`No hay lugar para probar ${kind}`);
  }
  const met = (sim: Simulation) => sim.said.filter((s) => s.what === "meet").length;

  it.each(["dona", "hincha", "rifa", "achilata"] as const)("%s retiene unos segundos y después deja seguir", (kind) => {
    const { sim, towards } = meeting(kind, 6);
    while (!sim.held && sim.time < 5) sim.step(towards);
    expect(met(sim)).toBe(1);
    const { x, y, time, life } = sim;
    while (sim.held) sim.step(towards);
    expect(sim.time - time).toBeCloseTo(HOLD[kind], 1);
    expect(Math.hypot(sim.x - x, sim.y - y)).toBeLessThan(0.8);
    expect(sim.wasted).toBe(HOLD[kind]);
    if (kind === "achilata") expect(life).toBeGreaterThan(98);
    for (let i = 0; i < 120; i++) sim.step(towards);
    expect(met(sim)).toBe(1); // la misma persona no vuelve a frenar
  });

  it("se zafa alejándose a tiempo", () => {
    for (const kind of ["dona", "hincha", "rifa"] as const) {
      const { sim, away } = meeting(kind, 8);
      for (let i = 0; i < 90; i++) sim.step(away);
      expect(sim.said.map((s) => s.what), kind).toContain("call");
      expect(met(sim), kind).toBe(0);
    }
  });

  it("el perro hace ir más lento, sin detener", () => {
    const { sim, away } = meeting("perro", 5);
    while (!sim.slowed && sim.time < 5) sim.step(still);
    for (let i = 0; i < 30; i++) sim.step(away);
    expect(sim.speed).toBeGreaterThan(3);
    expect(sim.speed).toBeLessThan(6);
  });

  it("la bombucha moja a quien se queda quieto y se esquiva moviéndose", () => {
    const hit = meeting("bombucha", 8);
    hit.sim.life = 50;
    for (let i = 0; i < 80; i++) hit.sim.step(still);
    expect(met(hit.sim)).toBe(1);
    expect(hit.sim.life).toBeGreaterThan(50 + TREAT_LIFE - 3);
    const { sim, away } = meeting("bombucha", 6);
    for (let i = 0; i < 80; i++) sim.step(sim.encounters.all[0].ball ? away : still);
    expect(met(sim)).toBe(0);
  });

  it("las naranjas solo hacen resbalar a quien corre", () => {
    const slip = (run: boolean) => {
      const { sim, towards } = meeting("naranja", 5);
      for (let i = 0; i < 90; i++) sim.step({ ...towards, run });
      return met(sim);
    };
    expect([slip(true), slip(false)]).toEqual([1, 0]);
  });
});

describe("bocinas", () => {
  /** Un vehículo que avanza por la calzada, con quien juega a `ahead` metros y corrido `side` hacia el costado. */
  function facing(ahead: number, side = 0) {
    const world = worldOf(3);
    const sim = new Simulation(world);
    const at = (v: { x: number; y: number; angle: number }, d: number, s: number) =>
      [v.x + Math.cos(v.angle) * d - Math.sin(v.angle) * s, v.y + Math.sin(v.angle) * d + Math.cos(v.angle) * s] as const;
    const v = sim.traffic.vehicles.find((o) => {
      const clear = !sim.traffic.vehicles.some((q) => q !== o && Math.hypot(q.x - o.x, q.y - o.y) < 45);
      return clear && [5, 10, 15, 20, 25, 30].every((d) => world.road[world.index(...at(o, d, 0))]);
    })!;
    [sim.x, sim.y] = at(v, ahead, side);
    return { sim, v, world };
  }

  it("avisa el que viene de frente, y no insiste enseguida", () => {
    const { sim, v } = facing(14);
    for (let i = 0; i < 30; i++) sim.step(still);
    expect(sim.honks).toEqual([v]);
  });

  it("no suena si está lejos, si ya pasó o si la persona está en la vereda", () => {
    for (const ahead of [60, -14]) {
      const { sim, v } = facing(ahead);
      sim.step(still);
      expect(sim.honks).not.toContain(v);
    }
    const { sim, world } = facing(14);
    world.road[world.index(sim.x, sim.y)] = 0;
    sim.step(still);
    world.road[world.index(sim.x, sim.y)] = 1;
    expect(sim.honks).toEqual([]);
  });
});

describe("frases", () => {
  it("entran en el globo y no se repiten hasta usarlas todas", () => {
    const all = [...PHRASES, ...PHONE_PHRASES, ...KINDS.flatMap((k) => [...SITUATIONS[k].call, ...SITUATIONS[k].talk.flat(), ...SITUATIONS[k].miss])];
    expect(new Set(all).size).toBe(all.length);
    for (const p of all) expect(p.length, p).toBeLessThanOrEqual(50);
    const next = phraseBag(PHRASES);
    const said = Array.from({ length: PHRASES.length * 3 }, next);
    expect(new Set(said.slice(0, PHRASES.length)).size).toBe(PHRASES.length);
    said.forEach((p, i) => expect(p).not.toBe(said[i - 1]));
  });
});

describe("peatones", () => {
  /** Alguien que camina por la vereda, con quien juega tres metros delante y de frente. */
  function meeting() {
    const world = worldOf(3);
    const sim = new Simulation(world);
    const p = sim.crowd.people.find((o) => {
      const [x, y] = [o.x + Math.cos(o.angle) * 3, o.y + Math.sin(o.angle) * 3];
      return world.canStand(x, y) && !world.road[world.index(x, y)] && !sim.crowd.people.some((q) => q !== o && Math.hypot(q.x - o.x, q.y - o.y) < 6);
    })!;
    [sim.x, sim.y] = [p.x + Math.cos(p.angle) * 3, p.y + Math.sin(p.angle) * 3];
    const towards = (run: boolean) => {
      const d = Math.hypot(p.x - sim.x, p.y - sim.y);
      return { x: (p.x - sim.x) / d, y: (p.y - sim.y) / d, run };
    };
    return { sim, p, towards };
  }

  it("corriendo se los choca: quitan vida y frenan", () => {
    const { sim, p, towards } = meeting();
    for (let i = 0; i < 40; i++) sim.step(towards(true));
    expect(sim.events.filter((e) => e === "bump")).toHaveLength(1);
    expect(sim.life).toBeLessThan(100 - BUMP_LIFE);
    expect(sim.bumped).toEqual([p]);
  });

  it("caminando no hacen daño, pero no se los atraviesa", () => {
    const { sim, p, towards } = meeting();
    for (let i = 0; i < 60; i++) {
      sim.step(towards(false));
      expect(Math.hypot(p.x - sim.x, p.y - sim.y)).toBeGreaterThan(0.6);
    }
    expect(sim.events).not.toContain("bump");
  });
});

describe("progreso", () => {
  it("cuenta las estrellas", () => {
    expect(starsFor(20, 300, 200)).toBe(1);
    expect(starsFor(50, 300, 200)).toBe(2);
    expect(starsFor(50, 200, 200)).toBe(3);
  });

  it("cada nivel abre el siguiente y se guarda lo mejor", () => {
    let p = emptyProgress();
    expect([1, 2].map((id) => isUnlocked(id, p))).toEqual([true, false]);
    p = withResult(p, 1, { stars: 2, time: 90, life: 80 });
    p = withResult(p, 1, { stars: 1, time: 70, life: 30 });
    expect(p.best[1]).toEqual({ stars: 2, time: 70, life: 80 });
    expect([2, 3].map((id) => isUnlocked(id, p))).toEqual([true, false]);
    expect(totalStars(p)).toBe(2);
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });

  it("ignora un guardado dañado", () => {
    for (const raw of [null, "", "{", "3", '{"best":{"1":{"stars":"x"}}}', '{"best":{"4":{"stars":3,"time":1,"life":1}}}']) {
      expect(parseProgress(raw)).toEqual(emptyProgress());
    }
  });
});

describe.each(LEVELS)("nivel $id: $title", (level) => {
  const { id } = level;

  it("tiene un escenario completo y liviano", () => {
    const data = levelData(id);
    expect(statSync(join(process.cwd(), "public", "data", `juego_${id}.json`)).size).toBeLessThan(360_000);
    expect(data.heat.t).toHaveLength(data.heat.nx * data.heat.ny);
    expect(Math.min(...data.heat.t)).toBeGreaterThan(25);
    expect(Math.max(...data.heat.t)).toBeLessThan(60);
    expect(data.lots.length).toBeGreaterThan(1000);
    expect(data.lots.every((l) => l.length % 2 === 1 && l.length >= 7)).toBe(true);
  });

  it("enlaza a un barrio que existe", () => {
    expect(published).toContain(level.barrio);
  });

  it("se puede llegar a la meta, al agua y a una plaza en el camino", () => {
    const world = worldOf(id);
    expect(Math.hypot(world.start[0] - level.start[0], world.start[1] - level.start[1])).toBeLessThan(40);
    expect(Math.hypot(world.goal[0] - level.goal[0], world.goal[1] - level.goal[1])).toBeLessThan(40);
    for (const p of [world.goal, ...world.water]) expect(findPath(world, world.start, p)).not.toBeNull();
    const rest = PLANS[id].stops![0].at;
    expect(world.greenAt(...rest)).toBeGreaterThanOrEqual(0);
    expect(findPath(world, world.start, rest)).not.toBeNull();
  });

  // El tránsito y la gente cambian en cada intento: se juegan tres
  it("planificando el camino se consiguen las tres estrellas", () => {
    const games = SEEDS.map((seed) => play(id, PLANS[id], seed)).map((s) => ({ status: s.status, life: s.life, time: s.time }));
    expect(games.filter((g) => g.status === "won").length, JSON.stringify(games)).toBeGreaterThanOrEqual(2);
    expect(games.some((g) => g.status === "won" && starsFor(g.life, g.time, level.target) === 3), JSON.stringify(games)).toBe(true);
  }, 30_000);

  it("tiene tránsito y gente desde la salida, sin atravesar los cortes", () => {
    const world = worldOf(id);
    const sim = new Simulation(world);
    const near = (list: { x: number; y: number }[]) => list.filter((o) => Math.hypot(o.x - sim.x, o.y - sim.y) < 200).length;
    expect(near(sim.traffic.vehicles)).toBeGreaterThan(5);
    expect(near(sim.crowd.people)).toBeGreaterThan(15);
    expect(new Set(sim.encounters.all.map((e) => e.kind)).size).toBe(KINDS.length);
    for (let i = 0; i < 20 / STEP; i++) {
      sim.life = 100;
      sim.step(still);
      if (i % 30) continue;
      for (const c of world.closures) expect(sim.traffic.vehicles.some((v) => Math.hypot(v.x - c.x, v.y - c.y) < 4)).toBe(false);
      for (const p of sim.crowd.near) expect(world.canStand(p.x, p.y, 0.3)).toBe(true);
    }
  });

  it.runIf(id >= 2)("correr sin parar por el camino más corto termina en golpe de calor", () => {
    for (const seed of SEEDS) expect(play(id, { cool: false, run: "always" }, seed).status).toBe("lost");
  });
});
