"""
Compara los datos recién generados con los últimos confirmados en git y escribe un informe en Markdown.

Sirve para revisar una actualización antes de publicarla, y como texto del pull request.
Lo corre solo `build.py --sumar-verano`.

Uso:  python informe.py             (compara con el último commit)
      python informe.py <commit>    (compara con otro commit o rama)
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
DATA = "web/public/data"
OUTPUT = Path(__file__).parent / "informe.md"

FEW_VIEWS = 6  # igual que en web/src/lib/thermal.ts
BIG_CHANGE = 1.0  # °C de cambio respecto de la ciudad para revisar un barrio a mano
BIG_RANK_CHANGE = 20  # puestos


def before(ref: str, path: str):
    out = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=ROOT, capture_output=True)
    if out.returncode:
        sys.exit(f"No se pudo leer {path} en {ref}: {out.stderr.decode('utf-8', 'replace').strip()}")
    return json.loads(out.stdout.decode("utf-8"))


def now(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def es(x: float, digits: int = 1, sign: bool = False) -> str:
    return f"{x:{'+' if sign else ''}.{digits}f}".replace(".", ",")


def bullets(items: list[str], empty: str) -> list[str]:
    return [f"- {i}" for i in items] or [f"- {empty}"]


def report(ref: str = "HEAD") -> tuple[str, int]:
    """Devuelve el informe y la cantidad de cosas a resolver antes de publicar."""
    old_meta, meta = before(ref, f"{DATA}/meta.json"), now(f"{DATA}/meta.json")
    old = {b["slug"]: b for b in before(ref, f"{DATA}/barrios.json")}
    new = {b["slug"]: b for b in now(f"{DATA}/barrios.json")}
    redirects = now("web/src/lib/barrio-redirects.json")
    published = set(now("web/tests/unit/published-slugs.json"))
    both = [(old[s], new[s]) for s in new if s in old]

    added = [y for y in meta["years"] if y not in old_meta["years"]]
    lost = sorted(s for s in published | set(old) if s not in new and s not in redirects)
    unlisted = sorted(s for s in new if s not in published)
    views = meta["clearViews"]

    blocking = [f"La dirección `/barrio/{s}` deja de existir: agregar su redirección en `barrio-redirects.json`." for s in lost]
    blocking += [f"`{s}` es nuevo: agregarlo a `published-slugs.json`." for s in unlisted]
    blocking += [f"Falta el verano {y}, que ya estaba publicado." for y in old_meta["years"] if y not in meta["years"]]

    review = [
        f"El verano {y} tiene {views[str(y)]} mediciones por lugar: va a aparecer como menos preciso."
        + (" Además entra en el promedio de los veranos recientes." if y in meta["recent"] else "")
        for y in added
        if views[str(y)] < FEW_VIEWS
    ]
    # Los veranos viejos no cambian al sumar uno: si cambian, se volvieron a bajar o cambió el método
    review += [
        f"Cambió la mediana del verano {y}, que ya estaba publicado: {es(old_meta['cityMedian'][str(y)])} a {es(meta['cityMedian'][str(y)])} °C."
        for y in old_meta["years"]
        if y in meta["years"] and old_meta["cityMedian"][str(y)] != meta["cityMedian"][str(y)]
    ]

    lines = [f"# Informe de datos ({meta['updated']})", ""]
    lines += [f"- **Veranos:** {meta['years'][0]} a {meta['years'][-1]} ({len(meta['years'])})."]
    lines += [f"- **Promedio reciente:** {', '.join(map(str, meta['recent']))} (antes {', '.join(map(str, old_meta['recent']))})."]
    for y in added:
        lines += [
            f"- **Verano nuevo, {y}:** mediana de la ciudad {es(meta['cityMedian'][str(y)])} °C, hasta {meta['scenes'][str(y)]} imágenes "
            f"y {views[str(y)]} mediciones por lugar."
        ]
    lines += [f"- **Mediana reciente de la ciudad:** {es(old_meta['recentMedian'])} a {es(meta['recentMedian'])} °C."]
    lines += [f"- **Barrios en el ranking:** {old_meta['rankedCount']} a {meta['rankedCount']}."]

    lines += ["", "## Para resolver antes de publicar", ""] + bullets(blocking, "Nada.")
    lines += ["", "## Para mirar", ""] + bullets(review, "Nada.")

    # Respecto de la ciudad ("a"), para no confundir un verano más caluroso con un cambio del barrio
    moved = sorted(((n["a"] - o["a"], o, n) for o, n in both), key=lambda m: -abs(m[0]))
    lines += ["", f"## Barrios que cambiaron {es(BIG_CHANGE, 0)} °C o más respecto de la ciudad", ""]
    lines += bullets(
        [f"{n['name']}: {es(d, sign=True)} °C ({es(o['t'])} a {es(n['t'])} °C)" for d, o, n in moved if round(abs(d), 1) >= BIG_CHANGE],
        f"Ninguno. El mayor cambio es de {es(abs(moved[0][0]))} °C ({moved[0][2]['name']}).",
    )

    lines += ["", "## Ranking", ""]
    top = lambda data: [b["name"] for b in sorted((b for b in data.values() if "rank" in b), key=lambda b: b["rank"])[:5]]
    lines += [f"- **Los 5 más calientes:** {', '.join(top(new))}.", f"- **Antes:** {', '.join(top(old))}."]
    jumps = [(o["rank"] - n["rank"], o, n) for o, n in both if "rank" in o and "rank" in n]
    lines += [
        f"- {n['name']} pasa del puesto {o['rank']} al {n['rank']}."
        for d, o, n in sorted(jumps, key=lambda j: -abs(j[0]))
        if abs(d) >= BIG_RANK_CHANGE
    ]
    lines += [f"- {n['name']} sale del ranking." for o, n in both if "rank" in o and "rank" not in n]
    lines += [f"- {n['name']} entra al ranking." for o, n in both if "rank" not in o and "rank" in n]
    return "\n".join(lines) + "\n", len(blocking)


def main(ref: str = "HEAD"):
    text, blocking = report(ref)
    OUTPUT.write_text(text, encoding="utf-8")
    print(f"\n{text}\nGuardado en {OUTPUT}")
    if blocking:
        print(f"Hay {blocking} punto(s) para resolver antes de publicar.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(*sys.argv[1:2])
