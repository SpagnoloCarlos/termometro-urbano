import { describe, expect, it } from "vitest";
import { comparePath, compareTemperature, fmtDistance, hexValue, nearbyGreen, normalize, plantColor, signed, thermalColor, versusCity, versusSurroundings, type Barrio, type GreenData, type Hex, type Meta } from "@/lib/thermal";

const meta = {
  years: [2014, 2015],
  recentMedian: 41,
  cityMedian: { "2014": 40, "2015": 36 },
  lstRange: [20, 60],
  palette: [
    [0, [0, 0, 0]],
    [0.5, [100, 100, 100]],
    [1, [200, 0, 0]],
  ],
} as unknown as Meta;
const hex = { h: "", t: 45, y: [44, null], p: null, b: null } as Hex;

describe("hexValue", () => {
  it("sin año devuelve el promedio reciente", () => expect(hexValue(hex, null, meta)).toBe(45));
  it("ajusta por el clima del verano elegido", () => expect(hexValue(hex, 0, meta)).toBe(45)); // 44 - 40 + 41
  it("sin dato en ese verano usa el promedio reciente", () => expect(hexValue(hex, 1, meta)).toBe(45));
  it("no confunde un verano fresco con un cambio de la ciudad", () => {
    expect(hexValue({ ...hex, y: [44, 40] }, 1, meta)).toBe(45); // 4 °C sobre la mediana en ambos veranos
    expect(hexValue({ ...hex, y: [44, 42] }, 1, meta)).toBe(47);
  });
});

describe("colores", () => {
  it("interpola entre los puntos de la paleta", () => {
    expect(thermalColor(30, meta)).toEqual([50, 50, 50]);
    expect(thermalColor(50, meta)).toEqual([150, 50, 50]);
  });
  it("no se sale de los extremos", () => {
    expect(thermalColor(-10, meta)).toEqual([0, 0, 0]);
    expect(thermalColor(90, meta)).toEqual([200, 0, 0]);
    expect(plantColor(150)).toEqual(plantColor(100));
  });
});

describe("comparar", () => {
  const a = { name: "A", t: 47.6 };
  it("nombra primero al más caliente, sin importar el orden", () => {
    expect(compareTemperature(a, { name: "B", t: 40.9 })).toBe("A es 6,7 °C más caliente que B");
    expect(compareTemperature({ name: "B", t: 40.9 }, a)).toBe("A es 6,7 °C más caliente que B");
  });
  it("no marca una diferencia que no es significativa", () =>
    expect(compareTemperature(a, { name: "B", t: 47.3 })).toBe("A y B tienen casi la misma temperatura"));
  it("arma la URL con los barrios que haya", () => {
    expect(comparePath()).toBe("/comparar");
    expect(comparePath("centro")).toBe("/comparar?a=centro");
    expect(comparePath(undefined, "sur")).toBe("/comparar?b=sur");
    expect(comparePath("centro", "sur")).toBe("/comparar?a=centro&b=sur");
  });
});

describe("espacios verdes", () => {
  const places = ["a", "b", "c", "d"].map((name) => ({ name, lat: 0, lon: 0, ha: 1 }));
  const names = (cooler: [number, number] | null) => {
    const near = { x: { closest: [[0, 10], [1, 20], [2, 30]], cooler } };
    return nearbyGreen("x", { places, near } as unknown as GreenData).map((g) => g.space.name);
  };
  it("agrega el más fresco solo si no está entre los cercanos", () => {
    expect(names([3, 90])).toEqual(["a", "b", "c", "d"]);
    expect(names([1, 20])).toEqual(["a", "b", "c"]);
    expect(names(null)).toEqual(["a", "b", "c"]);
  });
  it("sin datos del barrio no muestra nada", () => expect(nearbyGreen("otro", { places, near: {} })).toEqual([]));
  it("describe la distancia y la diferencia con el entorno", () => {
    expect([0, 640, 1390].map(fmtDistance)).toEqual(["a pasos", "640 m", "1,4 km"]);
    expect([-4.4, 1.1, -0.3].map(versusSurroundings)).toEqual([
      "4,4 °C más fresco que su entorno",
      "1,1 °C más caliente que su entorno",
      "Casi igual que su entorno",
    ]);
  });
});

describe("textos", () => {
  it("muestra el signo solo si no redondea a cero", () => {
    expect(signed(1.25)).toBe("+1,3");
    expect(signed(-2)).toBe("−2,0");
    expect(signed(-0.04)).toBe("0,0");
    expect(signed(0.04)).toBe("0,0");
  });
  it("compara con la ciudad", () => {
    expect(versusCity({ a: 6.1 } as Barrio)).toContain("6,1 °C más caliente");
    expect(versusCity({ a: -0.6 } as Barrio)).toContain("0,6 °C más fresco");
    expect(versusCity({ a: 0 } as Barrio)).toContain("igual");
  });
  it("busca sin tildes, mayúsculas ni el prefijo Barrio", () => {
    expect(normalize("Barrio Las Marías")).toBe("las marias");
    expect(normalize("  Tafí Viejo ")).toBe("tafi viejo");
  });
});
