"""Exploración rápida: cuántas escenas Landsat de verano hay por año sobre el Gran Tucumán."""
import pystac_client
import planetary_computer

BBOX = [-65.36, -26.92, -65.12, -26.72]

catalog = pystac_client.Client.open(
    "https://planetarycomputer.microsoft.com/api/stac/v1",
    modifier=planetary_computer.sign_inplace,
)

for year in range(2014, 2027):
    # Verano austral: diciembre del año anterior a febrero
    search = catalog.search(
        collections=["landsat-c2-l2"],
        bbox=BBOX,
        datetime=f"{year - 1}-12-01/{year}-02-28",
        query={"platform": {"in": ["landsat-8", "landsat-9"]}, "eo:cloud_cover": {"lt": 60}},
    )
    items = list(search.items())
    clouds = sorted(round(i.properties["eo:cloud_cover"]) for i in items)
    paths = sorted({f'{i.properties["landsat:wrs_path"]}/{i.properties["landsat:wrs_row"]}' for i in items})
    print(year, len(items), paths, clouds)
