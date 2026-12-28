// Controles sobre los archivos que genera pipeline/build.py
import { existsSync } from "node:fs";
import { join } from "node:path";
import { isValidCell } from "h3-js";
import { describe, expect, it } from "vitest";
import type { Barrio, GreenData, Hex, Meta } from "@/lib/thermal";
import redirectsJson from "@/lib/barrio-redirects.json";
import barriosJson from "../../public/data/barrios.json";
import hexesJson from "../../public/data/hexes.json";
import metaJson from "../../public/data/meta.json";
import greenJson from "../../public/data/verdes.json";
import publishedSlugs from "./published-slugs.json";

const barrios = barriosJson as unknown as Barrio[];
const hexes = hexesJson as unknown as Hex[];
const meta = metaJson as unknown as Meta;
const green = greenJson as unknown as GreenData;
const redirects = redirectsJson as Record<string, string>;
const slugs = new Set(barrios.map((b) => b.slug));

describe("barrios.json", () => {
  it("no repite slugs ni ids", () => {
    expect(slugs.size).toBe(barrios.length);
    expect(new Set(barrios.map((b) => b.id)).size).toBe(barrios.length);
  });

  it("tiene slugs válidos para una URL", () => {
    expect(barrios.filter((b) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.slug))).toEqual([]);
  });

  it("tiene un valor por verano y temperaturas posibles", () => {
    for (const b of barrios) {
      expect(b.y, b.slug).toHaveLength(meta.years.length);
      expect(b.t, b.slug).toBeGreaterThan(15);
      expect(b.t, b.slug).toBeLessThan(65);
    }
  });

  it("da puesto solo a los barrios con 3 hexágonos o más y dentro de la mancha urbana", () => {
    for (const b of barrios) expect(b.rank !== undefined, b.slug).toBe(b.kind === "barrio" && b.hx >= 3 && b.p !== null);
    expect(barrios.filter((b) => b.kind === "barrio")).toHaveLength(meta.barrioCount);
  });

  it("numera los barrios de más caliente a más fresco, sin huecos", () => {
    const ranked = barrios.filter((b) => b.rank !== undefined).sort((a, b) => a.rank! - b.rank!);
    expect(ranked).toHaveLength(meta.rankedCount);
    ranked.forEach((b, i) => {
      expect(b.rank).toBe(i + 1);
      if (i > 0) expect(b.t).toBeLessThanOrEqual(ranked[i - 1].t);
    });
  });
});

describe("meta.json", () => {
  it("dice cuántas veces se midió cada verano", () => {
    for (const y of meta.years) expect(meta.clearViews[String(y)], String(y)).toBeGreaterThan(0);
  });
});

describe("URLs publicadas", () => {
  it("no se pierde ninguna: existe el barrio o hay una redirección", () => {
    const lost = publishedSlugs.filter((s) => !slugs.has(s) && !redirects[s]);
    expect(lost, "agregar la redirección en src/lib/barrio-redirects.json").toEqual([]);
  });

  it("la lista de slugs publicados está al día", () => {
    const published = new Set(publishedSlugs);
    const missing = [...slugs].filter((s) => !published.has(s));
    expect(missing, "agregar los barrios nuevos a tests/unit/published-slugs.json").toEqual([]);
  });

  it("las redirecciones llevan a un barrio que existe y no tapan a otro", () => {
    for (const [from, to] of Object.entries(redirects)) {
      expect(slugs.has(to), `${from} -> ${to}`).toBe(true);
      expect(slugs.has(from), from).toBe(false);
    }
  });
});

describe("hexes.json", () => {
  it("tiene celdas H3 válidas, únicas y con un valor por verano", () => {
    expect(new Set(hexes.map((h) => h.h)).size).toBe(hexes.length);
    expect(hexes.filter((h) => !isValidCell(h.h) || h.y.length !== meta.years.length)).toEqual([]);
  });

  it("apunta a barrios que existen", () => {
    const ids = new Set(barrios.map((b) => b.id));
    expect(hexes.filter((h) => h.b !== null && !ids.has(h.b))).toEqual([]);
  });
});

describe("verdes.json", () => {
  it("tiene los espacios cercanos de cada barrio, ordenados por distancia", () => {
    expect(new Set(Object.keys(green.near))).toEqual(slugs);
    for (const [slug, { closest }] of Object.entries(green.near)) {
      expect(closest.length, slug).toBeGreaterThan(0);
      expect(closest.filter(([i]) => !green.places[i]), slug).toEqual([]);
      const meters = closest.map(([, m]) => m);
      expect(meters, slug).toEqual([...meters].sort((a, b) => a - b));
    }
  });

  it("mide la temperatura solo en los de 1 hectárea o más", () => {
    for (const p of green.places) {
      if (p.t !== undefined) expect(p.ha).toBeGreaterThanOrEqual(1);
      expect(p.t === undefined).toBe(p.d === undefined);
      if (p.ha > 1) expect(p.t).toBeTypeOf("number");
    }
  });

  it("destaca solo lugares al menos 1 °C más frescos que su entorno", () => {
    for (const { cooler } of Object.values(green.near)) if (cooler) expect(green.places[cooler[0]].d).toBeLessThanOrEqual(-1);
  });

  it("incluye los parques más grandes de la ciudad", () => {
    const names = green.places.slice(0, 10).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["Parque 9 de Julio", "Parque Guillermina"]));
  });
});

describe("meta.json", () => {
  it("tiene la mediana y la imagen de cada verano", () => {
    const image = (name: string) => existsSync(join(process.cwd(), "public", "data", name));
    for (const y of meta.years) {
      expect(meta.cityMedian[String(y)], String(y)).toBeTypeOf("number");
      expect(image(`lst_${y}.webp`), String(y)).toBe(true);
    }
    expect(image("lst_actual.webp")).toBe(true);
    expect(meta.years).toEqual(expect.arrayContaining(meta.recent));
  });
});
