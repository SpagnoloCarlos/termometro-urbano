# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Mapa térmico del Gran San Miguel de Tucumán a partir de imágenes Landsat de todos los veranos desde 2014. Dos partes independientes que solo se comunican por archivos estáticos: `pipeline/` (Python) genera `web/public/data`, y `web/` (Next.js) los consume. No hay backend ni base de datos. Los datos generados están versionados, así que para trabajar en la web no hace falta correr el pipeline.

## Comandos

Web (desde `web/`, no hay `package.json` en la raíz):

```bash
npm install
npm run dev
npm run build
npm run lint
npx tsc --noEmit     # chequeo de tipos
npm test             # unitarios y controles de los datos (Vitest)
npx vitest run -t "hexValue"                      # un solo test
npm run test:e2e     # navegador (Playwright), sobre el build: correr antes npm run build
npx playwright test --project=escritorio -g "ubicación"
```

Pipeline (desde `pipeline/`):

```bash
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # Linux/macOS: .venv/bin/pip
.venv/Scripts/python -u build.py                # usa pipeline/cache si existe
.venv/Scripts/python -u build.py --sumar-verano # agrega el verano siguiente (desde el 20 de marzo) y escribe informe.md
.venv/Scripts/python -u build.py --refresh      # vuelve a bajar todo
.venv/Scripts/python juego.py                   # escenarios del juego; con --calor solo actualiza la temperatura
.venv/Scripts/python informe.py                 # compara los datos generados con el último commit
```

La primera corrida descarga cerca de 200 escenas y es lenta. El pipeline no tiene tests propios: `web/tests/unit/data.test.ts` controla los archivos que genera, así que después de regenerar datos hay que correr `npm test`.

La primera vez, Playwright necesita `npx playwright install chromium`. Los tests de navegador reemplazan el mapa base y el pronóstico por respuestas fijas.

## Flujo de trabajo

La rama principal es `master` y cada push ahí se publica solo en producción (Vercel), aunque fallen los controles. Por eso los cambios van en una rama con pull request: GitHub Actions corre lint, tests, build y navegador (`.github/workflows/ci.yml`), y Vercel arma un preview. Mergear con rebase (`gh pr merge --rebase --delete-branch`) cuando los controles estén en verde, y después verificar el sitio publicado.

Variable de entorno opcional: `NEXT_PUBLIC_SITE_URL` (URL canónica, sitemap e imágenes para redes; el valor por defecto está en `web/src/lib/site.ts`).

### Actualización anual

La lista de veranos sale de `meta.json` ya publicado; `--sumar-verano` agrega uno solo y no vuelve a consultar OpenStreetMap si hay caché. Pasos: rama nueva, `build.py --sumar-verano`, `juego.py --calor`, revisar `pipeline/informe.md` (ignorado por git) y resolver lo pendiente, `npm test`, build, tests de navegador y pull request con el informe como descripción. Para repetirlo, primero descartar los cambios de `web/public/data`: si no, toma el verano recién agregado como publicado. En una computadora sin `pipeline/cache` se baja todo de nuevo, incluidos los barrios de OpenStreetMap, que pueden haber cambiado.

`.github/workflows/recordatorio.yml` abre un issue con estos pasos cada 20 de marzo. GitHub desactiva las tareas programadas de un repositorio público después de 60 días sin actividad: si pasó, volver a activarla con `gh workflow enable recordatorio.yml`.

No escribir en la web la cantidad de veranos ni el último año: usar `meta.years`.

## Next.js 16

Leer `web/AGENTS.md` antes de escribir código de Next: esta versión tiene cambios incompatibles y la referencia válida es `web/node_modules/next/dist/docs/`. `next dev` regenera ese bloque de `AGENTS.md`, no borrarlo.

En `web/next.config.ts`:

- `reactStrictMode: false` es intencional: deck.gl intercalado con MapLibre no tolera el doble montaje ("WebGL context already attached").
- `cacheComponents` y `partialPrefetching` están activos.
- `htmlLimitedBots: /.*/` es intencional: sin eso, el título y la URL canónica de `/comparar` llegan en el `<body>` y Google no los toma.
- Tailwind 4 se integra con un loader de Turbopack, no con PostCSS. Los tokens de diseño están en `@theme` dentro de `globals.css`.
- `/data/*` se sirve con caché de un día en el navegador y una semana en la CDN. Armar esas URLs siempre con `dataUrl()`: agrega una huella del contenido, calculada al iniciar `dev` o `build`, para no mezclar código nuevo con datos viejos.

## Contrato de datos

`pipeline/build.py` escribe `meta.json`, `hexes.json`, `barrios.json`, `verdes.json`, `lst_<año>.webp` y `lst_actual.webp`. Los tipos correspondientes están a mano en `web/src/lib/thermal.ts` (con claves abreviadas: `t` temperatura, `y` serie por año, `p` prioridad de arbolado, `b` id de barrio, `a` anomalía, `n` NDVI, `tr` tendencia por década, `hx` cantidad de hexágonos). Un cambio de esquema hay que hacerlo en los dos lados.

Los mismos JSON llegan a la web por dos caminos:

- **Servidor, en build:** `lib/static-data.ts` (`server-only`) los importa para el texto de portada y `/como-se-hizo`.
- **Cliente:** `loadThermalData()` los pide por `fetch` a `/data` para el mapa interactivo.

Los años, los límites, la paleta y el rango de color salen de `meta.json`; no duplicarlos en la web.

### Reglas que no son evidentes

- **Ajuste climático:** las imágenes `lst_<año>` ya vienen ajustadas (LST - mediana urbana del año + mediana reciente), pero las series `y` de los JSON son valores crudos. Para mostrar un hexágono en un año dado usar `hexValue()`, que aplica el mismo ajuste. `BarrioCard` compara a propósito la serie cruda del barrio con la mediana cruda de la ciudad.
- **Año:** `year` en los componentes es un índice en `meta.years`, no el año; `null` significa promedio de los veranos recientes (`meta.recent`). El verano N va de diciembre de N-1 a febrero de N.
- **Mediciones por verano:** `meta.scenes` es el máximo de observaciones en un solo píxel y exagera; `meta.clearViews` es la mediana de la mancha urbana. Para hablar de confianza usar `yearViews()`. El umbral de "menos preciso" (`FEW_VIEWS`) también está escrito en `/como-se-hizo`.
- **Barrio y localidad:** `barrios.json` mezcla los dos (`kind`). Las localidades tienen id desde 10000, agregan los hexágonos urbanos en un radio de `r` anillos H3 y no tienen `rank`. Tampoco lo tienen los barrios con menos de `MIN_RANK_HEXES` hexágonos ni los que no tienen ninguno en la mancha urbana (`p` nulo): muestran su dato, pero sin puesto. Para armar rankings, filtrar por `rank !== undefined`.
- **Asignación de hexágonos:** `hex.b` es el barrio más cercano a menos de 1,5 km, mientras que los promedios de cada barrio usan 0,8 km (o un anillo alrededor del nodo si es chico). Lo resaltado en el mapa puede no coincidir con los hexágonos promediados.
- Los `id` de barrio dependen del orden de los resultados de OpenStreetMap y pueden cambiar con `--refresh`: son solo para cruzar `barrios.json` con `hexes.json`. El identificador público es `slug`, que sale del nombre (`assign_slugs()` en `build.py`) y se usa en las URLs. Para corregir cómo se muestra un nombre, usar `NAME_FIXES` en `build.py`, no editar el JSON. Un `slug` publicado no se puede perder: si desaparece, agregar la redirección en `web/src/lib/barrio-redirects.json`; los nuevos se suman a `web/tests/unit/published-slugs.json`. Los barrios repetidos en OpenStreetMap se quitan con `DUPLICATES`.
- **Espacios verdes:** `verdes.json` trae `places` y, por `slug` de barrio, los índices de los 3 más cercanos y del más cercano que sea al menos 1 °C más fresco que su entorno (`cooler`). La temperatura (`t`, `d`) existe solo desde 1 hectárea, porque en plazas chicas el satélite mide también las calles. No llamarlos "refugios": el dato no asegura sombra, agua ni que estén abiertos. El orden de `nearbyGreen()` numera tanto la lista como las marcas del mapa.
- `hexes.json` contiene solo la mancha urbana; el resto del territorio se ve en el raster.
- Si cambia la metodología en `build.py`, actualizar los textos de `web/src/app/como-se-hizo/page.tsx`: los umbrales y criterios están escritos ahí en prosa.

### Datos del juego

`pipeline/juego.py` escribe `juego_<1..5>.json` (tipo `LevelData` en `web/src/lib/game/world.ts`): metros locales, `x` hacia el este e `y` hacia el sur, con origen en la esquina noroeste de cada zona. Calles, plazas y calor son reales; lotes, casi todas las alturas y árboles son estimados con semilla fija. Cambiar los límites de una zona corre el origen, y con él todas las posiciones de `levels.ts`.

### Caché del pipeline

`pipeline/cache` se invalida solo por nombre de archivo. Si se cambian los límites, la resolución, el filtro de nubes o la máscara, correr con `--refresh`. `pixel_cells_r9.npy` ignora `--refresh`: si cambian los límites o `RES_DEG`, borrarlo a mano.

## Arquitectura de la interfaz

`components/Experience.tsx` es el dueño de todo el estado compartido (modo, año, barrio seleccionado, hover, foco de cámara) y lo pasa por props; el resto de los componentes no comparte estado entre sí. `ThermalMap` se carga con `dynamic` y `ssr: false` porque depende de WebGL.

El barrio, el verano y la vista se reflejan en la URL (`/?barrio=centro&verano=2020&vista=plantar`, ver `lib/url-state.ts`). La URL se lee al cargar los datos y se escribe desde `selectBarrio`, `setYear` y `setMode` de `Experience`: cambiar ese estado siempre por esas funciones. No usar `useSearchParams` ahí, porque sacaría el texto de portada del HTML prerenderizado.

Con `cacheComponents`, Next oculta la página anterior al navegar en vez de desmontarla: el estado se conserva y los efectos corren de nuevo al volver. deck.gl no sobrevive a eso, por lo que `Experience` descarta `data` al ocultarse para que el mapa se monte desde cero.

`/barrio/[slug]` se genera en build para todos los barrios y localidades. `dynamicParams` no existe con `cacheComponents`: un slug desconocido muestra la página de error, que en Vercel responde 404 pero con `next start` en local responde 200. Cada barrio tiene su imagen para redes (`opengraph-image.tsx`, con las tipografías de `web/assets/fonts`). Las demás páginas que definan su propio `openGraph` tienen que incluir `SOCIAL_IMAGE`, porque no heredan la imagen de la raíz.

`verification.google` en `app/layout.tsx` da acceso a Search Console: si se quita, se pierde la propiedad.

La portada tiene, debajo del mapa, contenido prerenderizado para buscadores (`AboutMap`). Los títulos de barrios y comparaciones usan `title.absolute` (sin el nombre del sitio) para no pasar de unos 60 caracteres; un test de navegador controla título, descripción y canónica de todo el sitemap. La fecha del sitemap es `meta.updated`, que escribe el pipeline.

`/comparar?a=<slug>&b=<slug>` se arma en el servidor en cada visita (es la única ruta que lee `searchParams`), para que el título de la vista previa lleve los dos barrios. Armar esas URLs con `comparePath()`; los slugs viejos se resuelven con `barrioByParam()`. Su imagen para redes sale de `/comparar/imagen`, que se genera al pedirla y queda un año en la CDN: la URL (`compareImagePath()`) lleva la versión de los datos, pero no la del diseño. El dibujo compartido con la imagen de cada barrio está en `lib/social-image.tsx`.

`/datos/barrios.csv` (`lib/open-data.ts`) es la descarga pública, con licencia ODbL: puede estar enlazada desde afuera, así que no cambiar su dirección ni renombrar o reordenar columnas; las nuevas van al final. Sus columnas se explican en `/como-se-hizo#descarga`.

En `ThermalMap.tsx`:

- Las capas de deck.gl (raster y hexágonos H3 extruidos) se dibujan dentro del contexto de MapLibre, debajo de las etiquetas (`beforeId`). Si un accessor depende de un valor nuevo, agregarlo a `updateTriggers` o la capa no se recalcula.
- Si el mapa no se puede crear (sin WebGL 2), `onUnavailable` hace que `Experience` muestre `NoMapNotice` y oculte lo que depende del mapa; el buscador, la ficha y el comparador de veranos siguen funcionando.
- `focus` lleva `key: Date.now()` para poder volver a volar al mismo barrio. Tocar el mapa selecciona sin mover la cámara; elegir desde el buscador o una lista sí la mueve.
- El `padding` de `flyTo` siempre debe ser un objeto completo: MapLibre lee `padding.top` aunque el valor sea `undefined`.
- La animación de entrada respeta `prefers-reduced-motion`, y los controles aparecen recién con `onIntroDone`.

### El juego (`/juego`)

- `lib/game/` tiene las reglas, sin gráficos ni React: `Simulation` avanza a paso fijo de 1/60 s sobre las grillas de 1 metro de `World`. `components/game/GameScene.ts` solo dibuja ese estado con three.js. La sombra que quita desgaste se calcula en `World.shaded()` y la que se ve, con el mapa de sombras: comparten la dirección de `sunAt()` y `CANOPY_HEIGHT`.
- La dificultad está en `levels.ts` (`drain`, `target`, `traffic`, `crowd`, `encounters`, agua, cortes; en `traffic`, `crowd` y `encounters`, un número más bajo significa más cantidad). `tests/unit/game.test.ts` juega cada nivel con un bot: planificando se consiguen tres estrellas, y del 2 al 5 correr por el camino más corto pierde. Después de tocar datos o reglas, correrlo; si falla tras `juego.py --calor`, ajustar `drain`.
- Hay cientos de vehículos (`traffic.ts`) y miles de peatones (`crowd.ts`), pero solo se calculan en detalle los cercanos, y `GameScene.drawMoving()` manda a la placa de video únicamente los que entran en cámara. Cualquier objeto móvil nuevo tiene que pasar por ahí.
- `encounters.ts` reparte las situaciones que hacen perder tiempo (vecina, hincha, rifa, achilata, perro, bombucha, naranjas), una cada `encounters` metros de vereda según el nivel. Para sumar una: `KINDS`, `HOLD` y `SIGHT` ahí, sus textos en `SITUATIONS` (`phrases.ts`) y su aspecto en `PROPS` y `WHO` (`GameScene.ts`). Todas se tienen que poder esquivar, y los que charlan (`talks()`) no bajan a la calle. Cada intento usa otra semilla, así que cambian de lugar.
- Lo que solo se muestra o suena (`bumped`, `honks`, `said`) queda en listas de `Simulation` que `Play` vacía en cada cuadro. Los avisos de texto salen de `MESSAGES` (por `events`) o del `message` de cada situación.
- Los vehículos no frenan: tocan bocina (`honk()`) a quien está en la calzada y a unos 2 segundos de ser alcanzado.
- Todo lo que dice la gente está en `lib/game/phrases.ts`, en tucumano, sin malas palabras y con hasta 50 caracteres para que entre en el globo. El globo es HTML sobre el canvas y sigue a la persona con `GameScene.screenAt()`.
- Al quedarse sin vida pasa por la fase `burning` (el personaje en llamas, `BURN_MS`) antes de `lost`. En las charlas la cámara gira con `aside`, aparte de `yaw`, porque `yaw` define hacia dónde se camina.
- Los efectos de sonido se generan con Web Audio en `sound.ts`, sin archivos.
- three.js se descarga recién al elegir un nivel (`Play` va con `dynamic`): no importarlo desde `Game.tsx` ni desde `lib/game`.
- Cada intento crea su canvas y al terminar libera el contexto WebGL. Al ocultarse la página se cierra la partida.
- El progreso se guarda en `localStorage` (`cruzar-la-siesta`). `window.__siesta` es el acceso de los tests de navegador a la partida.
- `public/juego-fondo.webp` y `public/juego-redes.jpg` son capturas del juego: si cambia mucho su aspecto, rehacerlas.
- Los consejos de la derrota salen del Ministerio de Salud (enlace en `Play.tsx`): no agregar recomendaciones médicas sin fuente.

El pronóstico (`HeatToday`) se pide a Open-Meteo directamente desde el navegador, sin clave. Mide temperatura del aire; el resto del sitio muestra temperatura de superficie. Mantener esa distinción en los textos.

La interfaz, los comentarios y los mensajes de commit están en español rioplatense (voseo); los números se formatean con `fmt()` y `signed()` (es-AR).
