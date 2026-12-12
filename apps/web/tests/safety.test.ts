import assert from "node:assert/strict";
import { test } from "node:test";

import {
  adminReportsQuerySchema,
  blockUserSchema,
  createReportSchema,
  reportActionSchema,
} from "../../../packages/shared/src/schemas/safety.ts";
import { canViewEvent, type ViewerContext } from "../lib/events/access.ts";
import {
  canViewMessage,
  checkUserTarget,
  excerpt,
  isAdminFromClaims,
  parseAdminIds,
  planReportAction,
} from "../lib/safety/rules.ts";

const UUID = "0b9a6c1e-8f3d-4c2a-9e7b-5d1f2a3b4c5d";

// ─── admin: non-admins get 403 ───────────────────────────────────────────────

test("admin: only ADMIN_USER_IDS or Clerk publicMetadata.role = admin", () => {
  const ids = parseAdminIds(" user_admin , ,user_two");
  assert.deepEqual([...ids], ["user_admin", "user_two"]);
  assert.equal(isAdminFromClaims("user_admin", null, ids), true);
  assert.equal(isAdminFromClaims("user_x", { metadata: { role: "admin" } }, ids), true);
  assert.equal(isAdminFromClaims("user_x", { publicMetadata: { role: "admin" } }, ids), true);

  // Everyone else is not an admin, so requireAdmin() answers 403.
  assert.equal(isAdminFromClaims("user_x", null, ids), false);
  assert.equal(isAdminFromClaims("user_x", { metadata: { role: "Admin" } }, ids), false);
  assert.equal(isAdminFromClaims("user_x", { metadata: { role: "moderator" } }, ids), false);
  assert.equal(isAdminFromClaims("user_x", { metadata: {} }, parseAdminIds(undefined)), false);
  // A role at the top level (what a forged request body would look like) is ignored.
  assert.equal(isAdminFromClaims("user_x", { role: "admin", is_admin: true }, ids), false);
  // Signed out.
  assert.equal(isAdminFromClaims(null, { metadata: { role: "admin" } }, ids), false);
});

test("admin action body: only hide or dismiss; suspend is not offered", () => {
  assert.equal(reportActionSchema.safeParse({ action: "hide" }).success, true);
  assert.equal(reportActionSchema.safeParse({ action: "dismiss" }).success, true);
  assert.equal(reportActionSchema.safeParse({ action: "suspend" }).success, false);
  assert.equal(reportActionSchema.safeParse({}).success, false);
  assert.deepEqual(adminReportsQuerySchema.parse({}), { status: "open" });
  assert.equal(adminReportsQuerySchema.safeParse({ status: "all" }).success, false);
});

// ─── hidden content is excluded ──────────────────────────────────────────────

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

test("a hidden event is gone for everyone: public viewer, invitee, attendee and organiser", () => {
  assert.equal(canViewEvent(ctx({})), true);
  assert.equal(canViewEvent(ctx({ hidden: true })), false);
  assert.equal(canViewEvent(ctx({ hidden: true, viaInvite: true })), false);
  assert.equal(canViewEvent(ctx({ hidden: true, myStatus: "confirmed" })), false);
  assert.equal(canViewEvent(ctx({ hidden: true, viewerId: ORG })), false);
});

test("a hidden chat message disappears for everyone else; blocked senders too", () => {
  const visible = { hidden: false, senderBlocked: false, chatAccess: true };
  assert.equal(canViewMessage(visible), true);
  assert.equal(canViewMessage({ ...visible, hidden: true }), false);
  assert.equal(canViewMessage({ ...visible, senderBlocked: true }), false);
  // No chat access (not confirmed): no message is visible, so none can be reported.
  assert.equal(canViewMessage({ ...visible, chatAccess: false }), false);
});

// ─── blocks ──────────────────────────────────────────────────────────────────

test("block target: not yourself, and only an existing, not deleted account", () => {
  assert.equal(checkUserTarget("a", "a", { deletedAt: null }), "self");
  assert.equal(checkUserTarget("a", "b", null), "not_found");
  assert.equal(checkUserTarget("a", "b", { deletedAt: new Date() }), "not_found");
  assert.equal(checkUserTarget("a", "b", { deletedAt: null }), "ok");
});

test("a block hides the organiser's event in both directions", () => {
  // getEventAccess sets `blocked` when either side blocked the other.
  assert.equal(canViewEvent(ctx({ blocked: true })), false);
  assert.equal(canViewEvent(ctx({ blocked: true, viaInvite: true, myStatus: "confirmed" })), false);
});

test("block body: a uuid only", () => {
  assert.equal(blockUserSchema.safeParse({ userId: UUID }).success, true);
  assert.equal(blockUserSchema.safeParse({ userId: "user_2abc" }).success, false);
  assert.equal(blockUserSchema.safeParse({}).success, false);
});

// ─── reports ─────────────────────────────────────────────────────────────────

test("report body: known target type, uuid id, trimmed reason of 3 to 500 chars", () => {
  const ok = { targetType: "message", targetId: UUID, reason: "  Спам  " };
  assert.deepEqual(createReportSchema.parse(ok), { ...ok, reason: "Спам" });
  for (const targetType of ["event", "user", "message", "chronicle"]) {
    assert.equal(createReportSchema.safeParse({ ...ok, targetType }).success, true, targetType);
  }
  assert.equal(createReportSchema.safeParse({ ...ok, targetType: "group" }).success, false);
  assert.equal(createReportSchema.safeParse({ ...ok, targetId: "1" }).success, false);
  assert.equal(createReportSchema.safeParse({ ...ok, reason: "  a " }).success, false);
  assert.equal(createReportSchema.safeParse({ ...ok, reason: "x".repeat(501) }).success, false);
});

test("admin action plan: hide events, messages and chronicles; users can only be dismissed", () => {
  assert.deepEqual(planReportAction({ status: "open", targetType: "event" }, "hide"), { ok: true, status: "actioned", hide: "event" });
  assert.deepEqual(planReportAction({ status: "open", targetType: "message" }, "hide"), { ok: true, status: "actioned", hide: "message" });
  assert.deepEqual(planReportAction({ status: "open", targetType: "chronicle" }, "hide"), {
    ok: true,
    status: "actioned",
    hide: "chronicle",
  });
  assert.deepEqual(planReportAction({ status: "open", targetType: "user" }, "hide"), { ok: false, reason: "not_hideable" });
  assert.deepEqual(planReportAction({ status: "open", targetType: "user" }, "dismiss"), { ok: true, status: "dismissed", hide: null });
  // A handled report does not change again (two admins, one decision).
  assert.deepEqual(planReportAction({ status: "actioned", targetType: "event" }, "dismiss"), { ok: false, reason: "handled" });
  assert.deepEqual(planReportAction({ status: "dismissed", targetType: "event" }, "hide"), { ok: false, reason: "handled" });
});

test("excerpt: one line, cut with an ellipsis", () => {
  assert.equal(excerpt("  ракия \n\n и   мезе "), "ракия и мезе");
  assert.equal(excerpt("abcdefghij", 5), "abcd…");
  assert.equal(excerpt("abcde", 5), "abcde");
});
