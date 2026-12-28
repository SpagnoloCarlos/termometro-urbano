"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { fmt, greenLabel, normalize, signed, type Barrio } from "@/lib/thermal";

export type RankingRow = Pick<Barrio, "slug" | "name" | "town" | "t" | "n" | "tr" | "p"> & {
  unranked?: boolean; // se muestra al final y sin puesto
};
type Metric = "t" | "n" | "tr" | "p";

const METRICS: { key: Metric; label: string; high: string; low: string }[] = [
  { key: "t", label: "Calor", high: "Más caliente primero", low: "Más fresco primero" },
  { key: "n", label: "Vegetación", high: "Más vegetación primero", low: "Menos vegetación primero" },
  { key: "tr", label: "Tendencia", high: "Los que más se calentaron", low: "Los que más se refrescaron" },
  { key: "p", label: "Prioridad de arbolado", high: "Mayor prioridad primero", low: "Menor prioridad primero" },
];

function Value({ row, metric }: { row: RankingRow; metric: Metric }) {
  const value = row[metric];
  if (value === null) return <span className="text-mist">Sin dato</span>;
  if (metric === "n") return greenLabel(value);
  return (
    <span className="font-display text-lg font-semibold">
      {metric === "t" ? `${fmt(value)}°` : metric === "tr" ? `${signed(value)}°` : value}
    </span>
  );
}

/** Tabla de barrios ordenable. En pantallas angostas muestra solo la columna por la que se ordena. */
export default function RankingTable({ rows, caption, searchable = false }: { rows: RankingRow[]; caption: string; searchable?: boolean }) {
  const [sort, setSort] = useState<{ key: Metric; desc: boolean }>({ key: "t", desc: true });
  const [query, setQuery] = useState("");

  // El puesto se calcula sobre la lista completa, para que no cambie al filtrar. Los que no tienen dato
  // o no compiten (muy chicos o fuera de la mancha urbana) van al final, sin puesto.
  const ranked = useMemo(() => {
    const { key, desc } = sort;
    const hasPosition = (row: RankingRow) => !row.unranked && row[key] !== null;
    return [...rows]
      .sort((a, b) => {
        const missing = Number(!hasPosition(a)) - Number(!hasPosition(b));
        if (missing !== 0) return missing;
        const x = a[key];
        const y = b[key];
        if (x === null || y === null) return Number(x === null) - Number(y === null);
        return desc ? y - x : x - y;
      })
      .map((row, i) => ({ row, position: hasPosition(row) ? i + 1 : null }));
  }, [rows, sort]);

  const q = normalize(query);
  const visible = q
    ? ranked.filter(({ row }) => normalize(row.name).includes(q) || (row.town && normalize(row.town).includes(q)))
    : ranked;

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row">
        {searchable && (
          <label className="flex-1">
            <span className="sr-only">Filtrar por barrio o localidad</span>
            <input
              type="search"
              name="filtro"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar por barrio o localidad"
              autoComplete="off"
              className="w-full rounded-full border border-line bg-panel px-5 py-2.5 text-[0.95rem] placeholder:text-mist outline-none transition-colors focus:border-heat"
            />
          </label>
        )}
        <label className="sm:hidden">
          <span className="sr-only">Ordenar {caption.toLowerCase()}</span>
          <select
            name="orden"
            value={`${sort.key}-${sort.desc ? "desc" : "asc"}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split("-");
              setSort({ key: key as Metric, desc: dir === "desc" });
            }}
            className="w-full rounded-full border border-line bg-panel px-4 py-2.5 text-[0.95rem] [color-scheme:dark]"
          >
            {METRICS.map((m) => (
              <optgroup key={m.key} label={m.label}>
                <option value={`${m.key}-desc`}>{m.high}</option>
                <option value={`${m.key}-asc`}>{m.low}</option>
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      {searchable && (
        <p role="status" className="mt-3 text-sm text-mist">
          {q ? `${visible.length} de ${rows.length} barrios` : `${rows.length} barrios`}
        </p>
      )}

      <table className="mt-3 w-full text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-mist">
            <th scope="col" className="w-10 pb-2 text-left font-normal">
              <span aria-hidden>N.º</span>
              <span className="sr-only">Puesto</span>
            </th>
            <th scope="col" className="pb-2 text-left font-normal">Nombre</th>
            {METRICS.map((m) => {
              const active = sort.key === m.key;
              return (
                <th
                  key={m.key}
                  scope="col"
                  aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}
                  className={`pb-2 pl-3 text-right font-normal ${active ? "" : "max-sm:hidden"}`}
                >
                  <span className="sm:hidden">{m.label}</span>
                  <button
                    onClick={() => setSort({ key: m.key, desc: active ? !sort.desc : true })}
                    title={active && sort.desc ? m.low : m.high}
                    className={`text-right transition-colors hover:text-ash max-sm:hidden ${active ? "text-ash" : ""}`}
                  >
                    {active && (
                      <span aria-hidden className="mr-1 text-heat">
                        {sort.desc ? "↓" : "↑"}
                      </span>
                    )}
                    {m.label}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-y border-line">
          {visible.map(({ row, position }) => (
            <tr key={row.slug}>
              <td className="py-2 text-mist">{position ?? "-"}</td>
              <th scope="row" className="py-2 text-left font-normal">
                <Link
                  href={`/barrio/${row.slug}`}
                  className="text-[0.95rem] underline decoration-line underline-offset-4 transition-colors hover:decoration-heat"
                >
                  {row.name}
                </Link>
                {row.town && row.town !== row.name && <span className="block text-xs text-mist">{row.town}</span>}
              </th>
              {METRICS.map((m) => (
                <td key={m.key} className={`py-2 pl-3 text-right ${sort.key === m.key ? "" : "text-ash/75 max-sm:hidden"}`}>
                  <Value row={row} metric={m.key} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {visible.length === 0 && <p className="py-6 text-center text-mist">Ningún barrio coincide con ese nombre.</p>}
    </div>
  );
}
