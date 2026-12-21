import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const profiles = pgTable("profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  whiteGems: integer("white_gems").notNull().default(0),
  blackGems: integer("black_gems").notNull().default(0),
  greenGems: integer("green_gems").notNull().default(0),
  totalGemsEarned: integer("total_gems_earned").notNull().default(0),
  highScore: integer("high_score").notNull().default(0),
  gamesPlayed: integer("games_played").notNull().default(0),
  selectedShip: text("selected_ship").notNull().default("interceptor"),
  ownedShips: jsonb("owned_ships")
    .$type<string[]>()
    .notNull()
    .default(["interceptor"]),
  upgrades: jsonb("upgrades")
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gameRuns = pgTable(
  "game_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    score: integer("score").notNull().default(0),
    wave: integer("wave").notNull().default(1),
    gemsEarned: integer("gems_earned").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("game_runs_score_idx").on(table.score),
    index("game_runs_user_idx").on(table.userId),
  ],
);

export const gemTransactions = pgTable(
  "gem_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    color: text("color").notNull().default("white"),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    reference: text("reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("gem_transactions_user_idx").on(table.userId)],
);

export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    buyerEmail: text("buyer_email"),
    buyerPhone: text("buyer_phone"),
    type: text("type").notNull().default("one_time"),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("INR"),
    gems: integer("gems").notNull().default(0),
    gemColor: text("gem_color").notNull().default("white"),
    status: text("status").notNull().default("created"),
    provider: text("provider").notNull().default("razorpay"),
    providerRef: text("provider_ref").unique(),
    providerPaymentId: text("provider_payment_id"),
    method: text("method"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("purchases_user_idx").on(table.userId),
    index("purchases_ref_idx").on(table.providerRef),
  ],
);

export type Profile = typeof profiles.$inferSelect;
export type Purchase = typeof purchases.$inferSelect;
export type GameRun = typeof gameRuns.$inferSelect;

export const securityAlerts = pgTable(
  "security_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    severity: text("severity").notNull().default("info"),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    actorEmail: text("actor_email"),
    ip: text("ip"),
    path: text("path"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    emailStatus: text("email_status").notNull().default("skipped"),
    emailError: text("email_error"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("security_alerts_created_idx").on(table.createdAt),
    index("security_alerts_kind_idx").on(table.kind),
  ],
);

export type SecurityAlert = typeof securityAlerts.$inferSelect;
