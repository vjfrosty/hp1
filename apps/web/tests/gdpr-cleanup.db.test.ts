/**
 * Account deletion and export against a real Postgres, through the same
 * neon-serverless Pool and neon-http drivers production uses. Skipped unless
 * GDPR_TEST_DATABASE_URL points at a throwaway local database with migrations
 * 0000+ applied behind a local Neon proxy (ghcr.io/timowilhelm/local-neon-http-proxy):
 *
 *   GDPR_TEST_DATABASE_URL=postgres://postgres:postgres@db.localtest.me:5432/main \
 *   GDPR_TEST_PROXY_PORT=4444 \
 *   node --conditions=react-server --import tsx --test tests/gdpr-cleanup.db.test.ts
 *
 * `react-server` lets the `server-only` modules load outside Next.js.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

const url = process.env.GDPR_TEST_DATABASE_URL;
const isLocal = url ? /@(localhost|127\.0\.0\.1|[\w.-]*localtest\.me)[:/]/.test(url) : false;

test("gdpr: delete twice converges, other users' data survives, export is scoped", { skip: !isLocal && "set GDPR_TEST_DATABASE_URL to a local throwaway database" }, async () => {
  const { neonConfig, Pool } = await import("@neondatabase/serverless");
  const port = process.env.GDPR_TEST_PROXY_PORT ?? "4444";
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineTLS = false;
  neonConfig.pipelineConnect = false;
  neonConfig.wsProxy = (host) => `${host}:${port}/v1`;
  neonConfig.fetchEndpoint = (host) => `http://${host}:${port}/sql`;
  process.env.DATABASE_URL = url;

  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const s = await import("../lib/db/schema.ts");
  const { deleteAccount, deleteAccountByClerkId } = await import("../lib/gdpr/cleanup.ts");
  const { buildExport } = await import("../lib/gdpr/export.ts");
  const ws = (await import("ws")).default;
  neonConfig.webSocketConstructor = ws;

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema: s });
  const hour = 3600_000;
  const at = (h: number) => new Date(Date.now() + h * hour);
  const tag = Math.random().toString(36).slice(2, 10);

  try {
    const [a, b, c] = await db
      .insert(s.users)
      .values(["a", "b", "c"].map((n) => ({ clerkUserId: `user_${n}_${tag}`, nickname: `Nick ${n}`, city: "София" })))
      .returning();
    const event = (organizerId: string, startsAt: Date, title: string) => ({
      organizerId,
      title,
      startsAt,
      city: "София",
      neighborhood: "Лозенец",
      venueName: "Вкъщи",
      exactAddress: `ул. ${title} 1`,
      venueType: "home",
      approxLat: 42.67,
      approxLng: 23.32,
      maxAttendees: 8,
      inviteCode: `${title}${tag}xxxxxxxx`,
    });
    const [upcomingA, pastA, upcomingB] = await db
      .insert(s.events)
      .values([event(a.id, at(48), "upcomingA"), event(a.id, at(-48), "pastA"), event(b.id, at(24), "upcomingB")])
      .returning();
    await db.insert(s.eventAttendees).values([
      { eventId: upcomingA.id, userId: a.id, status: "confirmed", isOrganizer: true },
      { eventId: upcomingA.id, userId: b.id, status: "confirmed" },
      { eventId: upcomingA.id, userId: c.id, status: "pending_approval" },
      { eventId: pastA.id, userId: b.id, status: "confirmed" },
      { eventId: upcomingB.id, userId: b.id, status: "confirmed", isOrganizer: true },
      { eventId: upcomingB.id, userId: a.id, status: "confirmed" },
    ]);
    const [msgA, msgB] = await db
      .insert(s.eventMessages)
      .values([
        { eventId: pastA.id, senderId: a.id, text: "наздраве от A" },
        { eventId: upcomingB.id, senderId: b.id, text: "от B" },
      ])
      .returning();
    await db.insert(s.messageReactions).values([
      { messageId: msgB.id, userId: a.id, emoji: "🍻" },
      { messageId: msgA.id, userId: b.id, emoji: "🍻" },
    ]);
    const [pollByA, pollByB] = await db
      .insert(s.polls)
      .values([
        { eventId: upcomingB.id, question: "Шопска?", createdBy: a.id },
        { eventId: upcomingB.id, question: "Кога?", createdBy: b.id },
      ])
      .returning();
    const [optA, optB] = await db
      .insert(s.pollOptions)
      .values([
        { pollId: pollByA.id, label: "да" },
        { pollId: pollByB.id, label: "в 8" },
      ])
      .returning();
    await db.insert(s.pollVotes).values([
      { pollId: pollByA.id, optionId: optA.id, userId: b.id },
      { pollId: pollByB.id, optionId: optB.id, userId: a.id },
    ]);
    const [claimed, done] = await db
      .insert(s.contributions)
      .values([
        { eventId: upcomingB.id, item: "салата", category: "салата", status: "claimed", assignedToUserId: a.id },
        { eventId: pastA.id, item: "ракия", category: "напитки", status: "done", assignedToUserId: a.id },
      ])
      .returning();
    const [group] = await db
      .insert(s.groups)
      .values({ name: "Дружината", city: "София", createdBy: a.id, inviteCode: `grp${tag}xxxxxxx` })
      .returning();
    await db.insert(s.groupMembers).values([
      { groupId: group.id, userId: a.id },
      { groupId: group.id, userId: b.id },
    ]);
    const [slot] = await db.insert(s.quorumSlots).values({ groupId: group.id, label: "петък", startsAt: at(72) }).returning();
    await db.insert(s.quorumVotes).values([
      { slotId: slot.id, userId: a.id },
      { slotId: slot.id, userId: b.id },
    ]);
    const [chronA, chronB] = await db
      .insert(s.chronicles)
      .values([
        { eventId: pastA.id, authorId: a.id, title: "от A", story: "лична история" },
        { eventId: pastA.id, authorId: b.id, title: "от B" },
      ])
      .returning();
    await db.insert(s.chronicleTags).values([
      { chronicleId: chronA.id, userId: b.id },
      { chronicleId: chronB.id, userId: a.id },
    ]);
    await db.insert(s.chronicleLikes).values([
      { chronicleId: chronA.id, userId: b.id },
      { chronicleId: chronB.id, userId: a.id },
    ]);
    await db.insert(s.wisdom).values([
      { authorId: a.id, quote: "A за B", quotedUserId: b.id },
      { authorId: b.id, quote: "B за A", quotedUserId: a.id, sharedToGroup: true, groupId: group.id },
      { authorId: b.id, quote: "B за никого" },
    ]);
    await db.insert(s.notifications).values([
      { userId: a.id, type: "invite", title: "за A" },
      { userId: b.id, type: "invite", title: "за B" },
    ]);
    await db.insert(s.blocks).values([
      { blockerId: a.id, blockedId: c.id },
      { blockerId: c.id, blockedId: a.id },
    ]);
    const [report] = await db
      .insert(s.reports)
      .values({ reporterId: a.id, targetType: "user", targetId: c.id, reason: "спам" })
      .returning();
    await db.insert(s.pushSubscriptions).values({ userId: a.id, endpoint: `https://push.example/${tag}`, p256dh: "k", auth: "x" });

    // ── export ──────────────────────────────────────────────────────────────
    const exported = await buildExport(a);
    const text = JSON.stringify(exported);
    for (const section of ["eventsOrganised", "rsvps", "messages", "reactions", "pollsCreated", "pollVotes", "contributions", "groupsCreated", "groupMemberships", "quorumVotes", "chroniclesAuthored", "chronicleTags", "chronicleLikes", "wisdomAuthored", "wisdomAboutMe", "notifications", "reportsFiled", "blocks", "pushSubscriptions"]) {
      assert.ok((exported[section] as unknown[]).length > 0, `export section ${section} is empty`);
    }
    assert.ok(text.includes("ул. upcomingA 1"), "own exact address is exported");
    assert.ok(!text.includes("ул. upcomingB 1"), "another organiser's exact address leaked into the export");
    assert.ok(!text.includes(c.clerkUserId), "another user's Clerk id leaked into the export");

    // ── delete twice ────────────────────────────────────────────────────────
    const { and, eq, getTableName, is } = await import("drizzle-orm");
    const { PgTable } = await import("drizzle-orm/pg-core");
    const snapshot = async () => {
      const out: Record<string, string[]> = {};
      for (const t of Object.values(s)) {
        if (!is(t, PgTable)) continue;
        const rows = await db.select().from(t);
        out[getTableName(t)] = rows.map((r) => JSON.stringify(r)).sort();
      }
      return out;
    };
    await deleteAccount(a.id);
    const first = await snapshot();
    await deleteAccount(a.id);
    await deleteAccountByClerkId(a.clerkUserId);
    await deleteAccountByClerkId(`user_missing_${tag}`);
    assert.deepEqual(await snapshot(), first, "a second run changed the database");

    const one = async <T>(q: Promise<T[]>) => (await q)[0];

    const tomb = await one(db.select().from(s.users).where(eq(s.users.id, a.id)));
    assert.ok(tomb.deletedAt);
    assert.equal(tomb.nickname, "изтрит участник");
    assert.equal(tomb.city, null);
    assert.equal(tomb.clerkUserId, a.clerkUserId);
    assert.equal((await one(db.select().from(s.users).where(eq(s.users.id, b.id)))).nickname, "Nick b");

    const ev = async (id: string) => one(db.select().from(s.events).where(eq(s.events.id, id)));
    assert.ok((await ev(upcomingA.id)).cancelledAt, "upcoming event cancelled");
    assert.equal((await ev(upcomingA.id)).exactAddress, "");
    assert.equal((await ev(pastA.id)).cancelledAt, null, "past event kept as it was");
    assert.equal((await ev(pastA.id)).exactAddress, "");
    assert.equal((await ev(upcomingB.id)).exactAddress, "ул. upcomingB 1");

    const cancelNotes = await db
      .select()
      .from(s.notifications)
      .where(and(eq(s.notifications.eventId, upcomingA.id), eq(s.notifications.type, "cancel")));
    assert.deepEqual(cancelNotes.map((n) => n.userId).sort(), [b.id, c.id].sort(), "each active attendee notified once");
    const sysLines = await db
      .select()
      .from(s.eventMessages)
      .where(and(eq(s.eventMessages.eventId, upcomingA.id), eq(s.eventMessages.isSystem, true)));
    assert.equal(sysLines.length, 1);

    const msg = await one(db.select().from(s.eventMessages).where(eq(s.eventMessages.id, msgA.id)));
    assert.equal(msg.senderId, null);
    assert.equal(msg.text, "наздраве от A");
    assert.ok(await one(db.select().from(s.eventMessages).where(eq(s.eventMessages.id, msgB.id))));

    const rsvps = await db.select().from(s.eventAttendees);
    assert.equal(rsvps.some((r) => r.userId === a.id), false);
    assert.equal(rsvps.filter((r) => r.userId === b.id).length, 3, "B keeps every RSVP, past event included");

    const reactions = await db.select().from(s.messageReactions);
    assert.deepEqual(reactions.map((r) => r.userId), [b.id]);
    assert.equal((await one(db.select().from(s.polls).where(eq(s.polls.id, pollByA.id)))).createdBy, null);
    const votes = await db.select().from(s.pollVotes);
    assert.deepEqual(votes.map((v) => v.userId), [b.id]);
    const claimedNow = await one(db.select().from(s.contributions).where(eq(s.contributions.id, claimed.id)));
    assert.deepEqual([claimedNow.status, claimedNow.assignedToUserId], ["free", null]);
    const doneNow = await one(db.select().from(s.contributions).where(eq(s.contributions.id, done.id)));
    assert.deepEqual([doneNow.status, doneNow.assignedToUserId], ["done", null]);

    assert.equal((await one(db.select().from(s.groups).where(eq(s.groups.id, group.id)))).createdBy, null);
    assert.deepEqual((await db.select().from(s.groupMembers)).map((m) => m.userId), [b.id]);
    assert.deepEqual((await db.select().from(s.quorumVotes)).map((v) => v.userId), [b.id]);

    const chron = await db.select().from(s.chronicles);
    assert.deepEqual(chron.map((x) => x.id), [chronB.id]);
    assert.equal((await db.select().from(s.chronicleTags)).length, 0);
    assert.equal((await db.select().from(s.chronicleLikes)).length, 0);
    assert.deepEqual((await db.select().from(s.wisdom)).map((w) => w.quote), ["B за никого"]);

    const notes = await db.select().from(s.notifications);
    assert.equal(notes.some((n) => n.userId === a.id), false);
    assert.ok(notes.some((n) => n.title === "за B"));
    assert.equal((await db.select().from(s.blocks)).length, 0);
    assert.equal((await one(db.select().from(s.reports).where(eq(s.reports.id, report.id)))).reporterId, null);
    assert.equal((await db.select().from(s.pushSubscriptions)).length, 0);
  } finally {
    await pool.end();
  }
});
