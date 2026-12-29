"use client";

import { useRef, useState, type PointerEvent } from "react";

export type Stick = { forward: number; right: number; run: boolean };

const RADIUS = 52;

/** Palanca y botón de correr para pantallas táctiles. */
export default function TouchControls({ onChange }: { onChange: (s: Partial<Stick>) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [running, setRunning] = useState(false);
  const pointer = useRef<number | null>(null);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    let x = e.clientX - box.left - box.width / 2;
    let y = e.clientY - box.top - box.height / 2;
    const d = Math.hypot(x, y);
    if (d > RADIUS) {
      x *= RADIUS / d;
      y *= RADIUS / d;
    }
    setKnob({ x, y });
    onChange({ forward: -y / RADIUS, right: x / RADIUS });
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    onChange({ forward: 0, right: 0 });
  };
  const run = (on: boolean) => {
    setRunning(on);
    onChange({ run: on });
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden touch-none select-none items-end justify-between p-5 pb-8 [@media(pointer:coarse)]:flex">
      <div
        aria-hidden
        data-testid="palanca"
        className="pointer-events-auto grid size-36 place-items-center rounded-full border border-ash/30 bg-night/45"
        onPointerDown={(e) => {
          if (pointer.current !== null) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span className="size-14 rounded-full bg-ash/85" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <button
        aria-pressed={running}
        className={`pointer-events-auto size-24 touch-none rounded-full border font-display text-xl font-bold ${
          running ? "border-heat bg-heat text-night" : "border-ash/30 bg-night/55 text-ash"
        }`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          run(true);
        }}
        onPointerUp={() => run(false)}
        onPointerCancel={() => run(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        Correr
      </button>
    </div>
  );
}
