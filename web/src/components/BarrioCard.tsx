import { fmt, signed, thermalColor, type Barrio, type ThermalData } from "@/lib/thermal";

type Props = { barrio: Barrio; data: ThermalData; onClose: () => void };

function greenLabel(n: number | null) {
  if (n === null) return "Sin dato";
  if (n < 0.2) return "Muy poco";
  if (n < 0.35) return "Poco";
  if (n < 0.5) return "Moderado";
  return "Mucho";
}

/** Serie de veranos del barrio contra la mediana de la ciudad. */
function History({ barrio, data }: { barrio: Barrio; data: ThermalData }) {
  const { years, cityMedian } = data.meta;
  const city = years.map((y) => cityMedian[String(y)]);
  const vals = barrio.y.map((v, i) => v ?? city[i]);
  const all = [...vals, ...city];
  const min = Math.floor(Math.min(...all) - 1);
  const max = Math.ceil(Math.max(...all) + 1);
  const W = 300;
  const H = 72;
  const px = (i: number) => (i / (years.length - 1)) * W;
  const py = (v: number) => H - ((v - min) / (max - min)) * H;
  const line = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join("");
  const [r, g, b] = thermalColor(barrio.t, data.meta);

  return (
    <figure className="mt-5">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[72px] w-full overflow-visible" role="img"
        aria-label={`Temperatura de verano de ${barrio.name} entre ${years[0]} y ${years[years.length - 1]}, comparada con la mediana de la ciudad`}>
        <path d={line(city)} fill="none" stroke="#a89cc4" strokeWidth="1.25" strokeDasharray="3 4" />
        <path d={line(vals)} fill="none" stroke={`rgb(${r} ${g} ${b})`} strokeWidth="2.25" strokeLinejoin="round" />
        <circle cx={px(vals.length - 1)} cy={py(vals[vals.length - 1])} r="3.5" fill={`rgb(${r} ${g} ${b})`} />
      </svg>
      <figcaption className="mt-1.5 flex justify-between text-xs text-mist">
        <span>{years[0]}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5" style={{ background: `rgb(${r} ${g} ${b})` }} />
            {barrio.kind === "localidad" ? "Localidad" : "Barrio"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3.5 border-t border-dashed border-mist" />
            Ciudad
          </span>
        </span>
        <span>{years[years.length - 1]}</span>
      </figcaption>
    </figure>
  );
}

export default function BarrioCard({ barrio, data, onClose }: Props) {
  const total = data.meta.barrioCount;
  const hotter = barrio.a >= 0;
  return (
    <article className="relative rounded-2xl border border-line bg-panel/90 p-4 backdrop-blur-md sm:p-6">
      <button
        onClick={onClose}
        aria-label="Cerrar ficha del barrio"
        className="absolute right-3 top-3 grid size-8 place-items-center rounded-full text-mist transition-colors hover:bg-ash/10 hover:text-ash"
      >
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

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
                {fmt(barrio.hx * 0.105, 0)} <span className="text-base font-normal text-mist">km²</span>
              </dd>
            </>
          )}
        </div>
        <div>
          <dt className="text-mist">Vegetación</dt>
          <dd className="font-display text-xl font-semibold">{greenLabel(barrio.n)}</dd>
        </div>
      </dl>

      <History barrio={barrio} data={data} />
      {barrio.tr !== null && Math.abs(barrio.tr) >= 0.5 && (
        <p className="mt-3 text-sm leading-snug text-ash/85">
          {barrio.tr > 0 ? "Se calentó" : "Se refrescó"}{" "}
          <b className="font-display text-base">{fmt(Math.abs(barrio.tr))}°</b> por década frente al resto de la ciudad.
        </p>
      )}
    </article>
  );
}
