// Autos y colectivos: circulan por todas las calles, doblan en las esquinas y no frenan por la persona que juega.
import type { Street, World } from "./world";

export type Vehicle = {
  bus: boolean;
  lane: number; // índice en lanes
  at: number; // metros recorridos en el carril
  speed: number;
  cruise: number;
  waited: number; // segundos detenido
  x: number;
  y: number;
  angle: number;
  turn: Turn | null; // doblando hacia otro carril
};

export type Lane = { p: number[]; cum: number[]; length: number };
type Exit = { lane: number; at: number };
type Turn = { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; length: number; done: number; exit: Exit };

const MAIN = ["primary", "secondary", "tertiary"];
const QUIET = 2.4; // en las calles de barrio pasan tantas veces menos vehículos
const NEAR = 170; // más lejos que esto avanzan sin mirar a los demás, y con pasos más largos

export const vehicleSize = (bus: boolean) => (bus ? { length: 10.5, width: 2.6 } : { length: 4.3, width: 1.9 });

/** Une los tramos de calle que siguen derecho para que los vehículos crucen todo el escenario. */
export function joinStreets(streets: Street[]): { p: number[]; w: number; o: 0 | 1 }[] {
  const pool = streets.map((s) => ({ p: [...s.p], w: s.w, o: s.o }));
  const heading = (p: number[], end: boolean) =>
    end ? Math.atan2(p[p.length - 1] - p[p.length - 3], p[p.length - 2] - p[p.length - 4]) : Math.atan2(p[3] - p[1], p[2] - p[0]);
  const reversed = (p: number[]) => {
    const r: number[] = [];
    for (let i = p.length - 2; i >= 0; i -= 2) r.push(p[i], p[i + 1]);
    return r;
  };
  const out: typeof pool = [];
  while (pool.length) {
    const chain = pool.pop()!;
    for (let grown = true; grown; ) {
      grown = false;
      for (const atEnd of [true, false]) {
        const p = chain.p;
        const [x, y] = atEnd ? p.slice(-2) : p;
        let best: { i: number; p: number[]; turn: number } | null = null;
        pool.forEach((other, i) => {
          if (other.o !== chain.o) return;
          for (const q of chain.o ? [other.p] : [other.p, reversed(other.p)]) {
            const [qx, qy] = atEnd ? q : q.slice(-2);
            if (Math.hypot(qx - x, qy - y) > 0.6) continue;
            const diff = atEnd ? heading(q, false) - heading(p, true) : heading(p, false) - heading(q, true);
            const turn = Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff)));
            if (turn < 0.6 && (!best || turn < best.turn)) best = { i, p: q, turn };
          }
        });
        if (best) {
          const b = best as { i: number; p: number[] };
          chain.p = atEnd ? [...p, ...b.p.slice(2)] : [...b.p, ...p.slice(2)];
          pool.splice(b.i, 1);
          grown = true;
        }
      }
    }
    out.push(chain);
  }
  return out;
}

export function makeLane(p: number[], offset: number): Lane {
  // Desplazada hacia la derecha del sentido de marcha (y crece hacia el sur)
  const q: number[] = [];
  const cum = [0];
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1];
    const len = Math.hypot(dx, dy) || 1;
    q.push(p[i * 2] - (dy / len) * offset, p[i * 2 + 1] + (dx / len) * offset);
    if (i) cum.push(cum[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1]));
  }
  return { p: q, cum, length: cum[cum.length - 1] };
}

/** Punto y dirección a tantos metros del comienzo. */
export function pointAt({ p, cum }: Lane, at: number) {
  let i = 1;
  while (i < cum.length - 1 && cum[i] < at) i++;
  const f = (at - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  const dx = p[i * 2] - p[i * 2 - 2], dy = p[i * 2 + 1] - p[i * 2 - 1];
  return { x: p[i * 2 - 2] + dx * f, y: p[i * 2 - 1] + dy * f, angle: Math.atan2(dy, dx) };
}

/** Lugar del carril más cercano a un punto. */
function project({ p, cum }: Lane, x: number, y: number) {
  let best = { d: Infinity, at: 0 };
  for (let i = 0; i + 1 < cum.length; i++) {
    const dx = p[i * 2 + 2] - p[i * 2], dy = p[i * 2 + 3] - p[i * 2 + 1];
    const f = Math.max(0, Math.min(1, ((x - p[i * 2]) * dx + (y - p[i * 2 + 1]) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(x - p[i * 2] - dx * f, y - p[i * 2 + 1] - dy * f);
    if (d < best.d) best = { d, at: cum[i] + (cum[i + 1] - cum[i]) * f };
  }
  return best;
}

const angleBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export class Traffic {
  readonly vehicles: Vehicle[] = [];
  private near: Vehicle[] = [];
  private nearSet = new Set<Vehicle>();
  private tick = 0;
  private readonly lanes: Lane[] = [];
  private readonly exits: Exit[][];

  constructor(world: World, spacing: number, private readonly random: () => number) {
    const weights: number[] = [];
    const main = world.data.streets.filter((s) => MAIN.includes(s.k));
    const quiet = world.data.streets.filter((s) => ["residential", "unclassified", "living_street"].includes(s.k));
    for (const [streets, weight, shortest] of [[main, 1, 150], [quiet, 1 / QUIET, 110]] as const) {
      for (const s of joinStreets(streets)) {
        const back: number[] = [];
        for (let i = s.p.length - 2; i >= 0; i -= 2) back.push(s.p[i], s.p[i + 1]);
        const pair = s.o ? [makeLane(s.p, s.w / 4), makeLane(s.p, -s.w / 4)] : [makeLane(s.p, s.w / 4), makeLane(back, s.w / 4)];
        for (const l of pair) {
          if (l.length < shortest || world.closures.some((c) => project(l, c.x, c.y).d < 7)) continue;
          this.lanes.push(l);
          weights.push(weight);
        }
      }
    }
    this.exits = this.lanes.map((l, i) => this.exitsOf(l, i));
    this.lanes.forEach((l, lane) => {
      const gap = spacing / weights[lane];
      for (let d = gap * random(); d < l.length - 5; d += gap * (0.6 + random() * 0.8)) {
        const { x, y, angle } = pointAt(l, d);
        if (Math.hypot(x - world.start[0], y - world.start[1]) < 30) continue;
        const bus = weights[lane] === 1 && random() < 0.25;
        const cruise = bus ? 8 : 9 + random() * 3;
        this.vehicles.push({ bus, lane, at: d, speed: cruise, cruise, waited: 0, x, y, angle, turn: null });
      }
    });
  }

  /** Carriles a los que se puede pasar al llegar al final de uno. */
  private exitsOf(lane: Lane, index: number): Exit[] {
    const end = pointAt(lane, lane.length);
    const all: (Exit & { back: boolean })[] = [];
    this.lanes.forEach((other, i) => {
      if (i === index) return;
      const { d, at } = project(other, end.x, end.y);
      const enter = at + 7;
      if (d < 12 && other.length - enter > 40) all.push({ lane: i, at: enter, back: angleBetween(pointAt(other, enter).angle, end.angle) > 2.4 });
    });
    const turns = all.filter((e) => !e.back);
    return turns.length ? turns : all; // solo pega la vuelta si no hay otra salida
  }

  private advance(v: Vehicle, distance: number, px: number, py: number) {
    if (v.turn) {
      const t = v.turn;
      t.done += distance;
      const f = Math.min(1, t.done / t.length), g = 1 - f;
      v.x = g * g * t.x0 + 2 * g * f * t.cx + f * f * t.x1;
      v.y = g * g * t.y0 + 2 * g * f * t.cy + f * f * t.y1;
      v.angle = Math.atan2(g * (t.cy - t.y0) + f * (t.y1 - t.cy), g * (t.cx - t.x0) + f * (t.x1 - t.cx));
      if (f < 1) return;
      v.lane = t.exit.lane;
      v.at = t.exit.at;
      v.turn = null;
      return;
    }
    v.at += distance;
    const lane = this.lanes[v.lane];
    if (v.at >= lane.length) {
      const exits = this.exits[v.lane];
      if (exits.length) {
        const exit = exits[Math.floor(this.random() * exits.length)];
        const to = pointAt(this.lanes[exit.lane], exit.at);
        const reach = Math.hypot(to.x - v.x, to.y - v.y);
        v.turn = { x0: v.x, y0: v.y, cx: v.x + Math.cos(v.angle) * reach * 0.6, cy: v.y + Math.sin(v.angle) * reach * 0.6, x1: to.x, y1: to.y, length: Math.max(1, reach * 1.15), done: 0, exit };
        return;
      }
      // Salió del escenario: vuelve a entrar por otra calle, lejos de quien juega
      for (let k = 0; k < 12; k++) {
        v.lane = Math.floor(this.random() * this.lanes.length);
        const start = this.lanes[v.lane].p;
        if (Math.hypot(start[0] - px, start[1] - py) > 200) break;
      }
      v.at = 0;
    }
    Object.assign(v, pointAt(this.lanes[v.lane], v.at));
  }

  /** `px`, `py`: posición de quien juega. Los vehículos lejanos se calculan con menos detalle. */
  step(dt: number, px: number, py: number) {
    const isNear = (v: Vehicle) => Math.abs(v.x - px) < NEAR && Math.abs(v.y - py) < NEAR;
    if (this.tick % 15 === 0) {
      this.near = this.vehicles.filter(isNear);
      this.nearSet = new Set(this.near);
    }
    this.tick++;
    this.vehicles.forEach((v, i) => {
      if ((this.tick + i) % 4 === 0 && !this.nearSet.has(v)) this.advance(v, v.cruise * dt * 4, px, py);
    });
    const list = this.near;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
      const gap = vehicleSize(v.bus).length / 2;
      let blocked = false;
      for (let j = 0; j < list.length; j++) {
        const o = list[j];
        const dx = o.x - v.x, dy = o.y - v.y;
        if (i === j || Math.abs(dx) > 17 || Math.abs(dy) > 17) continue;
        const ahead = dx * cos + dy * sin;
        const reach = gap + vehicleSize(o.bus).length / 2;
        if (ahead <= 0 || ahead > reach + 5 || Math.abs(dy * cos - dx * sin) > 2.2 + (o.lane === v.lane ? 0 : 1.3)) continue;
        if (Math.cos(o.angle - v.angle) < -0.7) continue; // viene de frente, por el otro carril
        // En los cruces pasa primero el de menor número, y nadie espera para siempre
        if (o.lane === v.lane ? v.waited < 6 : j < i && v.waited < 2.5) blocked = true;
      }
      v.speed += ((blocked ? 0 : v.turn ? v.cruise * 0.6 : v.cruise) - v.speed) * Math.min(1, dt * (blocked ? 6 : 1.8));
      v.waited = v.speed < 1 ? v.waited + dt : Math.max(0, v.waited - dt * 0.7);
      this.advance(v, v.speed * dt, px, py);
    }
  }

  /** Si hay un vehículo cerca de un punto: los peatones lo miran antes de cruzar. */
  busy(x: number, y: number, reach: number) {
    return this.near.some((v) => {
      const dx = x - v.x, dy = y - v.y;
      const ahead = dx * Math.cos(v.angle) + dy * Math.sin(v.angle);
      return ahead > -5 && ahead < reach && Math.abs(dy * Math.cos(v.angle) - dx * Math.sin(v.angle)) < 5;
    });
  }

  /** Vehículos que vienen derecho hacia un punto y llegan en menos de `seconds`. */
  approaching(x: number, y: number, seconds: number) {
    return this.near.filter((v) => {
      if (v.speed < 2) return false;
      const dx = x - v.x, dy = y - v.y;
      const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
      const { length, width } = vehicleSize(v.bus);
      const gap = dx * cos + dy * sin - length / 2;
      return gap > 0 && gap < v.speed * seconds && Math.abs(dy * cos - dx * sin) < width / 2 + 1.2;
    });
  }

  /** Vehículo que toca a la persona, si hay alguno. */
  hitting(x: number, y: number, r = 0.5) {
    return this.vehicles.find((v) => {
      const dx = x - v.x, dy = y - v.y;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) return false;
      const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
      const { length, width } = vehicleSize(v.bus);
      return Math.abs(dx * cos + dy * sin) < length / 2 + r && Math.abs(dy * cos - dx * sin) < width / 2 + r;
    });
  }
}
