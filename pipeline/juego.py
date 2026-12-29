"""
Escenarios del juego "Cruzar la siesta" (/juego).

Para cada nivel escribe web/public/data/juego_<n>.json en metros locales: x hacia el este, y hacia el sur, con el
origen en la esquina noroeste. Las calles, las plazas y el calor son reales. Los lotes, las alturas que no están en
OpenStreetMap y los árboles son estimados, siempre con la misma semilla.

Uso:  python juego.py           (usa la caché de OpenStreetMap y los veranos de build.py)
      python juego.py --calor   (solo actualiza la temperatura; el trazado publicado no cambia)
      python juego.py --refresh (vuelve a bajar OpenStreetMap)
"""
from __future__ import annotations

import json
import math
import random
import re
import sys

import numpy as np
from shapely import STRtree
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

from build import CACHE, HEIGHT, M_PER_LAT, M_PER_LON, NORTH, OUT, RECENT, RES_DEG, WEST, WIDTH, overpass

# sur, oeste, norte, este; y cuánto se construye en altura: (probabilidad de edificio, pisos máximos)
LEVELS = {
    1: ((-26.8282, -65.3125, -26.8172, -65.2985), (0.02, 4)),
    2: ((-26.8272, -65.2290, -26.8145, -65.2170), (0.05, 6)),
    3: ((-26.8412, -65.2195, -26.8325, -65.2025), (0.12, 9)),
    4: ((-26.8250, -65.2145, -26.8160, -65.1995), (0.28, 13)),
    5: ((-26.8335, -65.2105, -26.8232, -65.1910), (0.3, 14)),
}

# Ancho de calzada por tipo de calle, en metros
ROAD_WIDTH = {
    "primary": 11, "secondary": 10, "tertiary": 9, "residential": 8, "unclassified": 8, "living_street": 7,
    "primary_link": 7, "secondary_link": 7, "tertiary_link": 7, "pedestrian": 8, "service": 5,
}
SIDEWALK = 3.5
LOT_WIDTH, LOT_DEPTH = 13, 17
BLOCK_RING = 17  # más adentro que esto, el centro de la manzana queda vacío: no se ve ni se puede llegar
FLOOR = 3.1
HEAT_CELL = 30


def fetch_osm(n: int, bounds) -> list[dict]:
    cache_file = CACHE / f"juego_osm_{n}.json"
    if cache_file.exists() and "--refresh" not in sys.argv:
        return json.loads(cache_file.read_text(encoding="utf-8"))["elements"]
    q = f"""[out:json][timeout:90][bbox:{",".join(map(str, bounds))}];
    (way[highway];way[building];node[natural=tree];way[leisure~"^(park|garden)$"];way[place=square];relation[leisure=park];);
    out geom;"""
    data = overpass(q).json()
    CACHE.mkdir(exist_ok=True)
    cache_file.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data["elements"]


def heat_grid(bounds, width: float, height: float) -> tuple[dict, np.ndarray]:
    """Temperatura y NDVI promedio de los veranos recientes, en celdas de 30 m."""
    south, west, north, east = bounds
    composites = [np.load(CACHE / f"composite_{y}.npz") for y in RECENT]
    lst, ndvi = (np.nanmean([c[k] for c in composites], axis=0) for k in ("lst", "ndvi"))
    nx, ny = math.ceil(width / HEAT_CELL) + 1, math.ceil(height / HEAT_CELL) + 1
    lon = west + np.arange(nx) * HEAT_CELL / M_PER_LON
    lat = north - np.arange(ny) * HEAT_CELL / M_PER_LAT
    cols = np.clip(((lon - WEST) / RES_DEG).astype(int), 0, WIDTH - 1)
    rows = np.clip(((NORTH - lat) / RES_DEG).astype(int), 0, HEIGHT - 1)
    t, v = lst[np.ix_(rows, cols)], ndvi[np.ix_(rows, cols)]
    t = np.where(np.isfinite(t), t, np.nanmedian(t))
    v = np.where(np.isfinite(v), v, np.nanmedian(v))
    return {"cell": HEAT_CELL, "nx": nx, "ny": ny, "t": [round(float(x), 1) for x in t.ravel()]}, v


def polygons(geom) -> list[Polygon]:
    if geom.is_empty:
        return []
    return [g for g in getattr(geom, "geoms", [geom]) if isinstance(g, Polygon) and g.area > 1]


def flat(coords) -> list[float]:
    return [round(v, 1) for p in coords for v in p[:2]]


def floors_of(tags: dict) -> float | None:
    found = re.match(r"\d+(\.\d+)?", tags.get("building:levels", ""))
    return float(found.group()) if found else None


def split_block(block: Polygon) -> list[Polygon]:
    """Lotes: una cuadrícula alineada con el lado largo de la manzana, recortada con su borde."""
    rect = list(block.minimum_rotated_rectangle.exterior.coords)
    sides = sorted(((math.dist(a, b), a, b) for a, b in zip(rect[:2], rect[1:3])), reverse=True)
    _, a, b = sides[0]
    angle = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    center = block.centroid
    level = rotate(block, -angle, origin=center)
    x0, y0, x1, y1 = level.bounds
    nx, ny = max(1, round((x1 - x0) / LOT_WIDTH)), max(1, round((y1 - y0) / LOT_DEPTH))
    dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
    core = level.buffer(-BLOCK_RING)
    lots = []
    for i in range(nx):
        for j in range(ny):
            cell = box(x0 + i * dx, y0 + j * dy, x0 + (i + 1) * dx, y0 + (j + 1) * dy)
            if core.contains(cell):
                continue
            lots += [rotate(p, angle, origin=center) for p in polygons(cell.intersection(level))]
    return lots


def build_level(n: int, bounds, skyline) -> dict:
    south, west, north, east = bounds
    width, height = (east - west) * M_PER_LON, (north - south) * M_PER_LAT
    rnd = random.Random(n)
    area = box(0, 0, width, height)
    local = lambda pts: [((p["lon"] - west) * M_PER_LON, (north - p["lat"]) * M_PER_LAT) for p in pts]

    streets, greens, buildings, trees = [], [], [], []
    for e in fetch_osm(n, bounds):
        tags = e.get("tags", {})
        if e["type"] == "node":
            trees.append(local([e])[0])
        elif e["type"] == "relation":
            lines = [LineString(local(m["geometry"])) for m in e["members"] if m.get("role") != "inner" and len(m.get("geometry") or []) > 1]
            if tags.get("leisure") == "park" and lines:
                greens.append((tags.get("name"), unary_union(list(polygonize(unary_union(lines))))))
        elif tags.get("highway") in ROAD_WIDTH:
            if tags["highway"] == "service" and tags.get("service") in ("driveway", "parking_aisle") or tags.get("tunnel") == "yes":
                continue
            if tags.get("access") in ("private", "no") or tags.get("area") == "yes":
                continue
            line = LineString(local(e["geometry"])).intersection(area)
            for part in getattr(line, "geoms", [line]):
                if part.length > 3:
                    streets.append((tags, part.simplify(0.4)))
        elif len(e.get("geometry", [])) > 3 and e["geometry"][0] == e["geometry"][-1]:
            shape = Polygon(local(e["geometry"])).buffer(0)
            if "building" in tags:
                buildings.append((floors_of(tags), shape))
            elif tags.get("access") not in ("private", "no", "customers") and shape.area > 150:
                greens.append((tags.get("name"), shape))

    # Un mismo lugar puede estar cargado dos veces: queda el más grande
    unique: list = []
    for name, shape in sorted(greens, key=lambda g: -g[1].area):
        shape = shape.intersection(area)
        if shape.area > 150 and not any(shape.intersection(u).area > 0.5 * shape.area for _, u in unique):
            unique.append((name, shape))

    roads = unary_union([line.buffer(ROAD_WIDTH[t["highway"]] / 2) for t, line in streets])
    walkable = unary_union([line.buffer(ROAD_WIDTH[t["highway"]] / 2 + SIDEWALK, join_style="mitre") for t, line in streets])
    # Los espacios verdes no incluyen las calles que los rodean o los cruzan
    greens = [(name, p) for name, g in unique for p in polygons(g.difference(roads.buffer(1)).simplify(0.6)) if p.area > 150]
    free = area.difference(unary_union([walkable, *[g.buffer(2) for _, g in greens]]))
    blocks = polygons(free.buffer(-4, join_style="mitre").buffer(4, join_style="mitre"))  # sin los canteros angostos

    heat, ndvi = heat_grid(bounds, width, height)
    known = [(f, s) for f, s in buildings if f]
    tree = STRtree([s for _, s in known]) if known else None
    chance, top = skyline
    lots = []
    for block in blocks:
        for lot in split_block(block):
            c = lot.representative_point()
            hits = [known[i][0] for i in tree.query(c, predicate="within")] if tree else []
            tall = rnd.random() < chance
            floors = hits[0] if hits else rnd.randint(4, top) if tall and lot.area > 90 else rnd.choice([1, 1, 1, 2, 2, 3])
            # Los tanques y pretiles varían un poco cada techo
            lots.append([round(floors * FLOOR + rnd.random() * 1.2, 1), *flat(lot.simplify(0.3).exterior.coords[:-1])])

    solid = unary_union(blocks).buffer(0.8)
    crossing = lambda p: roads.intersects(p.buffer(1.2))
    ndvi_at = lambda x, y: float(ndvi[min(int(y / HEAT_CELL), ndvi.shape[0] - 1), min(int(x / HEAT_CELL), ndvi.shape[1] - 1)])
    planted = [(x, y) for x, y in trees if area.contains(Point(x, y))]
    for tags, line in streets:
        if tags["highway"] in ("service",):
            continue
        offset = ROAD_WIDTH[tags["highway"]] / 2 + 1.3
        for side in (-1, 1):
            curb = line.parallel_offset(offset, "left" if side < 0 else "right")
            for d in np.arange(6, curb.length, 10.0):
                p = curb.interpolate(d)
                if area.contains(p) and rnd.random() < np.clip((ndvi_at(p.x, p.y) - 0.06) / 0.4, 0.03, 0.85):
                    if not crossing(p):
                        planted.append((p.x, p.y))
    for _, g in greens:
        x0, y0, x1, y1 = g.bounds
        for _ in range(min(420, int(g.area / 110))):
            p = Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
            if g.buffer(-2).contains(p):
                planted.append((p.x, p.y))
    kept: list = []
    taken: set = set()
    for x, y in planted:
        cell = (int(x // 6), int(y // 6))
        near = any((cell[0] + i, cell[1] + j) in taken for i, j in ((0, 0), (0, 1), (1, 0), (0, -1), (-1, 0)))
        if near or solid.contains(Point(x, y)):
            continue
        taken.add(cell)
        kept.append([round(x, 1), round(y, 1), round(rnd.uniform(2.4, 4.2), 1)])

    return {
        "origin": [north, west],
        "perDegree": [M_PER_LAT, round(M_PER_LON, 1)],
        "size": [round(width, 1), round(height, 1)],
        "heat": heat,
        "streets": [
            {"n": t.get("name"), "k": t["highway"], "w": ROAD_WIDTH[t["highway"]], "o": int(t.get("oneway") == "yes"), "p": flat(line.coords)}
            for t, line in streets
        ],
        "greens": [{"n": name, "p": flat(p.exterior.coords[:-1])} for name, p in greens],
        "lots": lots,
        "trees": kept,
    }


def main():
    for n, (bounds, skyline) in LEVELS.items():
        path = OUT / f"juego_{n}.json"
        if "--calor" in sys.argv:
            level = json.loads(path.read_text(encoding="utf-8"))
            level["heat"], _ = heat_grid(bounds, *level["size"])
        else:
            level = build_level(n, bounds, skyline)
        path.write_text(json.dumps(level, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        t = level["heat"]["t"]
        print(f"nivel {n}: {path.stat().st_size // 1024} KB, {len(level['streets'])} calles, {len(level['lots'])} lotes, "
              f"{len(level['trees'])} árboles, {min(t)} a {max(t)} °C")


if __name__ == "__main__":
    main()
