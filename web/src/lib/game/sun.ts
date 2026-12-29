// Posición del sol en Tucumán para un día de mediados de enero.

const RAD = Math.PI / 180;
const LAT = -26.83 * RAD;
const LON = -65.2;
const DECLINATION = -21.2 * RAD; // 15 de enero
const EQUATION_OF_TIME = -9.2 / 60; // horas

export type Sun = {
  east: number; // hacia dónde está el sol, vector horizontal unitario
  south: number;
  altitude: number; // radianes sobre el horizonte
  slope: number; // tangente de la altura
};

/** Sol a una hora de reloj argentina (UTC-3), con decimales. */
export function sunAt(hour: number): Sun {
  const solar = hour + (LON + 45) / 15 + EQUATION_OF_TIME;
  const h = (solar - 12) * 15 * RAD;
  const up = Math.sin(LAT) * Math.sin(DECLINATION) + Math.cos(LAT) * Math.cos(DECLINATION) * Math.cos(h);
  const east = -Math.cos(DECLINATION) * Math.sin(h);
  const north = Math.cos(LAT) * Math.sin(DECLINATION) - Math.sin(LAT) * Math.cos(DECLINATION) * Math.cos(h);
  const flat = Math.hypot(east, north) || 1e-6;
  return { east: east / flat, south: -north / flat, altitude: Math.asin(up), slope: up / flat };
}

export function clockLabel(hour: number) {
  const minutes = Math.floor(hour * 60 + 1e-6);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}
