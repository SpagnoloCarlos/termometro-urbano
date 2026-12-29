// Situaciones que hacen perder tiempo: gente que saca charla, un perro, bombuchas y naranjas en la vereda.
// Se reparten al azar en cada intento, y todas se pueden esquivar.
import { joinStreets, makeLane, pointAt } from "./traffic";
import type { World } from "./world";

export const KINDS = ["dona", "hincha", "rifa", "achilata", "perro", "bombucha", "naranja"] as const;
export type Kind = (typeof KINDS)[number];

/** Segundos que retiene cada una. El perro no retiene: hace ir más lento. */
export const HOLD: Record<Kind, number> = { dona: 5, hincha: 4, rifa: 4, achilata: 3, perro: 3.5, bombucha: 1.4, naranja: 1.2 };
export const TREAT_LIFE = 6; // lo que refrescan la achilata y la bombucha
const TALKERS: Kind[] = ["dona", "hincha", "rifa"];
const SIGHT: Record<Kind, number> = { dona: 12, hincha: 13, rifa: 13, achilata: 15, perro: 14, bombucha: 11, naranja: 0 };
const PACE = 4.2; // más lento que caminando: solo alcanzan a quien pasa cerca
const DOG_PACE = 8.5; // más rápido que caminando, más lento que corriendo
const LEASH = 13;
const DOG_LEASH = 32;
const TOUCH = 1.35;
const CART_REACH = 3;
const WIND_UP = 0.55;
const FLIGHT = 0.6;
const SPLASH = 1.5;
const PEACE = 5; // segundos sin que aparezca otra después de una
const NEAR = 130;

export type Encounter = {
  readonly kind: Kind;
  readonly home: readonly [number, number];
  readonly look: number; // al azar entre 0 y 1: ropa y altura
  x: number;
  y: number;
  angle: number;
  speed: number;
  stride: number;
  state: "waiting" | "coming" | "done";
  clock: number; // segundos desde que vio a quien juega
  ball: { from: [number, number]; to: [number, number]; t: number } | null; // bombucha en el aire, t de 0 a 1
};
/** Lo que pasó en un paso: llamó a quien juega, lo alcanzó o le erró. */
export type Said = { who: Encounter; what: "call" | "meet" | "miss" };
type Runner = { x: number; y: number; heading: number; speed: number; running: boolean; resting: boolean };

export class Encounters {
  readonly all: Encounter[] = [];
  near: Encounter[] = [];
  private tick = 0;
  private peace = 0;

  constructor(private readonly world: World, spacing: number, random: () => number) {
    // Se reparten como un mazo, para que en una misma partida haya variedad
    let deck: Kind[] = [];
    const draw = () => {
      if (!deck.length) deck = [...KINDS];
      return deck.splice(Math.floor(random() * deck.length), 1)[0];
    };
    for (const s of joinStreets(world.data.streets.filter((o) => o.k !== "service" && !o.k.endsWith("_link")))) {
      const lane = makeLane(s.p, 0);
      for (const side of [1, -1]) {
        for (let d = spacing * random(); d < lane.length; d += spacing * (0.6 + random() * 0.8)) {
          const c = pointAt(lane, d);
          const out = (s.w / 2 + 1.7) * side;
          const x = c.x - Math.sin(c.angle) * out, y = c.y + Math.cos(c.angle) * out;
          if (!this.free(x, y, false)) continue;
          if (Math.hypot(x - world.start[0], y - world.start[1]) < 35 || Math.hypot(x - world.goal[0], y - world.goal[1]) < 25) continue;
          if (this.all.some((e) => Math.hypot(e.x - x, e.y - y) < 22)) continue;
          const angle = c.angle - (side * Math.PI) / 2; // de frente a la calle
          this.all.push({ kind: draw(), home: [x, y], look: random(), x, y, angle, speed: 0, stride: 0, state: "waiting", clock: 0, ball: null });
        }
      }
    }
  }

  private free(x: number, y: number, road: boolean) {
    return this.world.canStand(x, y, 0.4) && (road || !this.world.road[this.world.index(x, y)]);
  }

  private walk(e: Encounter, tx: number, ty: number, pace: number, dt: number) {
    const d = Math.hypot(tx - e.x, ty - e.y);
    if (d < 0.3) return;
    const [x, y] = [e.x, e.y];
    e.angle = Math.atan2(ty - y, tx - x);
    const step = Math.min(d, pace * dt);
    const road = e.kind === "perro"; // la gente no baja a la calle
    if (this.free(x + Math.cos(e.angle) * step, y, road)) e.x += Math.cos(e.angle) * step;
    if (this.free(e.x, y + Math.sin(e.angle) * step, road)) e.y += Math.sin(e.angle) * step;
    const moved = Math.hypot(e.x - x, e.y - y);
    e.speed = moved / dt;
    e.stride += moved;
  }

  /** Avanza un paso. `busy`: quien juega ya está detenido por algo. */
  step(dt: number, me: Runner, busy: boolean): Said[] {
    if (this.tick++ % 20 === 0) this.near = this.all.filter((e) => Math.abs(e.x - me.x) < NEAR && Math.abs(e.y - me.y) < NEAR);
    this.peace = busy ? PEACE : Math.max(0, this.peace - dt);
    const said: Said[] = [];
    const meet = (who: Encounter) => {
      who.state = "done";
      this.peace = PEACE;
      said.push({ who, what: "meet" });
    };
    const onRoad = this.world.road[this.world.index(me.x, me.y)] === 1;
    for (const e of this.near) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      e.speed = 0;
      if (e.kind === "naranja") {
        if (e.state === "waiting" && !busy && me.running && d < 1.1) meet(e);
        continue;
      }
      if (e.state === "waiting") {
        // Un solo asunto a la vez, y en las plazas nadie molesta
        if (this.peace > 0 || me.resting || d > SIGHT[e.kind] || this.near.some((o) => o.state === "coming")) {
          if (e.kind !== "achilata") this.walk(e, ...e.home, 1.6, dt);
          continue;
        }
        e.state = "coming";
        e.clock = 0;
        said.push({ who: e, what: "call" });
      }
      if (e.state === "done") {
        if (d < 6) e.angle = Math.atan2(me.y - e.y, me.x - e.x);
        else if (e.kind !== "achilata") this.walk(e, ...e.home, 1.6, dt);
        continue;
      }

      e.clock += dt;
      if (e.kind === "bombucha") {
        this.throwBall(e, me, dt, said, meet);
        continue;
      }
      if (e.kind === "achilata") {
        e.angle = Math.atan2(me.y - e.y, me.x - e.x);
        if (d < CART_REACH && !onRoad && !busy) meet(e);
        else if (d > SIGHT.achilata + 4) e.state = "waiting";
        continue;
      }
      const dog = e.kind === "perro";
      this.walk(e, me.x, me.y, dog ? DOG_PACE : PACE, dt);
      if (Math.hypot(e.x - me.x, e.y - me.y) < TOUCH && !busy && (dog || !onRoad)) meet(e);
      else if (me.resting || Math.hypot(e.x - e.home[0], e.y - e.home[1]) > (dog ? DOG_LEASH : LEASH) || e.clock > 7) {
        e.state = "done"; // se cansó de seguirlo
        said.push({ who: e, what: "miss" });
      }
    }
    return said;
  }

  /** Apunta a donde va a estar quien corre: cambiando de dirección se la esquiva. */
  private throwBall(e: Encounter, me: Runner, dt: number, said: Said[], meet: (e: Encounter) => void) {
    e.angle = Math.atan2(me.y - e.y, me.x - e.x);
    if (e.clock < WIND_UP) return;
    if (!e.ball) {
      const lead = me.speed * FLIGHT * 0.9;
      e.ball = { from: [e.x, e.y], to: [me.x + Math.cos(me.heading) * lead, me.y + Math.sin(me.heading) * lead], t: 0 };
    }
    e.ball.t += dt / FLIGHT;
    if (e.ball.t < 1) return;
    const hit = Math.hypot(e.ball.to[0] - me.x, e.ball.to[1] - me.y) < SPLASH;
    e.ball = null;
    if (hit) return meet(e);
    e.state = "done";
    said.push({ who: e, what: "miss" });
  }
}

export const talks = (kind: Kind) => TALKERS.includes(kind) || kind === "achilata";
