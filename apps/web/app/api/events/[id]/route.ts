import { eq } from "drizzle-orm";
import { districtPoint, updateEventSchema } from "@hp1/shared";

import { badRequest, conflict, forbidden, notFound, parseBody, privateJson, uuidParam } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { events } from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";
import { inviteDecidesAccess } from "@/lib/events/access";
import { isInviteCodeShape } from "@/lib/events/invite";
import { limitInviteLookup } from "@/lib/events/invite-limit";
import { getEventAccess, serializeEvent } from "@/lib/events/load";
import { describeEventChange } from "@/lib/events/rules";
import { EVENT_WRITE_LIMITS, activeAttendeeIds, systemMessage } from "@/lib/events/service";
import { notify } from "@/lib/notifications/notify";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/events/[id]?invite=CODE — 404 for missing and for not-allowed alike. */
export async function GET(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = uuidParam((await ctx.params).id);
  if (!id) return notFound();

  const invite = new URL(req.url).searchParams.get("invite") ?? undefined;
  const inviteCode = invite && isInviteCodeShape(invite) ? invite : undefined;

  const access = await getEventAccess(id, auth.user.id, { inviteCode });
  // Invite lookups are rate-limited per IP and per user (AGENTS.md rule 9), but
  // only when the code decides access. The limit runs before any answer, so a
  // guesser over the limit gets 429 whether the code was right or not.
  if (invite !== undefined && inviteDecidesAccess(access?.ctx ?? null)) {
    const limited = await limitInviteLookup(req, auth.user.id);
    if (limited) return limited;
  }
  if (!access) return notFound("Сбирката не е намерена");
  return privateJson(await serializeEvent(access.event, auth.user.id));
}

/**
 * PATCH /api/events/[id] — organiser changes venue, time or description.
 * Coordinates are re-snapped to the district centre; attendees are notified
 * and a system message goes to the chat.
 *
 * Uses requireUser, not requireAdultUser: only the organiser may call it, and
 * creating the event already required the age check.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = uuidParam((await ctx.params).id);
  if (!id) return notFound();

  const access = await getEventAccess(id, auth.user.id);
  if (!access) return notFound("Сбирката не е намерена");
  if (!access.isOrganizer) return forbidden("Само организаторът може да променя сбирката");
  const before = access.event;
  if (before.cancelledAt) return conflict("Сбирката е отменена");

  const body = await parseBody(req, updateEventSchema);
  if (!body.ok) return body.response;
  const patch = body.data;

  const limit = await rateLimit(`event-edit:${auth.user.id}`, EVENT_WRITE_LIMITS.organiserAction);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const afterOf = (row: typeof before) => ({
    venueName: patch.venueName ?? row.venueName,
    exactAddress: patch.exactAddress ?? row.exactAddress,
    city: patch.city ?? row.city,
    neighborhood: patch.neighborhood ?? row.neighborhood,
    startsAt: patch.startsAt ? new Date(patch.startsAt) : row.startsAt,
    description: patch.description ?? row.description,
  });
  const preview = afterOf(before);
  if (!districtPoint(preview.city, preview.neighborhood)) return badRequest("Непознат град");

  // The row is locked and cancelled_at re-checked inside the transaction, so
  // an edit cannot land on (or notify about) an event cancelled meanwhile.
  const outcome = await withTransaction(async (tx) => {
    const [locked] = await tx.select().from(events).where(eq(events.id, id)).for("update").limit(1);
    if (!locked || locked.cancelledAt) return { kind: "cancelled" } as const;
    const after = afterOf(locked);
    const point = districtPoint(after.city, after.neighborhood);
    const change = describeEventChange(locked, after);
    if (!point || !change) return { kind: "unchanged", row: locked } as const;
    const [row] = await tx
      .update(events)
      .set({ ...after, approxLat: point.lat, approxLng: point.lng, updatedAt: new Date() })
      .where(eq(events.id, id))
      .returning();
    await systemMessage(tx, id, change.chatText, {
      isPinned: change.venueChanged,
      locationCard: change.locationCard,
    });
    return { kind: "changed", row, change } as const;
  });
  if (outcome.kind === "cancelled") return conflict("Сбирката е отменена");
  if (outcome.kind === "unchanged") return privateJson(await serializeEvent(outcome.row, auth.user.id));
  const { row: updated, change } = outcome;

  await notify(await activeAttendeeIds(id, before.organizerId), {
    type: "change",
    title: change.title,
    body: change.body,
    eventId: id,
  });

  return privateJson(await serializeEvent(updated, auth.user.id));
}
