export type UpgradeId =
  | "hull"
  | "shield"
  | "fireRate"
  | "splitShot"
  | "magnet"
  | "gemBoost";

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  blurb: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: "hull",
    name: "Hull Plating",
    icon: "heart-pulse",
    blurb: "Start every run with an extra hull.",
    maxLevel: 3,
    baseCost: 150,
    costMultiplier: 1.9,
  },
  {
    id: "shield",
    name: "Deflector",
    icon: "shield",
    blurb: "Absorb incoming hits with a shield charge.",
    maxLevel: 3,
    baseCost: 180,
    costMultiplier: 1.9,
  },
  {
    id: "fireRate",
    name: "Overclock",
    icon: "zap",
    blurb: "Fire your plasma cannon faster.",
    maxLevel: 5,
    baseCost: 120,
    costMultiplier: 1.75,
  },
  {
    id: "splitShot",
    name: "Split Shot",
    icon: "git-fork",
    blurb: "Add a projectile to every volley.",
    maxLevel: 3,
    baseCost: 260,
    costMultiplier: 2,
  },
  {
    id: "magnet",
    name: "Tractor Field",
    icon: "magnet",
    blurb: "Pull nearby gems toward your ship.",
    maxLevel: 3,
    baseCost: 200,
    costMultiplier: 1.9,
  },
  {
    id: "gemBoost",
    name: "Gem Resonance",
    icon: "gem",
    blurb: "Earn +10% gems from every run.",
    maxLevel: 4,
    baseCost: 300,
    costMultiplier: 2,
  },
];

export const UPGRADE_BY_ID = Object.fromEntries(
  UPGRADES.map((upgrade) => [upgrade.id, upgrade]),
) as Record<UpgradeId, UpgradeDef>;

export function upgradeCost(def: UpgradeDef, currentLevel: number): number {
  return Math.round((def.baseCost * Math.pow(def.costMultiplier, currentLevel)) / 10) * 10;
}

export function upgradeEffect(id: UpgradeId, level: number): string {
  const fireRateMax = UPGRADE_BY_ID.fireRate.maxLevel;
  switch (id) {
    case "hull":
      return level > 0 ? `+${level} starting hull` : "Standard hull";
    case "shield":
      return level > 0 ? `${level} shield charge${level > 1 ? "s" : ""}` : "No shield";
    case "fireRate":
      return level > 0
        ? `${Math.round((level / fireRateMax) * 100)}% faster fire`
        : "Standard fire rate";
    case "splitShot":
      return level > 0 ? `${1 + level} projectiles per volley` : "1 projectile per volley";
    case "magnet":
      return level > 0 ? `${level * 45}px tractor radius` : "No tractor field";
    case "gemBoost":
      return level > 0 ? `+${level * 10}% run gems` : "Standard gem reward";
  }
}

export type ShipId = "interceptor" | "ember" | "specter" | "solstice";

export interface ShipDef {
  id: ShipId;
  name: string;
  cost: number;
  body: string;
  accent: string;
  trail: string;
  blurb: string;
}

export const SHIPS: ShipDef[] = [
  {
    id: "interceptor",
    name: "Interceptor",
    cost: 0,
    body: "#22d3ee",
    accent: "#a5f3fc",
    trail: "#0ea5e9",
    blurb: "Standard issue. Balanced and quick.",
  },
  {
    id: "ember",
    name: "Ember",
    cost: 800,
    body: "#fb7185",
    accent: "#fecdd3",
    trail: "#f97316",
    blurb: "Burns a long orange trail through the void.",
  },
  {
    id: "specter",
    name: "Specter",
    cost: 1600,
    body: "#a78bfa",
    accent: "#ddd6fe",
    trail: "#8b5cf6",
    blurb: "A violet phantom with a razor silhouette.",
  },
  {
    id: "solstice",
    name: "Solstice",
    cost: 3200,
    body: "#fbbf24",
    accent: "#fef3c7",
    trail: "#f59e0b",
    blurb: "A golden blade for veteran pilots.",
  },
];

export const SHIP_BY_ID = Object.fromEntries(SHIPS.map((ship) => [ship.id, ship])) as Record<
  ShipId,
  ShipDef
>;

export interface GemPack {
  id: string;
  name: string;
  gems: number;
  amountPaise: number;
  tagline: string;
  badge?: string;
}

export const GEM_PACKS: GemPack[] = [
  { id: "scrap_pouch", name: "Scrap Pouch", gems: 120, amountPaise: 4900, tagline: "A quick top-up" },
  { id: "circuit_bag", name: "Circuit Bag", gems: 280, amountPaise: 9900, tagline: "Best first buy" },
  { id: "nova_crate", name: "Nova Crate", gems: 650, amountPaise: 19900, tagline: "For a real upgrade", badge: "Popular" },
  { id: "quantum_vault", name: "Quantum Vault", gems: 1900, amountPaise: 49900, tagline: "Big spend, big gains" },
  { id: "rift_cache", name: "Rift Cache", gems: 4500, amountPaise: 99900, tagline: "Serious firepower", badge: "Best value" },
  { id: "singularity", name: "Singularity", gems: 10000, amountPaise: 199900, tagline: "Endgame arsenal" },
];

export const GEM_PACK_BY_ID = Object.fromEntries(GEM_PACKS.map((pack) => [pack.id, pack])) as Record<
  string,
  GemPack
>;

export const RUN_GEM_CAP = 2000;

export interface RunRewardInput {
  score: number;
  wave: number;
  gemsCollected: number;
  gemBoostLevel: number;
}

export function runGemReward({
  score,
  wave,
  gemsCollected,
  gemBoostLevel,
}: RunRewardInput): number {
  const base = Math.floor(score / 100) + wave * 10 + gemsCollected;
  const boosted = Math.floor(base * (1 + gemBoostLevel * 0.1));
  return Math.max(0, Math.min(boosted, RUN_GEM_CAP));
}

export function reviveCost(revives: number): number {
  return 100 * Math.pow(2, Math.max(0, Math.min(revives, 5)));
}

export function packBonus(pack: GemPack): number {
  const baseline = 120 / 49;
  return Math.round(((pack.gems / (pack.amountPaise / 100)) / baseline - 1) * 100);
}
