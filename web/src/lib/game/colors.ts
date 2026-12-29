// Colores del juego, a partir de las escalas del sitio.
import { PLANT_STOPS, thermalColor, type Meta } from "@/lib/thermal";
import type { World } from "./world";

export type RGB = [number, number, number];

/** La paleta térmica del sitio, estirada al rango del nivel para que se noten las diferencias entre calles. */
export function levelColor(t: number, [lo, hi]: [number, number], meta: Meta): RGB {
  const f = Math.min(1, Math.max(0, (t - lo) / (hi - lo)));
  const [min, max] = meta.lstRange;
  return thermalColor(min + (0.3 + 0.62 * f) * (max - min), meta);
}

export const levelGradient = (meta: Meta) =>
  `linear-gradient(to right, ${Array.from({ length: 9 }, (_, i) => `rgb(${levelColor(i, [0, 8], meta).join(" ")})`).join(", ")})`;

export const GREEN = PLANT_STOPS[2][1];
const BLOCK: RGB = [30, 19, 66];

/** Mapa del nivel visto desde arriba, a un píxel por metro. */
export function drawMap(world: World, meta: Meta): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = world.width;
  canvas.height = world.height;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(world.width, world.height);
  const palette = Array.from({ length: 256 }, (_, i) => levelColor(i, [0, 255], meta));
  const [lo, hi] = world.range;
  for (let i = 0; i < world.walkable.length; i++) {
    const x = i % world.width;
    const y = (i / world.width) | 0;
    let c = BLOCK;
    if (world.walkable[i] || world.closures.some((k) => Math.abs(k.x - x) < 10 && Math.abs(k.y - y) < 10 && !world.roof[i])) {
      c = world.green[i] >= 0 ? GREEN : palette[Math.round(Math.min(1, Math.max(0, (world.heatAt(x, y) - lo) / (hi - lo))) * 255)];
    }
    image.data.set([c[0], c[1], c[2], 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
