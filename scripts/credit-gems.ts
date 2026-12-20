import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";
import { GEM_PACK_BY_ID, type GemColor } from "../src/lib/game/config";

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

const fileEnv = readEnvFile(resolve(".env"));
if (!process.env.DATABASE_URL && fileEnv.DATABASE_URL) {
  process.env.DATABASE_URL = fileEnv.DATABASE_URL;
}

function arg(name: string, fallback = ""): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

const email = arg("email").trim().toLowerCase();
const packId = arg("pack").trim();
const paymentId = arg("payment").trim();
const method = arg("method", "payment_link").trim();
const dryRun = process.argv.includes("--dry-run");

if (!email || !packId || !paymentId) {
  console.error(
    "Usage: bun run gems:credit --email buyer@example.com --pack white_500 --payment pay_XXXXXXXXXXXX [--method payment_link] [--dry-run]",
  );
  process.exit(1);
}

const pack = GEM_PACK_BY_ID[packId];
if (!pack) {
  console.error(`Unknown pack "${packId}". Available: ${Object.keys(GEM_PACK_BY_ID).join(", ")}`);
  process.exit(1);
}

const balanceColumn = {
  white: "white_gems",
  black: "black_gems",
  green: "green_gems",
} as const satisfies Record<GemColor, keyof BalanceRow>;

interface BalanceRow {
  white_gems: number;
  black_gems: number;
  green_gems: number;
  total_gems_earned: number;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is missing. Set it in .env or the environment.");
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query<{ id: string; status: string }>(
      "SELECT id, status FROM purchases WHERE provider_payment_id = $1 LIMIT 1",
      [paymentId],
    );
    if (existing.rowCount) {
      console.error(
        `Payment ${paymentId} is already recorded (purchase ${existing.rows[0].id}, status ${existing.rows[0].status}).`,
      );
      await client.query("ROLLBACK");
      process.exitCode = 1;
      return;
    }

    const found = await client.query<{ id: string; email: string }>(
      'SELECT id, email FROM "user" WHERE lower(email) = lower($1) LIMIT 1',
      [email],
    );
    if (!found.rowCount) {
      console.error(`No account found for ${email}.`);
      await client.query("ROLLBACK");
      process.exitCode = 1;
      return;
    }
    const user = found.rows[0];

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO purchases
         (user_id, buyer_email, type, product_id, product_name, amount, currency, gems, gem_color,
          status, provider, provider_ref, provider_payment_id, method, paid_at)
       VALUES ($1, $2, 'one_time', $3, $4, $5, 'INR', $6, $7, 'paid', 'razorpay', $8, $9, $10, now())
       RETURNING id`,
      [
        user.id,
        user.email,
        pack.id,
        pack.name,
        pack.amountPaise,
        pack.gems,
        pack.color,
        `manual_${paymentId}`,
        paymentId,
        method,
      ],
    );
    const purchaseId = inserted.rows[0].id;

    await client.query(
      "INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
      [user.id],
    );
    const current = await client.query<BalanceRow>(
      "SELECT white_gems, black_gems, green_gems, total_gems_earned FROM profiles WHERE user_id = $1 FOR UPDATE",
      [user.id],
    );
    const column = balanceColumn[pack.color];
    const balance = current.rows[0][column] + pack.gems;

    await client.query(
      `UPDATE profiles
          SET ${column} = ${column} + $2,
              total_gems_earned = total_gems_earned + $2,
              updated_at = now()
        WHERE user_id = $1`,
      [user.id, pack.gems],
    );

    await client.query(
      `INSERT INTO gem_transactions (user_id, color, delta, reason, balance_after, reference)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        user.id,
        pack.color,
        pack.gems,
        `Gem pack — ${pack.name} (Razorpay page)`,
        balance,
        purchaseId,
      ],
    );

    if (dryRun) {
      await client.query("ROLLBACK");
      console.log(
        `[dry run] Would credit ${pack.gems} ${pack.color} gems to ${user.email} for ${pack.name}. New balance: ${balance}.`,
      );
    } else {
      await client.query("COMMIT");
      console.log(
        `Credited ${pack.gems} ${pack.color} gems to ${user.email} for ${pack.name}. Purchase ${purchaseId}. New balance: ${balance}.`,
      );
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

await main();
