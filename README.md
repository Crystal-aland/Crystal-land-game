# Crystal Land

[![Download Android APK](https://img.shields.io/badge/Download-Android%20APK-ff46d2?style=for-the-badge&logo=android&logoColor=white)](https://github.com/Crystal-aland/Crystal-land-game/releases/latest/download/crystal-land-android.apk)

**Play now:** https://crystal-land-eight.vercel.app · [GitHub Releases](https://github.com/Crystal-aland/Crystal-land-game/releases/latest) · [All releases](https://github.com/Crystal-aland/Crystal-land-game/releases)

A free, browser-based arcade space shooter with a real three-gem economy. Fly your ship, survive the waves, collect gems mid-run, and bank them to buy permanent upgrades and new ships. Now with a fully psychedelic neon theme.

## Play in your browser

1. Open **https://crystal-land-eight.vercel.app** (or `http://localhost:4000` for local dev).
2. Click **Play free** and create a pilot account (email + password) — or sign in if you already have one.
3. Signed-in players land straight on the **Play** tab. Switch between **Play**, **Shop**, **Ranks** and **Gems** with the bottom tabs.
4. On the play screen, press **Launch run**.
5. Fly through gems, clear waves, and press **End run & bank gems** (or die) to bank what you collected.
6. Spend gems in the **Ship shop** (`/shop`), check the [leaderboard](/leaderboard), or buy gem packs in the **Gem store** (`/gems`).

### Controls

| Action | Desktop | Touch / Mobile |
| --- | --- | --- |
| Fly | `WASD` or arrow keys | Drag anywhere on the play field |
| Auto-fire | Always on | Always on |
| Pause / resume | `P` or `Esc` | Pause button in the HUD |
| Mute / unmute | `M` | Speaker button in the HUD |

### How to play

- **Hull** (hearts) is your life count. Getting hit costs a hull; when it reaches zero the run ends. **Shield** charges absorb one hit each before hull is touched.
- **Enemies** drop green gems when destroyed. Fly over gems to collect them — they are automatically pulled in when close, and the **Tractor Field** upgrade extends that radius.
- Every **5th wave** a **Dreadnought** boss appears with a health bar at the top of the screen.
- **Combos** build as you destroy enemies without taking damage; every 8 kills raises your score multiplier (up to ×5).
- When the run ends, your score and collected gems are served from the server and added to your wallets: **white**, **black**, and **green** gems. Your best score is saved to the leaderboard.
- You can **revive** up to two times per run by spending white gems (100, then 200).
- Upgrades are permanent:
  - **Hull Plating** (white) — extra starting hull
  - **Deflector** (black) — starting shield charges
  - **Overclock** (white) — faster fire rate
  - **Split Shot** (black) — extra projectile per volley
  - **Tractor Field** (white) — bigger gem magnet radius
  - **Gem Resonance** (green) — +10% gems from every run
- Ships: **Interceptor** (free), **Ember** (white), **Specter** (black), **Solstice** (green).
- Gem packs are optional one-time purchases via Razorpay; gems are credited server-side after payment is verified by webhook. If checkout will not load, the gem store links to a Razorpay payment page as a fallback.

## Play on Android

Release builds are distributed as a signed APK via GitHub Releases (see `.github/workflows/android-release.yml`):

1. Download `crystal-land-android.apk` from the latest release.
2. Allow installation from unknown sources and install it.
3. Open **Crystal Land** — it loads the live game and uses your same account.

The APK is a Capacitor shell pointed at `https://crystal-land-eight.vercel.app` (via `CAPACITOR_SERVER_URL`, or the repo variable `APP_URL` in CI). Accounts, gems, and payments always live server-side.

**If a phone says "App not installed":** uninstall any older Crystal Land build first (a build signed with a different key cannot be upgraded in place), then install again. The APK requires Android 7.0+ and is signed with JAR (v1), APK v2 and v3 schemes, so it installs on devices that only check JAR signatures.

## Run locally

Requirements: Node 22+, bun, PostgreSQL (Neon) with `DATABASE_URL` in `.env`, and (optional) Razorpay keys for payments.

```bash
bun install
bun run db:migrate
bun run dev --port 4000
```

Useful scripts:

```bash
bun run typecheck        # TypeScript check
bun run android:sync     # sync Capacitor shell with android/
bun run android:build    # build signed APK -> dist/crystal-land-android.apk
bun run android:release v1.0.9   # upload APK to GitHub Releases (needs GH_TOKEN + GH_REPO)
bun run gems:credit --email buyer@example.com --pack white_500 --payment pay_XXXXXXXXXXXX
```

Key env vars (see `.env`): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_PAYMENT_LINK`, `NEXT_PUBLIC_TELEGRAM_USERNAME` / `NEXT_PUBLIC_TELEGRAM_URL`, `CAPACITOR_SERVER_URL`.

### Manual Razorpay payments

Checkout uses Razorpay Orders and credits gems server-side after the payment is verified. The gem store also shows a **Pay on Razorpay** fallback that opens the payment page in `NEXT_PUBLIC_RAZORPAY_PAYMENT_LINK` (default `https://razorpay.me/@ashupt`) for buyers whose checkout will not load.

To credit one of those payments after checking it in the Razorpay dashboard:

```bash
bun run gems:credit --email buyer@example.com --pack white_500 --payment pay_XXXXXXXXXXXX
```

The script records the purchase, adds the pack's gems and writes a gem transaction. It refuses to credit the same payment ID twice; add `--dry-run` to preview the change.

## Tech

Next.js 16 (App Router) · React 19 · Tailwind CSS v4 · shadcn/ui · Better Auth · Drizzle ORM + PostgreSQL · Razorpay · Canvas game engine · Capacitor 8 for Android · PWA.
