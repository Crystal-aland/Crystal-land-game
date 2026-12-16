import { GemGlyph } from "@/components/brand";
import {
  GEM_COLOR_BY_ID,
  type GemBalances,
  type GemColor,
} from "@/lib/game/config";
import { formatGems } from "@/lib/format";
import { cn } from "@/lib/utils";

export const GEM_COLORS: GemColor[] = ["white", "black", "green"];

export const GEM_TEXT: Record<GemColor, string> = {
  white: "text-slate-100",
  black: "text-violet-300",
  green: "text-emerald-300",
};

export const GEM_CHIP: Record<GemColor, string> = {
  white: "border-slate-200/25 bg-slate-100/[0.06] text-slate-100",
  black: "border-violet-300/25 bg-[#0b0918] text-violet-200",
  green: "border-emerald-300/25 bg-emerald-400/10 text-emerald-200",
};

export const GEM_CARD: Record<GemColor, string> = {
  white: "border-slate-200/20",
  black: "border-violet-300/20",
  green: "border-emerald-300/25",
};

export const GEM_ICON_BOX: Record<GemColor, string> = {
  white:
    "border-slate-200/25 bg-slate-100/10 text-slate-100 shadow-[0_0_30px_-12px_rgba(226,232,240,0.8)]",
  black:
    "border-violet-300/25 bg-[#0b0918] text-violet-200 shadow-[0_0_30px_-12px_rgba(167,139,250,0.9)]",
  green:
    "border-emerald-300/25 bg-emerald-400/10 text-emerald-300 shadow-[0_0_30px_-12px_rgba(52,211,153,0.9)]",
};

export const GEM_BUTTON: Record<GemColor, string> = {
  white: "bg-slate-100 text-[#0b1220] hover:bg-white",
  black: "bg-violet-300 text-[#140b26] hover:bg-violet-200",
  green: "bg-emerald-400 text-[#03140f] hover:bg-emerald-300",
};

export function gemColorName(color: GemColor): string {
  return GEM_COLOR_BY_ID[color].name.toLowerCase();
}

export function GemAmount({
  color,
  amount,
  className,
  iconClassName,
}: {
  color: GemColor;
  amount: number | string;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 tabular-nums", className)}>
      <GemGlyph className={cn("size-3.5 shrink-0", GEM_TEXT[color], iconClassName)} />
      <span>
        {typeof amount === "number" ? formatGems(amount) : amount}
      </span>
    </span>
  );
}

export function BalanceChip({
  color,
  value,
  compact = false,
}: {
  color: GemColor;
  value: number;
  compact?: boolean;
}) {
  const label = GEM_COLOR_BY_ID[color].name;
  return (
    <span
      aria-label={`${formatGems(value)} ${label.toLowerCase()}`}
      title={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-semibold tabular-nums sm:gap-1.5",
        GEM_CHIP[color],
        compact ? "h-7 px-1.5 text-[10px] sm:h-8 sm:px-2 sm:text-[11px]" : "h-10 px-3 text-sm",
      )}
    >
      <GemGlyph className={cn(compact ? "size-2.5 sm:size-3" : "size-4", "shrink-0")} />
      {formatGems(value)}
    </span>
  );
}

export function BalanceList({
  balances,
  compact = false,
  className,
}: {
  balances: GemBalances;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1 sm:gap-1.5", className)}>
      {GEM_COLORS.map((color) => (
        <BalanceChip key={color} color={color} value={balances[color]} compact={compact} />
      ))}
    </div>
  );
}

export function BalanceCard({
  balances,
  className,
}: {
  balances: GemBalances;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2 sm:grid-cols-3", className)}>
      {GEM_COLORS.map((color) => (
        <div
          key={color}
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5",
            GEM_CHIP[color],
          )}
        >
          <span className="flex items-center gap-2 text-xs font-medium">
            <GemGlyph className="size-4 shrink-0" />
            {GEM_COLOR_BY_ID[color].name}
          </span>
          <span className="font-display text-base font-bold tabular-nums">
            {formatGems(balances[color])}
          </span>
        </div>
      ))}
    </div>
  );
}
