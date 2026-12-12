# e2e

## Local e2e database

A throwaway Postgres 16 behind `ghcr.io/timowilhelm/local-neon-http-proxy`, so the app runs its real neon drivers with no cloud credentials. Data lives in tmpfs and disappears with the containers.

```sh
cd apps/web
npm run e2e:db        # start hp1-e2e-postgres + hp1-e2e-neon-proxy, wait, migrate, seed
npm run e2e:db:down   # remove both containers
```

`e2e:db` prints the seeded invite links (`/i/<code>`), one per event: public, private and friends-only, past and upcoming. The seed is idempotent, so `npm run db:seed` on a seeded database adds nothing. It refuses any `DATABASE_URL` whose host is not `localhost`, `127.0.0.1` or `*.localtest.me`.

To run the app against it, set the variables from `.env.e2e.example` in your shell, then `npm run build && npx next start --port 3100`. The app switches the neon drivers to the proxy only for those local hosts. A real Neon URL is unaffected.

Seeded users have `clerk_user_id` values like `seed_user_petar` and cannot sign in. `tests/gdpr-cleanup.db.test.ts` counts rows across whole tables, so run it against a migrated database that has not been seeded.

## Playwright suite

```sh
cd apps/web
npm run e2e                              # e2e:db, then playwright test
E2E_SKIP_BUILD=1 npx playwright test     # rerun on the last build
npm run e2e:db:down                      # stop the database afterwards
```

Playwright builds the app (`next build`) and serves it with `next start` on port 3210 (`E2E_PORT`), pointed at the local database.

**Keys.** Clerk **development** keys only. Put them in `apps/web/.env.e2e` (gitignored) as `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, or export `CLERK_E2E_SECRET_KEY` and `CLERK_E2E_PUBLISHABLE_KEY`. The suite refuses live keys and any non-local `E2E_DATABASE_URL`. It never reads `DATABASE_URL` or `.env.local`.

**Users.** `e2e/global-setup.ts` finds or creates three users in the Clerk dev instance through the Backend API: `e2e-alice+clerk_test@example.com`, `e2e-bob+clerk_test@example.com` and `e2e-admin+clerk_test@example.com`. Later runs reuse them. The admin is an admin only because the server under test gets `ADMIN_USER_IDS=<its id>`; no `publicMetadata` is set. Sign-in uses `@clerk/testing` (a testing token plus a sign-in ticket), so the users have no passwords. The account-deletion spec creates a throwaway user per run and deletes it. Global setup also clears `rate_limits` and blocks between the test users in the local database, so the suite reruns on the same database.

| spec | proves |
|---|---|
| `01-sign-in` | signed out: page redirect and API 401. The age gate shows, and the server returns 403 `age_required` until the user confirms |
| `02-event-flow` | private event by form, invite link, request, approve, chat both ways. Bob's `/api/events/[id]` responses carry no `exactAddress` before approval and carry it after |
| `03-block` | a block hides each side's events from the other, in the feed and as a 404 on the detail |
| `04-report-admin` | a non-admin gets 403 from `/api/admin/*` and is redirected away from `/admin`. Report, admin hides, the event is gone for organiser and reporter |
| `05-gdpr-export` | `rakien-pasport-gdpr-export.json` downloads with the user's own rows |
| `06-delete-account` | delete signs out, the Clerk Backend API answers 404, the same email comes back as a new user |
| `07-offline-rsvp` | with the real service worker: an offline RSVP shows the Bulgarian offline error and is not replayed on reconnect |
| `08-group-join` | a group join without the code, or with a wrong one, is refused. The invite link joins |

The Clerk webhook signature has a unit test instead: `tests/clerk-webhook.test.ts`.

**CI.** The `e2e` job in `.github/workflows/ci.yml` runs only when the repository secrets `CLERK_E2E_SECRET_KEY` and `CLERK_E2E_PUBLISHABLE_KEY` exist. Without them it skips its steps and passes.
