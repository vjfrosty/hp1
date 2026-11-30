# CODING_PLAN.md: audit fixes and phase 3

_Written 2026-11-30. Status: A–G built on branch `build/phase3`; see "Run results" at the end._

_Original header: written 2026-11-30. Inputs: `docs/audit/api.md`, `docs/audit/data.md`, `docs/audit/parity.md` (audit of `f786e8c`). Rules: `AGENTS.md`. Background: `RECOMMENDATIONS.md`._

## What changes

Phases 0–2 of `RECOMMENDATIONS.md` are in place. Baseline at `f786e8c`: typecheck, lint, 85 unit tests, and the build all pass. The audit found two high-severity privacy holes, a set of medium bugs, and the missing phase 3 safety features (blocks, reports, GDPR, invite landing). This plan fixes the holes first, then builds phase 3, then deletes the legacy Vite app.

## PRs in landing order

| id | title | depends on | may touch |
|---|---|---|---|
| A | `feat(db): schema for reports, push, group invites, rejections` | trunk | `apps/web/lib/db/schema.ts`, `apps/web/drizzle/*`, `apps/web/scripts/migrate.mjs`, `packages/shared/src/*` (types only) |
| B | `fix(access): close friends-only, rejection and RSVP race holes` | A | `apps/web/app/api/groups/**`, `apps/web/app/api/events/**`, `apps/web/app/api/me/age-confirmation`, `apps/web/app/api/webhooks/clerk`, `apps/web/lib/{events,community,social,db/users.ts}`, `apps/web/tests/*`, group UI for invite codes |
| C | `fix(ui): offline writes, Bulgarian errors, Sofia time, chat input` | trunk | `apps/web/app/providers.tsx`, `apps/web/lib/api/*`, `apps/web/components/**`, `apps/web/hooks/**`, `packages/shared/src/*` (error codes) |
| F | `feat(invite): public /i/[code] landing page` | trunk | `apps/web/app/i/**`, `apps/web/app/api/invites/**`, `apps/web/lib/events/*` (read only helpers) |
| D | `feat(safety): blocks, reports and admin moderation queue` | A, B | `apps/web/app/api/{blocks,reports,admin}/**`, `apps/web/app/admin/**`, `apps/web/lib/safety/*`, block/report buttons in `components/**` |
| E | `feat(gdpr): export and delete account, server and Clerk` | A, B | `apps/web/app/api/me/{route.ts,export}`, `apps/web/lib/gdpr/*`, `apps/web/app/api/webhooks/clerk`, profile view buttons |
| G | `chore: delete apps/legacy-vite` | D, E | `apps/legacy-vite/**`, root `package.json`, lockfile, `AGENTS.md` |

Dependency graph: A, C and F branch from trunk and are independent. B waits for A. D and E wait for B and are independent of each other. G waits for D and E.

## Deferred: needs an account, a key or a product call

These are not built in this run. Each needs something only the operator can provide.

| item | blocker |
|---|---|
| Web Push (`push_subscriptions` table lands in A) | VAPID keys in Vercel env; notification copy |
| Resend email fallback | `RESEND_API_KEY`, sending domain |
| R2 uploads (replaces pasted photo URLs) | Cloudflare account and bucket |
| AI features via `lib/ai/openrouter.ts` | `OPENROUTER_API_KEY`, which features to ship |
| Production tile provider | provider choice and key |
| Production Clerk instance | Clerk dashboard |
| Privacy policy and terms (Bulgarian) | legal text |
| Playwright e2e with `@clerk/testing` | Clerk test users |

Until R2 lands, PR C restricts photo and cover URLs to an allow-list of hosts, so a pasted URL cannot act as a tracking pixel.

## Product decisions taken (reversible)

- **Group joins need the group's invite code.** Members share it like an event invite. This closes the friends-only hole with the same mechanism events already use.
- **An organiser's rejection is final.** `event_attendees.rejected_at` is set, and the user can no longer re-request or view a private event without the invite code.
- **Deleting an account cancels the user's upcoming events** with a notice to attendees, anonymises their chat messages, and deletes their chronicles, wisdom, and quotes about them.
- **The Clerk webhook never overwrites an in-app nickname.**

---

## A: schema

- [ ] Depends on: trunk
- [ ] Files: `schema.ts`, one new migration `0002_*` from `drizzle-kit generate`, `scripts/migrate.mjs`
- [ ] Change: add `reports` (per `RECOMMENDATIONS.md` 2.4, targets event/user/message/chronicle), `push_subscriptions`, `groups.invite_code` (unique, backfilled with random codes in the migration), `event_attendees.rejected_at`. Change `wisdom.quoted_user_id` to `on delete cascade`. Run the deploy migrator through the `neon-serverless` Pool so each migration runs in a transaction.
- [ ] Result: `drizzle-kit check` is clean, and the migration applies to a fresh Neon branch.
- [ ] Unit: typecheck, lint, tests pass.
- [ ] Live: apply `0000`–`0002` to a scratch database and read back the new columns.

## B: access fixes

- [ ] Depends on: A
- [ ] Change: group join requires `invite_code` (`POST /api/groups/[id]/membership` with `{ code }`, rate-limited like event invites). `canViewEvent` ignores a `declined`/rejected row for private events. `storeRsvp` reads the current status inside the transaction with `FOR UPDATE`. A rejected user cannot re-request. Cancel and PATCH check `cancelled_at` inside the transaction. Attendee lists and contribution assignees apply the block filter. The wisdom filter drops the `isNull(quoted_user_id)` branch. The webhook keeps the in-app nickname. `POST /api/me/age-confirmation` is rate-limited. A vote on a hidden poll returns 404 before writing.
- [ ] Unit: a test for each rule above in `apps/web/tests`, failing on trunk first.
- [ ] Live: a second user without the code gets 403 on group join; a rejected user gets 404 on the private event.

## C: client fixes

- [ ] Depends on: trunk
- [ ] Change: mutations fail fast offline instead of queueing (`networkMode: "always"` for mutations, plus a write block while `navigator.onLine` is false). The server returns stable error codes, and the client maps them to Bulgarian text. A 401 shows a sign-in prompt (`SessionExpiredError`). The organiser time edit uses `Europe/Sofia`. Chat keeps the draft text until the send succeeds. `AgeGate` shows errors. Invite refetches skip the invite rate limit once the viewer has an RSVP. Photo and cover URLs are limited to an allow-list.
- [ ] Unit: tests for the error-code mapping and the Sofia time conversion.
- [ ] Live: offline, an RSVP shows an error and is not replayed on reconnect.

## F: invite landing

- [ ] Depends on: trunk
- [ ] Change: public `/i/[code]` shows title, city, date and organiser nickname only, with a sign-in button that returns to `/events/[id]?invite=<code>`. Lookups are limited to 60/h per IP.
- [ ] Unit: the landing DTO has no other field (no address, coordinates or attendees).
- [ ] Live: signed out, `/i/<code>` renders. A wrong code returns 404.

## D: blocks, reports, admin queue

- [ ] Depends on: A, B
- [ ] Change: `POST/DELETE /api/blocks`, `GET /api/blocks`; `POST /api/reports` (20/day) and `GET /api/me/reports`; `/admin/reports`, admin-only, to hide an event, message or chronicle (`hidden_at`) or dismiss the report. Wire the five dead "Скоро" buttons.
- [ ] Unit: a non-admin gets 403 on admin routes; a hidden message disappears from chat for everyone else.
- [ ] Live: user A blocks B, and B no longer sees A's events or messages.

## E: GDPR

- [ ] Depends on: A, B
- [ ] Change: `GET /api/me/export` returns every row the user owns or appears in. `DELETE /api/me` runs one transaction (cancel upcoming events with a notice, anonymise messages, delete the rest), then calls `clerkClient.users.deleteUser`. The `user.deleted` webhook runs the same cleanup and is idempotent.
- [ ] Unit: export covers each table; delete twice converges to the same state.
- [ ] Live: export downloads JSON with the existing file name.

## G: delete legacy Vite app

- [ ] Depends on: D, E
- [ ] Change: remove `apps/legacy-vite`, update the lockfile and docs.
- [ ] Verification: `npm ci`, typecheck, lint, tests and build pass.

## Still unproven

No Clerk test users exist, so the live checks that need two signed-in users run as route-level tests against the access rules, not in a browser.

---

## Run results (2026-11-30)

| PR | commit | unit | live |
|---|---|---|---|
| A | `1c7dc14` | pass | migrations 0000–0002 applied to throwaway Postgres 16; Neon `migrate.mjs` NOT VERIFIED |
| B | `db033b6` | pass, 10 new tests | SQL scenarios on throwaway Postgres (4 parallel RSVPs for 1 seat: 1 won); Clerk routes NOT VERIFIED |
| C | `42316d8` | pass, 10 new tests | offline RSVP in a browser NOT VERIFIED |
| F | `4a8f515` | pass | `next start`: bad code → 404; real code NOT VERIFIED (dev DB empty) |
| D | `40b07bc` | pass, 10 new tests | SQL on throwaway Postgres; admin 403 and proxy redirect NOT VERIFIED |
| E | `20e21c4` | pass, plan-coverage test | cleanup run twice on throwaway Postgres, snapshot stable; Clerk `deleteUser` NOT VERIFIED |
| G | see branch | pass | `npm ci` + full checks |

Deviations from the plan:

- B did not remove the `isNull(quoted_user_id)` wisdom branch. Unattributed quotes use it. A's cascade closes the deletion hole instead.
- E anonymises the user row (`deleted_at`, nickname "изтрит участник") instead of deleting it, because `events.organizer_id` cascades and would erase other users' RSVPs and chat on past events.
- D hides a hidden event from everyone, the organiser included. `suspend` is not built: `users` has no suspension column.

Known gaps: system chat lines and others' notifications can keep a deleted user's nickname as text. No seed script (legacy `seedData.ts` is in git history at `f786e8c`). Badges are shown but never awarded.
