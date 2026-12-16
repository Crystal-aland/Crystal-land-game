export type SfxName =
  | "shoot"
  | "hit"
  | "explode"
  | "gem"
  | "hurt"
  | "shield"
  | "wave"
  | "boss"
  | "purchase";

interface Tone {
  type: OscillatorType;
  from: number;
  to: number;
  duration: number;
  volume: number;
  delay?: number;
}

const TONES: Record<SfxName, Tone[]> = {
  shoot: [{ type: "square", from: 820, to: 420, duration: 0.06, volume: 0.03 }],
  hit: [{ type: "triangle", from: 280, to: 160, duration: 0.06, volume: 0.035 }],
  explode: [
    { type: "sawtooth", from: 180, to: 50, duration: 0.28, volume: 0.07 },
    { type: "square", from: 90, to: 35, duration: 0.22, volume: 0.04 },
  ],
  gem: [
    { type: "sine", from: 680, to: 1180, duration: 0.1, volume: 0.05 },
    { type: "sine", from: 1180, to: 1560, duration: 0.08, volume: 0.03, delay: 0.05 },
  ],
  hurt: [{ type: "sawtooth", from: 220, to: 60, duration: 0.32, volume: 0.08 }],
  shield: [{ type: "sine", from: 520, to: 880, duration: 0.18, volume: 0.05 }],
  wave: [
    { type: "sine", from: 440, to: 660, duration: 0.12, volume: 0.04 },
    { type: "sine", from: 660, to: 990, duration: 0.16, volume: 0.04, delay: 0.1 },
  ],
  boss: [
    { type: "sawtooth", from: 110, to: 55, duration: 0.6, volume: 0.06 },
    { type: "square", from: 70, to: 40, duration: 0.5, volume: 0.04, delay: 0.1 },
  ],
  purchase: [
    { type: "sine", from: 520, to: 1040, duration: 0.16, volume: 0.05 },
    { type: "sine", from: 780, to: 1560, duration: 0.2, volume: 0.04, delay: 0.08 },
  ],
};

export class SfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed = new Map<SfxName, number>();

  constructor(muted = false) {
    this.muted = muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  play(name: SfxName) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const last = this.lastPlayed.get(name) ?? 0;
    if (now - last < 0.03) return;
    this.lastPlayed.set(name, now);

    for (const tone of TONES[name]) {
      const start = now + (tone.delay ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.from, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, tone.to), start + tone.duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + tone.duration + 0.02);
    }
  }
}
