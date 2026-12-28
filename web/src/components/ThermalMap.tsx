"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Map, { useControl, type MapRef } from "react-map-gl/maplibre";
import { MapboxOverlay, type MapboxOverlayProps } from "@deck.gl/mapbox";
import { BitmapLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import { H3HexagonLayer } from "@deck.gl/geo-layers";
import type { PickingInfo } from "@deck.gl/core";
import type { StyleSpecification, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { cellToLatLng, latLngToCell } from "h3-js";
import { dataUrl, hexValue, plantColor, thermalColor, type Hex, type NearbyGreen, type ThermalData } from "@/lib/thermal";

const STYLE_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const CITY_CENTER: [number, number] = [-65.2045, -26.8305]; // Plaza Independencia
const INTRO_MS = 3600;

export type ViewMode = "hex" | "plant" | "satellite";

export type HoverInfo = { hex: Hex; x: number; y: number } | null;

type Props = {
  data: ThermalData;
  mode: ViewMode;
  highlight: Set<string> | null;
  greenSpaces: NearbyGreen[]; // se marcan numerados, en el mismo orden que en la ficha
  year: number | null; // índice en meta.years; null = veranos recientes
  focus: { lon: number; lat: number; key: number } | null;
  onHover: (info: HoverInfo) => void;
  onPickBarrio: (id: number | null) => void;
  onIntroDone: () => void;
  onUnavailable: () => void; // el mapa no se pudo crear, casi siempre por falta de WebGL
};

function DeckOverlay(props: MapboxOverlayProps) {
  const overlay = useControl<MapboxOverlay>(() => new MapboxOverlay({ ...props, interleaved: true }));
  overlay.setProps(props);
  return null;
}

/** Tiñe el mapa base gris de CARTO hacia el violeta de la noche infrarroja. */
function tintBasemap(map: MapLibreMap) {
  for (const layer of map.getStyle().layers ?? []) {
    const id = layer.id;
    if (layer.type === "background") map.setPaintProperty(id, "background-color", "#140b33");
    else if (layer.type === "fill") {
      const color = /water/.test(id) ? "#0c0726" : /park|landuse|landcover|wood|grass/.test(id) ? "#1a1040" : "#1d1245";
      map.setPaintProperty(id, "fill-color", color);
    } else if (layer.type === "line") {
      if (/water|river/.test(id)) map.setPaintProperty(id, "line-color", "#0c0726");
      else if (/boundary/.test(id)) map.setPaintProperty(id, "line-color", "#3a2a6b");
      else map.setPaintProperty(id, "line-color", "#2c1f5c");
    } else if (layer.type === "symbol") {
      map.setPaintProperty(id, "text-color", "#c9bfe0");
      map.setPaintProperty(id, "text-halo-color", "#140b33");
    }
  }
}

/** Cámara para mirar un barrio de cerca. */
function focusCamera(focus: { lon: number; lat: number }) {
  const narrow = window.innerWidth < 640;
  return {
    center: [focus.lon, focus.lat] as [number, number],
    zoom: narrow ? 12.8 : 13.3,
    pitch: 52,
    // En mobile la ficha ocupa la mitad de abajo y el buscador la parte de arriba: centrar el barrio en lo que queda.
    // Siempre un objeto completo: MapLibre lee padding.top aunque el valor sea undefined.
    padding: { top: narrow ? 130 : 0, bottom: narrow ? window.innerHeight * 0.5 : 0, left: 0, right: 0 },
    bearing: -16,
  };
}

const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

export default function ThermalMap({ data, mode, highlight, greenSpaces, year, focus, onHover, onPickBarrio, onIntroDone, onUnavailable }: Props) {
  const mapRef = useRef<MapRef>(null);
  const [labelLayerId, setLabelLayerId] = useState<string | undefined>();
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0); // 0 a 1, animación de entrada
  const { meta } = data;
  // hexes.json ya trae solo la mancha urbana; el resto del territorio se ve en la imagen satelital
  const hexes = data.hexes;

  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  // Distancia normalizada de cada hexágono al centro, para que la ciudad "levante temperatura" de adentro hacia afuera
  const radial = useMemo(() => {
    const d = hexes.map((h) => {
      const [lat, lon] = cellToLatLng(h.h);
      return Math.hypot((lon - CITY_CENTER[0]) * 0.89, lat - CITY_CENTER[1]);
    });
    const max = Math.max(...d);
    return new globalThis.Map(hexes.map((h, i) => [h.h, d[i] / max]));
  }, [hexes]);

  const handleLoad = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    tintBasemap(map);
    const firstSymbol = map.getStyle().layers?.find((l) => l.type === "symbol");
    setLabelLayerId(firstSymbol?.id);
    setReady(true);

    // En pantallas angostas se aleja la cámara para que entre toda la mancha urbana
    const narrow = window.innerWidth < 640;
    // Si ya hay un barrio elegido (enlace compartido), la entrada termina en ese barrio
    const target = focus ? focusCamera(focus) : { pitch: narrow ? 45 : 52, bearing: -16, zoom: narrow ? 10.6 : 11.7 };
    if (reducedMotion) {
      map.jumpTo(target);
      setProgress(1);
      onIntroDone();
      return;
    }
    map.easeTo({ ...target, duration: INTRO_MS, easing: (x) => x * x * (3 - 2 * x) });
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / INTRO_MS);
      setProgress(p);
      if (p < 1) frame = requestAnimationFrame(tick);
      else onIntroDone();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [focus, reducedMotion, onIntroDone]);

  useEffect(() => {
    if (!focus) return;
    mapRef.current?.flyTo({
      ...focusCamera(focus),
      duration: reducedMotion ? 0 : 2200,
      essential: true,
    });
  }, [focus, reducedMotion]);

  // Precarga de las imágenes por año para que la línea de tiempo no parpadee
  useEffect(() => {
    if (progress < 1) return;
    for (const y of meta.years) new Image().src = dataUrl(`lst_${y}.webp`);
  }, [progress, meta.years]);

  // Fase 1 (0-35%): aparece la imagen satelital. Fase 2 (25-100%): suben los hexágonos.
  const rasterIn = easeOutCubic(Math.min(1, progress / 0.35));
  const risePhase = Math.max(0, (progress - 0.25) / 0.75);

  const hexByCell = useMemo(() => new globalThis.Map(hexes.map((h) => [h.h, h])), [hexes]);

  const layers = useMemo(() => {
    if (!ready) return [];
    const showHex = mode !== "satellite";
    const plant = mode === "plant";
    const introOver = progress >= 1;
    const value = (d: Hex) => hexValue(d, year, meta);
    const height = (d: Hex) => (plant ? (d.p ?? 0) * 6 : Math.max(0, value(d) - 30) * 42);
    // Las marcas van sobre la columna de su hexágono, no a nivel del suelo, para que no parezcan corridas
    const marks = greenSpaces.map(({ space }, i) => {
      const hex = showHex ? hexByCell.get(latLngToCell(space.lat, space.lon, meta.h3Res)) : undefined;
      return { label: String(i + 1), position: [space.lon, space.lat, hex ? height(hex) : 0] as [number, number, number] };
    });
    const dim = ([r, g, b]: [number, number, number]): [number, number, number, number] => {
      // Opaco a propósito: la transparencia en 3D deja ver las columnas de atrás
      const k = 0.78;
      return [r + (36 - r) * k, g + (22 - g) * k, b + (78 - b) * k, 255];
    };
    return [
      new BitmapLayer({
        id: "lst-raster",
        image: dataUrl(year === null ? "lst_actual.webp" : `lst_${meta.years[year]}.webp`),
        bounds: meta.bounds,
        opacity: rasterIn * (plant ? 0.18 : showHex ? 0.55 : 0.88),
        beforeId: labelLayerId,
        parameters: { depthWriteEnabled: false },
        textureParameters: { minFilter: "linear", magFilter: "linear" },
      }),
      new H3HexagonLayer<Hex>({
        id: "hexes",
        data: hexes,
        visible: showHex,
        getHexagon: (d) => d.h,
        extruded: true,
        coverage: 0.86,
        elevationScale: 1,
        getElevation: (d) => {
          const local = Math.min(1, Math.max(0, (risePhase - (radial.get(d.h) ?? 0) * 0.55) / 0.45));
          return height(d) * easeOutCubic(local);
        },
        getFillColor: (d) => {
          const rgb = plant ? plantColor(d.p ?? 0) : thermalColor(value(d), meta);
          return !highlight || highlight.has(d.h) ? [...rgb, 255] : dim(rgb);
        },
        material: { ambient: 0.55, diffuse: 0.55, shininess: 12, specularColor: [255, 220, 200] },
        pickable: true,
        autoHighlight: true,
        highlightColor: [252, 225, 90, 255],
        // MapboxOverlay lee beforeId de cualquier capa, pero el tipo de CompositeLayer no lo declara
        ...({ beforeId: labelLayerId } as object),
        updateTriggers: {
          getElevation: [risePhase, plant, year],
          getFillColor: [highlight, plant, year],
        },
        // Durante la entrada la altura se recalcula cuadro a cuadro; después se anima cada cambio
        transitions: introOver ? { getElevation: 650, getFillColor: 450 } : { getFillColor: 400 },
      }),
      // Un par de capas por marca, con la 1 arriba de todo: si se superponen, no se mezclan los números
      ...(introOver ? marks : []).slice().reverse().flatMap((mark) => [
        new ScatterplotLayer<typeof mark>({
          id: `green-mark-${mark.label}`,
          data: [mark],
          getPosition: (d) => d.position,
          getRadius: 12,
          radiusUnits: "pixels",
          billboard: true,
          getFillColor: [196, 240, 120],
          stroked: true,
          getLineColor: [20, 11, 51],
          getLineWidth: 2,
          lineWidthUnits: "pixels",
          parameters: { depthCompare: "always", depthWriteEnabled: false },
        }),
        new TextLayer<typeof mark>({
          id: `green-label-${mark.label}`,
          data: [mark],
          getPosition: (d) => d.position,
          getText: (d) => d.label,
          getSize: 14,
          getColor: [20, 11, 51],
          fontWeight: 700,
          parameters: { depthCompare: "always", depthWriteEnabled: false },
        }),
      ]),
    ];
  }, [ready, mode, meta, hexes, rasterIn, risePhase, radial, highlight, greenSpaces, hexByCell, labelLayerId, year, progress]);

  return (
    <Map
      ref={mapRef}
      initialViewState={{ longitude: CITY_CENTER[0] - 0.03, latitude: CITY_CENTER[1] + 0.005, zoom: 11.1, pitch: 0, bearing: 0 }}
      mapStyle={STYLE_URL as unknown as StyleSpecification}
      onLoad={handleLoad}
      // MapLibre acepta WebGL 1, pero deck.gl necesita WebGL 2: sin eso, que falle acá y se muestre el aviso
      canvasContextAttributes={{ contextType: "webgl2" }}
      onError={(e) => {
        console.error(e.error);
        // Sin target, el error es de la creación del mapa y no de un recurso suelto (un tile, una fuente)
        if (!e.target) onUnavailable();
      }}
      // Los tipos de react-map-gl 8 no coinciden con LngLatBoundsLike de maplibre-gl 6; el valor es válido en runtime
      maxBounds={[meta.bounds[0] - 0.25, meta.bounds[1] - 0.2, meta.bounds[2] + 0.25, meta.bounds[3] + 0.2] as never}
      minZoom={10}
      maxPitch={70}
      attributionControl={{ compact: true }}
      style={{ position: "absolute", inset: 0 }}
    >
      <DeckOverlay
        layers={layers}
        onHover={(info: PickingInfo<Hex>) => onHover(info.object ? { hex: info.object, x: info.x, y: info.y } : null)}
        onClick={(info: PickingInfo<Hex>) => onPickBarrio(info.object?.b ?? null)}
        getCursor={({ isHovering }) => (isHovering ? "pointer" : "grab")}
      />
    </Map>
  );
}
