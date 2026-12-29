// Peatones: van y vienen por las veredas, solos o en grupos que ocupan todo el ancho, y no se corren.
import { joinStreets, makeLane, pointAt, type Lane, type Traffic } from "./traffic";
import type { World } from "./world";

export type Person = {
  x: number;
  y: number;
  angle: number;
  speed: number; // velocidad actual, 0 si está esperando
  stride: number; // metros caminados, para mover las piernas
  look: number; // número al azar entre 0 y 1: ropa, piel y altura
  readonly pace: number;
  readonly distracted: boolean; // mira el celular y camina en zigzag
  walk: number;
  at: number;
  dir: 1 | -1;
  readonly side: 1 | -1;
  lane: number; // metros desde el cordón
  waited: number;
  blocked: number; // segundos con quien juega adelante
  turned: number;
  upset: number; // segundos que se queda parado, de frente a quien lo chocó
};

/** Distancia mínima entre quien juega y un peatón, de centro a centro. */
export const BODY = 0.95;
const GIVE_UP = 1.1; // segundos: después se da vuelta, para no dejar a nadie encerrado entre dos
const NEAR = 130; // los que están más lejos quedan quietos: no se ven

export class Crowd {
  readonly people: Person[] = [];
  /** Los que están cerca de quien juega: son los únicos que se mueven y se dibujan. */
  near: Person[] = [];
  private readonly walks: (Lane & { half: number })[] = [];
  private tick = 0;

  constructor(private readonly world: World, spacing: number, random: () => number) {
    const streets = world.data.streets.filter((s) => s.k !== "service" && !s.k.endsWith("_link"));
    for (const s of joinStreets(streets)) {
      const lane = makeLane(s.p, 0);
      if (lane.length < 60) continue;
      const walk = this.walks.push({ ...lane, half: s.w / 2 }) - 1;
      for (const side of [1, -1] as const) {
        for (let d = spacing * random(); d < lane.length; d += spacing * (0.5 + random())) {
          const roll = random();
          const lanes = roll < 0.5 ? [0.8 + random() * 2] : roll < 0.82 ? [0.9, 2.4] : [0.5, 1.6, 2.7];
          const dir = random() < 0.5 ? 1 : -1;
          const pace = 1.7 + random() * 1.3;
          for (const from of lanes) {
            const person: Person = {
              x: 0, y: 0, angle: 0, speed: pace, stride: random() * 3, look: random(), pace, walk, at: d + random() * 0.5, dir, side, lane: from,
              distracted: lanes.length === 1 && random() < 0.35, waited: 0, blocked: 0, turned: 9, upset: 0,
            };
            const spot = this.spot(person, person.at);
            if (!this.free(spot.x, spot.y) || world.road[world.index(spot.x, spot.y)]) continue;
            if (Math.hypot(spot.x - world.start[0], spot.y - world.start[1]) < 10) continue;
            Object.assign(person, spot);
            this.people.push(person);
          }
        }
      }
    }
  }

  private free(x: number, y: number) {
    return this.world.canStand(x, y, 0.35);
  }

  private spot(p: Person, at: number) {
    const walk = this.walks[p.walk];
    const c = pointAt(walk, Math.max(0, Math.min(walk.length, at)));
    const sway = p.distracted ? Math.sin(at * 0.45 + p.look * 9) * 0.8 : 0;
    const out = (walk.half + Math.max(0.5, Math.min(2.9, p.lane + sway))) * p.side;
    return { x: c.x - Math.sin(c.angle) * out, y: c.y + Math.cos(c.angle) * out, angle: p.dir > 0 ? c.angle : c.angle + Math.PI };
  }

  step(dt: number, px: number, py: number, traffic: Traffic) {
    if (this.tick++ % 20 === 0) this.near = this.people.filter((p) => Math.abs(p.x - px) < NEAR && Math.abs(p.y - py) < NEAR);
    const { road } = this.world;
    for (const p of this.near) {
      p.turned += dt;
      if (p.upset > 0) {
        p.upset -= dt;
        p.speed = 0;
        p.angle = Math.atan2(py - p.y, px - p.x);
        continue;
      }
      const crossing = road[this.world.index(p.x, p.y)] === 1;
      const step = p.pace * (crossing ? 1.35 : 1) * dt;
      const at = p.at + step * p.dir;
      const next = this.spot(p, at);
      const cos = Math.cos(next.angle), sin = Math.sin(next.angle);
      p.speed = 0;
      // Se detiene si tiene a quien juega adelante
      const ax = px - p.x, ay = py - p.y;
      if (Math.hypot(ax, ay) < BODY + 0.25 && ax * cos + ay * sin > 0.2) {
        p.blocked += dt;
        if (p.blocked > GIVE_UP) {
          p.dir = p.dir > 0 ? -1 : 1;
          p.turned = p.blocked = 0;
        }
        continue;
      }
      p.blocked = Math.max(0, p.blocked - dt / 2);
      if (at < 0 || at > this.walks[p.walk].length || !this.free(next.x, next.y)) {
        if (p.turned > 0.5) {
          p.dir = p.dir > 0 ? -1 : 1;
          p.turned = 0;
        }
        continue;
      }
      if (!crossing && road[this.world.index(p.x + cos * 1.2, p.y + sin * 1.2)] && p.waited < 5 && traffic.busy(p.x + cos * 4, p.y + sin * 4, 20)) {
        p.waited += dt;
        continue;
      }
      if (crossing) p.waited = 0;
      p.at = at;
      p.speed = step / dt;
      p.stride += step;
      p.x = next.x;
      p.y = next.y;
      p.angle = next.angle;
    }
  }
}
