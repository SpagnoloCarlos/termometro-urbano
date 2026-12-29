// Escenario de un nivel: lee juego_<n>.json y arma las grillas de 1 metro con las que trabaja la simulación.
import type { Level, Point } from "./levels";
import type { Sun } from "./sun";

export type Street = { n: string | null; k: string; w: number; o: 0 | 1; p: number[] };
export type LevelData = {
  origin: [lat: number, lon: number];
  perDegree: [lat: number, lon: number];
  size: [width: number, height: number];
  heat: { cell: number; nx: number; ny: number; t: number[] };
  streets: Street[];
  greens: { n: string | null; p: number[] }[];
  lots: number[][]; // altura y después x, y de cada vértice
  trees: [x: number, y: number, radius: number][];
};

export type Closure = { x: number; y: number; angle: number; width: number };

/** Altura del follaje: define cuánto se corre la sombra del árbol según el sol. */
export const CANOPY_HEIGHT = 4.5;
const TREE_CELL = 8;
const SHADE_REACH = 70; // metros
const MIN_STREETS = 100_000; // m² transitables: menos que esto es un patio, no la red de calles

/** Recorre las celdas de 1 m cuyo centro cae dentro del polígono. */
export function fillPolygon(p: ArrayLike<number>, from: number, w: number, h: number, visit: (index: number) => void) {
  const n = (p.length - from) / 2;
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = p[from + i * 2 + 1];
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const xs: number[] = [];
  for (let row = Math.max(0, Math.floor(top)); row <= Math.min(h - 1, Math.ceil(bottom)); row++) {
    const y = row + 0.5;
    xs.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const x1 = p[from + i * 2], y1 = p[from + i * 2 + 1], x2 = p[from + j * 2], y2 = p[from + j * 2 + 1];
      if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(w - 1, Math.floor(xs[k + 1] - 0.5)); x++) visit(row * w + x);
    }
  }
}

export class World {
  readonly width: number;
  readonly height: number;
  readonly walkable: Uint8Array;
  readonly roof: Uint8Array; // altura del edificio en metros
  readonly road: Uint8Array; // calzada, para que los peatones miren antes de cruzar
  readonly green: Int16Array; // índice en data.greens, o -1
  readonly closures: Closure[];
  readonly start: Point;
  readonly goal: Point;
  readonly water: Point[];
  /** Rango de temperatura de las calles del nivel, para la escala de color. */
  readonly range: [number, number];
  private readonly treeCells = new Map<number, number[]>();

  constructor(readonly data: LevelData, readonly level: Level) {
    const w = (this.width = Math.floor(data.size[0]));
    const h = (this.height = Math.floor(data.size[1]));
    this.roof = new Uint8Array(w * h);
    this.green = new Int16Array(w * h).fill(-1);
    for (const lot of data.lots) fillPolygon(lot, 1, w, h, (i) => (this.roof[i] = Math.max(1, Math.min(255, Math.round(lot[0])))));
    data.greens.forEach((g, id) => fillPolygon(g.p, 0, w, h, (i) => this.roof[i] === 0 && (this.green[i] = id)));

    this.road = new Uint8Array(w * h);
    for (const { p, w: width } of data.streets) {
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1];
        const k = width / 2 / (Math.hypot(dx, dy) || 1);
        const nx = -dy * k, ny = dx * k;
        const strip = [p[i] + nx, p[i + 1] + ny, p[i + 2] + nx, p[i + 3] + ny, p[i + 2] - nx, p[i + 3] - ny, p[i] - nx, p[i + 1] - ny];
        fillPolygon(strip, 0, w, h, (c) => (this.road[c] = 1));
      }
    }

    const open = new Uint8Array(w * h);
    for (let i = 0; i < open.length; i++) {
      const x = i % w;
      const y = (i / w) | 0;
      open[i] = this.roof[i] === 0 && x > 2 && y > 2 && x < w - 3 && y < h - 3 ? 1 : 0;
    }
    this.closures = level.closures.map((c) => this.closeStreet(c, open));
    // Lo que no se alcanza desde la salida (patios, centros de manzana) no es transitable
    let start = nearestOpen(open, w, h, level.start);
    let reached = flood(open, w, h, start);
    // Si el punto cayó en un patio sin salida, se tapa y se prueba con el siguiente
    while (count(reached) < MIN_STREETS) {
      for (let i = 0; i < open.length; i++) if (reached[i]) open[i] = 0;
      start = nearestOpen(open, w, h, level.start);
      reached = flood(open, w, h, start);
    }
    this.walkable = reached;
    this.start = start;
    const snap = (p: Point) => nearestOpen(this.walkable, w, h, p);
    this.goal = snap(level.goal);
    this.water = level.water.map(snap);

    data.trees.forEach(([x, y], i) => {
      const key = this.treeKey(x, y);
      const list = this.treeCells.get(key);
      if (list) list.push(i);
      else this.treeCells.set(key, [i]);
    });

    const temps: number[] = [];
    for (let i = 0; i < this.walkable.length; i += 97) if (this.walkable[i]) temps.push(this.heatAt(i % w, (i / w) | 0));
    temps.sort((a, b) => a - b);
    this.range = [temps[Math.floor(temps.length * 0.03)], temps[Math.floor(temps.length * 0.97)]];
  }

  private treeKey(x: number, y: number) {
    return Math.floor(y / TREE_CELL) * 4096 + Math.floor(x / TREE_CELL);
  }

  /** Corta la calle más cercana al punto, de pared a pared. */
  private closeStreet([cx, cy]: Point, open: Uint8Array): Closure {
    let best = { d: Infinity, x: cx, y: cy, angle: 0 };
    for (const s of this.data.streets) {
      for (let i = 0; i + 3 < s.p.length; i += 2) {
        const [x1, y1, x2, y2] = s.p.slice(i, i + 4);
        const dx = x2 - x1, dy = y2 - y1;
        const f = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / (dx * dx + dy * dy || 1)));
        const x = x1 + dx * f, y = y1 + dy * f;
        const d = Math.hypot(cx - x, cy - y);
        if (d < best.d) best = { d, x, y, angle: Math.atan2(dy, dx) };
      }
    }
    const nx = -Math.sin(best.angle), ny = Math.cos(best.angle);
    const reach = [1, -1].map((side) => {
      let r = 0;
      while (r < 20 && open[this.index(best.x + nx * r * side, best.y + ny * r * side)]) r += 0.5;
      return r;
    });
    for (let a = -1.5; a <= 1.5; a += 0.5) {
      for (let r = -reach[1] - 1; r <= reach[0] + 1; r += 0.5) {
        open[this.index(best.x + nx * r + Math.cos(best.angle) * a, best.y + ny * r + Math.sin(best.angle) * a)] = 0;
      }
    }
    const mid = (reach[0] - reach[1]) / 2;
    return { x: best.x + nx * mid, y: best.y + ny * mid, angle: best.angle, width: reach[0] + reach[1] };
  }

  index(x: number, y: number) {
    const cx = Math.max(0, Math.min(this.width - 1, Math.floor(x)));
    const cy = Math.max(0, Math.min(this.height - 1, Math.floor(y)));
    return cy * this.width + cx;
  }

  canStand(x: number, y: number, r = 0.45) {
    const { walkable } = this;
    return !!(
      walkable[this.index(x - r, y - r)] && walkable[this.index(x + r, y - r)] &&
      walkable[this.index(x - r, y + r)] && walkable[this.index(x + r, y + r)]
    );
  }

  greenAt(x: number, y: number) {
    return this.green[this.index(x, y)];
  }

  /** Temperatura del suelo, interpolada entre las celdas de 30 m. */
  heatAt(x: number, y: number) {
    const { cell, nx, ny, t } = this.data.heat;
    const gx = Math.max(0, Math.min(nx - 1.001, x / cell));
    const gy = Math.max(0, Math.min(ny - 1.001, y / cell));
    const i = Math.floor(gx), j = Math.floor(gy);
    const fx = gx - i, fy = gy - j;
    const at = (a: number, b: number) => t[b * nx + a];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  }

  /** Si un punto a la altura de una persona está a la sombra de un edificio o de un árbol. */
  shaded(x: number, y: number, sun: Sun) {
    if (sun.slope <= 0) return true;
    const reach = Math.min(SHADE_REACH, 50 / sun.slope);
    for (let d = 0.5; d < reach; d += 0.8) {
      if (this.roof[this.index(x + sun.east * d, y + sun.south * d)] > 1.2 + d * sun.slope) return true;
    }
    // La sombra del follaje cae del lado opuesto al sol: se busca el árbol corriendo el punto hacia el sol
    const shift = Math.min(TREE_CELL, (CANOPY_HEIGHT - 1.2) / sun.slope);
    const tx = x + sun.east * shift, ty = y + sun.south * shift;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const id of this.treeCells.get(this.treeKey(tx + i * TREE_CELL, ty + j * TREE_CELL)) ?? []) {
          const [ax, ay, r] = this.data.trees[id];
          if (Math.hypot(ax - tx, ay - ty) < r) return true;
        }
      }
    }
    return false;
  }
}

const count = (cells: Uint8Array) => cells.reduce((sum, c) => sum + c, 0);

function nearestOpen(open: Uint8Array, w: number, h: number, [x, y]: Point): Point {
  for (let r = 0; r < 120; r++) {
    for (let k = 0; k < Math.max(1, r * 7); k++) {
      const a = (k / Math.max(1, r * 7)) * Math.PI * 2;
      const cx = Math.floor(x + Math.cos(a) * r), cy = Math.floor(y + Math.sin(a) * r);
      if (cx < 2 || cy < 2 || cx > w - 3 || cy > h - 3) continue;
      const free = [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => open[(cy + j) * w + cx + i]));
      if (free) return [cx + 0.5, cy + 0.5];
    }
  }
  throw new Error(`No hay lugar transitable cerca de ${x}, ${y}`);
}

function flood(open: Uint8Array, w: number, h: number, [x, y]: Point) {
  const seen = new Uint8Array(w * h);
  const first = Math.floor(y) * w + Math.floor(x);
  const stack = [first];
  seen[first] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    for (const next of [i - 1, i + 1, i - w, i + w]) {
      if (next >= 0 && next < seen.length && open[next] && !seen[next]) {
        seen[next] = 1;
        stack.push(next);
      }
    }
  }
  return seen;
}
