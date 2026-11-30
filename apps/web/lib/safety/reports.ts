import "server-only";

import { and, asc, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type {
  AdminReportDTO,
  CreateReportInput,
  MyReportDTO,
  ReportAction,
  ReportStatus,
  ReportTargetType,
  UserSummary,
} from "@hp1/shared";

import { db } from "@/lib/db";
import { chronicles, eventMessages, events, reports, users } from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";
import { userSummaryColumns } from "@/lib/db/user-summary";
import { loadChronicle } from "@/lib/community/chronicles";
import { getEventAccess } from "@/lib/events/load";
import { notBlockedBy } from "@/lib/social/blocks";

import { findUserTarget } from "./blocks";
import { canViewMessage, checkUserTarget, excerpt, planReportAction, type ReportActionPlan } from "./rules";

// ─── target validation ───────────────────────────────────────────────────────

export type TargetCheck = "ok" | "self" | "not_found" | "invalid";

/**
 * May the viewer report this target? It must exist and be visible to the
 * viewer through the same rules as the read routes (else `not_found`, 404),
 * and must not be the viewer's own content (`self`). System chat lines are
 * `invalid`.
 */
export async function checkReportTarget(viewerId: string, type: ReportTargetType, id: string): Promise<TargetCheck> {
  switch (type) {
    case "user":
      return checkUserTarget(viewerId, id, await findUserTarget(id));
    case "event": {
      const access = await getEventAccess(id, viewerId);
      if (!access) return "not_found";
      return access.isOrganizer ? "self" : "ok";
    }
    case "chronicle": {
      const entry = await loadChronicle(viewerId, id);
      if (!entry) return "not_found";
      return entry.viewerIsAuthor ? "self" : "ok";
    }
    case "message": {
      const [m] = await db
        .select({
          eventId: eventMessages.eventId,
          senderId: eventMessages.senderId,
          isSystem: eventMessages.isSystem,
          hiddenAt: eventMessages.hiddenAt,
          senderBlocked: sql<boolean>`not ${notBlockedBy(viewerId, eventMessages.senderId)}`,
        })
        .from(eventMessages)
        .where(eq(eventMessages.id, id))
        .limit(1);
      if (!m) return "not_found";
      const access = await getEventAccess(m.eventId, viewerId);
      const visible = canViewMessage({
        hidden: m.hiddenAt !== null,
        senderBlocked: Boolean(m.senderBlocked),
        chatAccess: Boolean(access?.privateOk),
      });
      if (!visible) return "not_found";
      if (m.isSystem) return "invalid";
      return m.senderId === viewerId ? "self" : "ok";
    }
  }
}

// ─── target labels ───────────────────────────────────────────────────────────

interface TargetInfo {
  label: string;
  preview: string;
  hidden: boolean;
  eventId: string | null;
}

const GONE: TargetInfo = { label: "изтрито съдържание", preview: "", hidden: false, eventId: null };
const keyOf = (type: ReportTargetType, id: string) => `${type}:${id}`;

/**
 * Names and excerpts for report targets, one query per target type. Selects
 * only display columns: never exact_address, emails or Clerk ids.
 */
async function describeTargets(rows: { targetType: ReportTargetType; targetId: string }[]): Promise<Map<string, TargetInfo>> {
  const ids = (type: ReportTargetType) => [...new Set(rows.filter((r) => r.targetType === type).map((r) => r.targetId))];
  const [eventIds, messageIds, chronicleIds, userIds] = [ids("event"), ids("message"), ids("chronicle"), ids("user")];
  const none = Promise.resolve([]);

  const [eventRows, messageRows, chronicleRows, userRows] = await Promise.all([
    eventIds.length
      ? db
          .select({ id: events.id, title: events.title, description: events.description, hiddenAt: events.hiddenAt })
          .from(events)
          .where(inArray(events.id, eventIds))
      : none,
    messageIds.length
      ? db
          .select({
            id: eventMessages.id,
            eventId: eventMessages.eventId,
            text: eventMessages.text,
            sticker: eventMessages.sticker,
            hiddenAt: eventMessages.hiddenAt,
          })
          .from(eventMessages)
          .where(inArray(eventMessages.id, messageIds))
      : none,
    chronicleIds.length
      ? db
          .select({ id: chronicles.id, title: chronicles.title, story: chronicles.story, hiddenAt: chronicles.hiddenAt })
          .from(chronicles)
          .where(inArray(chronicles.id, chronicleIds))
      : none,
    userIds.length
      ? db
          .select({ id: users.id, nickname: users.nickname, deletedAt: users.deletedAt })
          .from(users)
          .where(inArray(users.id, userIds))
      : none,
  ]);

  const out = new Map<string, TargetInfo>();
  for (const e of eventRows) {
    out.set(keyOf("event", e.id), { label: e.title, preview: excerpt(e.description, 240), hidden: e.hiddenAt !== null, eventId: e.id });
  }
  for (const m of messageRows) {
    const body = m.text || (m.sticker ? `стикер: ${m.sticker}` : "");
    out.set(keyOf("message", m.id), {
      label: `„${excerpt(body, 60)}“`,
      preview: excerpt(body, 400),
      hidden: m.hiddenAt !== null,
      eventId: m.eventId,
    });
  }
  for (const c of chronicleRows) {
    out.set(keyOf("chronicle", c.id), { label: c.title, preview: excerpt(c.story, 240), hidden: c.hiddenAt !== null, eventId: null });
  }
  for (const u of userRows) {
    if (u.deletedAt) continue;
    out.set(keyOf("user", u.id), { label: u.nickname || "Участник", preview: "", hidden: false, eventId: null });
  }
  return out;
}

// ─── reports ─────────────────────────────────────────────────────────────────

const reportColumns = {
  id: reports.id,
  targetType: reports.targetType,
  targetId: reports.targetId,
  reason: reports.reason,
  status: reports.status,
  createdAt: reports.createdAt,
  handledAt: reports.handledAt,
};

type ReportRow = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  status: ReportStatus;
  createdAt: Date;
  handledAt: Date | null;
};

function toMyReport(r: ReportRow, info: TargetInfo | undefined): MyReportDTO {
  return {
    id: r.id,
    targetType: r.targetType,
    targetLabel: (info ?? GONE).label,
    reason: r.reason,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    handledAt: r.handledAt?.toISOString() ?? null,
  };
}

/**
 * Files a report. Idempotent per reporter and target: while the reporter's
 * earlier report on the same target is still open, that one is returned.
 */
export async function createReport(reporterId: string, input: CreateReportInput): Promise<{ report: MyReportDTO; created: boolean }> {
  const [existing] = await db
    .select(reportColumns)
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, reporterId),
        eq(reports.targetType, input.targetType),
        eq(reports.targetId, input.targetId),
        eq(reports.status, "open"),
      ),
    )
    .limit(1);
  const row =
    existing ??
    (
      await db
        .insert(reports)
        .values({ reporterId, targetType: input.targetType, targetId: input.targetId, reason: input.reason })
        .returning(reportColumns)
    )[0];
  const info = await describeTargets([row]);
  return { report: toMyReport(row, info.get(keyOf(row.targetType, row.targetId))), created: !existing };
}

/** The viewer's own reports with their status, newest first. */
export async function listMyReports(viewerId: string): Promise<MyReportDTO[]> {
  const rows = await db
    .select(reportColumns)
    .from(reports)
    .where(eq(reports.reporterId, viewerId))
    .orderBy(desc(reports.createdAt))
    .limit(50);
  const info = await describeTargets(rows);
  return rows.map((r) => toMyReport(r, info.get(keyOf(r.targetType, r.targetId))));
}

async function loadAdminReports(where: SQL, order: "oldest" | "newest", limit = 100): Promise<AdminReportDTO[]> {
  const rows = await db
    .select({ ...reportColumns, reporterId: reports.reporterId, reporter: userSummaryColumns })
    .from(reports)
    .leftJoin(users, eq(users.id, reports.reporterId))
    .where(where)
    .orderBy(order === "oldest" ? asc(reports.createdAt) : desc(reports.createdAt))
    .limit(limit);
  const info = await describeTargets(rows);
  return rows.map((r) => {
    const t = info.get(keyOf(r.targetType, r.targetId));
    const reporter: UserSummary | null = r.reporterId && r.reporter?.id ? r.reporter : null;
    return {
      ...toMyReport(r, t),
      targetId: r.targetId,
      targetPreview: t?.preview ?? "",
      targetHidden: t?.hidden ?? false,
      targetGone: !t,
      eventId: t?.eventId ?? null,
      reporter,
    };
  });
}

/** Admin queue: open reports oldest first; handled ones newest first. */
export function listAdminReports(status: ReportStatus): Promise<AdminReportDTO[]> {
  return loadAdminReports(eq(reports.status, status), status === "open" ? "oldest" : "newest");
}

export type ActionResult =
  | { ok: true; report: AdminReportDTO; closed: number }
  | { ok: false; reason: "not_found" | Extract<ReportActionPlan, { ok: false }>["reason"] };

const hiddenColumn = { event: events, message: eventMessages, chronicle: chronicles } as const;

/**
 * Applies an admin decision in one transaction. `hide` sets hidden_at on the
 * target and closes every open report on it as `actioned`; `dismiss` closes
 * this report only. The report row is locked, so two admins cannot both act.
 */
export async function applyReportAction(reportId: string, adminId: string, action: ReportAction): Promise<ActionResult> {
  const result = await withTransaction(async (tx) => {
    const [report] = await tx
      .select({ status: reports.status, targetType: reports.targetType, targetId: reports.targetId })
      .from(reports)
      .where(eq(reports.id, reportId))
      .for("update")
      .limit(1);
    if (!report) return { ok: false, reason: "not_found" } as const;
    const plan = planReportAction(report, action);
    if (!plan.ok) return plan;

    const now = new Date();
    if (plan.hide) {
      const table = hiddenColumn[plan.hide];
      await tx
        .update(table)
        .set({ hiddenAt: now })
        .where(and(eq(table.id, report.targetId), isNull(table.hiddenAt)));
    }
    const sameTarget = and(
      eq(reports.targetType, report.targetType),
      eq(reports.targetId, report.targetId),
      eq(reports.status, "open"),
    );
    const closed = await tx
      .update(reports)
      .set({ status: plan.status, handledBy: adminId, handledAt: now })
      .where(plan.hide ? or(eq(reports.id, reportId), sameTarget) : eq(reports.id, reportId))
      .returning({ id: reports.id });
    return { ok: true, closed: closed.length } as const;
  });
  if (!result.ok) return result;
  const [report] = await loadAdminReports(eq(reports.id, reportId), "newest", 1);
  return { ok: true, report, closed: result.closed };
}
