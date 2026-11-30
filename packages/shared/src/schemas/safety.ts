// Phase 3: safety domain. Enum values shared by the database schema
// (apps/web/lib/db/schema.ts) and the report routes.

export const REPORT_TARGET_TYPES = ['event', 'user', 'message', 'chronicle'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_STATUSES = ['open', 'actioned', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
