import type { ShipDef } from "@/lib/game/config";
import type { SfxName } from "./audio";

export type GameMode = "idle" | "playing" | "paused" | "dead";

export interface HudState {
  score: number;
  wave: number;
  lives: number;
  maxLives: number;
  shield: number;
  maxShield: number;
  gemsCollected: number;
  combo: number;
  multiplier: number;
  bossHp: number;
  bossMaxHp: number;
}

export interface RunStats {
  score: number;
  wave: number;
  gemsCollected: number;
  durationMs: number;
}

export interface EngineCallbacks {
  onHud: (hud: HudState) => void;
  onDeath: (stats: RunStats) => void;
  onSfx: (name: SfxName) => void;
  onPauseToggle: () => void;
  onMuteToggle: () => void;
  onModeChange: (mode: GameMode) => void;
}

export interface EngineConfig {
  upgrades: Record<string, number>;
  ship: ShipDef;
  reducedMotion: boolean;
  callbacks: EngineCallbacks;
}

type EnemyType = "scout" | "weave" | "lancer" | "bastion" | "boss";

interface Enemy {
  type: EnemyType;
  x: number;
  y: number;
  baseX: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  phase: number;
  amp: number;
  shootTimer: number;
  scoreValue: number;
  drop: number;
  hitFlash: number;
  vx: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
}

interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Gem {
  x: number;
  y: number;
  vy: number;
  value: number;
  phase: number;
  rot: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

interface Player {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  lives: number;
  maxLives: number;
  shield: number;
  maxShield: number;
  invuln: number;
  fireTimer: number;
}

interface WaveState {
  wave: number;
  toSpawn: number;
  killed: number;
  spawnTimer: number;
  intermission: number;
}

const ENEMY_STYLE: Record<EnemyType, { hue: number; accent: string }> = {
  scout: { hue: 330, accent: "#ffd6f5" },
  weave: { hue: 275, accent: "#f0d9ff" },
  lancer: { hue: 25, accent: "#fff0c2" },
  bastion: { hue: 58, accent: "#fdffd1" },
  boss: { hue: 345, accent: "#ffd0e0" },
};

function hsl(hue: number, sat: number, light: number, alpha = 1): string {
  const h = ((hue % 360) + 360) % 360;
  return alpha >= 1
    ? `hsl(${h} ${sat}% ${light}%)`
    : `hsl(${h} ${sat}% ${light}% / ${alpha})`;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private config: EngineConfig;
  private cb: EngineCallbacks;

  private w = 720;
  private h = 900;
  private dpr = 1;
  private mode: GameMode = "idle";
  private time = 0;
  private lastTime = 0;
  private frame = 0;
  private hudTimer = 0;
  private runStart = 0;

  private player!: Player;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private gems: Gem[] = [];
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private stars: Star[] = [];
  private shocks: Shockwave[] = [];
  private nebula: HTMLCanvasElement | null = null;
  private vignette: CanvasGradient | null = null;
  private thrusterTimer = 0;

  private keys = new Set<string>();
  private pointer = {
    active: false,
    id: -1,
    startX: 0,
    startY: 0,
    shipX: 0,
    shipY: 0,
    x: 0,
    y: 0,
  };
  private shake = 0;
  private combo = 0;
  private score = 0;
  private gemsCollected = 0;
  private waveState: WaveState = { wave: 1, toSpawn: 8, killed: 0, spawnTimer: 1, intermission: 0 };

  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, config: EngineConfig) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not supported.");
    this.canvas = canvas;
    this.ctx = ctx;
    this.config = config;
    this.cb = config.callbacks;

    this.resize();
    this.resetPlayer();
    this.seedStars();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("pointerleave", this.onPointerUp);

    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  getMode(): GameMode {
    return this.mode;
  }

  getStats(): RunStats {
    return {
      score: Math.floor(this.score),
      wave: this.waveState.wave,
      gemsCollected: this.gemsCollected,
      durationMs: Math.max(1000, Math.round(performance.now() - this.runStart)),
    };
  }

  start() {
    this.pointer.active = false;
    this.mode = "playing";
    this.time = 0;
    this.score = 0;
    this.gemsCollected = 0;
    this.combo = 0;
    this.shake = 0;
    this.bullets = [];
    this.enemies = [];
    this.enemyBullets = [];
    this.gems = [];
    this.particles = [];
    this.texts = [];
    this.shocks = [];
    this.thrusterTimer = 0;
    this.waveState = { wave: 1, toSpawn: 8, killed: 0, spawnTimer: 0.9, intermission: 0 };
    this.runStart = performance.now();
    this.resetPlayer();
    this.cb.onModeChange("playing");
    this.pushHud();
    this.cb.onSfx("wave");
  }

  pause() {
    if (this.mode !== "playing") return;
    this.pointer.active = false;
    this.mode = "paused";
    this.cb.onModeChange("paused");
  }

  resume() {
    if (this.mode !== "paused") return;
    this.mode = "playing";
    this.lastTime = performance.now();
    this.cb.onModeChange("playing");
  }

  stop() {
    this.mode = "idle";
    this.cb.onModeChange("idle");
  }

  revive() {
    this.pointer.active = false;
    const hull = this.config.upgrades.hull ?? 0;
    const shield = this.config.upgrades.shield ?? 0;
    this.player.lives = 1 + hull;
    this.player.maxLives = 1 + hull;
    this.player.shield = shield;
    this.player.maxShield = shield;
    this.player.invuln = 3;
    this.player.x = this.w / 2;
    this.player.y = this.h - 90;
    this.enemyBullets = [];
    this.combo = 0;
    this.mode = "playing";
    this.lastTime = performance.now();
    this.spawnBurst(this.player.x, this.player.y, "#22d3ee", 44, 280);
    this.spawnShockwave(this.player.x, this.player.y, 150, "#22d3ee", 3);
    this.cb.onModeChange("playing");
    this.pushHud();
    this.cb.onSfx("shield");
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("pointerleave", this.onPointerUp);
  }

  private resetPlayer() {
    const hull = this.config.upgrades.hull ?? 0;
    const shield = this.config.upgrades.shield ?? 0;
    this.player = {
      x: this.w / 2,
      y: this.h - 92,
      r: 17,
      vx: 0,
      vy: 0,
      lives: 1 + hull,
      maxLives: 1 + hull,
      shield,
      maxShield: shield,
      invuln: 1.6,
      fireTimer: 0,
    };
  }

  private seedStars() {
    const count = Math.round((this.w * this.h) / 9000);
    this.stars = Array.from({ length: Math.max(70, Math.min(190, count)) }, () => ({
      x: Math.random() * this.w,
      y: Math.random() * this.h,
      z: rand(0.25, 1),
      size: rand(0.5, 1.9),
    }));
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    const nextW = Math.max(240, rect.width || this.w);
    const nextH = Math.max(320, rect.height || this.h);
    this.pointer.active = false;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = nextW;
    this.h = nextH;
    this.canvas.width = Math.floor(nextW * this.dpr);
    this.canvas.height = Math.floor(nextH * this.dpr);
    this.nebula = null;
    this.vignette = null;
    if (this.player) {
      this.player.x = Math.min(Math.max(this.player.x, 30), this.w - 30);
      this.player.y = Math.min(Math.max(this.player.y, 70), this.h - 24);
    }
    if (this.stars.length === 0) this.seedStars();
  }

  private onKeyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s"].includes(key)) {
      event.preventDefault();
      this.keys.add(key);
    }
    if (key === "p" || key === "escape") {
      event.preventDefault();
      this.cb.onPauseToggle();
    }
    if (key === "m") this.cb.onMuteToggle();
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.key.toLowerCase());
  };

  private onPointerDown = (event: PointerEvent) => {
    if (this.mode !== "playing") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.active = true;
    this.pointer.id = event.pointerId;
    this.pointer.startX = event.clientX - rect.left;
    this.pointer.startY = event.clientY - rect.top;
    this.pointer.shipX = this.player.x;
    this.pointer.shipY = this.player.y;
    this.pointer.x = this.player.x;
    this.pointer.y = this.player.y;
    this.canvas.setPointerCapture(event.pointerId);
  };

  private onPointerMove = (event: PointerEvent) => {
    if (!this.pointer.active || event.pointerId !== this.pointer.id) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    this.pointer.x = this.pointer.shipX + (x - this.pointer.startX);
    this.pointer.y = this.pointer.shipY + (y - this.pointer.startY);
  };

  private onPointerUp = (event: PointerEvent) => {
    if (this.pointer.active && event.pointerId !== this.pointer.id) return;
    this.pointer.active = false;
    this.pointer.id = -1;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
  };

  private loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000 || 0);
    this.lastTime = now;
    this.time += dt;

    if (this.mode === "playing") {
      this.update(dt);
    } else if (this.mode !== "paused") {
      this.updateEffects(dt);
    }
    if (this.mode !== "paused") this.updateStars(dt);

    this.draw();
    this.frame = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    const p = this.player;
    const speed = 430;
    let dx = 0;
    let dy = 0;
    if (this.keys.has("arrowleft") || this.keys.has("a")) dx -= 1;
    if (this.keys.has("arrowright") || this.keys.has("d")) dx += 1;
    if (this.keys.has("arrowup") || this.keys.has("w")) dy -= 1;
    if (this.keys.has("arrowdown") || this.keys.has("s")) dy += 1;
    if (dx !== 0) {
      p.vx = dx * speed;
      p.x += p.vx * dt;
    } else {
      p.vx *= Math.max(0, 1 - dt * 10);
    }
    if (dy !== 0) {
      p.vy = dy * speed;
      p.y += p.vy * dt;
    } else {
      p.vy *= Math.max(0, 1 - dt * 10);
    }
    if (!this.pointer.active && dx === 0) p.x += p.vx * dt;
    if (!this.pointer.active && dy === 0) p.y += p.vy * dt;

    if (this.pointer.active) {
      const targetX = Math.min(Math.max(this.pointer.x, p.r + 12), this.w - p.r - 12);
      const targetY = Math.min(Math.max(this.pointer.y, 64), this.h - p.r - 12);
      const follow = 1 - Math.exp(-dt * 20);
      const beforeX = p.x;
      p.x += (targetX - p.x) * follow;
      p.y += (targetY - p.y) * follow;
      p.vx = (p.x - beforeX) / Math.max(dt, 0.001);
    }

    p.x = Math.min(Math.max(p.x, p.r + 12), this.w - p.r - 12);
    p.y = Math.min(Math.max(p.y, 64), this.h - p.r - 12);

    if (p.invuln > 0) p.invuln -= dt;

    p.fireTimer -= dt;
    if (p.fireTimer <= 0) this.firePlayer();
    if (p.fireTimer < -0.2) p.fireTimer = 0;

    this.updateWave(dt);
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateEnemyBullets(dt);
    this.updateGems(dt);
    this.updateEffects(dt);
    this.checkCollisions();
    this.updateThruster(dt);

    this.updateHud(dt);
  }

  private firePlayer() {
    const level = this.config.upgrades.fireRate ?? 0;
    this.player.fireTimer = Math.max(0.075, 0.23 - level * 0.03);
    const split = this.config.upgrades.splitShot ?? 0;
    const count = 1 + split;
    const spread = count > 1 ? 0.13 : 0;
    const bulletSpeed = 780;
    for (let i = 0; i < count; i++) {
      const offset = i - (count - 1) / 2;
      const angle = -Math.PI / 2 + offset * spread;
      this.bullets.push({
        x: this.player.x + offset * 7,
        y: this.player.y - this.player.r,
        vx: Math.cos(angle) * bulletSpeed,
        vy: Math.sin(angle) * bulletSpeed,
        r: 3.2,
        damage: 1,
      });
    }
    this.cb.onSfx("shoot");
  }

  private updateWave(dt: number) {
    const ws = this.waveState;
    if (ws.intermission > 0) {
      ws.intermission -= dt;
      if (ws.intermission <= 0) this.nextWave();
      return;
    }

    if (ws.toSpawn > 0) {
      ws.spawnTimer -= dt;
      if (ws.spawnTimer <= 0) {
        this.spawnEnemy();
        ws.toSpawn -= 1;
        ws.spawnTimer = Math.max(0.32, 1.05 - ws.wave * 0.035) * rand(0.75, 1.2);
      }
    } else if (this.enemies.length === 0) {
      ws.intermission = 1.7;
    }
  }

  private nextWave() {
    const ws = this.waveState;
    ws.wave += 1;
    ws.killed = 0;
    ws.spawnTimer = 0.6;
    if (ws.wave % 5 === 0) {
      ws.toSpawn = 1;
      this.addText(this.w / 2, this.h * 0.3, "DREADNOUGHT INBOUND", hsl((this.time * 180) % 360, 100, 68), 22);
      this.cb.onSfx("boss");
    } else {
      ws.toSpawn = Math.min(18, 5 + ws.wave * 2);
      this.addText(this.w / 2, this.h * 0.28, `WAVE ${ws.wave}`, hsl((this.time * 120) % 360, 100, 72), 26);
      this.cb.onSfx("wave");
    }
    this.pushHud();
  }

  private spawnEnemy() {
    const wave = this.waveState.wave;
    if (wave % 5 === 0) {
      this.enemies.push({
        type: "boss",
        x: this.w / 2,
        y: -110,
        baseX: this.w / 2,
        r: 58,
        hp: 45 + wave * 14,
        maxHp: 45 + wave * 14,
        speed: 55,
        phase: 0,
        amp: 0,
        shootTimer: 1.5,
        scoreValue: 2000,
        drop: 14,
        hitFlash: 0,
        vx: 0,
      });
      return;
    }

    const pool: Exclude<EnemyType, "boss">[] = ["scout"];
    if (wave >= 2) pool.push("weave");
    if (wave >= 3) pool.push("lancer", "scout");
    if (wave >= 4) pool.push("bastion");
    const type = pick(pool);
    const diff = 1 + (wave - 1) * 0.12;

    const stats: Record<Exclude<EnemyType, "boss">, { r: number; hp: number; speed: number; score: number; drop: number }> = {
      scout: { r: 15, hp: 1 + Math.floor(wave / 6), speed: 100 * diff, score: 100, drop: 1 },
      weave: { r: 17, hp: 1 + Math.floor(wave / 5), speed: 82 * diff, score: 140, drop: 2 },
      lancer: { r: 19, hp: 2 + Math.floor(wave / 3), speed: 62 * diff, score: 200, drop: 2 },
      bastion: { r: 25, hp: 4 + Math.floor(wave / 2), speed: 46 * diff, score: 340, drop: 4 },
    };
    const s = stats[type];
    const x = rand(50, this.w - 50);
    this.enemies.push({
      type,
      x,
      y: -50,
      baseX: x,
      r: s.r,
      hp: s.hp,
      maxHp: s.hp,
      speed: Math.min(280, s.speed),
      phase: rand(0, Math.PI * 2),
      amp: rand(28, 70),
      shootTimer: rand(1.3, 2.8),
      scoreValue: s.score,
      drop: s.drop,
      hitFlash: 0,
      vx: 0,
    });
  }

  private updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -30 || b.x < -30 || b.x > this.w + 30) this.bullets.splice(i, 1);
    }
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.type === "boss") {
        if (e.y < 120) e.y += 62 * dt;
        else e.x = this.w / 2 + Math.sin(this.time * 0.7) * Math.min(this.w * 0.34, 230);
        e.shootTimer -= dt;
        if (e.y >= 100 && e.shootTimer <= 0) {
          e.shootTimer = 1.35;
          const count = 9;
          for (let k = 0; k < count; k++) {
            const angle = Math.PI * 0.18 + (Math.PI * 0.64 * k) / (count - 1);
            const speed = 170 + this.waveState.wave * 3;
            this.enemyBullets.push({
              x: e.x,
              y: e.y + e.r * 0.5,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: 6,
            });
          }
          const aimed = Math.atan2(p.y - e.y, p.x - e.x);
          for (const offset of [-0.16, 0, 0.16]) {
            this.enemyBullets.push({
              x: e.x,
              y: e.y + e.r * 0.5,
              vx: Math.cos(aimed + offset) * 280,
              vy: Math.sin(aimed + offset) * 280,
              r: 5,
            });
          }
          this.cb.onSfx("hit");
        }
        continue;
      }

      e.y += e.speed * dt;
      if (e.type === "weave") {
        e.x = e.baseX + Math.sin(this.time * 2.2 + e.phase) * e.amp;
      } else if (e.type === "scout") {
        e.x = e.baseX + Math.sin(this.time * 1.4 + e.phase) * 18;
      }

      if (e.type === "lancer" || e.type === "bastion") {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && e.y > 40 && e.y < this.h * 0.62) {
          if (e.type === "lancer") {
            e.shootTimer = rand(1.8, 2.6);
            const angle = Math.atan2(p.y - e.y, p.x - e.x);
            const speed = 210 + this.waveState.wave * 4;
            this.enemyBullets.push({
              x: e.x,
              y: e.y + e.r,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: 5,
            });
          } else {
            e.shootTimer = rand(2.2, 3.2);
            for (const offset of [-0.32, 0, 0.32]) {
              const angle = Math.PI / 2 + offset;
              this.enemyBullets.push({
                x: e.x,
                y: e.y + e.r,
                vx: Math.cos(angle) * 175,
                vy: Math.sin(angle) * 175,
                r: 6,
              });
            }
          }
        }
      }

      if (e.y > this.h + e.r + 20) this.enemies.splice(i, 1);
    }
  }

  private updateEnemyBullets(dt: number) {
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > this.h + 30 || b.y < -40 || b.x < -40 || b.x > this.w + 40) {
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  private updateGems(dt: number) {
    const magnetLevel = this.config.upgrades.magnet ?? 0;
    const magnetRadius = 42 + magnetLevel * 45;
    const p = this.player;

    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      g.phase += dt * 3;
      g.rot += dt * 2.2;
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < magnetRadius) {
        const pull = Math.min(1, (magnetRadius - dist) / magnetRadius + 0.25);
        g.x += (dx / (dist || 1)) * 320 * pull * dt;
        g.y += (dy / (dist || 1)) * 320 * pull * dt;
      } else {
        g.y += g.vy * dt;
      }

      if (dist < p.r + 14) {
        this.gemsCollected += g.value;
        const mult = this.multiplier();
        this.score += Math.round(10 * g.value * mult);
        this.spawnBurst(g.x, g.y, "#34d399", 8, 120);
        this.addText(g.x, g.y, `+${g.value}`, hsl((g.phase * 90) % 360, 100, 78), 12);
        this.cb.onSfx("gem");
        this.gems.splice(i, 1);
      } else if (g.y > this.h + 24) {
        this.gems.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i];
      part.life -= dt;
      if (part.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vx *= Math.max(0, 1 - dt * 1.4);
      part.vy *= Math.max(0, 1 - dt * 1.4);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.shocks.splice(i, 1);
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      s.r = s.maxR * (1 - Math.pow(1 - progress, 2.2));
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 40);
  }

  private updateStars(dt: number) {
    for (const star of this.stars) {
      star.y += (16 + 70 * star.z) * dt;
      if (star.y > this.h + 2) {
        star.y = -2;
        star.x = Math.random() * this.w;
      }
    }
  }

  private checkCollisions() {
    const p = this.player;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        const dist = Math.hypot(b.x - e.x, b.y - e.y);
        if (dist < e.r + b.r) {
          this.bullets.splice(i, 1);
          e.hp -= b.damage;
          e.hitFlash = 0.09;
          this.spawnBurst(b.x, b.y, this.enemyAccent(e.type), 4, 90);
          if (e.hp <= 0) this.destroyEnemy(e, true);
          else this.cb.onSfx("hit");
          break;
        }
      }
    }

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (Math.hypot(b.x - p.x, b.y - p.y) < p.r * 0.75 + b.r) {
        this.enemyBullets.splice(i, 1);
        this.damagePlayer();
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r * 0.7) {
        if (e.type === "boss") {
          this.damagePlayer();
        } else {
          this.destroyEnemy(e, false);
          this.damagePlayer();
        }
      }
    }
  }

  private destroyEnemy(enemy: Enemy, award: boolean) {
    const index = this.enemies.indexOf(enemy);
    if (index === -1) return;
    this.enemies.splice(index, 1);
    if (award) {
      this.combo += 1;
      const mult = this.multiplier();
      const gained = Math.round(enemy.scoreValue * mult);
      this.score += gained;
      this.addText(enemy.x, enemy.y, `+${gained}`, this.enemyAccent(enemy.type), enemy.type === "boss" ? 24 : 14);
      if (!this.config.reducedMotion) this.shake = enemy.type === "boss" ? 26 : 8;
      this.cb.onSfx(enemy.type === "boss" ? "boss" : "explode");
      this.spawnBurst(enemy.x, enemy.y, this.enemyColor(enemy.type), enemy.type === "boss" ? 90 : 18, enemy.type === "boss" ? 420 : 220);
      this.spawnBurst(enemy.x, enemy.y, this.enemyAccent(enemy.type), enemy.type === "boss" ? 50 : 8, 160);
      this.spawnShockwave(
        enemy.x,
        enemy.y,
        enemy.type === "boss" ? 320 : enemy.r * 5.5,
        this.enemyAccent(enemy.type),
        enemy.type === "boss" ? 7 : 3,
      );
      const dropCount = enemy.drop;
      const value = enemy.type === "boss" ? 4 : 1;
      for (let i = 0; i < dropCount; i++) {
        this.gems.push({
          x: enemy.x + rand(-enemy.r, enemy.r),
          y: enemy.y + rand(-enemy.r * 0.4, enemy.r * 0.4),
          vy: rand(55, 110),
          value,
          phase: rand(0, Math.PI * 2),
          rot: rand(0, Math.PI),
        });
      }
      this.waveState.killed += 1;
    } else {
      this.spawnBurst(enemy.x, enemy.y, this.enemyColor(enemy.type), 12, 180);
      this.spawnShockwave(enemy.x, enemy.y, enemy.r * 3, this.enemyColor(enemy.type), 2);
    }
  }

  private damagePlayer() {
    const p = this.player;
    if (this.mode !== "playing" || p.invuln > 0) return;

    if (p.shield > 0) {
      p.shield -= 1;
      p.invuln = 1.3;
      this.spawnBurst(p.x, p.y, "#22d3ee", 20, 220);
      this.spawnShockwave(p.x, p.y, 90, "#22d3ee", 2.5);
      this.cb.onSfx("shield");
    } else {
      p.lives -= 1;
      this.combo = 0;
      p.invuln = 2;
      this.spawnBurst(p.x, p.y, "#fb7185", 24, 240);
      this.spawnShockwave(p.x, p.y, 120, "#fb7185", 3);
      if (!this.config.reducedMotion) this.shake = 18;
      this.cb.onSfx("hurt");
      if (p.lives <= 0) this.die();
    }
    this.pushHud();
  }

  private die() {
    this.pointer.active = false;
    this.mode = "dead";
    this.spawnBurst(this.player.x, this.player.y, "#22d3ee", 70, 380);
    this.spawnBurst(this.player.x, this.player.y, "#f8fafc", 30, 200);
    this.spawnShockwave(this.player.x, this.player.y, 260, "#67e8f9", 5);
    if (!this.config.reducedMotion) this.shake = 28;
    this.cb.onModeChange("dead");
    this.cb.onDeath(this.getStats());
  }

  private enemyColor(type: EnemyType): string {
    return hsl(ENEMY_STYLE[type].hue + this.time * 70, 100, 62);
  }

  private enemyAccent(type: EnemyType): string {
    return hsl(ENEMY_STYLE[type].hue + this.time * 70 + 35, 100, 86);
  }

  private multiplier(): number {
    return 1 + Math.min(4, Math.floor(this.combo / 8) * 0.5);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number) {
    const amount = this.config.reducedMotion ? Math.ceil(count / 2) : count;
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = rand(speed * 0.25, speed);
      const life = rand(0.25, 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life,
        maxLife: life,
        size: rand(1.2, 3.6),
        color: i % 4 === 0 ? "#ffffff" : color,
      });
    }
  }

  private spawnShockwave(x: number, y: number, maxR: number, color: string, width = 4) {
    if (this.config.reducedMotion) return;
    this.shocks.push({
      x,
      y,
      r: maxR * 0.15,
      maxR,
      life: 0.5,
      maxLife: 0.5,
      color,
      width,
    });
  }

  private updateThruster(dt: number) {
    const p = this.player;
    if (p.lives <= 0) return;
    this.thrusterTimer -= dt;
    if (this.thrusterTimer > 0) return;
    this.thrusterTimer = 0.028;
    const bob = Math.sin(this.time * 30) * 0.5;
    for (const side of [-1, 1]) {
      this.particles.push({
        x: p.x + side * p.r * 0.24 + rand(-0.8, 0.8),
        y: p.y + p.r * 0.62 + rand(-0.6, 0.6),
        vx: side * rand(4, 16) + p.vx * 0.08,
        vy: rand(70, 130) + bob,
        life: 0.24,
        maxLife: 0.24,
        size: rand(1, 2.2),
        color: side > 0 ? "#67e8f9" : "#a5f3fc",
      });
    }
  }

  private addText(x: number, y: number, text: string, color: string, size = 14) {
    this.texts.push({ x, y, vy: -38, life: 0.9, maxLife: 0.9, text, color, size });
  }

  private updateHud(dt: number) {
    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHud();
    }
  }

  private pushHud() {
    let bossHp = 0;
    let bossMaxHp = 0;
    for (const e of this.enemies) {
      if (e.type === "boss") {
        bossHp = Math.max(0, e.hp);
        bossMaxHp = e.maxHp;
        break;
      }
    }
    this.cb.onHud({
      score: Math.floor(this.score),
      wave: this.waveState.wave,
      lives: this.player.lives,
      maxLives: this.player.maxLives,
      shield: this.player.shield,
      maxShield: this.player.maxShield,
      gemsCollected: this.gemsCollected,
      combo: this.combo,
      multiplier: this.multiplier(),
      bossHp,
      bossMaxHp,
    });
  }

  private draw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    const shakeX = this.shake > 0 && !this.config.reducedMotion ? rand(-this.shake, this.shake) : 0;
    const shakeY = this.shake > 0 && !this.config.reducedMotion ? rand(-this.shake, this.shake) : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);

    this.drawBackground();
    this.drawStars();
    this.drawShocks();
    this.drawGems();
    this.drawEnemyBullets();
    this.drawEnemies();
    this.drawBullets();
    this.drawPlayer();
    this.drawParticles();
    this.drawTexts();
    this.drawVignette();

    ctx.restore();
  }

  private drawBackground() {
    const ctx = this.ctx;
    const t = this.config.reducedMotion ? this.time * 0.25 : this.time;

    if (!this.nebula) this.buildNebula();
    if (this.nebula) {
      const drift = Math.sin(t * 0.07) * 10;
      ctx.drawImage(this.nebula, 0, drift - 6, this.w, this.h + 12);
    }

    // Aurora wash that slowly shifts hue above the nebula
    const cx = this.w / 2;
    const cy = this.h * 0.38;
    const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, this.w * 0.82);
    haze.addColorStop(0, hsl(190 + Math.sin(t * 0.35) * 40, 100, 64, 0.14));
    haze.addColorStop(0.45, hsl(290 + Math.sin(t * 0.28) * 30, 100, 58, 0.1));
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();

    this.drawGrid(t);
  }

  private buildNebula() {
    const w = Math.max(2, Math.round(this.w));
    const h = Math.max(2, Math.round(this.h));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return;

    const base = g.createLinearGradient(0, 0, w * 0.4, h);
    base.addColorStop(0, "#0c0522");
    base.addColorStop(0.4, "#080513");
    base.addColorStop(0.72, "#050611");
    base.addColorStop(1, "#02070f");
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);

    const clouds = [
      { x: 0.16, y: 0.16, r: 0.85, hue: 318, a: 0.34 },
      { x: 0.86, y: 0.3, r: 0.7, hue: 262, a: 0.3 },
      { x: 0.52, y: 0.58, r: 0.95, hue: 196, a: 0.18 },
      { x: 0.28, y: 0.86, r: 0.62, hue: 286, a: 0.26 },
      { x: 0.78, y: 0.88, r: 0.58, hue: 334, a: 0.22 },
    ];
    for (const cloud of clouds) {
      const ccx = cloud.x * w;
      const ccy = cloud.y * h;
      const radius = cloud.r * Math.max(w, h);
      const grad = g.createRadialGradient(ccx, ccy, 0, ccx, ccy, radius);
      grad.addColorStop(0, hsl(cloud.hue, 94, 58, cloud.a));
      grad.addColorStop(0.48, hsl(cloud.hue + 26, 92, 48, cloud.a * 0.42));
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }

    // Faint dust and distant stars baked into the backdrop
    for (let i = 0; i < 170; i++) {
      const alpha = rand(0.08, 0.5);
      g.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      g.fillRect(Math.random() * w, Math.random() * h, rand(0.5, 1.4), rand(0.5, 1.4));
    }

    this.nebula = canvas;
  }

  private drawGrid(t: number) {
    const ctx = this.ctx;
    const vpX = this.w / 2;
    const vpY = this.h * 0.46;
    const bottom = this.h;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;

    const rows = 9;
    const offset = (t * 0.22) % 1;
    for (let i = 0; i < rows; i++) {
      const p = (i + offset) / rows;
      const y = vpY + (bottom - vpY) * p * p;
      const alpha = 0.02 + p * 0.14;
      ctx.strokeStyle = hsl(190 + p * 110, 100, 66, alpha);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.w, y);
      ctx.stroke();
    }

    for (let i = -6; i <= 6; i++) {
      const xBottom = vpX + (i / 6) * this.w;
      const grad = ctx.createLinearGradient(vpX, vpY, xBottom, bottom);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(1, hsl(200 + (i + 6) * 10, 100, 60, 0.16));
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(vpX, vpY);
      ctx.lineTo(xBottom, bottom);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawStars() {
    const ctx = this.ctx;
    const t = this.time;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      const alpha = 0.2 + star.z * 0.75;
      const streak = 1 + star.z * 10;
      ctx.strokeStyle = star.z > 0.8 ? hsl((t * 30 + i * 18) % 360, 100, 76, alpha) : `rgba(196, 181, 253, ${alpha})`;
      ctx.lineWidth = star.size * 0.9;
      ctx.beginPath();
      ctx.moveTo(star.x, star.y);
      ctx.lineTo(star.x, star.y - streak);
      ctx.stroke();
      if (star.z > 0.55) {
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = alpha;
        ctx.fillRect(star.x - 0.5, star.y - 0.5, star.size, star.size);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  private drawShocks() {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const s of this.shocks) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.globalAlpha = alpha * 0.75;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.2;
      ctx.lineWidth = s.width * 2 * alpha;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawVignette() {
    const ctx = this.ctx;
    if (!this.vignette) {
      const g = ctx.createRadialGradient(
        this.w / 2,
        this.h / 2,
        Math.min(this.w, this.h) * 0.32,
        this.w / 2,
        this.h / 2,
        Math.max(this.w, this.h) * 0.72,
      );
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.7, "rgba(3, 2, 12, 0.22)");
      g.addColorStop(1, "rgba(2, 1, 8, 0.6)");
      this.vignette = g;
    }
    ctx.save();
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  private drawPlayer() {
    const p = this.player;
    if (p.lives <= 0) return;
    const ctx = this.ctx;
    const t = this.time;
    const r = p.r;
    const tilt = Math.max(-0.22, Math.min(0.22, p.vx / 1400));
    const hue = 186 + Math.sin(t * 0.5) * 10;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(tilt);

    // Engine halo and twin exhaust flames
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(0, r * 0.62, 0, 0, r * 0.62, r * 2.4);
    halo.addColorStop(0, hsl(hue + 10, 100, 74, 0.5));
    halo.addColorStop(0.45, hsl(hue - 60, 100, 58, 0.18));
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, r * 0.62, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      const flame = r * 0.95 + Math.sin(t * 26 + side) * r * 0.22;
      const fg = ctx.createLinearGradient(0, r * 0.45, 0, r * 0.45 + flame);
      fg.addColorStop(0, "rgba(255,255,255,0.98)");
      fg.addColorStop(0.35, hsl(hue + 6, 100, 76, 0.9));
      fg.addColorStop(1, hsl(hue - 40, 100, 62, 0));
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.22 - 3, r * 0.44);
      ctx.lineTo(side * r * 0.22 + 3, r * 0.44);
      ctx.lineTo(side * r * 0.22, r * 0.44 + flame);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    if (p.invuln > 0) ctx.globalAlpha = 0.55 + Math.sin(t * 22) * 0.3;

    // Hull
    const body = ctx.createLinearGradient(0, -r * 1.2, 0, r * 0.9);
    body.addColorStop(0, "#f8fafc");
    body.addColorStop(0.28, hsl(hue + 30, 100, 84));
    body.addColorStop(0.62, hsl(hue + 10, 96, 58));
    body.addColorStop(1, hsl(hue - 40, 90, 34));
    ctx.fillStyle = body;
    ctx.strokeStyle = hsl(hue + 60, 100, 86);
    ctx.lineWidth = 1.4;
    ctx.shadowColor = hsl(hue + 20, 100, 62);
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.quadraticCurveTo(r * 0.34, -r * 0.72, r * 0.42, -r * 0.06);
    ctx.lineTo(r * 1.14, r * 0.62);
    ctx.lineTo(r * 0.84, r * 0.8);
    ctx.lineTo(r * 0.38, r * 0.42);
    ctx.lineTo(r * 0.46, r * 0.86);
    ctx.lineTo(0, r * 0.6);
    ctx.lineTo(-r * 0.46, r * 0.86);
    ctx.lineTo(-r * 0.38, r * 0.42);
    ctx.lineTo(-r * 0.84, r * 0.8);
    ctx.lineTo(-r * 1.14, r * 0.62);
    ctx.lineTo(-r * 0.42, -r * 0.06);
    ctx.quadraticCurveTo(-r * 0.34, -r * 0.72, 0, -r * 1.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Wing energy strips
    ctx.strokeStyle = hsl(hue + 120, 100, 78, 0.85);
    ctx.lineWidth = 1.1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * r * 0.46, r * 0.02);
      ctx.lineTo(side * r * 0.98, r * 0.58);
      ctx.stroke();
    }

    // Cockpit glass
    const cockpit = ctx.createLinearGradient(0, -r * 0.72, 0, r * 0.12);
    cockpit.addColorStop(0, "#ffffff");
    cockpit.addColorStop(0.45, hsl(hue + 40, 100, 82));
    cockpit.addColorStop(1, hsl(hue - 20, 100, 42));
    ctx.fillStyle = cockpit;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.34, r * 0.24, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Engine core
    const core = ctx.createRadialGradient(0, r * 0.5, 0, 0, r * 0.5, r * 0.4);
    core.addColorStop(0, "#ffffff");
    core.addColorStop(0.5, hsl(hue + 20, 100, 76, 0.9));
    core.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, r * 0.5, r * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Wingtip navigation lights
    const blink = Math.sin(t * 5) > -0.2;
    for (const side of [-1, 1]) {
      ctx.fillStyle = blink ? (side < 0 ? "#fb7185" : "#5eead4") : "rgba(255,255,255,0.15)";
      ctx.beginPath();
      ctx.arc(side * r * 1.0, r * 0.6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (p.shield > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const sr = r + 12 + Math.sin(t * 3) * 1.6;
      ctx.strokeStyle = hsl(hue + 120, 100, 78, 0.55 + Math.sin(t * 5) * 0.15);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -t * 26;
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hsl(hue + 150, 100, 72, 0.22);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + t * 0.6;
        const x = Math.cos(a) * (sr + 3);
        const y = Math.sin(a) * (sr + 3);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawEnemies() {
    const ctx = this.ctx;
    const t = this.time;
    for (const e of this.enemies) {
      const flash = e.hitFlash > 0;
      const hue = ENEMY_STYLE[e.type].hue + t * 60;
      const color = flash ? "#ffffff" : hsl(hue, 92, 58);
      const accent = flash ? "#ffffff" : hsl(hue + 34, 100, 84);
      const r = e.r;

      ctx.save();
      ctx.translate(e.x, e.y);

      if (!flash) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const eg = ctx.createRadialGradient(0, -r * 0.9, 0, 0, -r * 0.9, r * 1.8);
        eg.addColorStop(0, hsl(hue, 100, 70, 0.34));
        eg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(0, -r * 0.9, r * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.shadowColor = color;
      ctx.shadowBlur = e.type === "boss" ? 36 : 15;
      ctx.lineWidth = 1.8;

      if (e.type === "scout") {
        const grad = ctx.createLinearGradient(0, -r, 0, r);
        grad.addColorStop(0, hsl(hue, 92, 34));
        grad.addColorStop(0.55, color);
        grad.addColorStop(1, accent);
        ctx.fillStyle = grad;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(0, r * 1.05);
        ctx.lineTo(r * 0.98, -r * 0.5);
        ctx.lineTo(r * 0.32, -r * 0.26);
        ctx.lineTo(0, -r * 0.72);
        ctx.lineTo(-r * 0.32, -r * 0.26);
        ctx.lineTo(-r * 0.98, -r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 18;
        ctx.fillStyle = flash ? "#ffffff" : "#fff1f2";
        ctx.beginPath();
        ctx.arc(0, r * 0.2, r * 0.2 + Math.sin(t * 6 + e.phase), 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "weave") {
        ctx.rotate(t * 1.4 + e.phase);
        ctx.strokeStyle = hsl(hue, 100, 82, 0.5);
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const grad = ctx.createLinearGradient(0, -r, 0, r);
        grad.addColorStop(0, accent);
        grad.addColorStop(0.55, color);
        grad.addColorStop(1, hsl(hue, 90, 34));
        ctx.fillStyle = grad;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.82, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.82, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "rgba(8, 4, 16, 0.7)";
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.42);
        ctx.lineTo(r * 0.36, 0);
        ctx.lineTo(0, r * 0.42);
        ctx.lineTo(-r * 0.36, 0);
        ctx.closePath();
        ctx.fill();

        ctx.shadowBlur = 16;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.16 + Math.sin(t * 5 + e.phase) * 0.8, 0, Math.PI * 2);
        ctx.fill();

        for (let k = 0; k < 4; k++) {
          const a = t * 2 + (k * Math.PI) / 2;
          ctx.fillStyle = hsl(hue + 30, 100, 84, 0.9);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.type === "lancer") {
        for (let k = 0; k < 3; k++) {
          ctx.strokeStyle = hsl(hue + 10, 100, 78, 0.42);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.1, t * 1.1 + (k * Math.PI * 2) / 3, t * 1.1 + (k * Math.PI * 2) / 3 + 1.1);
          ctx.stroke();
        }

        const barrel = ctx.createLinearGradient(0, r * 0.3, 0, r * 1.55);
        barrel.addColorStop(0, accent);
        barrel.addColorStop(1, hsl(hue, 100, 46));
        ctx.fillStyle = barrel;
        ctx.fillRect(-r * 0.17, r * 0.32, r * 0.34, r * 1.15);
        ctx.shadowBlur = 20;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0, r * 1.48, r * 0.14, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createLinearGradient(0, -r, 0, r);
        grad.addColorStop(0, hsl(hue + 8, 100, 74));
        grad.addColorStop(0.6, color);
        grad.addColorStop(1, hsl(hue - 12, 92, 36));
        ctx.fillStyle = grad;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + Math.PI / 6;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "rgba(10, 4, 18, 0.66)";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "bastion") {
        const grad = ctx.createLinearGradient(0, -r, 0, r);
        grad.addColorStop(0, hsl(hue + 6, 40, 46));
        grad.addColorStop(0.5, hsl(hue, 60, 34));
        grad.addColorStop(1, hsl(hue - 10, 70, 20));
        ctx.fillStyle = grad;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI / 4) * i + Math.PI / 8;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = hsl(hue + 20, 100, 78, 0.7);
        ctx.lineWidth = 2;
        for (const oy of [-0.34, 0.04, 0.42]) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.5, r * oy);
          ctx.lineTo(r * 0.5, r * oy);
          ctx.stroke();
        }
        ctx.fillStyle = hsl(hue + 20, 100, 80, 0.85);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(sx * r * 0.62, sy * r * 0.62, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const pulse = 0.5 + 0.5 * Math.sin(t * 4 + e.phase);
        ctx.shadowBlur = 22;
        const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.36);
        core.addColorStop(0, "#ffffff");
        core.addColorStop(0.35, hsl(hue + 25, 100, 74, 0.9 * pulse + 0.1));
        core.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Dreadnought boss
        ctx.save();
        ctx.rotate(t * 0.42);
        for (let k = 0; k < 6; k++) {
          ctx.strokeStyle = hsl(hue + 20, 100, 76, 0.35);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.18, (k * Math.PI) / 3, (k * Math.PI) / 3 + 0.72);
          ctx.stroke();
        }
        ctx.restore();

        const grad = ctx.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r);
        grad.addColorStop(0, hsl(hue + 10, 100, 64));
        grad.addColorStop(0.55, hsl(hue, 86, 40));
        grad.addColorStop(1, hsl(hue - 18, 90, 20));
        ctx.fillStyle = grad;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 2;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        for (const side of [-1, 1]) {
          ctx.fillStyle = "rgba(8, 4, 16, 0.8)";
          ctx.fillRect(side * r * 0.66 - r * 0.14, -r * 0.3, r * 0.28, r * 0.72);
          ctx.strokeStyle = hsl(hue + 30, 100, 80, 0.7);
          ctx.lineWidth = 1.4;
          ctx.strokeRect(side * r * 0.66 - r * 0.14, -r * 0.3, r * 0.28, r * 0.72);
        }

        ctx.strokeStyle = hsl(hue + 25, 100, 80, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
        ctx.stroke();

        const pulse = 0.55 + 0.45 * Math.sin(t * 3);
        ctx.shadowBlur = 34;
        const eye = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.46);
        eye.addColorStop(0, "#ffffff");
        eye.addColorStop(0.3, hsl(hue + 20, 100, 76, 0.9 * pulse + 0.1));
        eye.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = eye;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(2, 6, 15, 0.7)";
        ctx.fillRect(-r, -r - 22, r * 2, 6);
        ctx.fillStyle = hsl(hue + 10, 100, 68);
        ctx.fillRect(-r, -r - 22, r * 2 * Math.max(0, e.hp / e.maxHp), 6);
      }

      if (e.type !== "boss") {
        ctx.shadowBlur = 0;
        if (e.hp < e.maxHp) {
          const w = r * 1.8;
          ctx.fillStyle = "rgba(2, 6, 15, 0.7)";
          ctx.fillRect(-w / 2, -r - 12, w, 3.5);
          ctx.fillStyle = accent;
          ctx.fillRect(-w / 2, -r - 12, w * Math.max(0, e.hp / e.maxHp), 3.5);
        }
      }

      ctx.shadowBlur = 0;
      ctx.restore();
    }
  }

  private drawBullets() {
    const ctx = this.ctx;
    const t = this.time;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.bullets) {
      const hue = 184 + Math.sin(t * 4 + b.y * 0.01) * 22;
      const len = b.r * 3.4;
      const grad = ctx.createLinearGradient(b.x, b.y - len, b.x, b.y + len * 0.6);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.42, hsl(hue, 100, 82, 0.85));
      grad.addColorStop(0.72, "#ffffff");
      grad.addColorStop(1, hsl(hue - 12, 100, 64, 0.08));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r * 1.15, len, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - b.r, b.r * 0.42, b.r * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawEnemyBullets() {
    const ctx = this.ctx;
    const t = this.time;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.enemyBullets) {
      const hue = (338 + b.y * 0.35 + t * 30) % 360;
      const halo = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 3.1);
      halo.addColorStop(0, hsl(hue, 100, 78, 0.85));
      halo.addColorStop(0.45, hsl(hue, 100, 62, 0.35));
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = hsl(hue + 20, 100, 82, 0.75);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.5, t * 3, t * 3 + Math.PI * 1.35);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGems() {
    const ctx = this.ctx;
    const t = this.time;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const g of this.gems) {
      const size = 5 + g.value * 1.2;
      const hue = 152 + Math.sin(g.phase * 0.7) * 52;
      const pulse = 1 + Math.sin(g.phase * 2 + t * 2) * 0.06;

      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      ctx.scale(pulse, pulse);

      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2.6);
      glow.addColorStop(0, hsl(hue, 100, 70, 0.4));
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, size * 2.6, 0, Math.PI * 2);
      ctx.fill();

      const body = ctx.createLinearGradient(0, -size, 0, size);
      body.addColorStop(0, "#ffffff");
      body.addColorStop(0.32, hsl(hue + 30, 100, 84));
      body.addColorStop(0.7, hsl(hue, 100, 58));
      body.addColorStop(1, hsl(hue - 30, 100, 38));
      ctx.fillStyle = body;
      ctx.strokeStyle = hsl(hue + 40, 100, 90);
      ctx.lineWidth = 1;
      ctx.shadowColor = hsl(hue, 100, 62);
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.62, -size * 0.42);
      ctx.lineTo(size * 0.78, size * 0.18);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.78, size * 0.18);
      ctx.lineTo(-size * 0.62, -size * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(0, size);
      ctx.moveTo(-size * 0.62, -size * 0.42);
      ctx.lineTo(size * 0.62, -size * 0.42);
      ctx.moveTo(-size * 0.78, size * 0.18);
      ctx.lineTo(size * 0.78, size * 0.18);
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.72);
      ctx.lineTo(size * 0.3, -size * 0.24);
      ctx.lineTo(0, size * 0.04);
      ctx.lineTo(-size * 0.3, -size * 0.24);
      ctx.closePath();
      ctx.fill();

      if (Math.sin(g.phase * 3.1) > 0.9) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -size * 2);
        ctx.lineTo(0, size * 2);
        ctx.moveTo(-size * 2, 0);
        ctx.lineTo(size * 2, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawParticles() {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const part of this.particles) {
      const ratio = Math.max(0, part.life / part.maxLife);
      const size = part.size * (0.35 + ratio * 0.75);
      const speed = Math.hypot(part.vx, part.vy);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = part.color;
      ctx.shadowColor = part.color;
      ctx.shadowBlur = 10;
      if (speed > 150) {
        ctx.strokeStyle = part.color;
        ctx.lineWidth = size * 0.8;
        ctx.beginPath();
        ctx.moveTo(part.x, part.y);
        ctx.lineTo(part.x - part.vx * 0.025, part.y - part.vy * 0.025);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(part.x, part.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTexts() {
    const ctx = this.ctx;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const t of this.texts) {
      const ratio = Math.max(0, t.life / t.maxLife);
      ctx.globalAlpha = ratio;
      ctx.font = `800 ${t.size}px ui-monospace, SFMono-Regular, monospace`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(2, 4, 12, 0.65)";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 14;
      ctx.fillText(t.text, t.x, t.y);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "start";
  }
}
