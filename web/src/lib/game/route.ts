// Búsqueda de caminos sobre el escenario. La usan los tests para comprobar que cada nivel se puede ganar.
import type { Point } from "./levels";
import type { World } from "./world";

const CELL = 3;

/** Camino de menor costo entre dos puntos; `cost` es el costo por metro en cada lugar. */
export function findPath(world: World, from: Point, to: Point, cost: (x: number, y: number) => number = () => 1): Point[] | null {
  const w = Math.floor(world.width / CELL), h = Math.floor(world.height / CELL);
  const cell = ([x, y]: Point) => Math.min(h - 1, Math.floor(y / CELL)) * w + Math.min(w - 1, Math.floor(x / CELL));
  const center = (i: number): Point => [((i % w) + 0.5) * CELL, (Math.floor(i / w) + 0.5) * CELL];
  const best = new Float64Array(w * h).fill(Infinity);
  const prev = new Int32Array(w * h).fill(-1);
  const weight = new Float32Array(w * h).fill(-1);
  const weightAt = (i: number) => {
    if (weight[i] < 0) {
      const [x, y] = center(i);
      weight[i] = world.canStand(x, y, 1.45) ? cost(x, y) : Infinity;
    }
    return weight[i];
  };
  const heap: [number, number][] = [];
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= item[0]) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const start = cell(from), end = cell(to);
  best[start] = 0;
  push([0, start]);
  while (heap.length) {
    const [d, i] = pop();
    if (i === end) break;
    if (d > best[i]) continue;
    const x = i % w;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = i + dy * w + dx;
        if ((!dx && !dy) || x + dx < 0 || x + dx >= w || n < 0 || n >= w * h) continue;
        // En diagonal, solo si también están libres los costados
        if (dx && dy && (weightAt(i + dx) === Infinity || weightAt(i + dy * w) === Infinity)) continue;
        const next = d + (n === end && weightAt(n) === Infinity ? 1 : weightAt(n)) * CELL * (dx && dy ? Math.SQRT2 : 1);
        if (next < best[n]) {
          best[n] = next;
          prev[n] = i;
          push([next, n]);
        }
      }
    }
  }
  if (best[end] === Infinity) return null;
  const path: Point[] = [to];
  for (let i = prev[end]; i >= 0 && i !== start; i = prev[i]) path.push(center(i));
  return path.reverse();
}
