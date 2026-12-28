// Estado del mapa en la URL, para poder compartirlo: /?barrio=centro&verano=2020&vista=plantar
import barrioRedirects from "./barrio-redirects.json";
import type { ThermalData } from "./thermal";
import type { ViewMode } from "@/components/ThermalMap";

const VIEW_PARAM: Record<ViewMode, string | null> = { hex: null, plant: "plantar", satellite: "satelite" };

export type MapState = { selected: number | null; year: number | null; mode: ViewMode };

/** Lee el estado de la URL. Los valores que no existen en los datos se ignoran. */
export function readMapState(search: string, data: ThermalData): MapState {
  const params = new URLSearchParams(search);
  const requested = params.get("barrio");
  const slug = requested && ((barrioRedirects as Record<string, string>)[requested] ?? requested);
  const yearIdx = data.meta.years.indexOf(Number(params.get("verano")));
  const view = params.get("vista");
  const mode = (Object.keys(VIEW_PARAM) as ViewMode[]).find((m) => VIEW_PARAM[m] !== null && VIEW_PARAM[m] === view);
  return {
    selected: slug ? (data.barrios.find((b) => b.slug === slug)?.id ?? null) : null,
    year: yearIdx >= 0 ? yearIdx : null,
    mode: mode ?? "hex",
  };
}

/** Actualiza solo los parámetros indicados, sin sumar entradas al historial. */
export function patchMapUrl(patch: { barrio?: string | null; verano?: number | null; vista?: ViewMode }) {
  // Una respuesta tardía (por ejemplo, la geolocalización) no debe tocar la URL de otra página
  if (window.location.pathname !== "/") return;
  const params = new URLSearchParams(window.location.search);
  const put = (key: string, value: string | null) => (value === null ? params.delete(key) : params.set(key, value));
  if (patch.barrio !== undefined) put("barrio", patch.barrio);
  if (patch.verano !== undefined) put("verano", patch.verano === null ? null : String(patch.verano));
  if (patch.vista !== undefined) put("vista", VIEW_PARAM[patch.vista]);
  const query = params.toString();
  window.history.replaceState(null, "", query ? `/?${query}` : "/");
}
