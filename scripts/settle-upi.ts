import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";
import type { GemColor } from "../src/lib/game/config";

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

const utr = arg("utr").replace(/\s+/g, "");
const dryRun = process.argv.includes("--dry-run");

if (!/^[0-9]{12}$/.test(utr)) {
  console.error("Usage: bun run gems:settle --utr 412345678901 [--dry-run]");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

interface ClaimRow {
  id: string;
  user_id: string;
  product_name: string;
  gems: number;
  gem_color: GemColor;
  amount: number;
  status: string;
  email: string;
  white_gems: number;
  black_gems: number;
  green_gems: number;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is missing.");
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const found = await client.query<ClaimRow>(
      `SELECT p.id, p.user_id, p.product_name, p.gems, p.gem_color, p.amount, p.status,
              u.email, pr.white_gems, pr.black_gems, pr.green_gems
         FROM purchases p
         JOIN "user" u ON u.id = p.user_id
         LEFT JOIN profiles pr ON pr.user_id = p.user_id
        WHERE p.provider_ref = $1
        FOR UPDATE OF p`,
      [`upi_${utr}`],
    );

    if (!found.rowCount) {
      console.error(`No UPI claim found for UTR ${utr}. Ask the customer to submit it on the gem store.`);
      await client.query("ROLLBACK");
      process.exitCode = 1;
      return;
    }

    const claim = found.rows[0];
    if (claim.status === "paid") {
      console.error(`UTR ${utr} is already settled (purchase ${claim.id}).`);
      await client.query("ROLLBACK");
      process.exitCode = 1;
      return;
    }

    const column =
      claim.gem_color === "black"
        ? "black_gems"
        : claim.gem_color === "green"
          ? "green_gems"
          : "white_gems";

    await client.query(
      `INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [claim.user_id],
    );
    const current = await client.query<Record<string, number>>(
      `SELECT white_gems, black_gems, green_gems FROM profiles WHERE user_id = $1 FOR UPDATE`,
      [claim.user_id],
    );
    const balance = current.rows[0][column] + claim.gems;

    await client.query(
      `UPDATE profiles
          SET ${column} = ${column} + $2,
              total_gems_earned = total_gems_earned + $2,
              updated_at = now()
        WHERE user_id = $1`,
      [claim.user_id, claim.gems],
    );
    await client.query(
      `UPDATE purchases SET status = 'paid', paid_at = now(), updated_at = now() WHERE id = $1`,
      [claim.id],
    );
    await client.query(
      `INSERT INTO gem_transactions (user_id, color, delta, reason, balance_after, reference)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        claim.user_id,
        claim.gem_color,
        claim.gems,
        `Gem pack — ${claim.product_name} (UPI ${utr})`,
        balance,
        claim.id,
      ],
    );

    if (dryRun) {
      await client.query("ROLLBACK");
      console.log(
        `[dry run] Would credit ${claim.gems} ${claim.gem_color} gems to ${claim.email} for ₹${claim.amount / 100} (UTR ${utr}).`,
      );
    } else {
      await client.query("COMMIT");
      console.log(
        `Settled UTR ${utr}: credited ${claim.gems} ${claim.gem_color} gems to ${claim.email}. New balance: ${balance}.`,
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