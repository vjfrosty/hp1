import {
  HIDEABLE_TARGET_TYPES,
  type HideableTargetType,
  type ReportAction,
  type ReportStatus,
  type ReportTargetType,
} from "@hp1/shared";

/**
 * Pure safety rules (blocks, reports, admin). The route handlers and SQL in
 * lib/safety/*.ts apply them; tests/safety.test.ts covers them without a database.
 */

// ─── admin ───────────────────────────────────────────────────────────────────

/**
 * Admin comes from Clerk `publicMetadata.role` (as session claims) or the
 * `ADMIN_USER_IDS` list. Nothing from the request body ever reaches this.
 */
export function isAdminFromClaims(clerkUserId: string | null, claims: unknown, adminIds: ReadonlySet<string>): boolean {
  if (!clerkUserId) return false;
  if (adminIds.has(clerkUserId)) return true;
  const c = (typeof claims === "object" && claims !== null ? claims : {}) as { metadata?: unknown; publicMetadata?: unknown };
  const metadata = (c.metadata ?? c.publicMetadata) as { role?: unknown } | undefined;
  return metadata?.role === "admin";
}

export function parseAdminIds(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

// ─── blocks and user targets ─────────────────────────────────────────────────

export interface UserTargetRow {
  deletedAt: Date | null;
}

/**
 * May the viewer block or report this user? `self` answers 400, `not_found`
 * (no row or a deleted account) answers 404.
 */
export function checkUserTarget(viewerId: string, targetId: string, target: UserTargetRow | null): "ok" | "self" | "not_found" {
  if (viewerId === targetId) return "self";
  if (!target || target.deletedAt !== null) return "not_found";
  return "ok";
}

// ─── hidden content ──────────────────────────────────────────────────────────

export interface MessageViewContext {
  hidden: boolean;
  /** Viewer and sender block each other (either direction). */
  senderBlocked: boolean;
  /** Viewer may open the event chat (organiser or confirmed attendee). */
  chatAccess: boolean;
}

/** May the viewer see (and so react to, pin or report) this chat message? */
export function canViewMessage(c: MessageViewContext): boolean {
  return c.chatAccess && !c.hidden && !c.senderBlocked;
}

// ─── admin actions ───────────────────────────────────────────────────────────

export function isHideable(type: ReportTargetType): type is HideableTargetType {
  return (HIDEABLE_TARGET_TYPES as readonly string[]).includes(type);
}

export type ReportActionPlan =
  | { ok: true; status: Exclude<ReportStatus, "open">; hide: HideableTargetType | null }
  | { ok: false; reason: "handled" | "not_hideable" };

/**
 * What an admin action does to a report. Only open reports change; `hide`
 * applies to events, messages and chronicles (a user has no suspension column).
 */
export function planReportAction(report: { status: ReportStatus; targetType: ReportTargetType }, action: ReportAction): ReportActionPlan {
  if (report.status !== "open") return { ok: false, reason: "handled" };
  if (action === "dismiss") return { ok: true, status: "dismissed", hide: null };
  if (!isHideable(report.targetType)) return { ok: false, reason: "not_hideable" };
  return { ok: true, status: "actioned", hide: report.targetType };
}

/** Short one-line label: trims, collapses whitespace, cuts at `max` with an ellipsis. */
export function excerpt(text: string, max = 80): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}
