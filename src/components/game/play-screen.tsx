"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Crosshair,
  Heart,
  Keyboard,
  Loader2,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GemGlyph, ShipGlyph } from "@/components/brand";
import { BalanceList, GemAmount } from "@/components/gem-color";
import {
  GEM_COLORS,
  reviveCost,
  UPGRADES,
  type GemBalances,
  type ShipDef,
} from "@/lib/game/config";
import { formatGems } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GameEngine, type GameMode, type HudState, type RunStats } from "./engine";
import { SfxEngine } from "./audio";

interface RunResult {
  gemsEarned: number;
  earned: GemBalances;
  balances: GemBalances;
  balance: number;
  highScore: number;
  isNewHighScore: boolean;
  score: number;
  wave: number;
}

const MAX_REVIVES = 2;

async function requestRunToken(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch("/api/game/start", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await response.json().catch(() => ({}))) as { token?: string; error?: string };
      if (response.ok && typeof data.token === "string") return { ok: true, token: data.token };
      if (attempt === 0 && response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      return { ok: false, error: data.error ?? "Could not start this run. Try again." };
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      return { ok: false, error: "Network error. Check your connection and try again." };
    }
  }
  return { ok: false, error: "Could not start this run. Try again." };
}

export function PlayScreen({
  upgrades,
  ship,
  initialBalances,
  initialHighScore,
  autoStart = false,
}: {
  upgrades: Record<string, number>;
  ship: ShipDef;
  initialBalances: GemBalances;
  initialHighScore: number;
  autoStart?: boolean;
}) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const autoStartRef = useRef(autoStart);
  const modeRef = useRef<GameMode>("idle");
  const togglePauseRef = useRef<() => void>(() => {});
  const toggleMuteRef = useRef<() => void>(() => {});
  const configRef = useRef({ upgrades, ship });
  const runTokenRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const [sfx] = useState(() => new SfxEngine());

  const initialHud: HudState = {
    score: 0,
    wave: 1,
    lives: 1 + (upgrades.hull ?? 0),
    maxLives: 1 + (upgrades.hull ?? 0),
    shield: upgrades.shield ?? 0,
    maxShield: upgrades.shield ?? 0,
    gemsCollected: 0,
    combo: 0,
    multiplier: 1,
    bossHp: 0,
    bossMaxHp: 0,
  };

  const [mode, setMode] = useState<GameMode>("idle");
  const [hud, setHud] = useState<HudState>(initialHud);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [balances, setBalances] = useState(initialBalances);
  const [bestScore, setBestScore] = useState(initialHighScore);
  const [revives, setRevives] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [revivePending, setRevivePending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem("crystalland:muted") === "1";
    setMuted(stored);
    sfx.setMuted(stored);
  }, [sfx]);

  const toggleMute = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      sfx.setMuted(next);
      window.localStorage.setItem("crystalland:muted", next ? "1" : "0");
      return next;
    });
  }, [sfx]);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (modeRef.current === "playing") engine.pause();
    else if (modeRef.current === "paused") engine.resume();
  }, []);

  togglePauseRef.current = togglePause;
  toggleMuteRef.current = toggleMute;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const engine = new GameEngine(canvas, {
      upgrades: configRef.current.upgrades,
      ship: configRef.current.ship,
      reducedMotion,
      callbacks: {
        onHud: setHud,
        onDeath: (runStats) => {
          setStats(runStats);
          setError(null);
        },
        onSfx: (name) => sfx.play(name),
        onPauseToggle: () => togglePauseRef.current(),
        onMuteToggle: () => toggleMuteRef.current(),
        onModeChange: (next) => {
          modeRef.current = next;
          setMode(next);
        },
      },
    });
    engineRef.current = engine;
    let autoStartTimer: number | null = null;
    if (autoStartRef.current) {
      autoStartTimer = window.setTimeout(() => {
        if (!autoStartRef.current) return;
        autoStartRef.current = false;
        void (async () => {
          const token = await requestRunToken();
          if (!token.ok) {
            toast.error(token.error);
            return;
          }
          runTokenRef.current = token.token;
          setStats(null);
          setResult(null);
          setError(null);
          setRevives(0);
          engine.start();
        })();
      }, 300);
    }
    return () => {
      if (autoStartTimer !== null) window.clearTimeout(autoStartTimer);
      engine.destroy();
      engineRef.current = null;
    };
  }, [sfx]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.hidden && modeRef.current === "playing") {
        engineRef.current?.pause();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  async function startRun() {
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      sfx.unlock();
      const token = await requestRunToken();
      if (!token.ok) {
        toast.error(token.error);
        return;
      }
      const engine = engineRef.current;
      if (!engine) {
        toast.error("The game is still loading. Reload the app and try again.");
        return;
      }
      runTokenRef.current = token.token;
      setStats(null);
      setResult(null);
      setError(null);
      setRevives(0);
      setHud(initialHud);
      engine.start();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start this run. Try again.");
    } finally {
      startingRef.current = false;
    }
  }

  const submitRun = useCallback(
    async (runStats: RunStats) => {
      if (submitting) return;
      setSubmitting(true);
      setError(null);
      setStats(runStats);
      try {
        const response = await fetch("/api/game/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...runStats, runToken: runTokenRef.current ?? "" }),
        });
        const data = (await response.json()) as RunResult & { error?: string };
        if (!response.ok) {
          setError(data.error ?? "Could not bank this run. Try again.");
          return;
        }
        runTokenRef.current = null;
        setResult(data);
        setBalances(data.balances);
        setBestScore(data.highScore);
        engineRef.current?.stop();
        toast.success(`Run banked: +${formatGems(data.gemsEarned)} gems.`);
        router.refresh();
        if (data.isNewHighScore && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          const confetti = (await import("canvas-confetti")).default;
          confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.7 },
            colors: ["#ff46d2", "#3dffe0", "#ffd23d", "#8b5cf6", "#34d399", "#ff7a1a"],
          });
        }
      } catch {
        setError("Network error while banking your run. Try again.");
      } finally {
        setSubmitting(false);
      }
    },
    [router, submitting],
  );

  function endRun() {
    const engine = engineRef.current;
    if (!engine) return;
    void submitRun(engine.getStats());
  }

  async function handleRevive() {
    if (revivePending) return;
    setRevivePending(true);
    setError(null);
    try {
      const runToken = runTokenRef.current;
      if (!runToken) {
        setError("Run session expired. End this run and launch a new one.");
        return;
      }
      const response = await fetch("/api/game/revive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revives, runToken }),
      });
      const data = (await response.json()) as {
        balances?: GemBalances;
        balance?: number;
        runToken?: string;
        error?: string;
      };
      if (!response.ok || (!data.balances && typeof data.balance !== "number")) {
        setError(data.error ?? "Could not revive. Try again.");
        return;
      }
      if (data.balances) setBalances(data.balances);
      else setBalances((current) => ({ ...current, white: data.balance as number }));
      if (typeof data.runToken === "string") runTokenRef.current = data.runToken;
      setRevives((value) => value + 1);
      setStats(null);
      engineRef.current?.revive();
      toast.success("Hull restored. Back in the fight.");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setRevivePending(false);
    }
  }

  const showStart = !result && !submitting && mode === "idle" && !stats;
  const showPaused = !result && !submitting && mode === "paused";
  const showDead = !result && !submitting && mode === "dead";
  const nextReviveCost = reviveCost(revives);
  const canRevive = revives < MAX_REVIVES && balances.white >= nextReviveCost;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2 sm:mb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">The land</p>
          <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">Survive the waves</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-medium tabular-nums sm:flex">
            <Trophy className="size-3" /> {formatGems(bestScore)}
          </span>
          <BalanceList balances={balances} compact className="justify-end" />
        </div>
      </div>

      <div className="game-surface relative overflow-hidden rounded-2xl border border-fuchsia-300/15 shadow-[0_0_80px_-30px_rgba(255,70,210,0.5)]">
        <div className="pointer-events-none absolute inset-0 z-[4] opacity-[0.06] [background-image:repeating-linear-gradient(0deg,rgba(255,255,255,0.85)_0px,transparent_1px,transparent_3px)]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-28 animate-scan bg-gradient-to-b from-transparent via-cyan-300/10 to-transparent" />
        {[
          "left-2 top-2 border-l-2 border-t-2",
          "right-2 top-2 border-r-2 border-t-2",
          "bottom-2 left-2 border-b-2 border-l-2",
          "bottom-2 right-2 border-b-2 border-r-2",
        ].map((corner) => (
          <span
            key={corner}
            aria-hidden
            className={cn(
              "pointer-events-none absolute z-[6] size-5 rounded-[3px] border-fuchsia-300/40",
              corner,
            )}
          />
        ))}
        <div className="relative h-[calc(100dvh-18rem)] min-h-[300px] max-h-[820px] w-full sm:h-[calc(100dvh-17rem)] sm:min-h-[380px] md:h-[calc(100dvh-15rem)] md:min-h-[420px]">
          <canvas
            ref={canvasRef}
            className="absolute inset-0 size-full touch-none select-none"
            aria-label="Crystal Land play field"
          />

          {mode === "playing" && <Hud hud={hud} muted={muted} onPause={togglePause} onMute={toggleMute} />}

          {showStart && (
            <Overlay>
              <div className="animate-rise max-w-md text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" /> Sector 01 · Ready
                </span>

                <div className="relative mx-auto mt-1 w-fit animate-float">
                  <span className="absolute inset-0 -z-10 m-auto size-24 rounded-full bg-fuchsia-400/25 blur-2xl" />
                  <ShipGlyph ship={ship} className="h-20 drop-shadow-[0_0_22px_rgba(255,70,210,0.55)]" />
                </div>

                <h2 className="mt-1 font-display text-4xl font-black tracking-tight sm:text-5xl">
                  <span className="bg-gradient-to-r from-cyan-200 via-fuchsia-300 to-amber-200 bg-clip-text text-transparent text-glow">
                    CRYSTAL LAND
                  </span>
                </h2>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-fuchsia-200/70">
                  Survive the prism tides
                </p>

                <Button
                  onClick={() => void startRun()}
                  className="mt-5 h-14 w-full max-w-xs rounded-xl bg-gradient-to-r from-fuchsia-300 via-pink-300 to-amber-200 px-8 text-base font-bold text-[#19021c] shadow-[0_0_46px_-8px_rgba(255,70,210,0.95)] ring-1 ring-white/40 transition-transform hover:scale-[1.02] hover:brightness-105 sm:text-lg"
                >
                  <Play className="fill-current" /> Launch run
                </Button>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">
                    <Trophy className="size-3 text-amber-200" /> {formatGems(bestScore)} best
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">
                    <Zap className="size-3 text-cyan-200" /> Auto-fire
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">
                    <GemGlyph className="size-3 text-emerald-200" /> Collect gems
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">
                    <Shield className="size-3 text-fuchsia-200" /> {MAX_REVIVES} revives
                  </span>
                </div>

                <BalanceList balances={balances} compact className="mt-2 flex-wrap justify-center" />

                <p className="mx-auto mt-3 hidden max-w-sm text-sm leading-6 text-muted-foreground min-[380px]:block sm:mt-4">
                  Fly through crystals, clear the waves, and bank every gem when the run ends.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2 text-left text-xs sm:mt-4">
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5 sm:p-3">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      <Keyboard className="size-3.5 text-fuchsia-300" /> Desktop
                    </p>
                    <p className="mt-1 text-muted-foreground">WASD / arrows to fly. P to pause.</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5 sm:p-3">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      <MousePointer2 className="size-3.5 text-fuchsia-300" /> Touch
                    </p>
                    <p className="mt-1 text-muted-foreground">Drag anywhere to steer the ship.</p>
                  </div>
                </div>

                {Object.values(upgrades).some((level) => level > 0) && (
                  <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                    {UPGRADES.filter((upgrade) => (upgrades[upgrade.id] ?? 0) > 0).map((upgrade) => (
                      <span
                        key={upgrade.id}
                        className="rounded-full border border-fuchsia-300/20 bg-fuchsia-400/10 px-2.5 py-0.5 text-[11px] font-medium text-fuchsia-100"
                      >
                        {upgrade.name} {upgrades[upgrade.id]}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </Overlay>
          )}

          {submitting && (
            <Overlay>
              <div className="text-center">
                <Loader2 className="mx-auto size-8 animate-spin text-fuchsia-300" />
                <p className="mt-4 font-display text-lg font-semibold">Banking your run…</p>
                <p className="mt-1 text-sm text-muted-foreground">Adding gems to your account.</p>
              </div>
            </Overlay>
          )}

          {showPaused && (
            <Overlay>
              <div className="animate-rise w-full max-w-xs text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/5 text-fuchsia-300">
                  <Pause className="size-5" />
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold">Paused</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Score {formatGems(hud.score)} · Wave {hud.wave}
                </p>
                {error && <InlineError message={error} />}
                <div className="mt-5 space-y-2">
                  <Button
                    onClick={() => engineRef.current?.resume()}
                    className="h-11 w-full rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200"
                  >
                    <Play className="fill-current" /> Resume
                  </Button>
                  <Button
                    variant="outline"
                    onClick={endRun}
                    disabled={submitting}
                    className="h-11 w-full rounded-lg border-white/15 bg-white/[0.03]"
                  >
                    End run & bank gems
                  </Button>
                </div>
              </div>
            </Overlay>
          )}

          {showDead && stats && (
            <Overlay>
              <div className="animate-rise w-full max-w-sm text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-rose-400/25 bg-rose-500/10 text-rose-300">
                  <Crosshair className="size-6" />
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold">Ship destroyed</h2>
                <p className="mt-1 text-sm text-muted-foreground">The land claims another hull.</p>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score</p>
                    <p className="font-display text-sm font-semibold tabular-nums">{formatGems(stats.score)}</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Wave</p>
                    <p className="font-display text-sm font-semibold tabular-nums">{stats.wave}</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Gems</p>
                    <p className="font-display text-sm font-semibold tabular-nums text-emerald-200">
                      {formatGems(stats.gemsCollected)}
                    </p>
                  </div>
                </div>

                {error && <InlineError message={error} />}

                <div className="mt-5 space-y-2">
                  {revives < MAX_REVIVES && (
                    <Button
                      onClick={() => void handleRevive()}
                      disabled={!canRevive || revivePending}
                      className={cn(
                        "h-11 w-full rounded-lg",
                        canRevive
                          ? "bg-emerald-400 text-[#03140f] hover:bg-emerald-300"
                          : "bg-white/10 text-muted-foreground",
                      )}
                    >
                      {revivePending ? <Loader2 className="animate-spin" /> : <Shield />}
                      {revivePending
                        ? "Reviving…"
                        : canRevive
                          ? `Revive · ${formatGems(nextReviveCost)} white gems`
                          : `Need ${formatGems(Math.max(0, nextReviveCost - balances.white))} more white gems`}
                    </Button>
                  )}
                  <Button
                    onClick={endRun}
                    className="h-11 w-full rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200"
                  >
                    End run & bank gems
                  </Button>
                </div>
                <p className="mt-3 text-[11px] text-muted-foreground">
                  Gems are banked only when you end the run.
                </p>
              </div>
            </Overlay>
          )}

          {result && (
            <Overlay>
              <div className="animate-rise w-full max-w-sm text-center">
                <span
                  className={cn(
                    "mx-auto grid size-14 place-items-center rounded-2xl border",
                    result.isNewHighScore
                      ? "border-amber-300/30 bg-amber-300/10 text-amber-200"
                      : "border-fuchsia-300/25 bg-fuchsia-400/10 text-fuchsia-200",
                  )}
                >
                  {result.isNewHighScore ? <Trophy className="size-6" /> : <Sparkles className="size-6" />}
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold">
                  {result.isNewHighScore ? "New high score" : "Run banked"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {result.isNewHighScore
                    ? "That is the score to beat now."
                    : `Your best is still ${formatGems(bestScore)} pts.`}
                </p>

                <div className="mt-4 rounded-xl border border-emerald-300/25 bg-emerald-400/10 px-4 py-4">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-emerald-200/80">Gems earned</p>
                  <p className="font-display text-4xl font-bold tabular-nums text-emerald-200">
                    +{formatGems(result.gemsEarned)}
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {GEM_COLORS.map((color) => (
                      <div
                        key={color.id}
                        className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5"
                      >
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          {color.id}
                        </p>
                        <GemAmount
                          color={color.id}
                          amount={`+${formatGems(result.earned[color.id])}`}
                          className="font-display text-sm font-semibold"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <span className="text-[11px] text-emerald-100/70">New wallets</span>
                    <BalanceList balances={balances} compact />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score</p>
                    <p className="font-display text-sm font-semibold tabular-nums">{formatGems(result.score)}</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Wave</p>
                    <p className="font-display text-sm font-semibold tabular-nums">{result.wave}</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Best</p>
                    <p className="font-display text-sm font-semibold tabular-nums">{formatGems(bestScore)}</p>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <Button
                    onClick={() => void startRun()}
                    className="h-11 flex-1 rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200"
                  >
                    <RotateCcw /> Play again
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-11 flex-1 rounded-lg border-white/15 bg-white/[0.03]"
                  >
                    <Link href="/shop">
                      <ShoppingBag /> Spend gems
                    </Link>
                  </Button>
                </div>
                <Link
                  href="/leaderboard"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-fuchsia-300 hover:text-fuchsia-200"
                >
                  View leaderboard <ArrowRight className="size-3" />
                </Link>
              </div>
            </Overlay>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <MousePointer2 className="size-3" /> Drag to fly
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <Keyboard className="size-3" /> WASD / arrows
        </span>
        <span className="flex items-center gap-1">
          <Zap className="size-3" /> Auto-fire on
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <Pause className="size-3" /> P to pause
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <VolumeX className="size-3" /> M to mute
        </span>
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-[#12041f]/80 p-3 backdrop-blur-[3px] sm:p-4">
      <div className="flex min-h-full w-full">
        <div className="panel m-auto w-full max-w-md rounded-2xl p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

function InlineError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
    >
      {message}
    </p>
  );
}

function Hud({
  hud,
  muted,
  onPause,
  onMute,
}: {
  hud: HudState;
  muted: boolean;
  onPause: () => void;
  onMute: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-[#12041f]/90 via-[#12041f]/45 to-transparent p-2.5 sm:p-4">
      <div className="flex items-start gap-1.5 sm:gap-2">
        <div className="rounded-lg border border-fuchsia-300/20 bg-black/40 px-2 py-1 shadow-[0_0_18px_-6px_rgba(255,70,210,0.8)] backdrop-blur-sm sm:px-3 sm:py-1.5">
          <p className="flex items-center gap-1 text-[8px] font-semibold uppercase tracking-[0.16em] text-fuchsia-200/70 sm:text-[9px]">
            <span className="size-1 animate-pulse rounded-full bg-emerald-300" /> Score
          </p>
          <p className="font-display text-base font-bold leading-tight tabular-nums sm:text-lg">
            {formatGems(hud.score)}
          </p>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/35 px-2 py-1 backdrop-blur-sm sm:px-3 sm:py-1.5">
          <p className="text-[8px] font-semibold uppercase tracking-[0.16em] text-cyan-200/70 sm:text-[9px]">Wave</p>
          <p className="font-display text-base font-bold leading-tight tabular-nums sm:text-lg">{hud.wave}</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/35 px-2 py-1 backdrop-blur-sm sm:px-3 sm:py-1.5">
          <p className="text-[8px] font-semibold uppercase tracking-[0.16em] text-emerald-200/70 sm:text-[9px]">Gems</p>
          <p className="flex items-center gap-1 font-display text-base font-bold leading-tight tabular-nums text-emerald-200 sm:text-lg">
            <GemGlyph className="size-3" /> {hud.gemsCollected}
          </p>
        </div>

        <div className="pointer-events-auto ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onMute}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            className="grid size-10 place-items-center rounded-lg border border-white/10 bg-black/35 text-muted-foreground backdrop-blur-sm transition-colors hover:text-foreground sm:size-9"
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="grid size-10 place-items-center rounded-lg border border-white/10 bg-black/35 text-foreground backdrop-blur-sm transition-colors hover:bg-white/10 sm:size-9"
          >
            <Pause className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2 sm:mt-2 sm:gap-3">
        <div className="flex items-center gap-1" aria-label={`${hud.lives} hull remaining`}>
          {Array.from({ length: hud.maxLives }, (_, index) => (
            <Heart
              key={index}
              className={cn(
                "size-4",
                index < hud.lives
                  ? "fill-rose-400 text-rose-400 drop-shadow-[0_0_6px_rgba(251,113,133,0.8)]"
                  : "text-white/20",
              )}
            />
          ))}
        </div>
        {hud.maxShield > 0 && (
          <div className="flex items-center gap-1" aria-label={`${hud.shield} shields remaining`}>
            {Array.from({ length: hud.maxShield }, (_, index) => (
              <Shield
                key={index}
                className={cn(
                  "size-4",
                  index < hud.shield
                    ? "fill-fuchsia-400/30 text-fuchsia-300 drop-shadow-[0_0_6px_rgba(255,70,210,0.8)]"
                    : "text-white/20",
                )}
              />
            ))}
          </div>
        )}
        {hud.combo >= 4 && (
          <span className="flex items-center gap-1 rounded-full border border-violet-300/30 bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-violet-100">
            <Sparkles className="size-3" /> ×{hud.multiplier.toFixed(1)} · {hud.combo} combo
          </span>
        )}
      </div>

      {hud.bossHp > 0 && (
        <div className="mt-2 max-w-sm">
          <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-rose-200/90">
            <span>Dreadnought</span>
            <span className="tabular-nums">{Math.ceil((hud.bossHp / hud.bossMaxHp) * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full border border-rose-300/20 bg-black/50">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-[width] duration-150"
              style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
