# CODING_PLAN.md: phase 4, launch readiness

_Written 2026-12-12, after PR #1 (`e5131d6`) reached production. The previous plan and its results are in `docs/plans/2026-11-30-phase3.md`. Rules: `AGENTS.md`. Background: `RECOMMENDATIONS.md` sections 2.6, 2.7 and 3 (phase 4)._

## What changes

Phase 3 is in production. Migration `0002` ran on the preview and production Neon branches, and the preview smoke test passed (health 200, bad invite 404, signed-out API 401). What remains falls into three groups:

1. **Proof.** Nothing that needs a signed-in user has run end to end: admin 403, Clerk `deleteUser`, the webhook signature, the UI. This group comes first, because every later PR needs it for its live check.
2. **Gaps from phase 3.** There is no suspend action. Deleted users' nicknames remain in system text. Badges are never awarded. There is no seed data.
3. **Launch features.** Each needs an account, a key, or text from the operator: push, email, uploads, map tiles, legal pages, production Clerk, and AI.

## PRs in landing order

| id | title | depends on | needs from operator | may touch |
|---|---|---|---|---|
| H | `chore(dev): seed script and local e2e database` | trunk | none | `apps/web/scripts/seed.ts`, `package.json` scripts |
| I | `test(e2e): Playwright with Clerk test users` | H | OK to create 2 test users in the Clerk **dev** instance | `apps/web/e2e/**`, `playwright.config.ts`, `.github/workflows/ci.yml` |
| J | `feat(safety): suspend users, scrub deleted names` | I | none | `schema.ts`, `drizzle/0003_*`, `lib/auth`, `lib/gdpr`, `app/api/admin/**`, admin page |
| K | `feat(push): Web Push for invites, approvals, cancellations` | I | VAPID keys in Vercel env (I can generate them) | `app/sw.ts`, `app/api/push/**`, `lib/notifications/**`, profile toggle |
| L | `feat(map): production tile provider` | trunk | provider choice + key | `components/radar/**`, `.env.example` |
| M | `feat(upload): R2 photos for chronicles, avatars, covers` | I | Cloudflare R2 bucket + keys | `app/api/upload/**`, `lib/storage/r2.ts`, image allow-list, forms |
| N | `feat(email): Resend fallback for push` | K | `RESEND_API_KEY` + verified domain | `lib/email/**`, `lib/notifications/**` |
| O | `feat(legal): privacy policy and terms pages` | trunk | the legal text, or OK to ship a draft marked for lawyer review | `app/privacy`, `app/terms`, age gate, sign-up links |
| P | `feat(ai): Gemini via OpenRouter, behind lib/ai` | I | `OPENROUTER_API_KEY`; which of the 3 features to ship | `lib/ai/**`, `ai_*` tables already exist, event form, chronicle form, admin queue |
| Q | `chore(launch): production Clerk, Snyk, checklist` | I, O | production Clerk instance + live keys | Vercel env, `.github/workflows/*` |

Dependency graph:
- H, L and O branch from trunk and are independent.
- I waits for H. J, K, M and P wait for I, and are independent of each other except at `schema.ts`: J and K both add tables, so they land one after the other.
- N waits for K. Q waits for I and O.

## Open product calls

These cannot be settled by running anything. I will take the default in brackets unless told otherwise.

1. **Badges.** What earns one? [Default: attendance streaks, organising, and being the designated driver. Never volume. Otherwise remove the display.]
2. **Suspension.** Is it a block from writing only, or a full sign-out? [Default: read-only plus a banner, reversible by an admin.]
3. **AI features.** Which ship first: event description writer, chronicle writer, or moderation scoring? [Default: moderation scoring only, since it helps admins and never publishes text.]
4. **Map provider.** MapTiler, Stadia or Mapbox? [Default: MapTiler, which has a free tier and keeps Leaflet.]

---

## H: seed script and e2e database

- [ ] Depends on: trunk.
- [ ] Revised 2026-12-12: the e2e database is local, not a Neon branch. Reading Vercel's production env to compare hosts was correctly denied, and no Neon API key exists locally. Postgres 16 in Docker behind `ghcr.io/timowilhelm/local-neon-http-proxy` runs the real drivers and needs no cloud credentials. `npm run e2e:db` starts it, migrates, and seeds. The app switches `neonConfig` to the local proxy only when the `DATABASE_URL` host is `localhost`, `127.0.0.1` or `*.localtest.me`.
- [ ] Change: `scripts/seed.ts` rebuilds the legacy `seedData.ts` (git `f786e8c:apps/legacy-vite/src/data/seedData.ts`) as rows for users, events, groups and messages. It refuses to run unless the `DATABASE_URL` host is local.
- [ ] Unit: the seed is idempotent, so a second run adds nothing.
- [ ] Live: seed the `e2e` branch. `/i/<seeded code>` renders title, city, date and nickname only (closes the open F check).

## I: Playwright e2e

- [ ] Depends on: H. Operator OK for the test users.
- [ ] Change: `@clerk/testing` sign-in for two users. Specs: sign-in smoke; two-user event flow (create, join, approve, chat; the non-approved user never receives `exactAddress`, checked in the network response); block hides events both ways; report → admin hide; GDPR export download; delete account on a throwaway third user; offline RSVP fails without replay.
- [ ] CI: runs on PRs against the `e2e` branch with Clerk test keys as GitHub secrets.
- [ ] Live: all specs green locally and in CI. This closes every NOT VERIFIED row in the phase 3 plan except the Clerk webhook signature, which gets a signed-payload unit test.

## J: suspend and scrub

- [ ] Change: `users.suspended_at`. Admin `suspend`/`unsuspend` actions. `requireUser` returns 403 `suspended` on every write. Add `actor_id` to system messages and notifications, so GDPR cleanup can replace a deleted user's nickname in those rows.
- [ ] Unit: a suspended user's write is refused; the cleanup plan-coverage test includes the new columns.
- [ ] Live (e2e): an admin suspends B; B's RSVP returns 403 with the Bulgarian banner.

## K: Web Push

- [ ] Change: `POST/DELETE /api/push/subscriptions`, a send helper using `web-push`, a service worker `push` handler, and a profile opt-in. Notifications cover invites, approvals, venue changes and cancellations. Payloads carry no address.
- [ ] Live: a subscription on the preview receives a cancellation push.

## L–Q

Each follows the same shape: one change, a unit test at the boundary, and a live check on the preview deploy. Their sections are written when their operator input arrives.

## Still unproven after this plan

- Load and cost of 4 s chat polling at real traffic (`RECOMMENDATIONS.md` 2.6). Measure after launch before choosing SSE or WebSockets.

---

## Run results (2026-12-12)

| PR | commit | unit | live |
|---|---|---|---|
| H | `cfa4be0` | pass (local-proxy guard test) | seed twice on local DB, counts identical; 6 seeded `/i/<code>` pages show only title, city, date, nickname; bad codes 404 |
| I | `b51e2b7` | pass (Clerk webhook signature test) | Playwright 10/10 on two runs (fresh and reused DB); closes every phase 3 NOT VERIFIED row |

Bugs the e2e suite found:

- `46d293b`: the service worker never installed in production. The precache glob included `app/globals.css`, which returns 404. Fixed by scoping the globs to `.next/static` and `public`.
- `0b3fcf0`: admin hide/dismiss showed no result toast or error. Fixed with `mutateAsync`.

The e2e CI job skips until the `CLERK_E2E_SECRET_KEY` and `CLERK_E2E_PUBLISHABLE_KEY` GitHub secrets exist.
