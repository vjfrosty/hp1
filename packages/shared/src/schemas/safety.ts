// Phase 3: safety domain. Enum values shared by the database schema
// (apps/web/lib/db/schema.ts) and the block, report and admin routes.
import { z } from 'zod';

import type { UserSummary } from '../api/events';

export const REPORT_TARGET_TYPES = ['event', 'user', 'message', 'chronicle'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_STATUSES = ['open', 'actioned', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Targets an admin can hide (`hidden_at`). A user has no suspension column yet. */
export const HIDEABLE_TARGET_TYPES = ['event', 'message', 'chronicle'] as const satisfies readonly ReportTargetType[];
export type HideableTargetType = (typeof HIDEABLE_TARGET_TYPES)[number];

export const REPORT_ACTIONS = ['hide', 'dismiss'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

/** Preset reasons offered by the report dialog (legacy EventDetailView). */
export const REPORT_REASONS = [
  'Неподходящо съдържание или спам',
  'Опит за продажба или реклама на алкохол',
  'Неуважително поведение към участници',
  'Невярно място или фалшива сбирка',
] as const;

export const REPORT_REASON_MAX_LENGTH = 500;

// ─── request schemas ─────────────────────────────────────────────────────────

/** POST /api/blocks */
export const blockUserSchema = z.object({
  userId: z.uuid('Невалиден потребител'),
});
export type BlockUserInput = z.infer<typeof blockUserSchema>;

/** POST /api/reports */
export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: z.uuid('Невалиден обект на сигнала'),
  reason: z
    .string()
    .trim()
    .min(3, 'Опишете причината за сигнала')
    .max(REPORT_REASON_MAX_LENGTH, `Причината е до ${REPORT_REASON_MAX_LENGTH} знака`),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;

/** GET /api/admin/reports?status=open */
export const adminReportsQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).default('open'),
});

/** POST /api/admin/reports/[id] */
export const reportActionSchema = z.object({
  action: z.enum(REPORT_ACTIONS),
});
export type ReportActionInput = z.infer<typeof reportActionSchema>;

// ─── DTOs ─────────────────────────────────────────────────────────────────────

export interface BlockedUserDTO extends UserSummary {
  /** ISO timestamp. */
  blockedAt: string;
}

export interface UnblockResult {
  userId: string;
  blocked: false;
}

/** What the reporter sees about their own report. */
export interface MyReportDTO {
  id: string;
  targetType: ReportTargetType;
  /** Short name of the target (event or chronicle title, nickname, message excerpt). */
  targetLabel: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  handledAt: string | null;
}

/** One row of the admin moderation queue. */
export interface AdminReportDTO extends MyReportDTO {
  targetId: string;
  /** Longer excerpt of the reported content for the moderator; never an address. */
  targetPreview: string;
  /** The target is already hidden (`hidden_at` set). */
  targetHidden: boolean;
  /** The target no longer exists (deleted event, account or message). */
  targetGone: boolean;
  /** Event to open for context (event and message targets). */
  eventId: string | null;
  reporter: UserSummary | null;
}

export interface ReportActionResult {
  report: AdminReportDTO;
  /** How many reports (this one included) the action closed. */
  closed: number;
}
