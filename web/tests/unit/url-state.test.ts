import { afterEach, describe, expect, it, vi } from "vitest";
import type { ThermalData } from "@/lib/thermal";
import { patchMapUrl, readMapState } from "@/lib/url-state";

const data = {
  meta: { years: [2019, 2020] },
  barrios: [
    { id: 7, slug: "centro" },
    { id: 9, slug: "vial-i" },
  ],
} as unknown as ThermalData;

describe("readMapState", () => {
  it("lee barrio, verano y vista", () => {
    expect(readMapState("?barrio=centro&verano=2020&vista=plantar", data)).toEqual({ selected: 7, year: 1, mode: "plant" });
  });
  it("sin parámetros devuelve el estado inicial", () => {
    expect(readMapState("", data)).toEqual({ selected: null, year: null, mode: "hex" });
  });
  it("ignora valores que no existen", () => {
    expect(readMapState("?barrio=nada&verano=1990&vista=otra", data)).toEqual({ selected: null, year: null, mode: "hex" });
  });
  it("sigue las redirecciones de barrios unidos", () => {
    expect(readMapState("?barrio=vial-1", data).selected).toBe(9);
  });
});

describe("patchMapUrl", () => {
  const stub = (pathname: string, search: string) => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", { location: { pathname, search }, history: { replaceState } });
    return replaceState;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("cambia solo lo indicado", () => {
    const replaceState = stub("/", "?barrio=centro&verano=2020");
    patchMapUrl({ vista: "satellite" });
    expect(replaceState).toHaveBeenCalledWith(null, "", "/?barrio=centro&verano=2020&vista=satelite");
  });
  it("deja la URL limpia al quitar todo", () => {
    const replaceState = stub("/", "?barrio=centro");
    patchMapUrl({ barrio: null });
    expect(replaceState).toHaveBeenCalledWith(null, "", "/");
  });
  it("no toca la URL de otra página", () => {
    const replaceState = stub("/barrio/centro", "");
    patchMapUrl({ barrio: "vial-i" });
    expect(replaceState).not.toHaveBeenCalled();
  });
});
