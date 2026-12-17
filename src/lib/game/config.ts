export type UpgradeId =
  | "hull"
  | "shield"
  | "fireRate"
  | "splitShot"
  | "magnet"
  | "gemBoost";

export type Rarity = "starter" | "rare" | "epic" | "legendary";

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  blurb: string;
  currency: GemColor;
  rarity: Rarity;
  edition: string;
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
    currency: "white",
    rarity: "rare",
    edition: "Hull Series I",
    maxLevel: 3,
    baseCost: 150,
    costMultiplier: 1.9,
  },
  {
    id: "shield",
    name: "Deflector",
    icon: "shield",
    blurb: "Absorb incoming hits with a shield charge.",
    currency: "black",
    rarity: "rare",
    edition: "Aegis Series",
    maxLevel: 3,
    baseCost: 100,
    costMultiplier: 1.9,
  },
  {
    id: "fireRate",
    name: "Overclock",
    icon: "zap",
    blurb: "Fire your plasma cannon faster.",
    currency: "white",
    rarity: "epic",
    edition: "Overdrive Series",
    maxLevel: 5,
    baseCost: 120,
    costMultiplier: 1.75,
  },
  {
    id: "splitShot",
    name: "Split Shot",
    icon: "git-fork",
    blurb: "Add a projectile to every volley.",
    currency: "black",
    rarity: "epic",
    edition: "Twin-Core Series",
    maxLevel: 3,
    baseCost: 160,
    costMultiplier: 2,
  },
  {
    id: "magnet",
    name: "Tractor Field",
    icon: "magnet",
    blurb: "Pull nearby gems toward your ship.",
    currency: "white",
    rarity: "rare",
    edition: "Tractor Series",
    maxLevel: 3,
    baseCost: 200,
    costMultiplier: 1.9,
  },
  {
    id: "gemBoost",
    name: "Gem Resonance",
    icon: "gem",
    blurb: "Earn +10% gems from every run.",
    currency: "green",
    rarity: "legendary",
    edition: "Resonance Series",
    maxLevel: 4,
    baseCost: 100,
    costMultiplier: 1.8,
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
  currency: GemColor;
  rarity: Rarity;
  edition: string;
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
    currency: "white",
    rarity: "starter",
    edition: "MK I",
    body: "#ff46d2",
    accent: "#ffd6f5",
    trail: "#ffd23d",
    blurb: "Standard issue. Balanced and quick.",
  },
  {
    id: "ember",
    name: "Ember",
    cost: 800,
    currency: "white",
    rarity: "rare",
    edition: "Rare hull",
    body: "#ff7a1a",
    accent: "#ffe4b0",
    trail: "#ff2d95",
    blurb: "Burns a long orange trail through the void.",
  },
  {
    id: "specter",
    name: "Specter",
    cost: 500,
    currency: "black",
    rarity: "epic",
    edition: "Epic hull",
    body: "#9d4dff",
    accent: "#e8d6ff",
    trail: "#3dffe0",
    blurb: "A violet phantom with a razor silhouette.",
  },
  {
    id: "solstice",
    name: "Solstice",
    cost: 600,
    currency: "green",
    rarity: "legendary",
    edition: "Legendary hull",
    body: "#e8d81a",
    accent: "#fffbd1",
    trail: "#ff46d2",
    blurb: "A golden blade for veteran pilots.",
  },
];

export const SHIP_BY_ID = Object.fromEntries(SHIPS.map((ship) => [ship.id, ship])) as Record<
  ShipId,
  ShipDef
>;

export type GemColor = "white" | "black" | "green";

export interface GemColorDef {
  id: GemColor;
  name: string;
  singular: string;
  blurb: string;
}

export const GEM_COLORS: GemColorDef[] = [
  {
    id: "white",
    name: "White gems",
    singular: "white gem",
    blurb: "Run income and core upgrades: hull, fire rate, tractor field, revives.",
  },
  {
    id: "black",
    name: "Black gems",
    singular: "black gem",
    blurb: "Mid-tier tech: deflector shields, split shot and the Specter ship.",
  },
  {
    id: "green",
    name: "Green gems",
    singular: "green gem",
    blurb: "Prestige tier: gem resonance and the Solstice ship.",
  },
];

export const GEM_COLOR_BY_ID = Object.fromEntries(
  GEM_COLORS.map((color) => [color.id, color]),
) as Record<GemColor, GemColorDef>;

export type GemBalances = Record<GemColor, number>;

export function emptyBalances(): GemBalances {
  return { white: 0, black: 0, green: 0 };
}

export interface GemPack {
  id: string;
  color: GemColor;
  name: string;
  gems: number;
  amountPaise: number;
  tagline: string;
  badge?: string;
}

export const GEM_PACKS: GemPack[] = [
  {
    id: "white_500",
    color: "white",
    name: "500 White Gems",
    gems: 500,
    amountPaise: 50000,
    tagline: "A bright starter cache",
  },
  {
    id: "white_1000",
    color: "white",
    name: "1,000 White Gems",
    gems: 1000,
    amountPaise: 100000,
    tagline: "A steady supply of shards",
  },
  {
    id: "white_2000",
    color: "white",
    name: "2,000 White Gems",
    gems: 2000,
    amountPaise: 200000,
    tagline: "Stock the whole hangar",
  },
  {
    id: "white_4000",
    color: "white",
    name: "4,000 White Gems",
    gems: 4000,
    amountPaise: 400000,
    tagline: "The full white vault",
  },
  {
    id: "black_500",
    color: "black",
    name: "500 Black Gems",
    gems: 500,
    amountPaise: 50000,
    tagline: "A pocket of obsidian",
  },
  {
    id: "black_1000",
    color: "black",
    name: "1,000 Black Gems",
    gems: 1000,
    amountPaise: 100000,
    tagline: "Dense, dark and valuable",
  },
  {
    id: "black_2000",
    color: "black",
    name: "2,000 Black Gems",
    gems: 2000,
    amountPaise: 200000,
    tagline: "A void-grade reserve",
  },
  {
    id: "green_1500",
    color: "green",
    name: "1,500 Green Gems",
    gems: 1500,
    amountPaise: 150000,
    tagline: "Emerald energy for a big build",
  },
  {
    id: "green_3000",
    color: "green",
    name: "3,000 Green Gems",
    gems: 3000,
    amountPaise: 300000,
    tagline: "The full emerald vault",
  },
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

export const RUN_GEM_SPLIT: GemBalances = { white: 0.6, black: 0.26, green: 0.14 };

export function splitRunGems(total: number): GemBalances {
  const safe = Math.max(0, Math.floor(total));
  const black = Math.floor(safe * RUN_GEM_SPLIT.black);
  const green = Math.floor(safe * RUN_GEM_SPLIT.green);
  return { white: safe - black - green, black, green };
}

export function runGemRewards(input: RunRewardInput): { total: number; earned: GemBalances } {
  const total = runGemReward(input);
  return { total, earned: splitRunGems(total) };
}

export const REVIVE_CURRENCY: GemColor = "white";

export function reviveCost(revives: number): number {
  return 100 * Math.pow(2, Math.max(0, Math.min(revives, 5)));
}
