# NEON RIFT — Game & Gem Economy Blueprint

## 1. Product summary

**Neon Rift** is a browser arcade space shooter with a persistent gem economy.

- **Core loop:** fly → shoot → survive waves → collect gems → spend gems on permanent upgrades and ships → push your high score up the global leaderboard.
- **Monetisation:** players can buy gem packs with real money (Razorpay, INR). Gems are the single soft currency; there are no loot boxes or randomised paid rewards.
- **Accounts:** email + password via Better Auth. Gems, upgrades, ships, high scores and purchase history are stored per user in PostgreSQL (Neon) and available on any device.

## 2. Game design

### Controls
- **Desktop:** WASD / arrow keys to move, auto-fire is always on, `P` or `Esc` to pause, `M` to mute.
- **Mobile / tablet:** drag anywhere on the playfield to steer; auto-fire is always on.
- Aim assist is not used. The ship follows the pointer with a small offset so a finger never covers it.

### Run structure
- Endless waves. Each wave has a quota of enemies; clearing the quota advances the wave and increases difficulty.
- Every 5th wave is a **boss wave** with a larger, multi-phase enemy.
- Enemy archetypes: Scout (fast, fragile), Weave (sine movement), Lancer (aimed shots), Bastion (armoured, spread shots), Boss (spread + aimed bursts).
- **Combo:** every kill raises the combo. Score = base × combo multiplier (max 5×). Taking a hit resets the combo.
- **Drops:** enemies drop gems; the magnet upgrade pulls them in. Gems that fall off the bottom are lost.
- **Game over:** score, wave, gems collected, gems earned and high-score status are submitted to the server, which validates and rewards the run.

### Juice
- Canvas renderer at device pixel ratio, parallax starfield, additive particle explosions, screen shake, hit flashes, engine trails, floating score text.
- WebAudio-synthesised shoot / hit / explosion / pickup / hurt sounds, with a mute toggle persisted locally.
- Respects `prefers-reduced-motion` (no shake, reduced particles).

### Revive
- After death the player may revive once per run for a gem cost that scales with the number of revives. The server debits the gems atomically and the run continues with a fresh hull and an invulnerability window.

## 3. Gem economy

### Earning
A run pays **run reward = floor(score / 100) + wave × 10 + gems collected**, multiplied by the `gemBoost` upgrade, capped at 2,000 per run. Rewards are computed and capped server-side; the client only submits raw run stats.

### Spending
| Sink | Detail |
| --- | --- |
| **Upgrades** | Six permanent upgrade tracks, each with multiple levels and an escalating gem cost. |
| **Ships** | Four cosmetic ships with distinct silhouettes, colours and engine trails. |
| **Revive** | In-run second chance, price rises with each revive. |

### Buying gems (real money)
Server-defined packs, Razorpay test/live. The client sends only a product ID; the server owns price and gem amount.

Three gem colours (white, black, green), one shared balance. Every gem is worth ₹1; colour is presentation, not a separate currency.

| Colour | Pack | Price (INR) | Gems |
| --- | --- | --- | --- |
| White | White 500 | ₹500 | 500 |
| White | White 1,500 | ₹1,500 | 1,500 |
| White | White 3,000 | ₹3,000 | 3,000 |
| Black | Black 500 | ₹500 | 500 |
| Black | Black 1,000 | ₹1,000 | 1,000 |
| Black | Black 2,000 | ₹2,000 | 2,000 |
| Green | Green 1,500 | ₹1,500 | 1,500 |
| Green | Green 3,000 | ₹3,000 | 3,000 |

One-time, repeatable purchases. Amounts are stored in **paise** (integer). Access is granted exactly once per order by an idempotent `fulfillPurchase` function used by both confirmation and the webhook. Failed payments are marked `failed` and never touch the balance; a later captured payment still credits exactly once.

## 4. Upgrade tracks

| Upgrade | Effect per level | Max |
| --- | --- | --- |
| Hull Plating | +1 starting hull | 3 |
| Deflector | +1 shield charge that absorbs a hit | 3 |
| Overclock | Faster fire rate | 5 |
| Split Shot | +1 projectile per volley | 3 |
| Tractor Field | Larger gem pickup radius | 3 |
| Gem Resonance | +10% run gem reward | 4 |

Costs start at 120 gems and scale ~1.8× per level, so early upgrades are reachable after a few runs and late levels are a long-term goal.

## 5. Data model (PostgreSQL / Drizzle)

- `user`, `session`, `account`, `verification` — generated Better Auth tables.
- `profiles` — one row per user: `gems`, `total_gems_earned`, `high_score`, `games_played`, `selected_ship`, `upgrades` (JSONB level map), timestamps.
- `purchases` — one row per Razorpay order: product snapshot, `amount` (paise), `gems`, `status`, `provider_ref`, payment ID/method/paid time. `provider_ref` unique.
- `gem_transactions` — append-only ledger: delta, reason, balance after, purchase/run reference.
- `game_runs` — score, wave, gems earned, duration, created time. Powers the global leaderboard and recent runs.

All player tables key on `user_id` (text, FK to `user.id`, cascade where the user owns the row; `set null` on purchases so history survives account deletion).

## 6. Payments & security

- **Create order:** authenticated route validates the product ID server-side, writes a `purchases` row, creates a Razorpay order, stores `provider_ref`.
- **Confirm:** authenticated route checks the purchase belongs to the caller, fetches `GET /payments/{id}` from Razorpay and only grants when order, amount, currency and `captured` status all match.
- **Webhook:** `/api/webhooks/razorpay` verifies HMAC-SHA256 of the raw body with `RAZORPAY_WEBHOOK_SECRET` before doing anything; handles `order.paid` / `payment.captured`; idempotent and forward-only.
- Secrets stay server-side. Only `NEXT_PUBLIC_RAZORPAY_KEY_ID` reaches the browser. All gem mutations are server-authoritative.

## 7. Screens

1. **Landing** — public neon hero, loop explanation, CTA to play.
2. **Hangar / dashboard** — balance, high score, selected ship, quick actions, recent runs, leaderboard teaser.
3. **Play** — full game canvas with HUD, pause, game over, revive and score submission.
4. **Shop** — upgrade tracks and ships, affordability states, live balance updates.
5. **Gem Store** — six packs, Razorpay checkout, purchase result state, purchase history.
6. **Leaderboard** — global top scores, current player highlighted.
7. **Auth** — sign in / sign up split layout with brand art.
8. **Account** — profile, balance, sign out, delete-account guidance.

## 8. Success metrics

- First run completed within 60 seconds of sign-up.
- Average of 2+ runs per session.
- 25% of players buy their first upgrade from earned gems.
- Gem-pack conversion measured from the store, not paywalled gameplay.

## 9. Rollout

1. Ship the full loop with Razorpay **test mode** and seeded leaderboard.
2. Playtest difficulty curve and upgrade pacing.
3. Add daily login bonus / seasonal leaderboards (post-launch).
4. Switch to live Razorpay keys and a live webhook on the production host.
