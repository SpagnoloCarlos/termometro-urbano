import { fmt, fmtDistance, greenSpaceName, versusSurroundings, type NearbyGreen } from "@/lib/thermal";

/** Espacios verdes cercanos, numerados igual que en el mapa. */
export default function GreenList({ items, linked = false }: { items: NearbyGreen[]; linked?: boolean }) {
  return (
    <ol className="divide-y divide-line border-y border-line text-sm">
      {items.map(({ space, meters }, i) => (
        <li key={`${space.lat},${space.lon}`} className="flex items-baseline gap-3 py-2">
          <span aria-hidden className="grid size-5 shrink-0 translate-y-0.5 place-items-center rounded-full bg-[#c4f078] text-xs font-bold text-night">
            {i + 1}
          </span>
          <span className="min-w-0 flex-1">
            {linked ? (
              <a
                href={`https://www.openstreetmap.org/?mlat=${space.lat}&mlon=${space.lon}#map=17/${space.lat}/${space.lon}`}
                className="underline decoration-line underline-offset-4 transition-colors hover:decoration-heat"
              >
                {greenSpaceName(space)}
              </a>
            ) : (
              greenSpaceName(space)
            )}
            <span className="block text-xs text-mist">
              {space.d !== undefined
                ? versusSurroundings(space.d)
                : `${fmt(space.ha * 10_000, 0)} m² aprox., muy chico para medir su temperatura`}
            </span>
          </span>
          <span className="shrink-0 tabular-nums">{fmtDistance(meters)}</span>
        </li>
      ))}
    </ol>
  );
}
