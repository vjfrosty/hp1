import "server-only";

import { and, eq, gt, inArray, isNull, ne, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import { contributions, eventAttendees, eventMessages, events, notifications, users } from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";

import { ACCOUNT_DELETED_CANCEL_TEXT, DELETED_PROFILE, USER_COLUMN_RULES, type CleanupAction } from "./plan";

type Tx = Parameters<Parameters<typeof withTransaction>[0]>[0];

/**
 * Erases a user's personal data in one transaction and keeps everyone else's.
 *
 * The users row is anonymised and kept as a tombstone (`deleted_at` set),
 * not deleted: `events.organizer_id` is NOT NULL ON DELETE CASCADE, so a hard
 * delete would take the organiser's past events with every other attendee's
 * RSVPs, chat, polls and contributions. The tombstone also keeps the Clerk id,
 * so a late `user.updated` webhook cannot recreate a named row.
 *
 * Idempotent: every step reads current state, so a second run (retry, or the
 * webhook after `DELETE /api/me`) changes nothing.
 */
export function deleteAccount(userId: string): Promise<void> {
  return eraseUser(eq(users.id, userId));
}

/** `user.deleted` webhook: the same cleanup, a no-op when no row exists. */
export function deleteAccountByClerkId(clerkUserId: string): Promise<void> {
  return eraseUser(eq(users.clerkUserId, clerkUserId));
}

async function eraseUser(which: SQL): Promise<void> {
  await withTransaction(async (tx) => {
    // Lock the row first: concurrent runs (route and webhook) serialise here.
    const [row] = await tx.select({ id: users.id }).from(users).where(which).for("update");
    if (!row) return;
    for (const rule of USER_COLUMN_RULES) await STEPS[rule.cleanup](tx, rule.column, row.id);
    await tx
      .update(users)
      .set({ ...DELETED_PROFILE, deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(users.id, row.id), isNull(users.deletedAt)));
  });
}

type Step = (tx: Tx, column: PgColumn, userId: string) => Promise<unknown>;

const STEPS: Record<CleanupAction, Step> = {
  delete: (tx, column, userId) => tx.delete(column.table as PgTable).where(eq(column, userId)),
  detach: (tx, column, userId) =>
    tx.execute(sql`update ${column.table} set ${sql.identifier(column.name)} = null where ${column} = ${userId}`),
  release: (tx, _column, userId) =>
    tx
      .update(contributions)
      .set({
        assignedToUserId: null,
        status: sql`case when ${contributions.status} = 'claimed' then 'free'::meze_status else ${contributions.status} end`,
      })
      .where(eq(contributions.assignedToUserId, userId)),
  retire: retireOrganisedEvents,
};

/**
 * Cancels the user's upcoming events with a chat line and a notice to every
 * active attendee, then wipes the exact address (often a home) of every event
 * they organised. Past events stay so attendees keep their chat and history.
 */
async function retireOrganisedEvents(tx: Tx, _column: PgColumn, userId: string): Promise<void> {
  const cancelled = await tx
    .update(events)
    .set({ cancelledAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(events.organizerId, userId), isNull(events.cancelledAt), gt(events.startsAt, sql`now()`)))
    .returning({ id: events.id, title: events.title });
  if (cancelled.length > 0) {
    const ids = cancelled.map((e) => e.id);
    await tx
      .insert(eventMessages)
      .values(ids.map((eventId) => ({ eventId, senderId: null, text: ACCOUNT_DELETED_CANCEL_TEXT, isSystem: true })));
    const attendees = await tx
      .select({ eventId: eventAttendees.eventId, userId: eventAttendees.userId })
      .from(eventAttendees)
      .where(
        and(
          inArray(eventAttendees.eventId, ids),
          inArray(eventAttendees.status, ["confirmed", "maybe", "pending_approval"]),
          ne(eventAttendees.userId, userId),
        ),
      );
    const titleOf = new Map(cancelled.map((e) => [e.id, e.title]));
    if (attendees.length > 0) {
      await tx.insert(notifications).values(
        attendees.map((a) => ({
          userId: a.userId,
          type: "cancel" as const,
          title: "Отменена сбирка",
          body: `„${titleOf.get(a.eventId)}“ — ${ACCOUNT_DELETED_CANCEL_TEXT}`,
          eventId: a.eventId,
        })),
      );
    }
  }
  await tx
    .update(events)
    .set({ exactAddress: "", updatedAt: sql`now()` })
    .where(and(eq(events.organizerId, userId), ne(events.exactAddress, "")));
}
