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
