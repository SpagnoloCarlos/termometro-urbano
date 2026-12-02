"use client";

import { useId, useMemo, useState } from "react";
import { fmt, normalize, type Barrio } from "@/lib/thermal";

type Props = { barrios: Barrio[]; onSelect: (id: number) => void };

export default function Search({ barrios, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const index = useMemo(() => barrios.map((b) => ({ b, key: normalize(b.name) })), [barrios]);

  const results = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    return index
      .filter(({ key }) => key.includes(q))
      .sort((x, y) => Number(!x.key.startsWith(q)) - Number(!y.key.startsWith(q)) || x.key.localeCompare(y.key))
      .slice(0, 7)
      .map(({ b }) => b);
  }, [query, index]);

  const choose = (b: Barrio) => {
    onSelect(b.id);
    setQuery(b.name);
    setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Buscar un barrio
      </label>
      <input
        id={`${listId}-input`}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-activedescendant={open && results[active] ? `${listId}-${results[active].id}` : undefined}
        autoComplete="off"
        placeholder="Buscá tu barrio"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!results.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a - 1 + results.length) % results.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(results[active]);
          }
        }}
        className="w-full rounded-full border border-line bg-panel/85 px-5 py-2.5 text-[0.95rem] text-ash placeholder:text-mist backdrop-blur-md outline-none transition-colors focus:border-heat"
      />
      {open && query && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-2xl border border-line bg-panel/95 py-1.5 backdrop-blur-md"
        >
          {results.length === 0 && (
            <li className="px-5 py-2.5 text-sm text-mist">
              No encontramos ese barrio. Probá con otro nombre o tocá el mapa.
            </li>
          )}
          {results.map((b, i) => (
            <li
              key={b.id}
              id={`${listId}-${b.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(b)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 px-5 py-2 ${
                i === active ? "bg-ash/10" : ""
              }`}
            >
              <span className="truncate">
                {b.name}
                {b.kind === "localidad" && <span className="ml-2 text-xs text-mist">Localidad</span>}
              </span>
              <span className="shrink-0 font-display text-lg font-semibold tabular-nums text-mist">{fmt(b.t)}°</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
