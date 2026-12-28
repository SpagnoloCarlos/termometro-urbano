"""
Pipeline de datos de Termómetro Urbano Tucumán.

1. Para cada verano (dic-feb) desde 2014 baja las escenas Landsat 8/9 Collection 2 Level-2
   de Microsoft Planetary Computer, enmascara nubes con QA_PIXEL y calcula la mediana
   por píxel de la temperatura de superficie (LST, banda ST_B10) y del NDVI.
2. Agrega los valores en una grilla hexagonal H3 (resolución 9, ~0,1 km² por celda).
3. Asigna a cada hexágono el barrio más cercano (nodos place=* de OpenStreetMap).
4. Exporta a ../web/public/data:
   - lst_<año>.webp     capa térmica coloreada por año
   - hexes.json         valores por hexágono (LST por año, NDVI, anomalía, tendencia, prioridad)
   - barrios.json       resumen por barrio para el buscador
   - verdes.json        plazas y parques, y los más cercanos a cada barrio
   - meta.json          límites, años, escala de color y medianas de la ciudad

Uso:  python build.py                 (usa caché en ./cache si existe)
      python build.py --sumar-verano  (agrega el verano que sigue al último publicado y escribe informe.md)
      python build.py --refresh       (vuelve a bajar todo)
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import h3
import numpy as np
import planetary_computer
import pystac_client
import rasterio
import requests
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polygonize, unary_union

# ---------------------------------------------------------------- configuración
WEST, SOUTH, EAST, NORTH = -65.36, -26.92, -65.12, -26.72  # Gran Tucumán
RES_DEG = 0.0003  # ~30 m
WIDTH = round((EAST - WEST) / RES_DEG)
HEIGHT = round((NORTH - SOUTH) / RES_DEG)
TRANSFORM = from_bounds(WEST, SOUTH, EAST, NORTH, WIDTH, HEIGHT)

FIRST_YEAR = 2014  # año = verano que termina en febrero de ese año
RECENT_COUNT = 3  # veranos que se promedian para el "estado actual"
READY = (3, 20)  # mes y día desde los que un verano está completo: USGS tarda unas semanas en publicar la versión final
SKIP_SCENES: set[str] = set()  # ids de escenas que no se pueden leer ni reintentando
MAX_CLOUD = 60
H3_RES = 9
MIN_RANK_HEXES = 3  # con menos hexágonos el promedio es poco confiable: el barrio no entra en el ranking
LST_RANGE = (26.0, 52.0)  # rango de la escala de color en °C

ROOT = Path(__file__).parent
CACHE = ROOT / "cache"
OUT = ROOT.parent / "web" / "public" / "data"


def select_years(published: list[int], add: bool, today: date) -> list[int]:
    """Los veranos ya publicados y, si se pide, el que sigue. No depende solo de la fecha para que
    regenerar los datos por otro motivo no sume un verano sin querer."""
    last = published[-1] + add
    ready = date(last, *READY)
    if add and today < ready:
        sys.exit(f"El verano {last - 1}-{last} todavía no está completo. Se puede sumar desde el {ready:%d/%m/%Y}.")
    return list(range(FIRST_YEAR, last + 1))


ADD_SUMMER = "--sumar-verano" in sys.argv
YEARS = select_years(json.loads((OUT / "meta.json").read_text(encoding="utf-8"))["years"], ADD_SUMMER, date.today())
RECENT = YEARS[-RECENT_COUNT:]

os.environ.update(
    GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
    CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif,.TIF",
    GDAL_HTTP_MAX_RETRY="4",
    GDAL_HTTP_RETRY_DELAY="2",
    VSI_CACHE="TRUE",
)

# Paleta "cámara térmica": violeta profundo -> magenta -> naranja -> amarillo -> blanco
THERMAL_STOPS = [
    (0.00, (13, 8, 40)),
    (0.20, (60, 15, 110)),
    (0.40, (150, 30, 130)),
    (0.60, (230, 70, 80)),
    (0.78, (250, 150, 40)),
    (0.92, (252, 225, 90)),
    (1.00, (255, 255, 220)),
]


# ---------------------------------------------------------------- lectura satelital
def read_band(href: str, resampling: Resampling) -> np.ndarray:
    with rasterio.open(href) as src, WarpedVRT(
        src,
        crs="EPSG:4326",
        transform=TRANSFORM,
        width=WIDTH,
        height=HEIGHT,
        resampling=resampling,
        nodata=0,
    ) as vrt:
        return vrt.read(1)


def process_item(item) -> tuple[np.ndarray, np.ndarray] | None:
    """Devuelve (lst °C, ndvi) con NaN donde hay nubes o falta dato, o None si casi no hay dato."""
    for attempt in range(3):
        try:
            a = item.assets
            qa = read_band(a["qa_pixel"].href, Resampling.nearest)
            st = read_band(a["lwir11"].href, Resampling.bilinear).astype(np.float32)
            red = read_band(a["red"].href, Resampling.bilinear).astype(np.float32)
            nir = read_band(a["nir08"].href, Resampling.bilinear).astype(np.float32)
            break
        except Exception as exc:  # corte de red, token vencido o escena corrupta
            print(f"    ! {item.id}: {exc}")
            time.sleep(5 * (attempt + 1))
    else:
        # No seguir sin ella: quedaría guardado en la caché un verano incompleto
        raise RuntimeError(f"No se pudo leer {item.id}. Volvé a correr el pipeline o, si está rota, agregala a SKIP_SCENES.")

    clear = ((qa >> 6) & 1).astype(bool)  # bit 6 = cielo despejado
    bad = (qa == 0) | ((qa & 1) == 1) | ((qa >> 1) & 1).astype(bool) | ((qa >> 3) & 1).astype(bool) | ((qa >> 4) & 1).astype(bool)
    valid = clear & ~bad & (st > 0) & (red > 0) & (nir > 0)

    lst = st * 0.00341802 + 149.0 - 273.15
    red = red * 0.0000275 - 0.2
    nir = nir * 0.0000275 - 0.2
    with np.errstate(divide="ignore", invalid="ignore"):
        ndvi = (nir - red) / (nir + red)

    valid &= (lst > -10) & (lst < 75) & np.isfinite(ndvi)
    lst[~valid] = np.nan
    ndvi[~valid] = np.nan
    if valid.mean() < 0.05:
        return None
    return lst, ndvi


def composite_year(catalog, year: int) -> dict:
    cache_file = CACHE / f"composite_{year}.npz"
    if cache_file.exists() and "--refresh" not in sys.argv:
        d = np.load(cache_file)
        return {k: d[k] for k in d.files}

    items = list(
        catalog.search(
            collections=["landsat-c2-l2"],
            bbox=[WEST, SOUTH, EAST, NORTH],
            datetime=f"{year - 1}-12-01/{year}-02-28",
            query={"platform": {"in": ["landsat-8", "landsat-9"]}, "eo:cloud_cover": {"lt": MAX_CLOUD}},
        ).items()
    )
    items = [i for i in items if i.id not in SKIP_SCENES]
    print(f"  {year}: {len(items)} escenas")
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = [r for r in pool.map(process_item, items) if r is not None]
    print(f"  {year}: {len(results)} escenas útiles")
    if not results:
        raise RuntimeError(f"No hay escenas útiles para el verano {year}")

    lst_stack = np.stack([r[0] for r in results])
    ndvi_stack = np.stack([r[1] for r in results])
    with np.errstate(all="ignore"):
        import warnings

        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            out = {
                "lst": np.nanmedian(lst_stack, axis=0).astype(np.float32),
                "ndvi": np.nanmedian(ndvi_stack, axis=0).astype(np.float32),
                "count": np.sum(np.isfinite(lst_stack), axis=0).astype(np.uint8),
            }
    CACHE.mkdir(exist_ok=True)
    np.savez_compressed(cache_file, **out)
    return out


# ---------------------------------------------------------------- salida raster
def colorize(lst: np.ndarray) -> Image.Image:
    lo, hi = LST_RANGE
    t = np.clip((lst - lo) / (hi - lo), 0, 1)
    rgba = np.zeros((*lst.shape, 4), dtype=np.uint8)
    for (p0, c0), (p1, c1) in zip(THERMAL_STOPS, THERMAL_STOPS[1:]):
        m = (t >= p0) & (t <= p1)
        f = ((t[m] - p0) / (p1 - p0))[:, None]
        rgba[m, :3] = (np.array(c0) * (1 - f) + np.array(c1) * f).astype(np.uint8)
    # Borde desvanecido para que el recorte rectangular no se note sobre el mapa
    h, w = lst.shape
    fy = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / (h * 0.12), 0, 1)
    fx = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / (w * 0.12), 0, 1)
    feather = np.outer(fy, fx)
    feather = feather * feather * (3 - 2 * feather)  # smoothstep
    rgba[..., 3] = np.where(np.isfinite(lst), 255 * feather, 0).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def save_webp(img: Image.Image, name: str):
    """WebP con transparencia: ~10 veces más liviano que PNG para estas imágenes."""
    img.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)


# ---------------------------------------------------------------- barrios OSM
def normalize(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    for prefix in ("barrio ", "b° ", "bo "):
        if s.startswith(prefix):
            s = s[len(prefix):]
    return " ".join(s.split())


# Nombres que en OpenStreetMap están sin tildes o con mayúsculas irregulares.
# Solo cambia cómo se muestran: el slug ignora tildes y mayúsculas, así que las URLs no cambian.
NAME_FIXES = {
    "11 de marzo": "11 de Marzo",
    "24 de septiembre": "24 de Septiembre",
    "Aguas corrientes": "Aguas Corrientes",
    "Ampliacion Barrio Belgrano": "Ampliación Barrio Belgrano",
    "Barrio 200 viviendas": "Barrio 200 Viviendas",
    "Barrio 600 VIVIENDAS LOMAS DE TAFI": "Barrio 600 Viviendas Lomas de Tafí",
    "Barrio Los Apostoles": "Barrio Los Apóstoles",
    "Barrio de Psicologos": "Barrio de Psicólogos",
    "Ejercito Argentino": "Ejército Argentino",
    "El Grafico 2": "El Gráfico 2",
    "Grafico II": "Gráfico II",
    "Los Platanos": "Los Plátanos",
    "Mutual policial": "Mutual Policial",
    "Prospero Mena": "Próspero Mena",
    "San Jose": "San José",
}


# Barrios cargados dos veces en OpenStreetMap con nombres distintos. Al quitar uno que ya tenía página,
# agregar su redirección en web/src/lib/barrio-redirects.json.
DUPLICATES = {"Vial 1"}  # es "Vial I", a unos 50 metros


def assign_slugs(barrios: list[dict]):
    """Identificador público de cada barrio, usado en las URLs (/barrio/<slug>).

    Sale del nombre y no del orden de OpenStreetMap, para que un enlace compartido siga
    funcionando al regenerar los datos. Si dos nombres coinciden, el segundo suma su localidad."""
    used: set[str] = set()
    for b in sorted(barrios, key=lambda b: (b["name"], b["lat"], b["lon"])):
        base = re.sub(r"[^a-z0-9]+", "-", normalize(b["name"])).strip("-") or "barrio"
        slug = base
        if slug in used:
            suffix = re.sub(r"[^a-z0-9]+", "-", normalize(b["town"] or "localidad")).strip("-")
            base = slug = f"{base}-{suffix}"
        k = 2
        while slug in used:
            slug = f"{base}-{k}"
            k += 1
        used.add(slug)
        b["slug"] = slug


def fetch_places() -> list[dict]:
    cache_file = CACHE / "places.json"
    if cache_file.exists() and "--refresh" not in sys.argv:
        return json.loads(cache_file.read_text(encoding="utf-8"))

    q = f"""[out:json][timeout:90];
    (
      node["place"~"suburb|neighbourhood|quarter|town|village|city"]({SOUTH},{WEST},{NORTH},{EAST});
      way["place"~"suburb|neighbourhood|quarter"]({SOUTH},{WEST},{NORTH},{EAST});
    );
    out tags center;"""
    r = overpass(q)
    places, seen = [], set()
    for e in r.json()["elements"]:
        name = e.get("tags", {}).get("name")
        if not name:
            continue
        lat = e.get("lat") or e.get("center", {}).get("lat")
        lon = e.get("lon") or e.get("center", {}).get("lon")
        key = normalize(name)
        if key in seen:
            continue
        seen.add(key)
        kind = e["tags"]["place"]
        name = name.replace("BARRIO ", "Barrio ").replace("B° ", "Barrio ")
        places.append({"name": name, "lat": lat, "lon": lon, "kind": kind})
    CACHE.mkdir(exist_ok=True)
    cache_file.write_text(json.dumps(places, ensure_ascii=False, indent=1), encoding="utf-8")
    return places


def overpass(q: str):
    mirrors = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
    ]
    r = None
    for attempt in range(6):
        url = mirrors[attempt % len(mirrors)]
        try:
            r = requests.post(url, data={"data": q}, headers={"User-Agent": "termometro-urbano/0.1"}, timeout=180)
            r.raise_for_status()
            break
        except requests.RequestException as exc:
            print(f"    Overpass {url} falló ({exc}), reintentando...")
            r = None
    if r is None:
        raise RuntimeError("No se pudo consultar Overpass")
    return r


def builtup_fraction(catalog) -> np.ndarray:
    """Fracción construida por píxel (0/1) según ESA WorldCover 10 m (clase 50 = construido)."""
    cache_file = CACHE / "worldcover_built.npy"
    if cache_file.exists() and "--refresh" not in sys.argv:
        return np.load(cache_file)
    items = list(catalog.search(collections=["esa-worldcover"], bbox=[WEST, SOUTH, EAST, NORTH]).items())
    items.sort(key=lambda i: i.properties.get("esa_worldcover:product_version", ""), reverse=True)
    built = np.zeros((HEIGHT, WIDTH), dtype=np.float32)
    seen = np.zeros((HEIGHT, WIDTH), dtype=bool)
    for item in items:  # el más nuevo primero; los siguientes solo rellenan huecos
        lc = read_band(item.assets["map"].href, Resampling.nearest)
        fill = (lc > 0) & ~seen
        built[fill] = (lc[fill] == 50)
        seen |= lc > 0
    built[~seen] = np.nan
    np.save(cache_file, built)
    return built


def urban_cells(cells: np.ndarray, built_hex: np.ndarray) -> set[str]:
    """Hexágonos con al menos 20 % de superficie construida, con cierre morfológico
    (2 anillos) para incluir parques y plazas internas, que son justamente las islas frescas."""
    universe = set(cells.tolist())
    s = {c for c, f in zip(cells, built_hex) if np.isfinite(f) and f >= 0.2}
    for _ in range(2):  # dilatar
        s = {n for c in s for n in h3.grid_disk(c, 1) if n in universe}
    for _ in range(2):  # erosionar
        s = {c for c in s if all(n in s or n not in universe for n in h3.grid_disk(c, 1))}
    # Descartar manchas sueltas (galpones, silos) de menos de 8 hexágonos
    keep, pending = set(), set(s)
    while pending:
        comp, stack = set(), [pending.pop()]
        while stack:
            c = stack.pop()
            comp.add(c)
            for n in h3.grid_disk(c, 1):
                if n in pending:
                    pending.discard(n)
                    stack.append(n)
        if len(comp) >= 8:
            keep |= comp
    return keep


# ---------------------------------------------------------------- espacios verdes
GREEN_MIN_M2 = 1_000  # más chico que esto suele ser un cantero o una plazoleta
GREEN_TEMP_MIN_M2 = 10_000  # el sensor térmico tiene ~100 m de detalle: en plazas chicas mide también las calles
GREEN_COOLER = -1.0  # °C respecto del entorno para considerarlo claramente más fresco
GREEN_MAX_M = 5_000  # más lejos ya no es "cercano"
M_PER_LAT = 110_800
M_PER_LON = 111_320 * math.cos(math.radians((SOUTH + NORTH) / 2))


def fetch_green() -> list[dict]:
    """Plazas y parques de OpenStreetMap, sin los de acceso privado: [{name, geom}]."""
    cache_file = CACHE / "green.json"
    if cache_file.exists() and "--refresh" not in sys.argv:
        elements = json.loads(cache_file.read_text(encoding="utf-8"))["elements"]
    else:
        box = f"({SOUTH},{WEST},{NORTH},{EAST})"
        q = f"""[out:json][timeout:90];
        (
          way["leisure"~"^(park|garden)$"]{box};
          relation["leisure"~"^(park|garden)$"]{box};
          way["place"="square"]{box};
          way["landuse"="village_green"]{box};
        );
        out geom;"""
        data = overpass(q).json()
        cache_file.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        elements = data["elements"]

    def rings(members, inner: bool):
        lines = [
            LineString([(p["lon"], p["lat"]) for p in m["geometry"]])
            for m in members
            if (m.get("role") == "inner") == inner and len(m.get("geometry") or []) > 1
        ]
        return unary_union(list(polygonize(unary_union(lines)))) if lines else Polygon()

    green = []
    for e in elements:
        tags = e.get("tags", {})
        name = tags.get("name")
        is_green = (
            tags.get("leisure") in ("park", "garden")
            or tags.get("place") == "square"
            or tags.get("landuse") == "village_green"
        )
        if not is_green or tags.get("access") in ("private", "no", "customers") or "club" in (name or "").lower():
            continue
        if e["type"] == "way":
            pts = [(p["lon"], p["lat"]) for p in e.get("geometry", [])]
            geom = Polygon(pts).buffer(0) if len(pts) > 3 and pts[0] == pts[-1] else Polygon()
        elif e["type"] == "relation":
            geom = rings(e["members"], False).difference(rings(e["members"], True))
        else:
            continue
        area = geom.area * M_PER_LON * M_PER_LAT
        if area >= GREEN_MIN_M2:
            green.append({"name": name, "geom": geom, "area": area})

    # Un mismo lugar puede estar cargado dos veces: queda el más grande
    green.sort(key=lambda g: -g["area"])
    unique: list[dict] = []
    for g in green:
        if not any(g["geom"].intersection(u["geom"]).area > 0.5 * g["geom"].area for u in unique):
            unique.append(g)
    return unique


def green_spaces(barrios: list[dict], lst: np.ndarray) -> dict:
    """Espacios verdes y, para cada barrio, los 3 más cercanos y el más cercano claramente más fresco que su entorno."""

    def mask(geom):
        return ~geometry_mask([geom], (HEIGHT, WIDTH), TRANSFORM)

    green, places = fetch_green(), []
    for g in green:
        p = g["geom"].representative_point()
        place = {"name": g["name"], "lat": round(p.y, 5), "lon": round(p.x, 5), "ha": round(g["area"] / 10_000, 1)}
        if g["area"] >= GREEN_TEMP_MIN_M2:
            inside = mask(g["geom"])
            around = mask(g["geom"].buffer(150 / M_PER_LAT)) & ~inside
            t = float(np.nanmean(lst[inside]))
            place |= {"t": r1(t), "d": r1(t - float(np.nanmean(lst[around])))}
        places.append(place)

    metric = [scale(g["geom"], M_PER_LON, M_PER_LAT, origin=(0, 0)) for g in green]
    near = {}
    for b in barrios:
        center = Point(b["lon"] * M_PER_LON, b["lat"] * M_PER_LAT)
        by_distance = sorted((geom.distance(center), i) for i, geom in enumerate(metric))
        by_distance = [(i, int(round(m, -1))) for m, i in by_distance if m <= GREEN_MAX_M]
        cooler = next(((i, m) for i, m in by_distance if places[i].get("d", 0) <= GREEN_COOLER), None)
        near[b["slug"]] = {"closest": by_distance[:3], "cooler": cooler}
    return {"places": places, "near": near}


# ---------------------------------------------------------------- agregación H3
def pixel_cells() -> np.ndarray:
    """Índice H3 (como string) de cada píxel, aplanado."""
    cache_file = CACHE / f"pixel_cells_r{H3_RES}.npy"
    if cache_file.exists():
        return np.load(cache_file, allow_pickle=True)
    rows, cols = np.mgrid[0:HEIGHT, 0:WIDTH]
    lons = WEST + (cols + 0.5) * RES_DEG
    lats = NORTH - (rows + 0.5) * RES_DEG
    cells = np.array(
        [h3.latlng_to_cell(la, lo, H3_RES) for la, lo in zip(lats.ravel(), lons.ravel())],
        dtype=object,
    )
    np.save(cache_file, cells, allow_pickle=True)
    return cells


def aggregate(values: np.ndarray, inv: np.ndarray, n: int) -> np.ndarray:
    v = values.ravel()
    ok = np.isfinite(v)
    s = np.bincount(inv[ok], weights=v[ok], minlength=n)
    c = np.bincount(inv[ok], minlength=n)
    with np.errstate(invalid="ignore", divide="ignore"):
        return np.where(c > 20, s / np.maximum(c, 1), np.nan)


def haversine_km(lat1, lon1, lat2, lon2):
    p = math.pi / 180
    a = 0.5 - np.cos((lat2 - lat1) * p) / 2 + np.cos(lat1 * p) * np.cos(lat2 * p) * (1 - np.cos((lon2 - lon1) * p)) / 2
    return 12742 * np.arcsin(np.sqrt(a))


def r1(x):
    return None if x is None or not np.isfinite(x) else round(float(x), 1)


def r2(x):
    return None if x is None or not np.isfinite(x) else round(float(x), 2)


# ---------------------------------------------------------------- main
def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("lst_*.png"):  # formato anterior
        old.unlink()
    CACHE.mkdir(exist_ok=True)

    catalog = pystac_client.Client.open(
        "https://planetarycomputer.microsoft.com/api/stac/v1",
        modifier=planetary_computer.sign_inplace,
    )

    print("1/4 Compuestos satelitales por verano")
    comps = {y: composite_year(catalog, y) for y in YEARS}

    print("2/4 Rasters PNG")
    with np.errstate(all="ignore"):
        import warnings

        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            recent_lst = np.nanmean(np.stack([comps[y]["lst"] for y in RECENT]), axis=0)
            recent_ndvi = np.nanmean(np.stack([comps[y]["ndvi"] for y in RECENT]), axis=0)
    save_webp(colorize(recent_lst), "lst_actual")

    print("3/4 Agregación hexagonal")
    cells = pixel_cells()
    uniq, inv = np.unique(cells, return_inverse=True)
    n = len(uniq)
    hex_lst = {y: aggregate(comps[y]["lst"], inv, n) for y in YEARS}
    hex_now = aggregate(recent_lst, inv, n)
    hex_ndvi = aggregate(recent_ndvi, inv, n)
    built_hex = aggregate(builtup_fraction(catalog), inv, n)
    urban_set = urban_cells(uniq, built_hex)
    is_urban = np.array([c in urban_set for c in uniq])
    # Referencia "típica": mediana de la mancha urbana (no del campo que la rodea)
    recent_median = float(np.nanmedian(hex_now[is_urban]))
    city_median = {y: float(np.nanmedian(hex_lst[y][is_urban])) for y in YEARS}

    # Imágenes por año ajustadas por el clima de cada verano: se desplaza cada año para que su
    # mediana urbana coincida con la reciente. Así comparar años muestra el efecto de la ciudad
    # (expansión, pérdida de verde) y no si ese verano fue más caluroso o más nublado.
    for y in YEARS:
        save_webp(colorize(comps[y]["lst"] - city_median[y] + recent_median), f"lst_{y}")

    # Tendencia relativa: anomalía (hex - mediana de la ciudad) por año, regresión lineal
    years = np.array(YEARS, dtype=float)
    anom = np.stack([hex_lst[y] - city_median[y] for y in YEARS])  # (años, n)
    trend = np.full(n, np.nan)
    for i in range(n):
        m = np.isfinite(anom[:, i])
        if m.sum() >= 8:
            trend[i] = np.polyfit(years[m], anom[m, i], 1)[0] * 10  # °C por década

    # Barrio más cercano a cada hexágono
    places = [
        {**p, "name": NAME_FIXES.get(p["name"], p["name"])}
        for p in fetch_places()
        if p["name"] not in DUPLICATES
    ]
    neigh = [p for p in places if p["kind"] in ("neighbourhood", "suburb", "quarter")]
    towns = [p for p in places if p["kind"] in ("town", "village", "city")]
    plat = np.array([p["lat"] for p in neigh])
    plon = np.array([p["lon"] for p in neigh])

    centers = np.array([h3.cell_to_latlng(c) for c in uniq])
    hex_place, hex_dist = [], np.zeros(n)
    for i, (la, lo) in enumerate(centers):
        d = haversine_km(la, lo, plat, plon)
        j = int(np.argmin(d))
        hex_place.append(j)
        hex_dist[i] = d[j]

    urban = is_urban & np.isfinite(hex_now) & np.isfinite(hex_ndvi)

    # Prioridad de arbolado: calor relativo alto y poco verde, solo en zona urbana (0-100)
    z_lst = (hex_now - np.nanmean(hex_now[urban])) / np.nanstd(hex_now[urban])
    z_green = (np.nanmean(hex_ndvi[urban]) - hex_ndvi) / np.nanstd(hex_ndvi[urban])
    raw = 0.6 * z_lst + 0.4 * z_green
    pr = np.full(n, np.nan)
    lo_, hi_ = np.nanpercentile(raw[urban], [5, 99])
    pr[urban] = np.clip((raw[urban] - lo_) / (hi_ - lo_), 0, 1) * 100

    # Solo se exportan los hexágonos de la mancha urbana y los campos que usa la web:
    # el resto del territorio se ve en las imágenes y los barrios ya traen sus agregados.
    hexes = []
    for i, cid in enumerate(uniq):
        if not (is_urban[i] and np.isfinite(hex_now[i])):
            continue
        hexes.append(
            {
                "h": cid,
                "t": r1(hex_now[i]),
                "y": [r1(hex_lst[y][i]) for y in YEARS],
                "p": None if not np.isfinite(pr[i]) else int(round(pr[i])),
                "b": hex_place[i] if hex_dist[i] < 1.5 else None,
            }
        )

    print("4/4 Resumen por barrio y localidad")

    def summary(id_, p, idx, kind, town, radius=None):
        t = float(np.nanmean(hex_now[idx]))
        return {
            "id": id_,
            "name": p["name"],
            "kind": kind,
            "lat": round(p["lat"], 5),
            "lon": round(p["lon"], 5),
            "town": town,
            "t": r1(t),
            "a": r1(t - recent_median),
            "n": r2(np.nanmean(hex_ndvi[idx])),
            "tr": r2(np.nanmean(trend[idx])),
            "p": None if np.all(np.isnan(pr[idx])) else int(round(np.nanmean(pr[idx]))),
            "y": [r1(np.nanmean([hex_lst[y][i] for i in idx])) for y in YEARS],
            "hx": len(idx),
            **({"r": radius} if radius else {}),
        }

    barrios = []
    for j, p in enumerate(neigh):
        idx = [i for i in range(n) if hex_place[i] == j and hex_dist[i] < 0.8 and np.isfinite(hex_now[i])]
        if len(idx) < 2:
            # barrio chico: tomar el anillo de hexágonos alrededor del nodo
            ring = set(h3.grid_disk(h3.latlng_to_cell(p["lat"], p["lon"], H3_RES), 2))
            idx = [i for i, c in enumerate(uniq) if c in ring and np.isfinite(hex_now[i])]
        if idx:
            barrios.append(summary(j, p, idx, "barrio", haversine_town(p, towns)))

    # Localidades (Yerba Buena, Tafí Viejo, etc.): hexágonos urbanos en un radio de ~1 km
    TOWN_RING = 5
    for k, p in enumerate(t for t in towns if t["kind"] in ("town", "village")):
        ring = set(h3.grid_disk(h3.latlng_to_cell(p["lat"], p["lon"], H3_RES), TOWN_RING))
        idx = [i for i, c in enumerate(uniq) if c in ring and is_urban[i] and np.isfinite(hex_now[i])]
        if len(idx) >= 5:
            barrios.append(summary(10000 + k, p, idx, "localidad", None, TOWN_RING))

    barrios.sort(key=lambda b: -b["t"])
    # Sin prioridad de arbolado = sin ningún hexágono en la mancha urbana: el dato es del campo que rodea al barrio
    ranked = [b for b in barrios if b["kind"] == "barrio" and b["hx"] >= MIN_RANK_HEXES and b["p"] is not None]
    for rank, b in enumerate(ranked, 1):
        b["rank"] = rank
    assign_slugs(barrios)

    green = green_spaces(barrios, recent_lst)

    meta = {
        "bounds": [WEST, SOUTH, EAST, NORTH],
        "years": YEARS,
        "recent": RECENT,
        "lstRange": LST_RANGE,
        "palette": THERMAL_STOPS,
        "h3Res": H3_RES,
        "cityMedian": {str(y): round(v, 1) for y, v in city_median.items()},
        "yearImages": "ajustadas por clima: lst - mediana urbana del año + mediana reciente",
        "recentMedian": round(recent_median, 1),
        # Escenas con dato por verano (máximo de observaciones válidas en un mismo píxel)
        "scenes": {str(y): int(comps[y]["count"].max()) for y in YEARS},
        # Veces que se midió un lugar típico de la ciudad: es menor, porque cada escena tiene nubes en otra parte
        "clearViews": {str(y): int(np.median(comps[y]["count"].ravel()[is_urban[inv]])) for y in YEARS},
        "acquisitionLocalTime": "11:15",
        "barrioCount": sum(b["kind"] == "barrio" for b in barrios),
        "rankedCount": len(ranked),
        "updated": date.today().isoformat(),  # para el sitemap y los datos estructurados
        "source": "Landsat 8/9 Collection 2 Level-2 (USGS) via Microsoft Planetary Computer; barrios: OpenStreetMap",
    }

    (OUT / "hexes.json").write_text(json.dumps(hexes, separators=(",", ":")), encoding="utf-8")
    (OUT / "barrios.json").write_text(json.dumps(barrios, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "verdes.json").write_text(json.dumps(green, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"\nListo: {len(hexes)} hexágonos, {len(barrios)} barrios, salida en {OUT}")
    print(f"Mediana ciudad (verano reciente): {recent_median:.1f} °C")
    print("Más calientes:", [(b["name"], b["t"]) for b in barrios[:8]])
    print("Más frescos:", [(b["name"], b["t"]) for b in barrios[-8:]])


def haversine_town(p, towns):
    d = [haversine_km(p["lat"], p["lon"], t["lat"], t["lon"]) for t in towns]
    return towns[int(np.argmin(d))]["name"] if towns else None


if __name__ == "__main__":
    main()
    if ADD_SUMMER:
        import informe

        informe.main()
