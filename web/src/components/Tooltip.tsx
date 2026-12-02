import { fmt, hexValue, signed, type ThermalData } from "@/lib/thermal";
import type { HoverInfo, ViewMode } from "./ThermalMap";

type Props = { hover: NonNullable<HoverInfo>; data: ThermalData; mode: ViewMode; year: number | null };

export default function Tooltip({ hover, data, mode, year }: Props) {
  const { hex, x, y } = hover;
  const barrio = hex.b !== null ? data.barrioById.get(hex.b) : undefined;
  const t = hexValue(hex, year, data.meta);
  return (
    <div
      className="pointer-events-none absolute z-20 rounded-lg border border-line bg-panel/95 px-3.5 py-2.5 text-sm shadow-[0_8px_30px_rgb(8_4_24/0.6)] backdrop-blur-md max-sm:hidden"
      style={{ left: x + 16, top: y + 16 }}
    >
      <p className="font-medium">{barrio?.name ?? "Zona periurbana"}</p>
      {mode === "plant" ? (
        <p className="mt-0.5 flex items-baseline gap-2">
          <span className="font-display text-2xl font-bold tabular-nums">{hex.p ?? "-"}</span>
          <span className="text-mist">de prioridad, con {fmt(hex.t)}° de superficie</span>
        </p>
      ) : (
        <p className="mt-0.5 flex items-baseline gap-2">
          <span className="font-display text-2xl font-bold tabular-nums">{fmt(t)}°</span>
          <span className="text-mist">{signed(t - data.meta.recentMedian)}° frente a lo típico de la ciudad</span>
        </p>
      )}
    </div>
  );
}
