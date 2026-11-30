import assert from "node:assert/strict";
import { test } from "node:test";

import { joinGroupSchema } from "../../../packages/shared/src/schemas/community.ts";
import { groupInviteUrl, inviteCodeFromInput } from "../components/groups/invite-code.ts";
import { canRsvp, canViewEvent, type ViewerContext } from "../lib/events/access.ts";
import { inviteCodeMatches } from "../lib/events/invite.ts";
import { planRsvp, rsvpAnnouncement } from "../lib/events/rules.ts";
import { toPublicEvent, type AttendeeRowLike, type EventRowLike } from "../lib/events/serialize.ts";

const ORG = "org";
const ctx = (o: Partial<ViewerContext>): ViewerContext => ({
  viewerId: "v",
  organizerId: ORG,
  isPrivate: false,
  friendsOnly: false,
  myStatus: null,
  rejected: false,
  isGroupMember: false,
  viaInvite: false,
  blocked: false,
  hidden: false,
  ...o,
});

// ─── 1. group joins need the invite code ─────────────────────────────────────

test("group join: only the exact invite code opens the group", () => {
  const code = "a7Kp2mQx9TzR";
  assert.equal(inviteCodeMatches(code, code), true);
  assert.equal(inviteCodeMatches(undefined, code), false);
  assert.equal(inviteCodeMatches("", code), false);
  assert.equal(inviteCodeMatches("a7Kp2mQx9TzS", code), false);
  assert.equal(inviteCodeMatches("a7Kp2mQx9TzR1", code), false);
  assert.equal(inviteCodeMatches("a7Kp2mQx9Tz!", code), false);
});

test("group join body: a missing code parses as empty, so the server answers 403", () => {
  assert.deepEqual(joinGroupSchema.parse(undefined), { code: "" });
  assert.deepEqual(joinGroupSchema.parse({}), { code: "" });
  assert.deepEqual(joinGroupSchema.parse({ code: "  a7Kp2mQx9TzR " }), { code: "a7Kp2mQx9TzR" });
  assert.equal(joinGroupSchema.safeParse({ code: "x".repeat(65) }).success, false);
});

test("group invite link round-trips through the join-by-code input", () => {
  const url = groupInviteUrl("https://ayde.bg", "a7Kp2mQx9TzR");
  assert.equal(url, "https://ayde.bg/groups/join?code=a7Kp2mQx9TzR");
  assert.equal(inviteCodeFromInput(url), "a7Kp2mQx9TzR");
  assert.equal(inviteCodeFromInput("  a7Kp2mQx9TzR "), "a7Kp2mQx9TzR");
  assert.equal(inviteCodeFromInput("   "), "");
});

// ─── 2. rejection is final; declined rows open nothing private ───────────────

test("canViewEvent: a declined or rejected row does not open a private or friends-only event", () => {
  assert.equal(canViewEvent(ctx({ isPrivate: true, myStatus: "declined", rejected: true })), false);
  assert.equal(canViewEvent(ctx({ isPrivate: true, myStatus: "declined" })), false);
  assert.equal(canViewEvent(ctx({ friendsOnly: true, myStatus: "declined", rejected: true })), false);
  // The invite code or group membership still opens it.
  assert.equal(canViewEvent(ctx({ isPrivate: true, myStatus: "declined", rejected: true, viaInvite: true })), true);
  assert.equal(canViewEvent(ctx({ friendsOnly: true, myStatus: "declined", isGroupMember: true })), true);
  // Active rows keep access without the code.
  assert.equal(canViewEvent(ctx({ isPrivate: true, myStatus: "pending_approval" })), true);
  assert.equal(canViewEvent(ctx({ isPrivate: true, myStatus: "maybe" })), true);
  // A self-declined viewer of a public event still sees it.
  assert.equal(canViewEvent(ctx({ myStatus: "declined" })), true);
});

test("canRsvp: a rejected viewer cannot re-request, even with the invite code", () => {
  assert.equal(canRsvp(ctx({ myStatus: "declined", rejected: true }), false), false);
  assert.equal(canRsvp(ctx({ isPrivate: true, myStatus: "declined", rejected: true, viaInvite: true }), false), false);
  assert.equal(canRsvp(ctx({ myStatus: "declined" }), false), true);
});

test("planRsvp: a rejected row refuses every request", () => {
  for (const requested of ["confirmed", "maybe", "declined"] as const) {
    assert.deepEqual(planRsvp(true, { status: "declined", rejected: true }, requested), { ok: false, reason: "rejected" });
  }
  assert.equal(planRsvp(true, { status: "declined", rejected: false }, "confirmed").ok, true);
});

// ─── 3. RSVP decided from the row read under the lock ────────────────────────

test("planRsvp: an approved attendee never drops back to pending", () => {
  // The organiser approved while the request was in flight: the locked row says confirmed.
  assert.deepEqual(planRsvp(true, { status: "confirmed", rejected: false }, "confirmed"), {
    ok: true,
    current: "confirmed",
    next: "confirmed",
    takesSeat: false,
  });
});

test("planRsvp: the seat check follows the locked row, not a stale snapshot", () => {
  // Stale snapshot said confirmed; a parallel decline already committed.
  const plan = planRsvp(false, { status: "declined", rejected: false }, "confirmed");
  assert.equal(plan.ok && plan.takesSeat, true);
  assert.deepEqual(planRsvp(true, null, "confirmed"), { ok: true, current: null, next: "pending_approval", takesSeat: false });
});

// ─── 4. join requests announce at most once per window ───────────────────────

test("rsvpAnnouncement: maybe/confirmed toggling does not re-notify the organiser", () => {
  assert.deepEqual(rsvpAnnouncement(null, "pending_approval", true), { chatLine: true, notifyOrganizer: true });
  // Second knock inside JOIN_REQUEST_ANNOUNCE_LIMIT: no notification, no chat line.
  assert.deepEqual(rsvpAnnouncement("maybe", "pending_approval", false), { chatLine: false, notifyOrganizer: false });
  assert.deepEqual(rsvpAnnouncement("pending_approval", "pending_approval", true), { chatLine: false, notifyOrganizer: false });
  assert.deepEqual(rsvpAnnouncement("pending_approval", "maybe", false), { chatLine: true, notifyOrganizer: false });
  assert.deepEqual(rsvpAnnouncement(null, "confirmed", false), { chatLine: true, notifyOrganizer: false });
});

// ─── 6. blocked attendees are counted, never listed ──────────────────────────

test("toPublicEvent: an attendee in a block with the viewer is left out of the list but still counted", () => {
  const event: EventRowLike = {
    id: "e1", organizerId: ORG, groupId: null, title: "Сбирка", description: "", startsAt: new Date("2026-12-01T18:00:00Z"),
    city: "София", neighborhood: "Лозенец", venueName: "У дома", exactAddress: "ул. Тайна 7", venueType: "домашна маса",
    approxLat: 42.6776, approxLng: 23.3248, maxAttendees: 6, isPrivate: false, manualApproval: false, friendsOnly: false,
    plannedFood: "", nonAlcoholicFriendly: true, seasonalTheme: "classic", coverImageUrl: null, inviteCode: "SECRETcode12", cancelledAt: null,
  };
  const row = (id: string, blockedWithViewer = false, isOrganizer = false): AttendeeRowLike => ({
    id, nickname: id, avatarInitials: "", avatarColor: "", avatarUrl: null, roleId: null, status: "confirmed",
    isOrganizer, nonAlcoholic: false, lateMinutes: null, excuse: null, joinedAt: new Date(), blockedWithViewer,
  });
  const organizer = { id: ORG, nickname: ORG, avatarInitials: "", avatarColor: "", avatarUrl: null, roleId: null };
  const out = toPublicEvent(event, organizer, [row(ORG, false, true), row("v"), row("blocked", true)], "v");
  assert.deepEqual(out.attendees?.map((a) => a.id), [ORG, "v"]);
  assert.equal(out.counts.confirmed, 3);
  assert.ok(!JSON.stringify(out).includes("blocked"));
});
