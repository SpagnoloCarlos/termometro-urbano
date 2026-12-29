# Termómetro Urbano Tucumán

Mapa térmico del Gran San Miguel de Tucumán: cuánto se calienta el suelo de cada barrio en verano, medido con imágenes satelitales Landsat de todos los veranos desde 2014.

**[Ver el mapa](https://termometro-tucuman.vercel.app)** · [Cómo se hizo](https://termometro-tucuman.vercel.app/como-se-hizo)

## Qué se puede hacer

- Buscar un barrio o localidad, o usar tu ubicación, y ver su temperatura de superficie, su vegetación y cómo cambió año a año.
- Ordenar todos los barrios por calor, vegetación, tendencia o prioridad de arbolado.
- Abrir la página de cada barrio, con sus datos verano por verano, sus vecinos y los espacios verdes más cercanos.
- Comparar dos barrios y compartir el resultado con su propia imagen.
- Compartir un barrio, con su propia imagen de vista previa, o el mapa con el verano y la vista elegidos.
- Recorrer los veranos con la línea de tiempo y comparar dos años lado a lado. Los veranos con pocas mediciones se marcan como menos precisos.
- Ver **dónde plantar**: los barrios donde más falta hace arbolado (mucho calor y poca vegetación).
- Consultar el pronóstico de hoy con el nivel de riesgo por calor.
- Jugar a [Cruzar la siesta](https://termometro-tucuman.vercel.app/juego): un juego 3D en calles reales de Tucumán, con cinco niveles, en el que hay que buscar sombra y plazas para no sufrir un golpe de calor.
- Descargar los [datos por barrio](https://termometro-tucuman.vercel.app/datos/barrios.csv) en una planilla.

## El juego: Cruzar la siesta

Hay que cruzar cinco zonas reales de la ciudad, de Yerba Buena al Parque 9 de Julio, en plena tarde de enero y antes de que se acabe la vida.

- **El calor manda:** el desgaste depende de la temperatura del suelo medida por satélite, de la sombra y de si se corre. En las plazas se recupera vida, y desde el segundo nivel hay botellas de agua.
- **Tránsito:** autos y colectivos no frenan, pero tocan bocina a quien está en la calle.
- **Peatones:** no se corren. A quien se los lleva por delante le contestan con frases tucumanas.
- **Situaciones al azar:** una vecina con ganas de charlar, un hincha, el de la rifa, el achilatero, un perro, bombuchas y naranjas agrias en la vereda. Demoran, y todas se pueden esquivar.
- **Estrellas:** una por llegar, otra por llegar con la mitad de la vida y otra por hacerlo a tiempo.

Las calles, las plazas y el calor son reales; los árboles, la gente y casi todas las alturas son estimados o inventados. Se juega con teclado y mouse, o con controles táctiles en el celular.

## Cómo funciona

El proyecto tiene dos partes:

| Carpeta | Qué hace | Tecnología |
| --- | --- | --- |
| `pipeline/` | Descarga las escenas Landsat de cada verano, enmascara nubes, calcula la mediana por píxel y la agrega en hexágonos H3. Genera los archivos de `web/public/data`. | Python, rasterio, pystac-client, Microsoft Planetary Computer, h3 |
| `web/` | El mapa interactivo en 3D y la página de metodología. | Next.js 16, React 19, MapLibre, deck.gl, three.js (el juego), Tailwind CSS |

La metodología completa (fuentes, ajuste climático entre años, criterio de zona urbana, limitaciones) está en la página [Cómo se hizo](https://termometro-tucuman.vercel.app/como-se-hizo).

## Correrlo localmente

```bash
cd web
npm install
npm run dev
```

Los datos ya procesados están en `web/public/data`, así que no hace falta correr el pipeline para usar el mapa.

Para regenerar los datos:

```bash
cd pipeline
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # en Linux/macOS: .venv/bin/pip
.venv/Scripts/python -u build.py
```

La primera corrida descarga cerca de 200 escenas y puede tardar bastante. Los resultados intermedios quedan en `pipeline/cache`.

### Sumar un verano

Desde el 20 de marzo, cuando el verano ya está completo:

```bash
cd pipeline
.venv/Scripts/python -u build.py --sumar-verano
```

Baja solo las imágenes del verano nuevo, regenera los datos y escribe `pipeline/informe.md` con lo que cambió y lo que hay que resolver antes de publicar.

## Tests

```bash
cd web
npm test                          # funciones y datos
npx playwright install chromium   # solo la primera vez
npm run build && npm run test:e2e # navegador
```

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | URL pública del sitio, para la URL canónica, el sitemap y las imágenes para redes. Por defecto `https://termometro-tucuman.vercel.app`. |

## Fuentes de datos

- Landsat 8 y 9, Collection 2 Level-2 (USGS, dominio público), vía Microsoft Planetary Computer.
- ESA WorldCover 2021 (CC BY 4.0).
- OpenStreetMap, nombres de barrios y localidades (ODbL).
- Open-Meteo, pronóstico (CC BY 4.0).
- Mapa base de CARTO.

## Licencia de los datos

Los datos de `web/public/data` y la [planilla de barrios](https://termometro-tucuman.vercel.app/datos/barrios.csv) se publican con la licencia [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), la misma de OpenStreetMap. La licencia no incluye el código.

## Autor

Hecho por [Carlos Spagnolo](https://carlos-spagnolo.vercel.app/).
