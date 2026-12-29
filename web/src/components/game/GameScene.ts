// Dibuja una partida con three.js. No decide nada del juego: lee el estado de Simulation en cada cuadro.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GREEN, levelColor, type RGB } from "@/lib/game/colors";
import { KINDS, type Encounter, type Kind } from "@/lib/game/encounters";
import type { Simulation } from "@/lib/game/simulation";
import type { Sun } from "@/lib/game/sun";
import { vehicleSize } from "@/lib/game/traffic";
import { CANOPY_HEIGHT, type World } from "@/lib/game/world";
import type { Meta } from "@/lib/thermal";

// En la escena, x va hacia el este, z hacia el sur e y hacia arriba.
const HAZE = "#3a1a5c";
const CHUNK = 220; // metros: lo que queda fuera de cámara no se dibuja
const SHADOW_RANGE = 75;
const FOG_FAR = 430; // más lejos la niebla tapa todo: no hace falta dibujarlo
const PEOPLE_FAR = 125;
const FLAMES = 46;
const FALL_AT = 1.7; // segundos en llamas antes de caer
const MAX_PEOPLE = 220;
const PIXEL_RATIOS = [1.75, 1.25, 1, 0.75];

const color = (c: RGB) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);

const palette = (...hex: string[]) => hex.map((h) => new THREE.Color(h));
const WHITE = new THREE.Color("#fff");
const CAR_COLORS = palette("#ffffff", "#ff9d6b", "#8fb4ff", "#ffd45e", "#c58bff");
// Sin celeste ni amarillo, que son de quien juega
const FIRE = palette("#fff6c2", "#fce15a", "#fa9628", "#ff5a2a");
const SHIRTS = palette("#f2a7c3", "#e8dcf5", "#b48be8", "#ff8f6b", "#8f7fd6", "#d94f7a", "#f7c9a0");
const SKINS = palette("#c98a63", "#a86d4b", "#e0ab85", "#7f4f38");
const TROUSERS = palette("#2b1d5c", "#4b3a8c", "#5b3a6b", "#1b1040");

type Mesh = { position: number[]; normal: number[]; uv: number[]; color: number[] };
const emptyMesh = (): Mesh => ({ position: [], normal: [], uv: [], color: [] });

function toGeometry(m: Mesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(m.position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(m.normal, 3));
  if (m.uv.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(m.uv, 2));
  if (m.color.length) g.setAttribute("color", new THREE.Float32BufferAttribute(m.color, 3));
  return g;
}

/** Caja con color propio, para armar vehículos y barreras de una sola pieza. */
function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: string) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}

/** Pinta de un color toda una forma, para unirla con otras en una sola pieza. */
function paint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  return g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
}
const ball = (r: number, x: number, y: number, z: number, hex: string) => paint(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z), hex);

/** Lo que distingue a cada personaje, además del cuerpo. Mira hacia +x. */
const PROPS: Record<Kind, () => THREE.BufferGeometry[]> = {
  dona: () => [
    paint(new THREE.CylinderGeometry(0.24, 0.46, 0.85, 10).translate(0, 0.72, 0), "#d94f7a"), // pollera
    paint(new THREE.SphereGeometry(0.2, 10, 8).translate(-0.02, 1.76, 0), "#e9e2f2"), ball(0.11, -0.16, 1.94, 0, "#e9e2f2"), // rodete
    ball(0.17, 0.05, 1.7, 0, "#e0ab85"),
    box(0.34, 0.36, 0.14, 0.02, 0.72, 0.5, "#fa9628"), // bolsa de los mandados
  ],
  hincha: () => [
    paint(new THREE.CylinderGeometry(0.38, 0.38, 0.4, 14).rotateX(Math.PI / 2).translate(0.5, 1.1, 0), "#f4f0ff"), // bombo
    paint(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 14).rotateX(Math.PI / 2).translate(0.5, 1.1, 0.2), "#e6463f"),
    paint(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 14).rotateX(Math.PI / 2).translate(0.5, 1.1, -0.2), "#e6463f"),
    paint(new THREE.CylinderGeometry(0.17, 0.2, 0.13, 10).translate(0, 1.87, 0), "#e6463f"), box(0.2, 0.03, 0.26, 0.24, 1.82, 0, "#e6463f"), // gorra
  ],
  rifa: () => [box(0.05, 0.36, 0.5, 0.42, 1.2, 0, "#fffbe0"), box(0.03, 0.06, 0.4, 0.46, 1.3, 0, "#d94f7a"), box(0.03, 0.06, 0.4, 0.46, 1.18, 0, "#8f7fd6"), box(0.5, 0.3, 0.3, 0, 1, 0.42, "#5b3a6b")],
  achilata: () => [
    box(0.75, 0.75, 1.5, 0.95, 0.85, 0, "#f4f0ff"), box(0.77, 0.2, 1.52, 0.95, 0.95, 0, "#e23a5e"), box(0.6, 0.12, 1.2, 0.95, 1.28, 0, "#8f7fd6"),
    paint(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12).rotateX(Math.PI / 2).translate(0.95, 0.28, 0.8), "#0d0826"),
    paint(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12).rotateX(Math.PI / 2).translate(0.95, 0.28, -0.8), "#0d0826"),
    paint(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6).translate(0.95, 1.9, 0), "#e9e2f2"),
    paint(new THREE.ConeGeometry(1.25, 0.45, 8).translate(0.95, 2.65, 0), "#e23a5e"), // sombrilla
    paint(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 10).translate(0, 1.87, 0), "#fffbe0"),
  ],
  perro: () => [
    box(0.75, 0.32, 0.3, 0, 0.55, 0, "#c08a55"), box(0.32, 0.3, 0.28, 0.48, 0.78, 0, "#c08a55"), box(0.2, 0.14, 0.16, 0.7, 0.71, 0, "#5b3a2b"),
    box(0.08, 0.16, 0.07, 0.42, 0.98, 0.1, "#5b3a2b"), box(0.08, 0.16, 0.07, 0.42, 0.98, -0.1, "#5b3a2b"), box(0.3, 0.08, 0.08, -0.48, 0.76, 0, "#c08a55"),
    ...[-0.28, 0.28].flatMap((x) => [-0.1, 0.1].map((z) => box(0.09, 0.42, 0.09, x, 0.21, z, "#8a5f3a"))),
  ],
  bombucha: () => [paint(new THREE.CylinderGeometry(0.2, 0.16, 0.32, 10).translate(0.1, 0.9, 0.5), "#fce15a"), ball(0.12, 0.1, 1.1, 0.46, "#5fd4ff"), ball(0.11, 0.16, 1.1, 0.58, "#ff8fb0")],
  naranja: () => [[0, 0], [0.45, 0.3], [-0.4, 0.4], [0.15, -0.5], [-0.55, -0.25], [0.7, -0.2]].map(([x, z]) => ball(0.13, x, 0.22, z, "#ff9420"))
    .concat(paint(new THREE.CylinderGeometry(0.95, 0.95, 0.02, 14).translate(0, 0.13, 0), "#b5561c")),
};
const WHO: Record<Kind, { shirt: THREE.Color; size: number } | null> = {
  dona: { shirt: new THREE.Color("#b48be8"), size: 0.95 }, hincha: { shirt: new THREE.Color("#f4f0ff"), size: 1.08 }, rifa: { shirt: new THREE.Color("#8f7fd6"), size: 1 },
  achilata: { shirt: new THREE.Color("#fffbe0"), size: 1.02 }, bombucha: { shirt: new THREE.Color("#ff8f6b"), size: 0.76 }, perro: null, naranja: null,
};
const PER_KIND = 24; // de cada personaje, a la vez en pantalla
const WARNING = palette("#fce15a", "#ff5a3c"); // esperando, viniendo

/** Vuelve transparente, con un tramado, lo que queda entre la cámara y la persona. */
function seeThrough(material: THREE.Material, clear: { value: number }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uClear = clear;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float uClear;\nvoid main() {")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        float solid = smoothstep(uClear - 1.0, uClear + 3.0, vViewPosition.z);
        float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
        if (solid < 1.0 && grain > solid * 0.92 + 0.08) discard;`,
      );
  };
}

export class GameScene {
  yaw: number; // hacia dónde mira la cámara
  pitch = 0.27;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.4, 900);
  private readonly sunLight = new THREE.DirectionalLight("#fff0c8", 3.9);
  private readonly sky = new THREE.Group();
  private readonly sunDisc: THREE.Sprite;
  private readonly runner = new THREE.Group();
  private readonly limbs: Record<"armL" | "armR" | "legL" | "legR", THREE.Group>;
  private readonly shirt: THREE.MeshLambertMaterial;
  private readonly bottles: THREE.Group[];
  private readonly beam: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly cars: THREE.InstancedMesh;
  private readonly buses: THREE.InstancedMesh;
  private readonly people: Record<"torso" | "head" | "legs", THREE.InstancedMesh>;
  private readonly props = {} as Record<Kind, THREE.InstancedMesh>;
  private readonly markers: THREE.InstancedMesh;
  private readonly balls: THREE.InstancedMesh;
  private readonly frustum = new THREE.Frustum();
  private readonly sphere = new THREE.Sphere();
  private readonly chunks: { x: number; y: number; meshes: THREE.Object3D[] }[] = [];
  private readonly sparks: THREE.Points | null = null;
  private readonly target = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly dummy = new THREE.Object3D();
  private readonly matrix = new THREE.Matrix4();
  private distance = 9;
  private readonly clear = { value: 9 };
  private stride = 0;
  private aside = 0; // giro de la cámara durante una charla, aparte de yaw para no cambiar los controles
  private asideTo = 0;
  private burn = 0; // segundos en llamas
  private readonly flames: THREE.InstancedMesh;
  private readonly fireLight = new THREE.PointLight("#ff8a2a", 0, 16, 1.4);
  private quality = 0;
  private slowFrames = 0;
  private frames = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly world: World,
    private readonly meta: Meta,
    sim: Simulation,
    private readonly reducedMotion: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.yaw = sim.heading;

    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 70, FOG_FAR);
    this.scene.add(new THREE.HemisphereLight("#a08cf0", "#6a3590", 1.35));
    this.sunLight.castShadow = true;
    const small = window.matchMedia("(pointer: coarse)").matches;
    this.sunLight.shadow.mapSize.setScalar(small ? 1024 : 2048);
    const cam = this.sunLight.shadow.camera;
    cam.left = cam.bottom = -SHADOW_RANGE;
    cam.right = cam.top = SHADOW_RANGE;
    cam.near = 1;
    cam.far = 420;
    this.sunLight.shadow.normalBias = 0.25;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.sunDisc = this.addSky();
    this.addGround();
    this.addBuildings();
    this.addTrees();
    this.addClosures();
    this.bottles = world.water.map(([x, y]) => this.addBottle(x, y));
    [this.beam, this.ring] = this.addGoal();
    this.shirt = new THREE.MeshLambertMaterial();
    this.limbs = this.addRunner();
    this.flames = this.addFlames();
    const buses = sim.traffic.vehicles.filter((v) => v.bus).length;
    this.cars = this.addVehicles(false, sim.traffic.vehicles.length - buses);
    this.buses = this.addVehicles(true, buses);
    this.people = this.addPeople(Math.min(MAX_PEOPLE, sim.crowd.people.length));
    const painted = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const k of KINDS) this.props[k] = this.addCrowdMesh(mergeGeometries(PROPS[k]()), painted, PER_KIND);
    this.markers = this.addCrowdMesh(new THREE.ConeGeometry(0.2, 0.42, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ fog: false }), PER_KIND * 2);
    this.markers.castShadow = false;
    this.balls = this.addCrowdMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshLambertMaterial({ color: "#5fd4ff", emissive: "#1c7fb8" }), 8);
    if (!reducedMotion) this.sparks = this.addSparks();
    this.resize();
    this.follow(sim, 1);
  }

  // ------------------------------------------------------------------ escenario

  private addSky() {
    const dome = new THREE.SphereGeometry(700, 24, 12);
    const top = new THREE.Color("#140b33"), low = new THREE.Color("#c2456a"), haze = new THREE.Color(HAZE);
    const colors: number[] = [];
    const p = dome.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 700;
      const c = h < 0.02 ? haze.clone() : h < 0.22 ? haze.clone().lerp(low, (h / 0.22) * 0.55) : haze.clone().lerp(low, 0.55).lerp(top, Math.min(1, (h - 0.22) / 0.5));
      colors.push(c.r, c.g, c.b);
    }
    dome.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    this.sky.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));

    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, "rgb(255 255 235)");
    glow.addColorStop(0.22, "rgb(255 250 200)");
    glow.addColorStop(0.3, "rgb(252 225 90 / 0.55)");
    glow.addColorStop(1, "rgb(252 150 40 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, fog: false, depthWrite: false }));
    disc.scale.setScalar(190);
    this.sky.add(disc);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
    return disc;
  }

  private addGround() {
    const { data, width, height, range } = this.world;
    const { cell, nx, ny, t } = data.heat;
    const pixels = new Uint8Array(nx * ny * 4);
    t.forEach((v, i) => pixels.set([...levelColor(v, range, this.meta), 255], i * 4));
    const heat = new THREE.DataTexture(pixels, nx, ny);
    heat.colorSpace = THREE.SRGBColorSpace;
    heat.magFilter = heat.minFilter = THREE.LinearFilter;
    heat.needsUpdate = true;
    const uvAt = (x: number, y: number) => [(x / cell + 0.5) / nx, (y / cell + 0.5) / ny];
    const flat = (hex: string, offset: number) =>
      new THREE.MeshLambertMaterial({ map: heat, color: hex, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset });

    const quad = (m: Mesh, corners: number[][], y: number) => {
      for (const i of [0, 2, 1, 0, 3, 2]) {
        const [x, z] = corners[i];
        m.position.push(x, y, z);
        m.normal.push(0, 1, 0);
        m.uv.push(...uvAt(x, z));
      }
    };
    const base = emptyMesh();
    quad(base, [[-300, -300], [width + 300, -300], [width + 300, height + 300], [-300, height + 300]], 0);
    this.addFlat(base, flat("#cfc4dd", 3));

    // Calzadas y líneas de carril. Las franjas se pisan en las esquinas: comparten color y altura
    const roads = emptyMesh();
    const lines = emptyMesh();
    for (const s of data.streets) {
      const r = s.w / 2;
      for (let i = 0; i + 1 < s.p.length; i += 2) {
        const x = s.p[i], y = s.p[i + 1];
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2, b = ((k + 1) / 10) * Math.PI * 2;
          for (const [px, py] of [[x, y], [x + Math.cos(b) * r, y + Math.sin(b) * r], [x + Math.cos(a) * r, y + Math.sin(a) * r]]) {
            roads.position.push(px, 0.02, py);
            roads.normal.push(0, 1, 0);
            roads.uv.push(...uvAt(px, py));
          }
        }
        if (i + 3 >= s.p.length) continue;
        const dx = s.p[i + 2] - x, dy = s.p[i + 3] - y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const strip = (from: number, to: number, half: number) => [
          [x + ux * from + uy * half, y + uy * from - ux * half],
          [x + ux * to + uy * half, y + uy * to - ux * half],
          [x + ux * to - uy * half, y + uy * to + ux * half],
          [x + ux * from - uy * half, y + uy * from + ux * half],
        ];
        quad(roads, strip(0, len, r), 0.02);
        if (s.w >= 8) for (let d = 9; d < len - 9; d += 7) quad(lines, strip(d, d + 2.6, 0.09), 0.05);
      }
    }
    this.addFlat(roads, flat("#a397b8", 1));
    if (lines.position.length) this.addFlat(lines, new THREE.MeshLambertMaterial({ color: "#eee8f6", transparent: true, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -1 }));

    const greens = data.greens.map((g) => {
      const outline: THREE.Vector2[] = [];
      for (let i = 0; i < g.p.length; i += 2) outline.push(new THREE.Vector2(g.p[i], -g.p[i + 1]));
      return new THREE.ShapeGeometry(new THREE.Shape(outline)).rotateX(-Math.PI / 2).translate(0, 0.06, 0);
    });
    if (greens.length) {
      const mesh = new THREE.Mesh(mergeGeometries(greens), new THREE.MeshLambertMaterial({ color: color(GREEN), polygonOffset: true, polygonOffsetFactor: -2 }));
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  private addFlat(m: Mesh, material: THREE.Material) {
    const mesh = new THREE.Mesh(toGeometry(m), material);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private addBuildings() {
    const { world } = this;
    const chunks = new Map<string, Mesh>();
    const violet = [new THREE.Color("#4b3a8c"), new THREE.Color("#3f2f7a"), new THREE.Color("#5a4699"), new THREE.Color("#46377f")];
    world.data.lots.forEach((lot, id) => {
      const h = lot[0];
      const pts: THREE.Vector2[] = [];
      for (let i = 1; i < lot.length; i += 2) pts.push(new THREE.Vector2(lot[i], lot[i + 1]));
      // Sentido fijo, para que las paredes miren hacia afuera
      if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
      const key = `${Math.floor(pts[0].x / CHUNK)},${Math.floor(pts[0].y / CHUNK)}`;
      if (!chunks.has(key)) chunks.set(key, emptyMesh());
      const m = chunks.get(key)!;
      const wall = violet[id % violet.length];
      const roof = wall.clone().multiplyScalar(0.8);
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const len = a.distanceTo(b);
        if (len < 0.05) return;
        const nx = (b.y - a.y) / len, nz = -(b.x - a.x) / len;
        // Al pie, la pared toma el color del calor de la vereda
        const warm = color(levelColor(world.heatAt((a.x + b.x) / 2, (a.y + b.y) / 2), world.range, this.meta));
        const foot = wall.clone().lerp(warm, 0.5);
        const u = Math.max(1, Math.round(len / 3.2));
        const v = Math.max(1, Math.round(h / 3.1));
        const corner = [[a, 0, 0], [b, 0, u], [b, h, u], [a, h, 0]] as const;
        for (const k of [0, 2, 1, 0, 3, 2]) {
          const [p, y, s] = corner[k];
          m.position.push(p.x, y, p.y);
          m.normal.push(nx, 0, nz);
          m.uv.push(s, y ? v : 0);
          const c = y ? wall : foot;
          m.color.push(c.r, c.g, c.b);
        }
      });
      for (const face of THREE.ShapeUtils.triangulateShape(pts, [])) {
        for (const k of [face[0], face[2], face[1]]) {
          m.position.push(pts[k].x, h, pts[k].y);
          m.normal.push(0, 1, 0);
          m.uv.push(0.02, 0.02); // esquina lisa de la textura
          m.color.push(roof.r, roof.g, roof.b);
        }
      }
    });

    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#8d84b8";
    ctx.fillRect(20, 16, 24, 28);
    ctx.fillStyle = "#6f659f";
    ctx.fillRect(20, 16, 24, 5);
    const windows = new THREE.CanvasTexture(c);
    windows.wrapS = windows.wrapT = THREE.RepeatWrapping;
    windows.colorSpace = THREE.SRGBColorSpace;
    windows.anisotropy = 4;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, map: windows, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
    for (const [key, m] of chunks) {
      const mesh = new THREE.Mesh(toGeometry(m), material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.addChunk(key, mesh);
    }
  }

  private addChunk(key: string, ...meshes: THREE.Object3D[]) {
    const [i, j] = key.split(",").map(Number);
    this.chunks.push({ x: (i + 0.5) * CHUNK, y: (j + 0.5) * CHUNK, meshes });
  }

  private addTrees() {
    const chunks = new Map<string, World["data"]["trees"]>();
    for (const tree of this.world.data.trees) {
      const key = `${Math.floor(tree[0] / CHUNK)},${Math.floor(tree[1] / CHUNK)}`;
      const list = chunks.get(key);
      if (list) list.push(tree);
      else chunks.set(key, [tree]);
    }
    const trunk = new THREE.CylinderGeometry(0.16, 0.24, CANOPY_HEIGHT - 1, 5).translate(0, (CANOPY_HEIGHT - 1) / 2, 0);
    const leaves = new THREE.IcosahedronGeometry(1, 1);
    const wood = new THREE.MeshLambertMaterial({ color: "#5b3a6b" });
    const foliage = new THREE.MeshLambertMaterial({ flatShading: true });
    seeThrough(wood, this.clear);
    seeThrough(foliage, this.clear);
    const tones = ["#4aaa62", "#3b8f5c", "#66bd62", "#2f7d58"].map((c) => new THREE.Color(c));
    for (const [key, list] of chunks) {
      const trunks = new THREE.InstancedMesh(trunk, wood, list.length);
      const tops = new THREE.InstancedMesh(leaves, foliage, list.length);
      list.forEach(([x, y, r], i) => {
        this.dummy.position.set(x, 0, y);
        this.dummy.rotation.set(0, x * 7.3, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        trunks.setMatrixAt(i, this.dummy.matrix);
        this.dummy.position.y = CANOPY_HEIGHT + r * 0.25;
        this.dummy.scale.set(r, r * 0.72, r);
        this.dummy.updateMatrix();
        tops.setMatrixAt(i, this.dummy.matrix);
        tops.setColorAt(i, tones[Math.floor(x * 3 + y) % tones.length]);
      });
      tops.castShadow = tops.receiveShadow = trunks.castShadow = true;
      this.scene.add(trunks, tops);
      this.addChunk(key, trunks, tops);
    }
  }

  private addClosures() {
    for (const c of this.world.closures) {
      const parts: THREE.BufferGeometry[] = [];
      const n = Math.max(2, Math.floor(c.width / 2.4));
      for (let i = 0; i < n; i++) {
        const z = -c.width / 2 + ((i + 0.5) * c.width) / n;
        for (const y of [0.55, 1.05]) {
          for (let k = 0; k < 4; k++) parts.push(box(0.12, 0.28, 0.5, 0, y, z - 0.75 + k * 0.5, k % 2 ? "#eee8f6" : "#ff7a1a"));
        }
        parts.push(box(0.5, 1.25, 0.1, 0, 0.62, z - 0.95, "#eee8f6"), box(0.5, 1.25, 0.1, 0, 0.62, z + 0.95, "#eee8f6"));
      }
      const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#552200" }));
      mesh.position.set(c.x, 0, c.y);
      mesh.rotation.y = -c.angle;
      mesh.castShadow = true;
      this.scene.add(mesh);
    }
  }

  private addBottle(x: number, y: number) {
    const group = new THREE.Group();
    const water = new THREE.MeshLambertMaterial({ color: "#5fd4ff", emissive: "#1c7fb8" });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1, 10), water);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 0.3, 10), water);
    neck.position.y = 0.65;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 10), new THREE.MeshLambertMaterial({ color: "#eee8f6" }));
    cap.position.y = 0.86;
    const bottle = new THREE.Group().add(body, neck, cap);
    bottle.position.y = 1.5;
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.6, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#7fe0ff", transparent: true, opacity: 0.8 }));
    halo.position.y = 0.12;
    group.add(bottle, halo);
    group.position.set(x, 0, y);
    this.scene.add(group);
    return group;
  }

  private addGoal(): [THREE.Mesh, THREE.Mesh] {
    const [x, y] = this.world.goal;
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    const fade = ctx.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, "rgb(252 225 90 / 0)");
    fade.addColorStop(1, "rgb(252 225 90 / 0.75)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 1, 64);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 110, 20, 1, true).translate(0, 55, 0),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    const ring = new THREE.Mesh(new THREE.RingGeometry(6.5, 7.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#fce15a", transparent: true, opacity: 0.9 }));
    beam.position.set(x, 0, y);
    ring.position.set(x, 0.15, y);
    this.scene.add(beam, ring);
    return [beam, ring];
  }

  private addRunner() {
    const lambert = (c: string) => new THREE.MeshLambertMaterial({ color: c });
    const skin = lambert("#c98a63"), shorts = lambert("#2b1d5c"), shoes = lambert("#eee8f6"), cap = lambert("#fce15a");
    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      return mesh;
    };
    // Mira hacia +x
    const torso = part(new THREE.CapsuleGeometry(0.23, 0.42, 4, 10), this.shirt, 0, 1.22, 0);
    const hips = part(new THREE.CapsuleGeometry(0.2, 0.08, 4, 10), shorts, 0, 0.92, 0);
    const head = part(new THREE.SphereGeometry(0.19, 14, 10), skin, 0.03, 1.72, 0);
    const hat = part(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0.02, 1.75, 0);
    const visor = part(new THREE.BoxGeometry(0.2, 0.03, 0.26), cap, 0.24, 1.76, 0);
    this.runner.add(torso, hips, head, hat, visor);
    const limb = (y: number, z: number, length: number, r: number, upper: THREE.Material, lower: THREE.Material, foot: boolean) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, y, z);
      pivot.add(part(new THREE.CapsuleGeometry(r, length * 0.42, 3, 8), upper, 0, -length * 0.25, 0));
      pivot.add(part(new THREE.CapsuleGeometry(r * 0.82, length * 0.42, 3, 8), lower, 0, -length * 0.7, 0));
      if (foot) pivot.add(part(new THREE.BoxGeometry(0.3, 0.11, 0.14), shoes, 0.06, -length, 0));
      this.runner.add(pivot);
      return pivot;
    };
    this.runner.scale.setScalar(1.2);
    this.scene.add(this.runner);
    return {
      armL: limb(1.45, -0.3, 0.62, 0.075, this.shirt, skin, false),
      armR: limb(1.45, 0.3, 0.62, 0.075, this.shirt, skin, false),
      legL: limb(0.88, -0.12, 0.82, 0.105, shorts, skin, true),
      legR: limb(0.88, 0.12, 0.82, 0.105, shorts, skin, true),
    };
  }

  private addFlames() {
    const flame = new THREE.ConeGeometry(0.16, 0.6, 5).translate(0, 0.3, 0);
    const mesh = new THREE.InstancedMesh(flame, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, depthWrite: false, fog: false }), FLAMES);
    for (let i = 0; i < FLAMES; i++) mesh.setColorAt(i, FIRE[i % FIRE.length]);
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.scene.add(mesh, this.fireLight);
    return mesh;
  }

  private addVehicles(bus: boolean, count: number) {
    const { length: l, width: w } = vehicleSize(bus);
    const parts = bus
      ? [
          box(l, 2.3, w, 0, 1.55, 0, "#e6463f"), box(l + 0.02, 0.85, w + 0.04, 0, 1.95, 0, "#1b1040"), box(l + 0.03, 0.22, w + 0.05, 0, 1.2, 0, "#fce15a"),
          box(0.1, 0.25, 0.5, l / 2, 0.85, -0.8, "#fffbe0"), box(0.1, 0.25, 0.5, l / 2, 0.85, 0.8, "#fffbe0"),
        ]
      : [
          box(l, 0.7, w, 0, 0.7, 0, "#d9cff0"), box(l * 0.5, 0.6, w * 0.88, -0.2, 1.3, 0, "#1b1040"), box(l * 0.44, 0.08, w * 0.84, -0.2, 1.63, 0, "#d9cff0"),
          box(0.1, 0.18, 0.4, l / 2, 0.75, -0.6, "#fffbe0"), box(0.1, 0.18, 0.4, l / 2, 0.75, 0.6, "#fffbe0"),
        ];
    for (const x of [-l * 0.3, l * 0.3]) parts.push(box(0.66, 0.66, w + 0.06, x, 0.33, 0, "#0d0826"));
    return this.addCrowdMesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }), count);
  }

  /** Malla para muchos objetos que se mueven. En cada cuadro se cargan solo los que entran en cámara. */
  private addCrowdMesh(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.setColorAt(0, new THREE.Color("#fff")); // reserva el color de cada uno
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.frustumCulled = false; // el descarte se hace uno por uno en visible()
    this.scene.add(mesh);
    return mesh;
  }

  private addPeople(count: number) {
    const torso = mergeGeometries([
      new THREE.CapsuleGeometry(0.22, 0.44, 3, 8).translate(0, 1.2, 0),
      new THREE.CapsuleGeometry(0.07, 0.5, 2, 6).translate(0, 1.14, -0.3),
      new THREE.CapsuleGeometry(0.07, 0.5, 2, 6).translate(0, 1.14, 0.3),
    ]);
    const head = mergeGeometries([
      new THREE.SphereGeometry(0.18, 10, 8).translate(0.03, 1.7, 0),
      new THREE.CylinderGeometry(0.07, 0.07, 0.14, 6).translate(0, 1.54, 0),
    ]);
    const leg = new THREE.CapsuleGeometry(0.095, 0.66, 2, 6).translate(0, -0.42, 0);
    return {
      torso: this.addCrowdMesh(torso, new THREE.MeshLambertMaterial(), count),
      head: this.addCrowdMesh(head, new THREE.MeshLambertMaterial(), count),
      legs: this.addCrowdMesh(leg, new THREE.MeshLambertMaterial(), count * 2),
    };
  }

  private visible(x: number, y: number, radius: number, far: number) {
    this.sphere.center.set(x, 1, y);
    this.sphere.radius = radius;
    return this.sphere.center.distanceToSquared(this.camera.position) < far * far && this.frustum.intersectsSphere(this.sphere);
  }

  /** Aire caliente: puntos que suben del suelo alrededor de quien corre. */
  private addSparks() {
    const n = 140;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [(Math.random() - 0.5) * 50, Math.random() * 5, (Math.random() - 0.5) * 50]).flat(), 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ color: "#fcb45a", size: 0.11, transparent: true, opacity: 0.6, depthWrite: false }));
    points.frustumCulled = false;
    this.scene.add(points);
    return points;
  }

  // ------------------------------------------------------------------ cada cuadro

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIOS[this.quality]));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 68 : 58;
    this.camera.updateProjectionMatrix();
  }

  /** Gira la cámara con el mouse o el dedo. */
  look(dx: number, dy: number) {
    this.yaw += dx;
    this.pitch = Math.min(1.15, Math.max(0.14, this.pitch + dy));
  }

  render(sim: Simulation, dt: number, autoTurn: boolean) {
    this.adaptQuality(dt);
    if (autoTurn && sim.speed > 1) {
      const diff = Math.atan2(Math.sin(sim.heading - this.yaw), Math.cos(sim.heading - this.yaw));
      if (Math.abs(diff) < 2.5) this.yaw += diff * Math.min(1, dt * 1.7); // yendo hacia la cámara no gira
    }
    if (sim.status === "lost") {
      this.burn += dt;
      if (!this.reducedMotion && this.burn < FALL_AT) this.yaw += dt * 0.7;
    }
    if (sim.held > 0 && !this.reducedMotion) {
      // Se corre al costado con más lugar, para ver a los dos
      if (!this.asideTo) {
        const room = (side: number) => {
          const a = this.yaw + side;
          let d = 0;
          while (d < 9 && !this.world.roof[this.world.index(sim.x - Math.cos(a) * d, sim.y - Math.sin(a) * d)]) d += 0.5;
          return d;
        };
        const off = sim.heading - this.yaw;
        const turn = Math.atan2(Math.sin(off), Math.cos(off));
        const sides = [turn + 1, turn - 1].map((a) => Math.atan2(Math.sin(a), Math.cos(a)));
        this.asideTo = sides.sort((a, b) => room(b) - Math.abs(b) - (room(a) - Math.abs(a)))[0];
      }
    } else this.asideTo = 0;
    this.aside += (this.asideTo - this.aside) * Math.min(1, dt * 5);
    this.animateRunner(sim, dt);
    this.animateFire(sim);
    this.follow(sim, dt);
    this.placeSun(sim.sun);
    this.animateProps(sim, dt);
    this.drawMoving(sim);
    this.renderer.render(this.scene, this.camera);
  }

  private follow(sim: Simulation, dt: number) {
    const eye = 2.1;
    this.target.set(sim.x, eye, sim.y);
    const back = Math.cos(this.pitch), up = Math.sin(this.pitch);
    const yaw = this.yaw + this.aside;
    const bx = -Math.cos(yaw) * back, bz = -Math.sin(yaw) * back;
    let free = this.burn > 0 ? 5.5 : 10.5; // en llamas, se acerca
    for (let d = 0.6; d <= free; d += 0.35) {
      const roof = this.world.roof[this.world.index(sim.x + bx * d, sim.y + bz * d)];
      if (roof > 0 && eye + up * d < roof + 0.5) {
        free = Math.max(1.4, d - 0.7);
        break;
      }
    }
    // Se acerca enseguida para no atravesar paredes y se aleja de a poco
    this.distance = free < this.distance && this.burn === 0 ? free : this.distance + (free - this.distance) * Math.min(1, dt * (this.burn > 0 ? 4 : 2.5));
    const shake = sim.stumble > 0.7 && !this.reducedMotion ? Math.sin(sim.time * 70) * 0.12 : 0;
    this.camera.position.set(sim.x + bx * this.distance, eye + up * this.distance + shake, sim.y + bz * this.distance);
    this.clear.value = this.distance;
    // Mira un poco más adelante, para que se vea la calle y no la nuca
    const ahead = 1 - Math.min(1, this.burn * 3); // en llamas, se centra en el cuerpo
    this.camera.lookAt(this.target.x - bx * 5 * ahead, eye - 0.8 + 1.9 * ahead, this.target.z - bz * 5 * ahead);
    this.sky.position.copy(this.camera.position);
  }

  private placeSun(sun: Sun) {
    const dir = new THREE.Vector3(sun.east, sun.slope, sun.south).normalize();
    // De a pasos de un metro, para que el borde de las sombras no tiemble al avanzar
    const x = Math.round(this.target.x + Math.cos(this.yaw) * 30), z = Math.round(this.target.z + Math.sin(this.yaw) * 30);
    this.sunLight.target.position.set(x, 0, z);
    this.sunLight.position.set(x, 0, z).addScaledVector(dir, 200);
    this.sunDisc.position.copy(dir).multiplyScalar(620);
  }

  private animateRunner(sim: Simulation, dt: number) {
    const { armL, armR, legL, legR } = this.limbs;
    this.runner.position.set(sim.x, 0, sim.y);
    const turn = Math.atan2(Math.sin(-sim.heading - this.runner.rotation.y), Math.cos(-sim.heading - this.runner.rotation.y));
    this.runner.rotation.y += turn * Math.min(1, dt * 12);
    this.stride += sim.speed * dt * (sim.running ? 1.15 : 1.5);
    const swing = Math.sin(this.stride) * Math.min(1, sim.speed / 5) * (sim.running ? 1.05 : 0.65);
    legL.rotation.z = swing;
    legR.rotation.z = -swing;
    armL.rotation.z = -swing * 0.9;
    armR.rotation.z = swing * 0.9;
    // Con poca vida se encorva y se pone roja; al perder, cae
    const tired = 1 - sim.life / 100;
    const fallen = this.burn > FALL_AT;
    const lean = fallen ? -1.5 : this.burn > 0 ? 0 : -(sim.running ? 0.2 : 0.05) - tired * tired * 0.3 - (sim.stumble > 0 ? 0.6 : 0);
    this.runner.rotation.order = "YXZ";
    this.runner.rotation.z += (lean - this.runner.rotation.z) * Math.min(1, dt * 7);
    if (this.burn > 0 && !fallen) {
      // Corre en el lugar y agita los brazos en alto
      const beat = this.reducedMotion ? 0 : this.burn;
      legL.rotation.z = Math.sin(beat * 19) * 0.8;
      legR.rotation.z = -legL.rotation.z;
      armL.rotation.z = Math.PI + Math.sin(beat * 23) * 0.45;
      armR.rotation.z = Math.PI + Math.cos(beat * 21) * 0.45;
    } else if (fallen) for (const l of [armL, armR, legL, legR]) l.rotation.z *= 0.85;
    this.runner.position.y = fallen ? 0.25 : Math.abs(Math.cos(this.stride)) * Math.min(1, sim.speed / 6) * 0.09;
    this.shirt.color.set("#5fd4ff").lerp(new THREE.Color("#ff3b2f"), Math.min(1, tired * 1.15));
    this.shirt.emissive.copy(this.shirt.color).multiplyScalar(0.25);
  }

  /** Llamas de dibujito alrededor del cuerpo: crecen, acompañan la caída y se apagan. */
  private animateFire(sim: Simulation) {
    const t = this.burn;
    this.flames.visible = t > 0;
    if (t === 0) return;
    const { dummy } = this;
    const down = Math.min(1, Math.max(0, (t - FALL_AT) / 0.35));
    const power = Math.min(1, t / 0.35) * (1 - Math.min(0.7, Math.max(0, t - FALL_AT) * 0.8));
    const flicker = this.reducedMotion ? 0 : t;
    const cos = Math.cos(sim.heading), sin = Math.sin(sim.heading);
    dummy.rotation.order = "YXZ";
    for (let i = 0; i < FLAMES; i++) {
      const life = (i * 0.618 + flicker * (1.1 + (i % 4) * 0.25)) % 1; // cada llama sube y vuelve a empezar
      const around = i * 2.4;
      const up = 0.25 + ((i * 0.37) % 1) * 1.6; // a qué altura del cuerpo nace
      const r = 0.42 * (1 - life * 0.5);
      // Al caer hacia adelante, lo que estaba arriba pasa a estar adelante
      const ahead = Math.cos(around) * r + up * down * 1.1;
      const side = Math.sin(around) * r;
      dummy.position.set(sim.x + cos * ahead - sin * side, up * (1 - down * 0.85) + life * 0.7, sim.y + sin * ahead + cos * side);
      dummy.rotation.set(Math.sin(around + flicker * 9) * 0.25, around, Math.cos(around + flicker * 8) * 0.25);
      dummy.scale.setScalar(Math.max(0.01, power * Math.sin(Math.PI * Math.min(1, life + 0.15)) * 2.1));
      dummy.updateMatrix();
      this.flames.setMatrixAt(i, dummy.matrix);
    }
    this.flames.instanceMatrix.needsUpdate = true;
    this.fireLight.position.set(sim.x, 2, sim.y);
    this.fireLight.intensity = power * (26 + Math.sin(flicker * 31) * 6);
  }

  private animateProps(sim: Simulation, dt: number) {
    this.bottles.forEach((b, i) => {
      b.visible = sim.waterLeft[i];
      b.children[0].rotation.y += dt * 1.6;
      b.children[0].position.y = 1.5 + (this.reducedMotion ? 0 : Math.sin(sim.time * 2.4) * 0.15);
    });
    const pulse = this.reducedMotion ? 1 : 1 + Math.sin(sim.time * 3) * 0.08;
    this.ring.scale.set(pulse, 1, pulse);
    this.beam.visible = sim.goalDistance > 12;
    if (this.sparks) {
      const p = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, (p.getY(i) + dt * (0.6 + (i % 5) * 0.25)) % 5);
      p.needsUpdate = true;
      this.sparks.position.set(Math.round(sim.x / 10) * 10, 0, Math.round(sim.y / 10) * 10);
      this.sparks.visible = !sim.resting;
    }
  }

  /** Vehículos y peatones: a la placa de video van solo los que entran en cámara (con margen para su sombra). */
  private drawMoving(sim: Simulation) {
    const { camera, cars, buses, dummy } = this;
    const { torso, head, legs } = this.people;
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const c of this.chunks) {
      const near = Math.hypot(c.x - camera.position.x, c.y - camera.position.z) < FOG_FAR + CHUNK;
      for (const m of c.meshes) m.visible = near;
    }

    dummy.rotation.order = "YXZ";
    dummy.scale.setScalar(1);
    cars.count = buses.count = 0;
    sim.traffic.vehicles.forEach((v, i) => {
      if (!this.visible(v.x, v.y, v.bus ? 11 : 7, FOG_FAR)) return;
      const mesh = v.bus ? buses : cars;
      dummy.position.set(v.x, 0, v.y);
      dummy.rotation.set(0, -v.angle, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      mesh.setColorAt(mesh.count++, v.bus ? WHITE : CAR_COLORS[i % CAR_COLORS.length]);
    });

    let n = 0;
    const addPerson = (p: { x: number; y: number; angle: number; speed: number; stride: number }, look: number, size: number, shirt: THREE.Color) => {
      if (n >= torso.instanceMatrix.count) return;
      const swing = p.speed > 0 ? Math.sin(p.stride * 2.6) * 0.55 : 0;
      dummy.scale.setScalar(size);
      dummy.position.set(p.x, 0, p.y);
      dummy.rotation.set(0, -p.angle, 0);
      dummy.updateMatrix();
      torso.setMatrixAt(n, dummy.matrix);
      head.setMatrixAt(n, dummy.matrix);
      torso.setColorAt(n, shirt);
      head.setColorAt(n, SKINS[Math.floor(look * 41) % SKINS.length]);
      for (const side of [0, 1]) {
        const z = (side ? 0.11 : -0.11) * size;
        dummy.position.set(p.x - Math.sin(p.angle) * z, 0.88 * size, p.y + Math.cos(p.angle) * z);
        dummy.rotation.z = side ? swing : -swing;
        dummy.updateMatrix();
        legs.setMatrixAt(n * 2 + side, dummy.matrix);
        legs.setColorAt(n * 2 + side, TROUSERS[Math.floor(look * 29) % TROUSERS.length]);
      }
      n++;
    };
    this.drawEncounters(sim, addPerson);
    for (const p of sim.crowd.near) {
      if (this.visible(p.x, p.y, 3.5, PEOPLE_FAR)) addPerson(p, p.look, 1.02 + p.look * 0.2, SHIRTS[Math.floor(p.look * 97) % SHIRTS.length]);
    }
    torso.count = head.count = n;
    legs.count = n * 2;
    dummy.scale.setScalar(1);
    for (const mesh of [cars, buses, torso, head, legs, this.markers, this.balls, ...Object.values(this.props)]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** Vecinos, vendedores, perros y demás: el cuerpo es el de cualquier peatón, más lo propio de cada uno. */
  private drawEncounters(sim: Simulation, addPerson: (p: Encounter, look: number, size: number, shirt: THREE.Color) => void) {
    const { dummy, markers, balls } = this;
    markers.count = balls.count = 0;
    for (const k of KINDS) this.props[k].count = 0;
    const put = (mesh: THREE.InstancedMesh, tint: THREE.Color) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      mesh.setColorAt(mesh.count++, tint);
    };
    for (const e of sim.encounters.near) {
      if (e.ball) {
        const { from, to, t } = e.ball;
        dummy.scale.setScalar(1);
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(from[0] + (to[0] - from[0]) * t, 1.5 * (1 - t) + 1 * t + Math.sin(t * Math.PI) * 1.6, from[1] + (to[1] - from[1]) * t);
        put(balls, WHITE);
      }
      if (!this.visible(e.x, e.y, 4, PEOPLE_FAR)) continue;
      const who = WHO[e.kind];
      if (who) addPerson(e, e.look, who.size, who.shirt);
      const barking = e.kind === "perro" && sim.slowed > 0 && e.state === "done";
      dummy.scale.setScalar(who?.size ?? (e.kind === "perro" ? 1.15 : 1));
      dummy.position.set(e.x, who ? 0 : Math.abs(Math.sin(barking && !this.reducedMotion ? sim.time * 14 : e.stride * 1.8)) * 0.14, e.y);
      dummy.rotation.set(0, -e.angle, 0);
      put(this.props[e.kind], WHITE);
      if (e.state === "done" || e.kind === "naranja") continue;
      const top = e.kind === "achilata" ? 3.4 : e.kind === "perro" ? 1.7 : 2.55 * (who?.size ?? 1);
      dummy.scale.setScalar(1);
      dummy.position.y = top + (this.reducedMotion ? 0 : Math.sin(sim.time * 4 + e.look * 6) * 0.1);
      put(markers, WARNING[e.state === "coming" ? 1 : 0]);
    }
  }

  /** Dónde cae en la pantalla, en píxeles, un punto a `height` metros del suelo. Null si queda detrás de la cámara. */
  screenAt(x: number, y: number, height: number) {
    const p = this.point.set(x, height, y).project(this.camera);
    if (p.z > 1) return null;
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  /** Lo que se está dibujando, para los tests y para medir. */
  get drawn() {
    return { vehicles: this.cars.count + this.buses.count, people: this.people.torso.count, triangles: this.renderer.info.render.triangles };
  }

  private adaptQuality(dt: number) {
    this.frames++;
    if (dt > 1 / 38) this.slowFrames++;
    if (this.frames < 90) return;
    if (this.slowFrames > 55 && this.quality < PIXEL_RATIOS.length - 1) {
      this.quality++;
      this.resize();
    }
    this.frames = this.slowFrames = 0;
  }

  dispose() {
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const m of [mesh.material ?? []].flat() as THREE.MeshLambertMaterial[]) {
        m.map?.dispose();
        m.dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.sunLight.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
