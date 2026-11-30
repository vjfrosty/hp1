import "server-only";

import { eq } from "drizzle-orm";
import type { InviteLandingDTO } from "@hp1/shared";

import { db } from "@/lib/db";
import { events, users } from "@/lib/db/schema";

import { toInviteLanding } from "./serialize";

/**
 * The event behind an invite code, for the public `/i/[code]` landing. Selects
 * only the columns the page shows. null when no event has this code.
 */
export async function findInviteLanding(code: string): Promise<InviteLandingDTO | null> {
  const [row] = await db
    .select({
      id: events.id,
      title: events.title,
      city: events.city,
      startsAt: events.startsAt,
      cancelledAt: events.cancelledAt,
      organizerNickname: users.nickname,
    })
    .from(events)
    .innerJoin(users, eq(users.id, events.organizerId))
    .where(eq(events.inviteCode, code))
    .limit(1);
  return row ? toInviteLanding(row) : null;
}
