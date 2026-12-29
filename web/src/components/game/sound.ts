// Efectos de sonido generados con Web Audio, sin archivos.
import type { GameEvent, Simulation } from "@/lib/game/simulation";
import type { Vehicle } from "@/lib/game/traffic";

export class Sound {
  private readonly ctx: AudioContext;
  private readonly master: GainNode;
  private readonly noise: AudioBuffer;
  private readonly cicadas: GainNode;
  private readonly street: GainNode;
  private stepAt = 0;
  private beatIn = 0;

  /** Crear después de un toque o una tecla: antes, el navegador no deja sonar nada. */
  constructor(muted: boolean) {
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = muted ? 0 : 0.7;
    this.master.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Chicharras: ruido agudo que vibra rápido y sube y baja despacio
    this.cicadas = this.loop("bandpass", 5200, 9);
    const buzz = this.ctx.createGain();
    buzz.gain.value = 0.5;
    this.cicadas.disconnect();
    this.cicadas.connect(buzz).connect(this.master);
    this.wobble(buzz.gain, 38, 0.45);
    this.wobble(buzz.gain, 0.23, 0.25);
    this.street = this.loop("lowpass", 170, 1);
  }

  private wobble(param: AudioParam, frequency: number, amount: number) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.value = frequency;
    gain.gain.value = amount;
    osc.connect(gain).connect(param);
    osc.start();
  }

  private loop(type: BiquadFilterType, frequency: number, q: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return gain;
  }

  private burst(frequency: number, seconds: number, volume: number, delay = 0) {
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = frequency;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random(), seconds);
  }

  private tone(from: number, to: number, delay: number, seconds: number, volume: number, type: OscillatorType = "sine") {
    const at = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + seconds + 0.05);
  }

  setMuted(muted: boolean) {
    this.master.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
  }

  setPaused(paused: boolean) {
    if (this.ctx.state === "closed") return;
    void (paused ? this.ctx.suspend() : this.ctx.resume());
  }

  event(e: GameEvent | "won" | "lost" | "burn" | "bark" | "bell" | "splash" | "slip" | "talk") {
    if (e === "water") [660, 880].forEach((f, i) => this.tone(f, f * 1.35, i * 0.09, 0.16, 0.25));
    if (e === "rest") [392, 494, 587].forEach((f, i) => this.tone(f, f, i * 0.08, 0.5, 0.1));
    if (e === "closure") [330, 262].forEach((f, i) => this.tone(f, f, i * 0.16, 0.2, 0.14, "triangle"));
    if (e === "burn") {
      this.burst(900, 1.1, 0.8); // la llamarada
      for (let i = 0; i < 26; i++) this.burst(2500 + Math.random() * 3000, 0.04, 0.25 + Math.random() * 0.3, 0.15 + Math.random() * 2.1);
    }
    if (e === "bark") [0, 0.22, 0.5].forEach((t) => {
      this.tone(420, 170, t, 0.13, 0.28, "sawtooth");
      this.burst(1400, 0.09, 0.3, t);
    });
    if (e === "bell") [0, 0.18, 0.36].forEach((t) => this.tone(1320, 1300, t, 0.3, 0.12, "triangle")); // campanita del carrito
    if (e === "splash") this.burst(2200, 0.4, 0.8);
    if (e === "slip") this.tone(700, 180, 0, 0.35, 0.2);
    if (e === "talk") [220, 262, 233, 277, 208].forEach((f, i) => this.tone(f, f * 1.08, i * 0.11, 0.1, 0.12, "triangle")); // bla, bla
    if (e === "bump") this.burst(260, 0.16, 0.7);
    if (e === "hit") {
      this.burst(420, 0.28, 0.9);
      this.tone(430, 415, 0, 0.45, 0.12, "sawtooth"); // bocina
    }
    if (e === "won") [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, i * 0.12, 0.6, 0.2, "triangle"));
    if (e === "lost") [330, 262, 196].forEach((f, i) => this.tone(f, f * 0.94, i * 0.24, 0.6, 0.18, "triangle"));
  }

  /** Bocina: se oye del lado del que viene y más fuerte cuanto más cerca. Cada vehículo tiene su tono. */
  honk(v: Vehicle, sim: Simulation, yaw: number) {
    const dx = v.x - sim.x, dy = v.y - sim.y;
    const d = Math.hypot(dx, dy) || 1;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = ((dy * Math.cos(yaw) - dx * Math.sin(yaw)) / d) * 0.8;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = v.bus ? 1300 : 2400;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(pan).connect(this.master);
    const volume = (v.bus ? 0.2 : 0.14) * Math.max(0.35, 1 - d / 60);
    const beeps = v.bus ? [[0, 0.75]] : [[0, 0.13], [0.2, 0.4]];
    for (const [from, seconds] of beeps) {
      gain.gain.setTargetAtTime(volume, now + from, 0.008);
      gain.gain.setTargetAtTime(0, now + from + seconds, 0.025);
    }
    const base = (v.bus ? 205 : 395) * (1 + (v.cruise % 1) * 0.15);
    for (const f of [base, base * 1.26]) {
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 1);
    }
  }

  update(sim: Simulation, dt: number) {
    const now = this.ctx.currentTime;
    this.cicadas.gain.setTargetAtTime(sim.resting ? 0.1 : sim.shaded ? 0.055 : 0.03, now, 0.4);
    const near = sim.traffic.vehicles.reduce((d, v) => Math.min(d, Math.abs(v.x - sim.x) + Math.abs(v.y - sim.y)), 99);
    this.street.gain.setTargetAtTime(near < 60 ? 0.7 * (1 - near / 60) ** 2 : 0, now, 0.12);
    if (sim.speed > 1 && sim.distance - this.stepAt > (sim.running ? 2.9 : 2.1)) {
      this.stepAt = sim.distance;
      this.burst(sim.resting ? 500 : 1100, 0.07, sim.running ? 0.22 : 0.13);
    }
    if (sim.distance < this.stepAt) this.stepAt = 0;
    this.beatIn -= dt;
    if (sim.life < 30 && this.beatIn <= 0) {
      this.beatIn = 0.5 + sim.life / 50;
      this.tone(68, 42, 0, 0.14, 0.7);
      this.tone(60, 38, 0.17, 0.14, 0.45);
    }
  }

  dispose() {
    if (this.ctx.state !== "closed") void this.ctx.close();
  }
}
