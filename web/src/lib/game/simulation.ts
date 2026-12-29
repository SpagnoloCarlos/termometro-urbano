// Reglas del juego, sin gráficos: avanza a paso fijo para que el resultado no dependa de los cuadros por segundo.
import { BODY, Crowd, type Person } from "./crowd";
import { Encounters, HOLD, talks, TREAT_LIFE, type Said } from "./encounters";
import { sunAt, type Sun } from "./sun";
import { Traffic, type Vehicle } from "./traffic";
import type { World } from "./world";

export const STEP = 1 / 60;
export const WALK_SPEED = 6;
export const RUN_SPEED = 11;
export const REST_PER_SECOND = 12;
export const WATER_LIFE = 15;
export const HIT_LIFE = 12;
export const BUMP_LIFE = 4; // chocar a alguien corriendo
export const GOAL_RADIUS = 9;
const SHADE_FACTOR = 0.35;
const RUN_EFFORT = 2.2;
const IDLE_EFFORT = 0.7;
const STUMBLE_SECONDS = 1.1;
const BUMP_SECONDS = 0.45;
const DOG_SLOW = 0.45; // velocidad mientras torea el perro
const UPSET_SECONDS = 1.4;
const GLANCE = 1.1; // metros que se desvía hacia un costado al chocar a alguien
const SAFE_SECONDS = 2.5; // después de un choque no puede haber otro enseguida
const HONK_AHEAD = 2; // segundos antes de llegar a quien está en la calzada
const HONK_AGAIN = 3; // segundos hasta que el mismo vehículo insiste
const HONK_GAP = 0.5; // entre bocinas de distintos vehículos
const CLOCK_SPEED = 6; // segundos de reloj por segundo de juego
const CLOSURE_SIGHT = 80;

export type Input = { x: number; y: number; run: boolean }; // dirección en el mundo, de largo 0 a 1
export type Status = "playing" | "won" | "lost";
export type GameEvent = "hit" | "bump" | "water" | "rest" | "closure";

/** Vida que se pierde por segundo. El suelo a 44 °C vale 1. */
export function drainRate(base: number, heat: number, shaded: boolean, moving: boolean, running: boolean) {
  if (shaded && !moving) return 0;
  const effort = running ? RUN_EFFORT : moving ? 1 : IDLE_EFFORT;
  return base * Math.max(0.25, (heat - 34) / 10) * (shaded ? SHADE_FACTOR : 1) * effort;
}

/** Generador con semilla: la misma partida tiene siempre el mismo tránsito. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Simulation {
  x: number;
  y: number;
  heading: number; // radianes, 0 hacia el este y creciendo hacia el sur
  speed = 0;
  life = 100;
  time = 0;
  status: Status = "playing";
  shaded = false;
  readonly honks: Vehicle[] = []; // los que tocaron bocina: la pantalla los saca de acá para hacerlos sonar
  private readonly honkedAt = new Map<Vehicle, number>();
  private lastHonk = -9;
  readonly encounters: Encounters;
  readonly said: Said[] = []; // lo que dijeron vecinos, vendedores y perros, para mostrarlo
  held = 0; // segundos que falta quedarse escuchando a alguien
  slowed = 0;
  wasted = 0; // segundos perdidos en toda la partida
  private glance = [0, 0]; // metros por segundo, mientras dura el tropezón
  readonly bumped: Person[] = []; // a quiénes chocó: la pantalla los saca de acá para mostrar qué contestan
  resting = false;
  running = false;
  heat: number;
  sun: Sun;
  stumble = 0;
  distance = 0;
  shadeTime = 0;
  readonly traffic: Traffic;
  readonly crowd: Crowd;
  readonly waterLeft: boolean[];
  readonly closuresSeen: boolean[];
  events: GameEvent[] = []; // quien dibuja los lee y vacía la lista
  private safe = 0;
  private calm = 0; // tiempo hasta que otro empujón cuente
  private lastGreen = -1;
  private readonly goalGreen: number; // si la llegada es una plaza, alcanza con entrar

  constructor(readonly world: World, seed = 1) {
    [this.x, this.y] = world.start;
    this.heading = this.openHeading();
    this.goalGreen = world.greenAt(...world.goal);
    this.traffic = new Traffic(world, world.level.traffic, seeded(seed + world.level.id * 101));
    this.crowd = new Crowd(world, world.level.crowd, seeded(seed + world.level.id * 211));
    this.encounters = new Encounters(world, world.level.encounters, seeded(seed + world.level.id * 307));
    this.waterLeft = world.water.map(() => true);
    this.closuresSeen = world.closures.map(() => false);
    this.sun = sunAt(world.level.hour);
    this.heat = world.heatAt(this.x, this.y);
  }

  /** Hacia dónde mirar al salir: a lo largo de la calle que mejor apunta a la meta. */
  private openHeading() {
    const toGoal = Math.atan2(this.world.goal[1] - this.y, this.world.goal[0] - this.x);
    let best = { score: -Infinity, angle: toGoal };
    for (let k = 0; k < 72; k++) {
      const angle = (k / 72) * Math.PI * 2;
      let d = 0;
      while (d < 70 && this.world.canStand(this.x + Math.cos(angle) * d, this.y + Math.sin(angle) * d)) d += 1;
      const score = d * (1.3 + Math.cos(angle - toGoal));
      if (score > best.score) best = { score, angle };
    }
    return best.angle;
  }

  get hour() {
    return this.world.level.hour + (this.time * CLOCK_SPEED) / 3600;
  }

  get goalDistance() {
    return Math.hypot(this.world.goal[0] - this.x, this.world.goal[1] - this.y);
  }

  step(input: Input) {
    if (this.status !== "playing") return;
    const { world } = this;
    const dt = STEP;
    this.time += dt;
    this.stumble = Math.max(0, this.stumble - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.calm = Math.max(0, this.calm - dt);
    this.traffic.step(dt, this.x, this.y);
    this.crowd.step(dt, this.x, this.y, this.traffic);

    this.held = Math.max(0, this.held - dt);
    this.slowed = Math.max(0, this.slowed - dt);
    for (const s of this.encounters.step(dt, this, this.held + this.slowed + this.stumble > 0)) this.live(s);

    const push = Math.min(1, Math.hypot(input.x, input.y));
    const moving = push > 0.12 && this.stumble === 0 && this.held === 0;
    this.running = moving && input.run;
    const wanted = moving ? (this.running ? RUN_SPEED : WALK_SPEED * Math.max(0.5, push)) * (this.slowed > 0 ? DOG_SLOW : 1) : 0;
    this.speed += (wanted - this.speed) * Math.min(1, dt * 12);
    if (moving) this.heading = Math.atan2(input.y, input.x);
    const from = [this.x, this.y];
    this.move(Math.cos(this.heading) * this.speed * dt, Math.sin(this.heading) * this.speed * dt);
    this.distance += Math.hypot(this.x - from[0], this.y - from[1]);

    if (this.stumble > 0) this.move(this.glance[0] * dt, this.glance[1] * dt);
    else this.glance = [0, 0];
    this.meetPeople();

    if (Math.round(this.time / dt) % 30 === 0) this.sun = sunAt(this.hour);
    this.shaded = world.shaded(this.x, this.y, this.sun);
    this.heat = world.heatAt(this.x, this.y);
    const green = world.greenAt(this.x, this.y);
    this.resting = green >= 0 && !this.running;
    if (green >= 0 && green !== this.lastGreen) this.events.push("rest");
    this.lastGreen = green;
    if (this.shaded || green >= 0) this.shadeTime += dt;

    if (this.resting) this.life = Math.min(100, this.life + REST_PER_SECOND * dt);
    else this.life -= drainRate(world.level.drain, this.heat, this.shaded || green >= 0, moving, this.running) * dt;

    world.water.forEach(([x, y], i) => {
      if (this.waterLeft[i] && Math.hypot(x - this.x, y - this.y) < 1.9) {
        this.waterLeft[i] = false;
        this.life = Math.min(100, this.life + WATER_LIFE);
        this.events.push("water");
      }
    });
    world.closures.forEach((c, i) => {
      if (!this.closuresSeen[i] && Math.hypot(c.x - this.x, c.y - this.y) < CLOSURE_SIGHT) {
        this.closuresSeen[i] = true;
        this.events.push("closure");
      }
    });
    this.honk();
    const vehicle = this.safe === 0 ? this.traffic.hitting(this.x, this.y) : undefined;
    if (vehicle) {
      this.life -= HIT_LIFE;
      this.stumble = STUMBLE_SECONDS;
      this.glance = [0, 0];
      this.safe = SAFE_SECONDS;
      this.speed = 0;
      // Sale hacia el costado del vehículo en el que ya estaba
      const cos = Math.cos(vehicle.angle), sin = Math.sin(vehicle.angle);
      const side = (this.y - vehicle.y) * cos - (this.x - vehicle.x) * sin >= 0 ? 1 : -1;
      for (let i = 0; i < 12; i++) this.move(-sin * side * 0.25, cos * side * 0.25);
      this.events.push("hit");
    }

    if (this.life <= 0) {
      this.life = 0;
      this.status = "lost";
    } else if (this.goalDistance < GOAL_RADIUS || (green >= 0 && green === this.goalGreen)) this.status = "won";
  }

  /** Alguna situación llamó o alcanzó a quien juega. */
  private live(s: Said) {
    this.said.push(s);
    if (s.what !== "meet") return;
    const { kind, x, y } = s.who;
    const seconds = HOLD[kind];
    this.wasted += seconds;
    if (kind === "perro") this.slowed = seconds;
    else if (talks(kind)) {
      this.held = seconds;
      this.speed = 0;
      this.heading = Math.atan2(y - this.y, x - this.x);
    } else {
      this.stumble = seconds;
      this.speed = 0;
      this.glance = [0, 0];
    }
    if (kind === "achilata" || kind === "bombucha") this.life = Math.min(100, this.life + TREAT_LIFE);
  }

  /** Los vehículos no frenan, pero avisan a quien está en la calzada delante de ellos. */
  private honk() {
    const { world, time } = this;
    if (time - this.lastHonk < HONK_GAP || !world.road[world.index(this.x, this.y)]) return;
    const v = this.traffic.approaching(this.x, this.y, HONK_AHEAD).find((o) => time - (this.honkedAt.get(o) ?? -9) > HONK_AGAIN);
    if (!v) return;
    this.lastHonk = time;
    this.honkedAt.set(v, time);
    this.honks.push(v);
  }

  /** Los peatones no se corren: caminando se los rodea, y corriendo se los lleva por delante. */
  private meetPeople() {
    for (const p of this.crowd.near) {
      const dx = this.x - p.x, dy = this.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= BODY || d === 0) continue;
      this.move((dx / d) * (BODY - d), (dy / d) * (BODY - d));
      const facing = -(dx * Math.cos(this.heading) + dy * Math.sin(this.heading)) / d;
      if (this.running && this.calm === 0 && facing > 0.45) {
        this.life -= BUMP_LIFE;
        this.stumble = Math.max(this.stumble, BUMP_SECONDS);
        this.speed = 0;
        this.calm = 1.2;
        // Rebota hacia el lado por el que ya venía, si hay lugar: así no queda tapando a quien chocó
        const nx = -Math.sin(this.heading), ny = Math.cos(this.heading);
        let side = dx * nx + dy * ny >= 0 ? 1 : -1;
        if (!this.world.canStand(this.x + nx * side * GLANCE, this.y + ny * side * GLANCE)) side = -side;
        this.glance = [(nx * side * GLANCE) / BUMP_SECONDS, (ny * side * GLANCE) / BUMP_SECONDS];
        p.upset = UPSET_SECONDS;
        this.bumped.push(p);
        this.events.push("bump");
      }
    }
  }

  private move(dx: number, dy: number) {
    if (this.world.canStand(this.x + dx, this.y)) this.x += dx;
    if (this.world.canStand(this.x, this.y + dy)) this.y += dy;
  }
}
