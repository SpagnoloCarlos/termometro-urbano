import { SITE_URL } from "./site";
import type { Barrio } from "./thermal";

/** Dirección pública y estable: puede estar enlazada desde otros sitios. */
export const CSV_PATH = "/datos/barrios.csv";

// Los nombres y las ubicaciones vienen de OpenStreetMap, que pide mantener su licencia en las bases derivadas
export const DATA_LICENSE = { name: "ODbL 1.0", url: "https://opendatacommons.org/licenses/odbl/1-0/" };

const COLUMNS: [name: string, value: (b: Barrio) => string | number | null | undefined][] = [
  ["nombre", (b) => b.name],
  ["tipo", (b) => b.kind],
  ["localidad", (b) => b.town],
  ["puesto_calor", (b) => b.rank],
  ["temperatura_c", (b) => b.t],
  ["diferencia_ciudad_c", (b) => b.a],
  ["vegetacion_ndvi", (b) => b.n],
  ["tendencia_c_por_decada", (b) => b.tr],
  ["prioridad_arbolado", (b) => b.p],
  ["hexagonos", (b) => b.hx],
  ["latitud", (b) => b.lat],
  ["longitud", (b) => b.lon],
  ["url", (b) => `${SITE_URL}/barrio/${b.slug}`],
];

function cell(value: string | number | null | undefined) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value).replace(".", ",");
  return /[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** CSV con punto y coma, coma decimal y BOM, para que Excel en español lo abra bien con doble clic. */
export function barriosCsv(barrios: Barrio[]) {
  const rows = [COLUMNS.map(([name]) => name), ...barrios.map((b) => COLUMNS.map(([, value]) => cell(value(b))))];
  return "\uFEFF" + rows.map((r) => r.join(";") + "\r\n").join("");
}
