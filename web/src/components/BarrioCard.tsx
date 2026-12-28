import Link from "next/link";
import { comparePath, fmt, greenLabel, HEX_KM2, nearbyGreen, signed, type Barrio, type ThermalData } from "@/lib/thermal";
import GreenList from "./GreenList";
import History from "./History";
import ShareButton from "./ShareButton";

type Props = { barrio: Barrio; data: ThermalData; onClose: () => void };

export default function BarrioCard({ barrio, data, onClose }: Props) {
  const total = data.meta.rankedCount;
  const hotter = barrio.a >= 0;
  const greenSpaces = nearbyGreen(barrio.slug, data.green);
  return (
    <article className="relative flex max-h-[54dvh] flex-col rounded-2xl border border-line bg-panel/90 backdrop-blur-md sm:max-h-[calc(100dvh-12rem)]">
      <button
        onClick={onClose}
        aria-label="Cerrar ficha del barrio"
        className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-full text-mist transition-colors hover:bg-ash/10 hover:text-ash"
      >
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      <div className="min-h-0 overflow-y-auto overscroll-contain p-4 pb-3 sm:p-6 sm:pb-4">
        <h2 className="pr-8 text-lg font-semibold leading-tight">{barrio.name}</h2>
        <p className="text-sm text-mist">{barrio.kind === "localidad" ? "Localidad del Gran Tucumán" : barrio.town}</p>

        <p className="mt-3 flex items-end gap-3">
          <span className="font-display text-6xl font-bold leading-[0.8] tabular-nums sm:text-7xl">{fmt(barrio.t)}°</span>
          <span className="pb-1 text-sm leading-snug text-ash/85">
            {signed(barrio.a)}° {hotter ? "más caliente" : "más fresco"}
            <br />
            que lo típico en la ciudad
          </span>
        </p>

        <dl className="mt-4 grid grid-cols-2 sm:mt-5 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm">
          <div>
            {barrio.rank ? (
              <>
                <dt className="text-mist">Puesto por calor</dt>
                <dd className="font-display text-xl font-semibold tabular-nums">
                  {barrio.rank} <span className="text-base font-normal text-mist">de {total}</span>
                </dd>
              </>
            ) : (
              <>
                <dt className="text-mist">Zona analizada</dt>
                <dd className="font-display text-xl font-semibold tabular-nums">
                  {fmt(barrio.hx * HEX_KM2, barrio.kind === "localidad" ? 0 : 1)} <span className="text-base font-normal text-mist">km²</span>
                </dd>
              </>
            )}
          </div>
          <div>
            <dt className="text-mist">Vegetación</dt>
            <dd className="font-display text-xl font-semibold">{greenLabel(barrio.n)}</dd>
          </div>
        </dl>

        <History barrio={barrio} meta={data.meta} />
        {barrio.tr !== null && Math.abs(barrio.tr) >= 0.5 && (
          <p className="mt-3 text-sm leading-snug text-ash/85">
            {barrio.tr > 0 ? "Se calentó" : "Se refrescó"}{" "}
            <b className="font-display text-base">{fmt(Math.abs(barrio.tr))}°</b> por década frente al resto de la ciudad.
          </p>
        )}
        <p className="mt-4 text-sm">
          <Link
            href={comparePath(barrio.slug)}
            className="underline decoration-mist underline-offset-4 transition-colors hover:decoration-heat"
          >
            Comparar con otro barrio
          </Link>
        </p>
        {greenSpaces.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-sm text-mist">Espacios verdes cercanos</h3>
            <GreenList items={greenSpaces} />
          </section>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm sm:px-6">
        <Link
          href={`/barrio/${barrio.slug}`}
          className="underline decoration-mist underline-offset-4 transition-colors hover:decoration-heat"
        >
          Ver todos los datos
        </Link>
        <ShareButton title={`El calor en ${barrio.name}`} path={`/barrio/${barrio.slug}`} />
      </div>
    </article>
  );
}
