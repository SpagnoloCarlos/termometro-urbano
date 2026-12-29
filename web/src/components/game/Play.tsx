"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import ShareButton from "@/components/ShareButton";
import { duration } from "@/lib/game/clock";
import { drawMap, levelGradient } from "@/lib/game/colors";
import { LEVELS, type Level } from "@/lib/game/levels";
import { PHONE_PHRASES, PHRASES, phraseBag, SITUATIONS } from "@/lib/game/phrases";
import { LIFE_FOR_STAR, starsFor, type Best } from "@/lib/game/progress";
import { Simulation, STEP, type GameEvent } from "@/lib/game/simulation";
import { clockLabel } from "@/lib/game/sun";
import { World, type LevelData } from "@/lib/game/world";
import { HOLD, KINDS, type Kind } from "@/lib/game/encounters";
import { dataUrl, fmt, type Meta } from "@/lib/thermal";
import { GameScene } from "./GameScene";
import Hud, { readHud, type HudState } from "./Hud";
import { drawMinimap, LevelMap } from "./Minimap";
import { Sound } from "./sound";
import Stars from "./Stars";
import TouchControls, { type Stick } from "./TouchControls";

declare global {
  interface Window {
    /** Los tests de navegador lo definen para acceder a la partida en curso. */
    __siesta?: (sim: Simulation, view: GameScene) => void;
  }
}

type Phase = "loading" | "error" | "nowebgl" | "preview" | "playing" | "paused" | "burning" | "won" | "lost";
type Bubble = { id: number; text: string; person: { x: number; y: number }; height: number; from: number; until: number };
type Loaded = { world: World; meta: Meta; map: HTMLCanvasElement };

const BURN_MS = 2600; // lo que dura la animación antes del cartel de derrota
const BUBBLE_SECONDS = 3;
const BUBBLE_HEIGHT = 2.35; // metros: apenas arriba de la cabeza
const bags = Object.fromEntries(
  KINDS.map((k) => [k, { call: phraseBag(SITUATIONS[k].call), talk: phraseBag(SITUATIONS[k].talk), miss: phraseBag(SITUATIONS[k].miss) }]),
) as Record<Kind, { call: () => string | undefined; talk: () => string[] | undefined; miss: () => string | undefined }>;
const MEET_SOUNDS = { perro: "bark", bombucha: "splash", naranja: "slip" } as const;
const nextPhrase = phraseBag(PHRASES);
const nextPhonePhrase = phraseBag(PHONE_PHRASES);
const KEYS: Record<string, [axis: "forward" | "right", value: number]> = {
  KeyW: ["forward", 1], ArrowUp: ["forward", 1], KeyS: ["forward", -1], ArrowDown: ["forward", -1],
  KeyD: ["right", 1], ArrowRight: ["right", 1], KeyA: ["right", -1], ArrowLeft: ["right", -1],
};
const MESSAGES: Record<GameEvent, string> = {
  hit: "¡Cuidado con el tránsito! Perdiste 12 de vida",
  bump: "Chocaste a alguien: 4 de vida menos",
  water: "Agua fresca: recuperaste 15 de vida",
  rest: "Hay árboles: caminá o quedate quieto para recuperar vida",
  closure: "Hay una calle cortada cerca. Mirá el minimapa",
};
// Recomendaciones del Ministerio de Salud (ver el enlace en la pantalla de derrota)
const TIPS = [
  "Llevá siempre agua y tomá aunque no tengas sed.",
  "Evitá el sol entre las 10 de la mañana y las 4 de la tarde.",
  "Usá ropa holgada, liviana y de colores claros, y cubrite la cabeza.",
  "Si hacés actividad física, elegí las horas de menos calor.",
];
const HEALTH_URL = "https://www.argentina.gob.ar/salud/verano/consejosprotegersesol";

const primary = "rounded-full bg-heat px-5 py-2.5 font-medium text-night transition-colors hover:bg-ash";
const secondary = "rounded-full border border-line px-5 py-2.5 transition-colors hover:border-heat";

function tutorial(sim: Simulation, touch: boolean) {
  if (sim.world.level.id !== 1) return null;
  if (sim.time < 7) return touch ? "Movete con la palanca y girá la cámara arrastrando" : "Movete con WASD o las flechas. Shift para correr";
  if (sim.time < 13) return "La gente no se corre: si la chocás corriendo, perdés vida. Podés bajar a la calle, pero mirá si vienen autos";
  if (sim.time < 20) return "Las flechas amarillas marcan a quienes te van a demorar. Los vecinos no bajan a la calle: pasá lejos o rápido";
  if (sim.time < 26) return "A la sombra gastás un tercio. Buscá los árboles y la pared del lado oeste";
  if (sim.time < 33) return "El punto amarillo del minimapa es la meta. El verde es donde se descansa";
  return null;
}

function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-night/70 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="dialogo" className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 sm:p-8">
        <h2 id="dialogo" className="font-display text-4xl font-bold leading-none text-balance">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export default function Play({
  level, muted, onMuted, onResult, onExit, onLevel,
}: {
  level: Level;
  muted: boolean;
  onMuted: (muted: boolean) => void;
  onResult: (id: number, result: Best) => void;
  onExit: () => void;
  onLevel: (id: number) => void;
}) {
  const [phase, setPhaseState] = useState<Phase>("loading");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<Best | null>(null);
  const [wasted, setWasted] = useState(0);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [round, setRound] = useState(0);

  const canvas = useRef<HTMLDivElement>(null);
  const bubbleEls = useRef(new Map<number, HTMLElement>());
  const minimap = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("loading"); // la lee el bucle de dibujo
  const stick = useRef<Stick>({ forward: 0, right: 0, run: false });
  const keys = useRef(new Set<string>());
  const scene = useRef<GameScene | null>(null);
  const sound = useRef<Sound | null>(null);
  const looking = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookedAt = useRef(0);
  const mutedRef = useRef(muted);

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
    sound.current?.setPaused(p === "paused");
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
    sound.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(["meta.json", `juego_${level.id}.json`].map((f) => fetch(dataUrl(f)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(f))))))
      .then((files) => {
        if (cancelled) return;
        const [meta, data] = files as [Meta, LevelData];
        const world = new World(data, level);
        setLoaded({ world, meta, map: drawMap(world, meta) });
        setPhase("preview");
      })
      .catch(() => !cancelled && setPhase("error"));
    return () => {
      cancelled = true;
    };
  }, [level, setPhase]);

  const start = useCallback(() => {
    try {
      sound.current ??= new Sound(mutedRef.current);
    } catch {
      // sin Web Audio se juega en silencio
    }
    setResult(null);
    setMessage(null);
    setBubbles([]);
    setRound((r) => r + 1);
    setPhase("playing");
  }, [setPhase]);

  // Partida: se arma de nuevo en cada intento, y se libera todo al salir o al ocultarse la página
  useEffect(() => {
    if (!round || !loaded || !canvas.current) return;
    const holder = canvas.current;
    const surface = document.createElement("canvas");
    surface.className = "block h-full w-full";
    surface.dataset.testid = "escena";
    holder.replaceChildren(surface);
    const sim = new Simulation(loaded.world, round);
    let view: GameScene;
    try {
      view = new GameScene(surface, loaded.world, loaded.meta, sim, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      const t = setTimeout(() => setPhase("nowebgl"));
      return () => clearTimeout(t);
    }
    scene.current = view;
    window.__siesta?.(sim, view);
    stick.current = { forward: 0, right: 0, run: false };
    const touch = window.matchMedia("(pointer: coarse)").matches;
    let last = performance.now();
    let debt = 0;
    let hudAt = 0;
    let messageUntil = 0;
    let frame = 0;
    let burningSince = 0;
    let talking: Bubble[] = [];
    let pending: Bubble[] = []; // lo que sigue de cada charla
    let bubbleId = 0;

    const say = (list: Bubble[]) => {
      talking = list;
      setBubbles(list);
    };
    /** Cada globo sigue a quien habla, sin salirse de la pantalla. */
    const placeBubbles = () => {
      for (const b of talking) {
        const el = bubbleEls.current.get(b.id);
        if (!el) continue;
        const at = view.screenAt(b.person.x, b.person.y, b.height);
        el.style.visibility = at ? "visible" : "hidden";
        if (!at) continue;
        const half = el.offsetWidth / 2 + 8;
        const x = Math.max(half, Math.min(holder.clientWidth - half, at.x));
        const y = Math.max(el.offsetHeight + 8, Math.min(holder.clientHeight - 8, at.y));
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    };

    const finish = () => {
      const { life, time } = sim;
      sound.current?.event(sim.status === "won" ? "won" : "lost");
      if (sim.status === "won") {
        const r = { stars: starsFor(life, time, level.target), time, life };
        setResult(r);
        setWasted(Math.round(sim.wasted));
        onResult(level.id, r);
      }
      setHud(readHud(sim));
      setPhase(sim.status === "won" ? "won" : "lost");
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (phaseRef.current === "paused") return;
      const playing = phaseRef.current === "playing";
      if (playing) {
        let { forward, right } = stick.current;
        for (const code of keys.current) {
          const key = KEYS[code];
          if (key?.[0] === "forward") forward += key[1];
          else if (key) right += key[1];
        }
        const size = Math.max(1, Math.hypot(forward, right));
        const cos = Math.cos(view.yaw), sin = Math.sin(view.yaw);
        const input = {
          x: (forward * cos - right * sin) / size,
          y: (forward * sin + right * cos) / size,
          run: stick.current.run || keys.current.has("ShiftLeft") || keys.current.has("ShiftRight"),
        };
        for (debt += dt; debt >= STEP && sim.status === "playing"; debt -= STEP) sim.step(input);
        for (const e of sim.events.splice(0)) {
          sound.current?.event(e);
          setMessage(MESSAGES[e]);
          messageUntil = now + 3200;
        }
        for (const v of sim.honks.splice(0)) sound.current?.honk(v, sim, view.yaw);
        for (const person of sim.bumped.splice(0)) {
          const text = person.distracted ? nextPhonePhrase() : nextPhrase();
          say([...talking.filter((b) => b.person !== person), { id: bubbleId++, text, person, height: BUBBLE_HEIGHT, from: sim.time, until: sim.time + BUBBLE_SECONDS }]);
        }
        for (const { who, what } of sim.said.splice(0)) {
          const { kind } = who;
          const said = bags[kind][what === "meet" ? "talk" : what]() ?? [];
          const lines = typeof said === "string" ? [said] : said;
          const each = what === "meet" ? Math.max(1.8, HOLD[kind] / Math.max(1, lines.length)) : 2;
          const height = kind === "perro" ? 1.4 : kind === "bombucha" ? 1.9 : BUBBLE_HEIGHT;
          pending = [
            ...pending.filter((b) => b.person !== who),
            ...lines.map((text, i) => ({ id: bubbleId++, text, person: who, height, from: sim.time + i * each, until: sim.time + (i + 1) * each })),
          ];
          if (what === "meet") {
            sound.current?.event(kind in MEET_SOUNDS ? MEET_SOUNDS[kind as keyof typeof MEET_SOUNDS] : "talk");
            setMessage(SITUATIONS[kind].message);
            messageUntil = now + 3200;
          } else if (what === "call" && (kind === "perro" || kind === "achilata")) sound.current?.event(kind === "perro" ? "bark" : "bell");
        }
        const due = pending.filter((b) => b.from <= sim.time);
        if (due.length) {
          pending = pending.filter((b) => b.from > sim.time);
          say([...talking.filter((b) => !due.some((d) => d.person === b.person)), ...due]);
        }
        if (talking.some((b) => b.until < sim.time)) say(talking.filter((b) => b.until >= sim.time));
        if (messageUntil < now) setMessage(tutorial(sim, touch));
        sound.current?.update(sim, dt);
        if (now - hudAt > 120) {
          hudAt = now;
          setHud(readHud(sim));
          if (minimap.current) drawMinimap(minimap.current, loaded.map, sim);
        }
        if (sim.status === "won") finish();
        if (sim.status === "lost") {
          burningSince = now;
          sound.current?.event("burn");
          setMessage(null);
          say([]);
          pending = [];
          setHud(readHud(sim));
          setPhase("burning");
        }
      }
      if (phaseRef.current === "burning" && now - burningSince > BURN_MS) finish();
      view.render(sim, dt, !looking.current && now - lookedAt.current > 1200);
      placeBubbles();
    };
    frame = requestAnimationFrame(loop);

    const resize = new ResizeObserver(() => view.resize());
    resize.observe(holder);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      view.dispose();
      surface.remove();
      scene.current = null;
    };
  }, [round, loaded, level, onResult, setPhase]);

  useEffect(() => {
    const pressed = keys.current;
    const pause = () => {
      pressed.clear();
      if (phaseRef.current === "playing") setPhase("paused");
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === "Escape" && !e.repeat) {
        if (phaseRef.current === "paused") setPhase("playing");
        else pause();
      }
      if (phaseRef.current !== "playing") return;
      if (KEYS[e.code]) e.preventDefault();
      pressed.add(e.code);
    };
    const up = (e: KeyboardEvent) => pressed.delete(e.code);
    const hidden = () => document.hidden && pause();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", hidden);
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", hidden);
      document.documentElement.style.overflow = overflow;
      sound.current?.dispose();
      sound.current = null;
    };
  }, [setPhase]);

  const lookMove = (e: PointerEvent) => {
    const from = looking.current;
    if (!from || from.id !== e.pointerId) return;
    const speed = e.pointerType === "touch" ? 0.007 : 0.0045;
    scene.current?.look((e.clientX - from.x) * speed, (e.clientY - from.y) * speed * 0.7);
    looking.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const lookEnd = (e: PointerEvent) => {
    if (looking.current?.id !== e.pointerId) return;
    looking.current = null;
    lookedAt.current = performance.now();
  };

  const running = phase === "playing" || phase === "paused" || phase === "burning";
  const next = LEVELS.find((l) => l.id === level.id + 1);
  const exit = <button className={secondary} onClick={onExit}>Elegir nivel</button>;

  return (
    <div className="fixed inset-0 z-50 select-none overflow-hidden bg-night text-ash" data-phase={phase} data-testid="juego">
      <div
        ref={canvas}
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          if (looking.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          looking.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={lookMove}
        onPointerUp={lookEnd}
        onPointerCancel={lookEnd}
      />

      {hud && running && (
        <>
          <div aria-live="polite" className="pointer-events-none absolute inset-0 overflow-hidden">
            {bubbles.map((b) => (
              <div
                key={b.id}
                ref={(el) => {
                  if (el) bubbleEls.current.set(b.id, el);
                  else bubbleEls.current.delete(b.id);
                }}
                data-testid="globo"
                className="invisible absolute left-0 top-0 w-max max-w-56 pb-2.5"
              >
                <p className="relative origin-bottom rounded-2xl bg-ash px-3.5 py-2 text-center font-medium leading-snug text-night text-balance after:absolute after:left-1/2 after:top-full after:-translate-x-1/2 after:border-x-8 after:border-t-10 after:border-x-transparent after:border-t-ash motion-safe:transition motion-safe:duration-200 motion-safe:starting:scale-50 motion-safe:starting:opacity-0">
                  {b.text}
                </p>
              </div>
            ))}
          </div>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,transparent_45%,rgb(255_60_40/0.75)_120%)] transition-opacity duration-500"
            style={{ opacity: phase === "burning" ? 0.3 : Math.max(0, (40 - hud.life) / 40) }}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-5">
            <Hud state={hud} target={level.target} goalName={level.goalName} />
            <div className="flex flex-col items-end gap-2">
              <canvas ref={minimap} width={300} height={300} role="img" aria-label="Minimapa" className="size-32 rounded-2xl border border-line sm:size-44" />
              <div className="pointer-events-auto flex gap-2 text-sm">
                <button onClick={() => onMuted(!muted)} className="whitespace-nowrap rounded-full bg-night/75 px-3 py-1.5 backdrop-blur-md hover:text-heat">
                  {muted ? "Con sonido" : "Silenciar"}
                </button>
                {phase !== "burning" && (
                  <button onClick={() => setPhase("paused")} className="rounded-full bg-night/75 px-3 py-1.5 backdrop-blur-md hover:text-heat">Pausa</button>
                )}
              </div>
            </div>
          </div>
          <p aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-52 flex justify-center px-4 text-center sm:bottom-16">
            {message && <span className="rounded-full bg-night/85 px-4 py-2">{message}</span>}
          </p>
          {phase === "playing" && <TouchControls onChange={(s) => Object.assign(stick.current, s)} />}
        </>
      )}

      {phase === "loading" && <p className="absolute inset-0 grid place-items-center font-display text-xl text-mist">Calentando el asfalto…</p>}

      {phase === "error" && (
        <Dialog title="No se pudo cargar el nivel">
          <p className="mt-3 text-ash/85">Revisá tu conexión y volvé a intentar.</p>
          <div className="mt-6">{exit}</div>
        </Dialog>
      )}

      {phase === "nowebgl" && (
        <Dialog title="Este navegador no puede mostrar el juego">
          <p className="mt-3 leading-relaxed text-ash/85">Necesita WebGL 2, que no está disponible o está desactivado.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/barrios" className={primary}>Ver el calor por barrio</Link>
            {exit}
          </div>
        </Dialog>
      )}

      {phase === "preview" && loaded && (
        <div className="absolute inset-0 overflow-y-auto">
          <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-center gap-4 p-4 sm:p-6">
            <div>
              <h2 className="font-display text-3xl font-bold leading-none text-balance sm:text-5xl">{level.title}</h2>
              <p className="mt-2 max-w-2xl text-ash/85">{level.hint}</p>
            </div>
            <LevelMap world={loaded.world} map={loaded.map} />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <span className="flex items-center gap-2 tabular-nums">
                {fmt(loaded.world.range[0], 0)}°
                <span aria-hidden className="h-2.5 w-28 rounded-full" style={{ background: levelGradient(loaded.meta) }} />
                {fmt(loaded.world.range[1], 0)}° en el suelo
              </span>
              <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm bg-[#4aaa62]" /> Plazas y parques</span>
              {loaded.world.water.length > 0 && <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-full bg-[#7fe0ff]" /> Agua</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button autoFocus className={primary} onClick={start}>Salir a las {clockLabel(level.hour)}</button>
              {exit}
              <span className="text-sm text-mist">Mirá bien el mapa: después solo vas a tener el minimapa</span>
            </div>
          </div>
        </div>
      )}

      {phase === "paused" && (
        <Dialog title="En pausa">
          <p className="mt-3 text-ash/85 [@media(pointer:coarse)]:hidden">WASD o flechas para moverte, Shift para correr, arrastrá con el mouse para mirar.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button autoFocus className={primary} onClick={() => setPhase("playing")}>Seguir</button>
            <button className={secondary} onClick={start}>Empezar de nuevo</button>
            {exit}
          </div>
        </Dialog>
      )}

      {phase === "lost" && (
        <Dialog title="¡Oh, no! ¡Te dio un golpe de calor!">
          <p className="mt-3 leading-relaxed text-ash/85">
            Te faltaban {hud ? fmt(hud.distance, 0) : "pocos"} metros en línea recta. Probá con más sombra, o descansá en una plaza antes de seguir.
          </p>
          <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed">
            <span className="text-mist">Fuera del juego:</span> {TIPS[round % TIPS.length]}{" "}
            <a href={HEALTH_URL} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4 hover:decoration-heat">
              Consejos del Ministerio de Salud
            </a>
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button autoFocus className={primary} onClick={start}>Intentar de nuevo</button>
            {exit}
          </div>
        </Dialog>
      )}

      {phase === "won" && result && (
        <Dialog title={next ? "Llegaste a destino" : "Cruzaste toda la siesta"}>
          <div className="mt-4"><Stars count={result.stars} large /></div>
          <ul className="mt-4 space-y-1 text-ash/90">
            <li>Vida al llegar: {Math.ceil(result.life)} {result.life < LIFE_FOR_STAR && <span className="text-mist">(con {LIFE_FOR_STAR} ganás otra estrella)</span>}</li>
            <li>Tiempo: {duration(result.time)} {result.time > level.target && <span className="text-mist">(con {duration(level.target)} ganás otra estrella)</span>}</li>
            {wasted > 0 && <li>Perdiste {wasted} segundos entre charlas, perros y bombuchas</li>}
          </ul>
          <p className="mt-4 text-sm">
            <Link href={`/barrio/${level.barrio}`} className="underline decoration-line underline-offset-4 hover:decoration-heat">
              Cuánto calor hace de verdad en {level.barrioName}
            </Link>
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {next && <button autoFocus className={primary} onClick={() => onLevel(next.id)}>Siguiente nivel</button>}
            <button className={next ? secondary : primary} onClick={start}>Jugar de nuevo</button>
            {exit}
            <ShareButton title={`Crucé la siesta tucumana. ${level.title}: ${result.stars} de 3 estrellas`} path="/juego" />
          </div>
        </Dialog>
      )}
    </div>
  );
}
