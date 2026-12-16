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
    }
  }

  private damagePlayer() {
    const p = this.player;
    if (this.mode !== "playing" || p.invuln > 0) return;

    if (p.shield > 0) {
      p.shield -= 1;
      p.invuln = 1.3;
      this.spawnBurst(p.x, p.y, "#22d3ee", 20, 220);
      this.cb.onSfx("shield");
    } else {
      p.lives -= 1;
      this.combo = 0;
      p.invuln = 2;
      this.spawnBurst(p.x, p.y, "#fb7185", 24, 240);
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

  private spawnBurst(x: number, y: number, _color: string, count: number, speed: number) {
    const amount = this.config.reducedMotion ? Math.ceil(count / 2) : count;
    const baseHue = (this.time * 120 + Math.random() * 360) % 360;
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
        color: hsl(baseHue + i * 23, 100, 66),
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
    this.drawGems();
    this.drawEnemyBullets();
    this.drawEnemies();
    this.drawBullets();
    this.drawPlayer();
    this.drawParticles();
    this.drawTexts();

    ctx.restore();
  }

  private drawBackground() {
    const ctx = this.ctx;
    const t = this.config.reducedMotion ? this.time * 0.2 : this.time;
    const cx = this.w / 2;
    const cy = this.h * 0.42;
    const maxR = Math.hypot(this.w, this.h) * 0.62;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Slowly rotating aurora beams
    const beams = 14;
    for (let i = 0; i < beams; i++) {
      const angle = t * 0.16 + (i / beams) * Math.PI * 2;
      const hue = (t * 38 + i * 360 / beams) % 360;
      const spread = 0.11;
      ctx.globalAlpha = 0.07 + 0.03 * Math.sin(t * 1.4 + i);
      ctx.fillStyle = hsl(hue, 100, 58);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(angle - spread * 0.35) * maxR,
        cy + Math.sin(angle - spread * 0.35) * maxR,
      );
      ctx.lineTo(cx + Math.cos(angle + spread * 0.35) * maxR, cy + Math.sin(angle + spread * 0.35) * maxR);
      ctx.closePath();
      ctx.fill();
    }

    // Pulsing psychedelic rings
    const rings = 7;
    for (let i = 0; i < rings; i++) {
      const phase = (t * 0.35 + i / rings) % 1;
      const radius = phase * maxR;
      const hue = (t * 60 + i * 52) % 360;
      ctx.globalAlpha = (1 - phase) * 0.28;
      ctx.strokeStyle = hsl(hue, 100, 62);
      ctx.lineWidth = 2 + (1 - phase) * 8;
      ctx.beginPath();
      ctx.arc(cx + Math.sin(t * 0.5 + i) * 40, cy + Math.cos(t * 0.4 + i) * 30, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Central swirling nebula glow
    const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, this.w * 0.75);
    haze.addColorStop(0, hsl((t * 55) % 360, 100, 60, 0.22));
    haze.addColorStop(0.45, hsl((t * 55 + 120) % 360, 100, 55, 0.12));
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  private drawStars() {
    const ctx = this.ctx;
    const t = this.time;
    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      ctx.globalAlpha = 0.2 + star.z * 0.7;
      ctx.fillStyle = star.z > 0.75 ? hsl((t * 45 + i * 24) % 360, 100, 78) : "#b9a6d8";
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawPlayer() {
    const p = this.player;
    if (p.lives <= 0) return;
    const ctx = this.ctx;
    const tilt = Math.max(-0.24, Math.min(0.24, p.vx / 1600));

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(tilt);

    if (p.invuln > 0) ctx.globalAlpha = 0.45 + Math.sin(this.time * 24) * 0.35;

    const flame = 14 + Math.sin(this.time * 40) * 6;
    const flameGradient = ctx.createLinearGradient(0, p.r * 0.5, 0, p.r * 0.5 + flame);
    flameGradient.addColorStop(0, hsl((this.time * 180) % 360, 100, 62));
    flameGradient.addColorStop(0.5, hsl((this.time * 180 + 80) % 360, 100, 55, 0.6));
    flameGradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = flameGradient;
    ctx.beginPath();
    ctx.moveTo(-6, p.r * 0.55);
    ctx.lineTo(6, p.r * 0.55);
    ctx.lineTo(0, p.r * 0.55 + flame);
    ctx.closePath();
    ctx.fill();

    if (p.shield > 0) {
      ctx.globalAlpha = 0.45 + Math.sin(this.time * 4) * 0.15;
      ctx.strokeStyle = hsl((this.time * 140 + 180) % 360, 100, 78);
      ctx.lineWidth = 2;
      ctx.shadowColor = hsl((this.time * 140 + 180) % 360, 100, 60);
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    const hueShift = (this.time * 90) % 360;
    const bodyColor = hsl(hueShift + 190, 100, 62);
    const accentColor = hsl(hueShift + 250, 100, 84);
    const gradient = ctx.createLinearGradient(0, -p.r, 0, p.r);
    gradient.addColorStop(0, accentColor);
    gradient.addColorStop(0.5, bodyColor);
    gradient.addColorStop(1, hsl(hueShift + 310, 100, 55));
    ctx.fillStyle = gradient;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = hsl(hueShift + 220, 100, 60);
    ctx.shadowBlur = 22;

    ctx.beginPath();
    ctx.moveTo(0, -p.r);
    ctx.lineTo(p.r * 0.78, p.r * 0.82);
    ctx.lineTo(0, p.r * 0.46);
    ctx.lineTo(-p.r * 0.78, p.r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(4, 10, 24, 0.75)";
    ctx.beginPath();
    ctx.moveTo(0, -p.r * 0.42);
    ctx.lineTo(p.r * 0.28, p.r * 0.2);
    ctx.lineTo(0, p.r * 0.08);
    ctx.lineTo(-p.r * 0.28, p.r * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawEnemies() {
    const ctx = this.ctx;
    for (const e of this.enemies) {
      const color = this.enemyColor(e.type);
      const accent = this.enemyAccent(e.type);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.shadowColor = color;
      ctx.shadowBlur = e.type === "boss" ? 34 : 14;
      ctx.strokeStyle = e.hitFlash > 0 ? "#ffffff" : accent;
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : color;
      ctx.lineWidth = 2;

      if (e.type === "scout") {
        ctx.beginPath();
        ctx.moveTo(0, e.r);
        ctx.lineTo(e.r, -e.r * 0.7);
        ctx.lineTo(0, -e.r * 0.2);
        ctx.lineTo(-e.r, -e.r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.type === "weave") {
        ctx.rotate(this.time * 1.6 + e.phase);
        ctx.beginPath();
        ctx.moveTo(0, -e.r);
        ctx.lineTo(e.r * 0.85, 0);
        ctx.lineTo(0, e.r);
        ctx.lineTo(-e.r * 0.85, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "rgba(10, 6, 20, 0.7)";
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "lancer") {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i + Math.PI / 6;
          const x = Math.cos(angle) * e.r;
          const y = Math.sin(angle) * e.r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.fill();
      } else if (e.type === "bastion") {
        ctx.beginPath();
        ctx.rect(-e.r, -e.r, e.r * 2, e.r * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(8, 8, 18, 0.8)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-e.r * 0.55, -e.r * 0.2);
        ctx.lineTo(e.r * 0.55, -e.r * 0.2);
        ctx.moveTo(-e.r * 0.55, e.r * 0.3);
        ctx.lineTo(e.r * 0.55, e.r * 0.3);
        ctx.stroke();
      } else {
        const r = e.r;
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.lineTo(r * 0.9, r * 0.35);
        ctx.lineTo(r * 0.75, -r * 0.5);
        ctx.lineTo(0, -r * 0.8);
        ctx.lineTo(-r * 0.75, -r * 0.5);
        ctx.lineTo(-r * 0.9, r * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "rgba(10, 4, 18, 0.72)";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
        ctx.fill();

        const hpRatio = Math.max(0, e.hp / e.maxHp);
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(2, 6, 15, 0.7)";
        ctx.fillRect(-r, -r - 22, r * 2, 6);
        ctx.fillStyle = "#f43f5e";
        ctx.fillRect(-r, -r - 22, r * 2 * hpRatio, 6);
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }
  }

  private drawBullets() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.bullets) {
      const hue = (this.time * 200 + b.y * 0.6) % 360;
      ctx.fillStyle = hsl(hue, 100, 76);
      ctx.shadowColor = hsl(hue, 100, 58);
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r, b.r * 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawEnemyBullets() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.enemyBullets) {
      const hue = (this.time * -160 + b.y * 0.8) % 360;
      ctx.fillStyle = hsl(hue, 100, 70);
      ctx.shadowColor = hsl(hue, 100, 55);
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawGems() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    for (const g of this.gems) {
      const size = 5 + g.value * 1.2;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      const hue = (g.phase * 90 + g.value * 40) % 360;
      ctx.fillStyle = hsl(hue, 100, 62);
      ctx.strokeStyle = hsl(hue + 40, 100, 86);
      ctx.lineWidth = 1;
      ctx.shadowColor = hsl(hue, 100, 55);
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.8, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.55);
      ctx.lineTo(size * 0.28, 0);
      ctx.lineTo(0, size * 0.3);
      ctx.lineTo(-size * 0.28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawParticles() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    for (const part of this.particles) {
      ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
      ctx.fillStyle = part.color;
      ctx.shadowColor = part.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  private drawTexts() {
    const ctx = this.ctx;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.fillStyle = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 12;
      ctx.font = `700 ${t.size}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.textAlign = "start";
  }
}
