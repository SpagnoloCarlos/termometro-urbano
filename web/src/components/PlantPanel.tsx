import { useMemo } from "react";
import { fmt, plantColor, type ThermalData } from "@/lib/thermal";

type Props = { data: ThermalData; onSelect: (id: number) => void };

export default function PlantPanel({ data, onSelect }: Props) {
  const top = useMemo(
    () =>
      data.barrios
        .filter((b) => b.kind === "barrio" && b.p !== null && b.hx >= 3)
        .sort((a, b) => (b.p ?? 0) - (a.p ?? 0))
        .slice(0, 6),
    [data.barrios],
  );

  return (
    <div className="rounded-2xl border border-line bg-panel/90 p-4 backdrop-blur-md sm:p-6">
      <h2 className="font-display text-2xl font-bold leading-none sm:text-3xl">Dónde plantar primero</h2>
      <p className="mt-2 text-sm leading-relaxed text-ash/85">
        Las columnas más altas son las manzanas con más calor y menos verde.
        <span className="max-sm:hidden">
          {" "}Ahí un árbol baja más la temperatura del suelo: la sombra de una copa puede enfriar la vereda más de 10
          grados.
        </span>
      </p>
      <ol className="mt-4 divide-y divide-line border-t border-line">
        {top.map((b, i) => {
          const [r, g, bl] = plantColor(b.p ?? 0);
          return (
            <li key={b.id} className={i >= 3 ? "max-sm:hidden" : ""}>
              <button
                onClick={() => onSelect(b.id)}
                className="flex w-full items-center gap-3 py-2 text-left transition-colors hover:text-heat"
              >
                <span className="w-4 font-display text-sm text-mist tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                <span className="text-xs text-mist tabular-nums">{fmt(b.t)}°</span>
                <span
                  className="rounded-full px-2 py-0.5 font-display text-sm font-semibold tabular-nums text-night"
                  style={{ background: `rgb(${r} ${g} ${bl})` }}
                >
                  {b.p}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[0.7rem] leading-snug text-mist max-sm:hidden">
        Prioridad de 0 a 100: combina temperatura de superficie (60 %) y falta de vegetación (40 %) dentro de la
        mancha urbana.
      </p>
    </div>
  );
}
