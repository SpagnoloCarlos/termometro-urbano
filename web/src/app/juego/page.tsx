import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Game from "@/components/game/Game";
import { SITE_NAME } from "@/lib/site";

const TITLE = "Cruzar la siesta: el juego del calor";
const DESCRIPTION =
  "Juego 3D gratis en calles reales de Tucumán: llegá a destino buscando sombra, agua y plazas antes de que te dé un golpe de calor. Cinco niveles.";

const IMAGE = {
  url: "/juego-redes.jpg",
  width: 1200,
  height: 630,
  alt: "Una persona corre por una calle de Tucumán vista con colores de cámara térmica, entre autos, un perro y un carrito de achilata. Título: Cruzar la siesta.",
};

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/juego" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/juego", type: "website", locale: "es_AR", siteName: SITE_NAME, images: [IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [IMAGE] },
};

const linkClass = "underline decoration-line underline-offset-4 transition-colors hover:decoration-heat";

export default function Juego() {
  return (
    <main className="min-h-full bg-night text-ash">
      <header className="relative overflow-hidden">
        {/* En escritorio la imagen se corre a la derecha, para que quien corre no quede detrás del título */}
        <div aria-hidden className="absolute inset-0 sm:left-1/4 sm:-right-1/4">
          <Image src="/juego-fondo.webp" alt="" fill preload sizes="100vw" className="object-cover object-[50%_65%]" />
        </div>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-night via-night/50 to-night/10 sm:via-night/10" />
        <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-r from-night from-25% via-night/70 via-50% to-transparent to-75% sm:block" />
        <div className="relative mx-auto max-w-[56rem] px-4 pb-10 pt-6 sm:px-6 sm:pb-14">
          <Link href="/" className={`text-sm ${linkClass}`}>Volver al mapa</Link>
          <h1 className="mt-24 font-display text-6xl font-bold leading-[0.9] text-balance sm:mt-40 sm:text-8xl">Cruzar la siesta</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ash/90">
            Es plena tarde de enero y hay que cruzar Tucumán a pie. El camino más corto suele ser el más caliente: buscá la
            sombra, tomá agua y descansá en las plazas antes de que te dé un golpe de calor.
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-[56rem] px-4 pb-20 sm:px-6">
        <h2 className="sr-only">Niveles</h2>
        <Game />

        <h2 className="mt-14 font-display text-3xl font-bold leading-tight">Cómo se juega</h2>
        <div className="mt-4 grid gap-x-10 gap-y-6 leading-[1.7] text-ash/90 sm:grid-cols-2">
          <p>
            En la computadora, movete con WASD o las flechas, corré con Shift, mirá alrededor arrastrando con el mouse y pausá con
            Escape. En el celular, usá la palanca y el botón de correr.
          </p>
          <p>
            Correr ahorra tiempo, pero cansa más por cada metro, y si chocás a alguien perdés vida. A la sombra perdés un tercio de la vida que perdés al sol, y en las plazas
            la recuperás. Ganás una estrella por llegar, otra por llegar con la mitad de la vida y otra por hacerlo a tiempo.
          </p>
          <p className="sm:col-span-2">
            En la vereda te pueden demorar una vecina con ganas de charlar, un hincha, el de la rifa, un perro o unos changuitos con
            bombuchas. Los marca una flecha amarilla, que se pone roja cuando vienen hacia vos. Los que charlan no bajan a la calle, el
            perro se cansa si corrés y la bombucha se esquiva cambiando de dirección. La achilata demora, pero refresca.
          </p>
        </div>

        <h2 className="mt-14 font-display text-3xl font-bold leading-tight">Qué es real y qué no</h2>
        <p className="mt-4 max-w-2xl leading-[1.7] text-ash/90">
          Las calles y las plazas salen de OpenStreetMap, y el color del suelo es la temperatura que midió el satélite en los
          últimos veranos, la misma del <Link href="/" className={linkClass}>mapa</Link>. Es la temperatura de la superficie, no
          la del aire. La sombra sigue la posición del sol en enero.
        </p>
        <p className="mt-4 max-w-2xl leading-[1.7] text-ash/90">
          Los árboles, el tránsito, la gente, los personajes, las calles cortadas, el agua y casi todas las alturas de los edificios son inventados o
          estimados. La barra de vida es una regla del juego, no una medida médica, y una plaza real puede no tener sombra ni
          agua. En <Link href="/como-se-hizo" className={linkClass}>Cómo se hizo</Link> están las fuentes y los límites de los datos.
        </p>
        <p className="mt-8 text-sm text-mist">
          Mapa base: ©{" "}
          <a href="https://www.openstreetmap.org/copyright" className={linkClass}>colaboradores de OpenStreetMap</a>. Temperatura: Landsat 8 y 9, USGS.
        </p>
      </div>
    </main>
  );
}
