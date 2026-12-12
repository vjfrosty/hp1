/**
 * The seed script. The refusal test always runs. The idempotency test needs
 * the local e2e database (`npm run e2e:db`, see e2e/README.md):
 *
 *   SEED_TEST_DATABASE_URL=postgres://postgres:postgres@db.localtest.me:5432/main \
 *   npx tsx --test tests/seed.db.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { inviteCodeSchema } from "@hp1/shared";

import { isLocalDatabaseUrl } from "../lib/db/local-proxy.mjs";
import { connectLocal, seed, seededInvites } from "../scripts/seed.ts";

test("seed: refuses a database that is not on this machine", () => {
  assert.throws(() => connectLocal("postgresql://app:pw@ep-x-pooler.eu-central-1.aws.neon.tech/neondb"), /refusing to run/);
  assert.throws(() => connectLocal(undefined), /refusing to run/);
});

const url = process.env.SEED_TEST_DATABASE_URL;

test("seed: a second run adds nothing and keeps the invite codes", { skip: !(url && isLocalDatabaseUrl(url)) && "set SEED_TEST_DATABASE_URL to the local e2e database" }, async () => {
  const db = connectLocal(url);
  await seed(db);
  const before = await seededInvites(db);
  const second = await seed(db);
  assert.deepEqual(Object.values(second).filter((n) => n > 0), []);
  assert.deepEqual(await seededInvites(db), before);
  assert.equal(before.length, 6);
  for (const e of before) assert.ok(inviteCodeSchema.safeParse(e.inviteCode).success, e.inviteCode);
  assert.deepEqual(new Set(before.map((e) => (e.friendsOnly ? "friends-only" : e.isPrivate ? "private" : "public"))), new Set(["public", "private", "friends-only"]));
  assert.ok(before.some((e) => e.startsAt < new Date()) && before.some((e) => e.startsAt > new Date()));
});
