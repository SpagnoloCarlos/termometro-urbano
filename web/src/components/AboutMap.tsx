import Link from "next/link";
import { barrios, byVegetation, coolest, hottest, intro, meta } from "@/lib/static-data";
import { fmt, type Barrio } from "@/lib/thermal";

const linkClass = "underline decoration-line underline-offset-4 transition-colors hover:decoration-heat";
const towns = barrios.filter((b) => b.kind === "localidad").sort((a, b) => b.t - a.t);

function List({ title, items }: { title: string; items: Barrio[] }) {
  return (
    <div>
      <h3 className="text-mist">{title}</h3>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {items.map((b) => (
          <li key={b.id} className="flex items-baseline justify-between gap-3 py-1.5">
            <Link href={`/barrio/${b.slug}`} className={linkClass}>
              {b.name}
            </Link>
            <span className="font-display text-lg font-semibold tabular-nums">{fmt(b.t)}°</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Contenido de la portada debajo del mapa: resumen y accesos a las demás páginas. */
export default function AboutMap() {
  return (
    <section id="sobre-el-mapa" className="border-t border-line bg-night text-ash">
      <div className="mx-auto max-w-[56rem] px-4 pb-20 pt-12 sm:px-6 sm:pt-16">
        <h2 className="max-w-2xl font-display text-4xl font-bold leading-none text-balance sm:text-5xl">
          El calor en Tucumán, barrio por barrio
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ash/90">
          En una mañana despejada de verano, entre el suelo de {intro.hot.name} y el de {intro.cool.name} hay{" "}
          {fmt(intro.hot.t - intro.cool.t)}&nbsp;°C de diferencia. Este mapa mide {meta.barrioCount} barrios de San Miguel de
          Tucumán, Yerba Buena, Tafí Viejo, Banda del Río Salí, Alderetes y alrededores con imágenes satelitales de{" "}
          {meta.years.length} veranos.
        </p>

        <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-3">
          <List title="Los barrios más calientes" items={hottest} />
          <List title="Los barrios más frescos" items={coolest} />
          <List title="Localidades" items={towns} />
        </div>

        <h2 className="mt-14 font-display text-3xl font-bold leading-tight">¿Por qué un barrio es más caliente que otro?</h2>
        <p className="mt-4 max-w-2xl leading-[1.7] text-ash/90">
          El asfalto, el cemento y los techos acumulan el calor del sol, mientras que los árboles dan sombra y refrescan. En
          los datos se nota: los barrios con mucha vegetación promedian {fmt(byVegetation.high)}&nbsp;°C, y los que tienen poca o
          muy poca, {fmt(byVegetation.low)}&nbsp;°C. Las zonas que quedan más calientes que su entorno se
          llaman islas de calor.
        </p>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-mist">
          Es la temperatura de la superficie, no la del aire que marca el pronóstico: a pleno sol, el suelo se calienta mucho
          más.
        </p>

        <h2 className="mt-14 font-display text-3xl font-bold leading-tight">Seguí mirando</h2>
        <ul className="mt-4 max-w-2xl divide-y divide-line border-y border-line">
          <li className="py-3">
            <Link href="/barrios" className={linkClass}>Ranking de calor por barrio</Link>
            <span className="block text-sm text-mist">En qué puesto está el tuyo, por calor, vegetación o falta de árboles.</span>
          </li>
          <li className="py-3">
            <Link href="/comparar" className={linkClass}>Comparar dos barrios</Link>
            <span className="block text-sm text-mist">Lado a lado, verano por verano desde {meta.years[0]}.</span>
          </li>
          <li className="py-3">
            <Link href="/juego" className={linkClass}>Cruzar la siesta, el juego</Link>
            <span className="block text-sm text-mist">Llegá a destino por calles reales de Tucumán sin que te dé un golpe de calor.</span>
          </li>
          <li className="py-3">
            <Link href="/como-se-hizo" className={linkClass}>Cómo se hizo</Link>
            <span className="block text-sm text-mist">De dónde salen los datos, cómo se calculan y qué límites tienen.</span>
          </li>
        </ul>
        <p className="mt-8 text-sm">
          <a href="#mapa" className={linkClass}>Volver al mapa</a>
        </p>
      </div>
    </section>
  );
}
