import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { CSV_PATH, DATA_LICENSE } from "@/lib/open-data";
import { AUTHOR, SITE_NAME, SITE_URL, SOCIAL_IMAGE } from "@/lib/site";
import { barrios, coolest, hottest, meta, totalScenes } from "@/lib/static-data";
import { cssGradient, dataUrl, fmt } from "@/lib/thermal";

const TITLE = "Cómo se hizo el mapa de calor de Tucumán";
const DESCRIPTION =
  `Cómo medimos el calor de cada barrio de Tucumán: ${meta.years.length} veranos de imágenes del satélite Landsat, ajuste por clima, ` +
  "vegetación, fuentes y limitaciones.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/como-se-hizo" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/como-se-hizo", type: "article", locale: "es_AR", siteName: SITE_NAME, images: [SOCIAL_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [SOCIAL_IMAGE] },
};

const first = meta.years[0];
const last = meta.years[meta.years.length - 1];

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mt-14 scroll-mt-8 font-display text-3xl font-bold leading-tight sm:text-4xl">
      {children}
    </h2>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 leading-[1.7] text-ash/90">{children}</p>;
}

function RankTable({ caption, rows }: { caption: string; rows: typeof hottest }) {
  return (
    <table className="w-full text-sm">
      <caption className="pb-2 text-left text-mist">{caption}</caption>
      <tbody className="divide-y divide-line border-y border-line">
        {rows.map((b) => (
          <tr key={b.id}>
            <td className="py-1.5 pr-3">
              <Link href={`/barrio/${b.slug}`} className="underline decoration-line underline-offset-4 hover:decoration-heat">
                {b.name}
              </Link>
            </td>
            <td className="py-1.5 text-right font-display text-lg font-semibold tabular-nums">{fmt(b.t)}°</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ComoSeHizo() {
  return (
    <div className="min-h-full bg-night">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Dataset",
          name: `Temperatura de superficie en verano por barrio, Gran San Miguel de Tucumán ${first}-${last}`,
          description: DESCRIPTION,
          url: `${SITE_URL}/como-se-hizo`,
          creator: { "@type": "Person", name: AUTHOR.name, url: AUTHOR.url },
          temporalCoverage: `${first - 1}-12/${last}-02`,
          spatialCoverage: { "@type": "Place", name: "Gran San Miguel de Tucumán, Argentina" },
          variableMeasured: "Temperatura de superficie terrestre (°C)",
          isBasedOn: ["Landsat 8/9 Collection 2 Level-2 (USGS)", "ESA WorldCover 10 m", "OpenStreetMap"],
          inLanguage: "es-AR",
          isAccessibleForFree: true,
          license: DATA_LICENSE.url,
          dateModified: meta.updated,
          distribution: [
            { "@type": "DataDownload", name: "Barrios (CSV)", encodingFormat: "text/csv", contentUrl: `${SITE_URL}${CSV_PATH}` },
            { "@type": "DataDownload", name: "Barrios", encodingFormat: "application/json", contentUrl: `${SITE_URL}/data/barrios.json` },
            { "@type": "DataDownload", name: "Hexágonos", encodingFormat: "application/json", contentUrl: `${SITE_URL}/data/hexes.json` },
          ],
        }}
      />

      <div aria-hidden className="h-1.5 w-full" style={{ background: cssGradient(meta, "to right") }} />

      <main className="mx-auto max-w-[42rem] px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <Link href="/" className="text-sm text-mist underline decoration-line underline-offset-4 hover:text-ash">
          Volver al mapa
        </Link>

        <h1 className="mt-8 font-display text-5xl font-bold leading-[0.95] sm:text-7xl">Cómo se hizo</h1>
        <p className="mt-5 text-lg leading-relaxed text-ash/90">
          El Termómetro Urbano mide cuánto se calienta el suelo de cada manzana del Gran Tucumán en verano, usando{" "}
          {totalScenes} imágenes satelitales tomadas entre {first} y {last}. Acá está todo el proceso, con sus
          fuentes y sus límites, para que cualquiera pueda revisarlo.
        </p>

        <nav aria-label="Contenido" className="mt-8 border-l-2 border-line pl-4 text-sm">
          <ol className="space-y-1.5 text-mist">
            {[
              ["que-mide", "Qué mide el mapa"],
              ["datos", "De dónde salen los datos"],
              ["mapa", "Cómo se arma el mapa"],
              ["anios", "Cómo se comparan los años"],
              ["arbolado", "Dónde plantar"],
              ["verdes", "Espacios verdes"],
              ["hoy", "El pronóstico de hoy"],
              ["limites", "Limitaciones"],
              ["fuentes", "Fuentes y licencias"],
            ].map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="hover:text-ash">
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <H2 id="que-mide">Qué mide el mapa</H2>
        <P>
          El mapa muestra la <strong>temperatura de la superficie</strong>: techos, asfalto, veredas, suelo y copas de
          árboles, medida por el sensor térmico del satélite. No es la temperatura del aire que da el pronóstico. En un
          día de verano el asfalto puede estar 15 o 20 grados más caliente que el aire, y ese calor es el que después
          irradian las calles durante la tarde y la noche.
        </P>
        <P>
          Los satélites Landsat pasan sobre Tucumán alrededor de las {meta.acquisitionLocalTime} de la mañana, así que
          los valores corresponden a ese horario. A la siesta la superficie está todavía más caliente.
        </P>

        <figure className="mt-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={dataUrl("lst_actual.webp")}
            alt="Imagen térmica del Gran Tucumán: el microcentro aparece en amarillo, el cerro San Javier y el río Salí en violeta oscuro"
            width={800}
            height={667}
            className="w-full rounded-2xl bg-[#0d0828]"
            loading="lazy"
          />
          <figcaption className="mt-2 text-sm text-mist">
            Temperatura de superficie, promedio de los veranos {meta.recent[0]} a {meta.recent[meta.recent.length - 1]}.
            Amarillo: más de 45 °C. Violeta oscuro: menos de 30 °C.
          </figcaption>
        </figure>

        <H2 id="datos">De dónde salen los datos</H2>
        <P>
          Se usaron las imágenes <strong>Landsat 8 y Landsat 9</strong> (Collection 2, Level-2) del Servicio Geológico de
          Estados Unidos, que ya traen la temperatura de superficie calculada (banda ST_B10). Se descargaron desde
          Microsoft Planetary Computer todas las escenas de diciembre a febrero de cada verano, desde {first - 1}-{String(first).slice(2)}{" "}
          hasta {last - 1}-{String(last).slice(2)}.
        </P>
        <P>
          El verano tucumano es nublado, así que las nubes y sus sombras se descartan píxel por píxel con la máscara de
          calidad de cada escena (QA_PIXEL). Para cada píxel se toma la <strong>mediana</strong> de todas las
          observaciones despejadas del verano, que es robusta frente a nubes que se escapan de la máscara.
        </P>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="pb-2 text-left text-mist">Imágenes con dato por verano y mediciones de un lugar típico</caption>
            <thead>
              <tr className="text-mist">
                <td />
                {meta.years.map((y) => (
                  <th key={y} scope="col" className="px-1 pb-1 font-normal tabular-nums">
                    {String(y).slice(2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["Imágenes", meta.scenes],
                  ["Mediciones", meta.clearViews],
                ] as const
              ).map(([name, values]) => (
                <tr key={name} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-2 text-left font-normal text-mist">
                    {name}
                  </th>
                  {meta.years.map((y) => (
                    <td key={y} className="px-1 py-1.5 text-center font-display text-lg font-semibold tabular-nums">
                      {values[String(y)]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>
          Las nubes tapan partes distintas en cada imagen, por eso un lugar típico de la ciudad se mide menos veces que
          la cantidad de imágenes. Ese segundo número es el que aparece en la línea de tiempo del mapa.
        </P>

        <H2 id="mapa">Cómo se arma el mapa</H2>
        <P>
          La ciudad se divide en una grilla de <strong>hexágonos H3</strong> de resolución 9, de unos 0,1 km² cada uno
          (más o menos una manzana y media). Cada hexágono promedia los píxeles de 30 metros que caen adentro. El
          sensor térmico mide a 100 metros y USGS lo entrega remuestreado a 30, así que el detalle real es de unas pocas
          manzanas, no de una casa.
        </P>
        <P>
          Para saber qué es ciudad y qué es campo se usó <strong>ESA WorldCover</strong>, un mapa de cobertura del suelo
          a 10 metros: un hexágono es urbano si al menos el 20 % de su superficie está construida. Después se aplica un
          cierre morfológico (se expande la mancha dos anillos y se contrae otros dos) para incluir plazas y parques
          internos como el Parque 9 de Julio, y se descartan manchas sueltas de menos de 8 hexágonos.
        </P>
        <P>
          Los barrios salen de <strong>OpenStreetMap</strong>. Como en Tucumán casi todos están cargados como un punto y
          no como un polígono, cada hexágono se asigna al barrio más cercano (hasta 800 metros). Las localidades, como
          Yerba Buena o Tafí Viejo, toman los hexágonos urbanos en un radio de un kilómetro alrededor de su centro.
        </P>
        <P>
          La referencia &quot;típica&quot; de la ciudad es la mediana de todos los hexágonos urbanos:{" "}
          {fmt(meta.recentMedian)} °C en los veranos recientes.
        </P>

        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          <RankTable caption="Barrios con el suelo más caliente" rows={hottest} />
          <RankTable caption="Barrios con el suelo más fresco" rows={coolest} />
        </div>
        <P>
          <Link href="/barrios" className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
            Ver el ranking completo
          </Link>
        </P>

        <H2 id="anios">Cómo se comparan los años</H2>
        <P>
          Cada verano tuvo un clima distinto: la mediana urbana fue de{" "}
          {fmt(Math.min(...Object.values(meta.cityMedian)))} °C en el más fresco y de{" "}
          {fmt(Math.max(...Object.values(meta.cityMedian)))} °C en el más caluroso. Si se compararan temperaturas
          absolutas, se estaría comparando el clima y no la ciudad. Por eso, en la línea de tiempo y en el comparador,
          cada verano se desplaza para que su mediana urbana coincida con la de los veranos recientes. Lo que queda es
          cuánto más caliente o más fresco está cada lugar respecto de su ciudad en ese momento.
        </P>
        <P>
          La <strong>tendencia</strong> de cada barrio es la pendiente de una regresión lineal sobre esa diferencia a lo
          largo de los {meta.years.length} veranos (se exigen al menos 8 con dato), expresada en grados por década. Es
          más confiable que comparar dos fotos sueltas, porque algunos veranos tienen pocas escenas despejadas. Suele
          ser positiva donde hubo loteos nuevos sobre el campo y negativa donde crecieron los árboles.
        </P>

        <H2 id="arbolado">Dónde plantar</H2>
        <P>
          La prioridad de arbolado combina dos cosas dentro de la mancha urbana: qué tan caliente está el suelo (60 %) y
          qué tan poco verde tiene (40 %), medido con el índice de vegetación NDVI de las mismas imágenes Landsat. Ambas
          se estandarizan y la suma se lleva a una escala de 0 a 100. Es una guía para priorizar, no un plan de
          forestación: no sabe dónde hay veredas angostas, cables o caños.
        </P>

        <H2 id="verdes">Espacios verdes</H2>
        <P>
          Las plazas y los parques salen de <strong>OpenStreetMap</strong>: se toman los de 1.000 m² o más y se descartan los
          de acceso privado. Para cada barrio se muestran los tres más cercanos y, si no está entre ellos, el más cercano que
          sea al menos 1 °C más fresco que los 150 metros que lo rodean. La distancia es en línea recta.
        </P>
        <P>
          La temperatura se muestra solo en los de 1 hectárea o más. En una plaza chica el satélite mezcla los árboles con las
          calles de alrededor. Y ser más fresco no es una garantía: el dato no dice si a la siesta hay sombra, agua o si el
          lugar está abierto.
        </P>

        <H2 id="hoy">El pronóstico de hoy</H2>
        <P>
          El pronóstico viene de <strong>Open-Meteo</strong> y sí es temperatura del aire. El nivel de riesgo usa la
          sensación térmica máxima del día con los rangos del índice de calor de la NOAA: precaución desde 27 °C,
          precaución extrema desde 32 °C, peligro desde 39 °C y peligro extremo desde 51 °C.
        </P>

        <H2 id="limites">Limitaciones</H2>
        <ul className="mt-4 list-disc space-y-2 pl-5 leading-[1.7] text-ash/90 marker:text-mist">
          <li>Es temperatura de superficie a media mañana, no la temperatura del aire ni la máxima del día.</li>
          <li>
            Algunos veranos tienen pocos días despejados: en {first + 1}, un lugar típico se midió solo{" "}
            {meta.clearViews[String(first + 1)]} veces. Los que tienen menos de 6 mediciones se marcan como menos precisos en
            la línea de tiempo. La cantidad no lo explica todo: otros veranos también pueden tener valores atípicos.
          </li>
          <li>
            La mancha urbana es la actual (WorldCover 2021). En los años anteriores se muestran los mismos hexágonos,
            aunque algunos todavía eran campo.
          </li>
          <li>Los barrios de OpenStreetMap son aproximados y hay barrios que no están cargados.</li>
          <li>
            Los barrios medidos con menos de 3 hexágonos (unos 0,3 km²) y los que están fuera de la mancha urbana muestran su
            temperatura, pero no entran en el ranking.
          </li>
          <li>El detalle real es de unos 100 metros: sirve para comparar zonas, no casas.</li>
        </ul>

        <H2 id="descarga">Datos abiertos</H2>
        <P>
          Podés bajar una planilla con los {barrios.length} barrios y localidades, y usarla en una nota, una clase o un
          proyecto. Se abre con Excel o Google Sheets.
        </P>
        <p className="mt-5">
          <a href={CSV_PATH} download className="inline-block rounded-full bg-ash px-4 py-2 text-sm text-night">
            Descargar los datos (CSV)
          </a>
        </p>
        <ul className="mt-5 list-disc space-y-2 pl-5 leading-[1.7] text-ash/90 marker:text-mist">
          <li>
            <strong>Temperatura:</strong> la del suelo a media mañana, promedio de los veranos {meta.recent[0]} a{" "}
            {meta.recent[meta.recent.length - 1]}, y su diferencia con la mediana de la ciudad.
          </li>
          <li>
            <strong>Vegetación:</strong> índice NDVI. Cuanto más alto, más verde.
          </li>
          <li>
            <strong>Tendencia:</strong> grados por década respecto del resto de la ciudad.
          </li>
          <li>
            <strong>Prioridad de arbolado:</strong> de 0 a 100. Vacía si el barrio está fuera de la mancha urbana.
          </li>
          <li>
            <strong>Puesto:</strong> 1 es el más caliente. Vacío en las localidades y en los barrios que no se pueden medir
            bien.
          </li>
          <li>
            <strong>Hexágonos:</strong> cuántos se promediaron. Con menos de 3, tomá el dato con cuidado.
          </li>
        </ul>
        <P>
          Los datos se publican con la licencia{" "}
          <a className="underline decoration-line underline-offset-4 hover:decoration-heat" href={DATA_LICENSE.url}>
            {DATA_LICENSE.name}
          </a>
          : podés usarlos para cualquier fin, también comercial, si citás la fuente. Si publicás una base de datos hecha a
          partir de esta, tiene que llevar la misma licencia. Para citarlos: “{SITE_NAME}, con datos de Landsat (USGS), ESA
          WorldCover y © colaboradores de OpenStreetMap”.
        </P>

        <H2 id="fuentes">Fuentes y licencias</H2>
        <ul className="mt-4 space-y-2 leading-[1.7] text-ash/90">
          <li>
            <a className="underline decoration-line underline-offset-4 hover:decoration-heat" href="https://www.usgs.gov/landsat-missions/landsat-collection-2-level-2-science-products">
              Landsat 8 y 9, Collection 2 Level-2
            </a>
            : USGS, dominio público. Acceso vía{" "}
            <a className="underline decoration-line underline-offset-4 hover:decoration-heat" href="https://planetarycomputer.microsoft.com/">
              Microsoft Planetary Computer
            </a>
            .
          </li>
          <li>
            <a className="underline decoration-line underline-offset-4 hover:decoration-heat" href="https://esa-worldcover.org/">
              ESA WorldCover 10 m
            </a>
            : © ESA WorldCover project, CC BY 4.0.
          </li>
          <li>
            <a className="underline decoration-line underline-offset-4 hover:decoration-heat" href="https://www.openstreetmap.org/copyright">
              OpenStreetMap
            </a>
            : © colaboradores de OpenStreetMap, ODbL.
          </li>
          <li>Mapa base: © CARTO.</li>
          <li>
            <a className="underline decoration-line underline-offset-4 hover:decoration-heat" href="https://open-meteo.com/">
              Open-Meteo
            </a>
            : CC BY 4.0.
          </li>
          <li>Grilla hexagonal H3 (Uber, Apache 2.0). Mapa con MapLibre GL y deck.gl.</li>
        </ul>

        <p className="mt-14 border-t border-line pt-6 text-sm text-mist">
          Hecho por{" "}
          <a href={AUTHOR.url} className="text-ash underline decoration-line underline-offset-4 hover:decoration-heat">
            {AUTHOR.name}
          </a>{" "}
          en Tucumán.
        </p>
      </main>
    </div>
  );
}
