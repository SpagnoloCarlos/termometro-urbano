import { describe, expect, it } from "vitest";
import { barriosCsv } from "@/lib/open-data";
import type { Barrio } from "@/lib/thermal";
import barriosJson from "../../public/data/barrios.json";

const barrios = barriosJson as unknown as Barrio[];

describe("barriosCsv", () => {
  it("tiene una fila por barrio y la misma cantidad de columnas en todas", () => {
    const [header, ...rows] = barriosCsv(barrios).trim().split("\r\n");
    expect(rows).toHaveLength(barrios.length);
    expect(new Set(rows.map((r) => r.split(";").length))).toEqual(new Set([header.split(";").length]));
  });

  it("usa coma decimal, deja vacío lo que falta y escapa los textos", () => {
    const b = { slug: "x", name: 'Los "Pinos"; norte', kind: "barrio", town: null, t: 40.5, a: -1, n: null, tr: 0.25, p: 0, hx: 2, lat: -26.8, lon: -65.2 };
    const row = barriosCsv([b as unknown as Barrio]).split("\r\n")[1];
    expect(row).toMatch(/^"Los ""Pinos""; norte";barrio;;;40,5;-1;;0,25;0;2;-26,8;-65,2;https:.*\/barrio\/x$/);
  });
});
