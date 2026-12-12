import type { PgColumn } from "drizzle-orm/pg-core";

import {
  aiSettings,
  aiTelemetry,
  blocks,
  chronicleLikes,
  chronicleTags,
  chronicles,
  contributions,
  eventAttendees,
  eventMessages,
  events,
  groupMembers,
  groups,
  messageReactions,
  notifications,
  pollVotes,
  polls,
  pushSubscriptions,
  quorumVotes,
  reports,
  users,
  wisdom,
} from "@/lib/db/schema";

/**
 * What the account cleanup does with a row that points at the deleted user.
 *
 * - `delete`: the row is the user's own (an RSVP, a like, a chronicle). It goes.
 * - `detach`: the row is shared with other people (a chat line, a poll on
 *   someone's event, a report). It stays and the link becomes NULL.
 * - `release`: a contribution the user claimed. Detached, and a claimed item
 *   becomes free again so someone else can bring it.
 * - `retire`: an event the user organised. `organizer_id` is NOT NULL, so the
 *   row stays on the anonymised users row; upcoming events are cancelled with
 *   a notice and every exact address is wiped.
 */
export type CleanupAction = "delete" | "detach" | "release" | "retire";

/** Top-level keys of the export file, one per kind of row. */
export type ExportSection =
  | "eventsOrganised"
  | "rsvps"
  | "messages"
  | "reactions"
  | "pollsCreated"
  | "pollVotes"
  | "contributions"
  | "groupsCreated"
  | "groupMemberships"
  | "quorumVotes"
  | "chroniclesAuthored"
  | "chronicleTags"
  | "chronicleLikes"
  | "wisdomAuthored"
  | "wisdomAboutMe"
  | "notifications"
  | "reportsFiled"
  | "reportsHandled"
  | "blocks"
  | "pushSubscriptions"
  | "aiUsage"
  | "aiSettingsChanged";

export interface UserColumnRule {
  column: PgColumn;
  cleanup: CleanupAction;
  /** Export section, or why the rows are withheld (they are someone else's data). */
  export: ExportSection | { withheld: string };
}

/**
 * Every column that references `users.id`, and what GDPR export and delete do
 * with it. `tests/gdpr.test.ts` compares this list with the foreign keys in
 * schema.ts, so a new user column without a rule fails the tests.
 */
export const USER_COLUMN_RULES: readonly UserColumnRule[] = [
  { column: events.organizerId, cleanup: "retire", export: "eventsOrganised" },
  { column: eventAttendees.userId, cleanup: "delete", export: "rsvps" },
  { column: eventMessages.senderId, cleanup: "detach", export: "messages" },
  { column: messageReactions.userId, cleanup: "delete", export: "reactions" },
  { column: polls.createdBy, cleanup: "detach", export: "pollsCreated" },
  { column: pollVotes.userId, cleanup: "delete", export: "pollVotes" },
  { column: contributions.assignedToUserId, cleanup: "release", export: "contributions" },
  { column: groups.createdBy, cleanup: "detach", export: "groupsCreated" },
  { column: groupMembers.userId, cleanup: "delete", export: "groupMemberships" },
  { column: quorumVotes.userId, cleanup: "delete", export: "quorumVotes" },
  { column: chronicles.authorId, cleanup: "delete", export: "chroniclesAuthored" },
  { column: chronicleTags.userId, cleanup: "delete", export: "chronicleTags" },
  { column: chronicleLikes.userId, cleanup: "delete", export: "chronicleLikes" },
  { column: wisdom.authorId, cleanup: "delete", export: "wisdomAuthored" },
  { column: wisdom.quotedUserId, cleanup: "delete", export: "wisdomAboutMe" },
  { column: notifications.userId, cleanup: "delete", export: "notifications" },
  { column: reports.reporterId, cleanup: "detach", export: "reportsFiled" },
  { column: reports.handledBy, cleanup: "detach", export: "reportsHandled" },
  { column: blocks.blockerId, cleanup: "delete", export: "blocks" },
  {
    column: blocks.blockedId,
    cleanup: "delete",
    export: { withheld: "who blocked the user is the blocker's private data" },
  },
  { column: pushSubscriptions.userId, cleanup: "delete", export: "pushSubscriptions" },
  { column: aiTelemetry.userId, cleanup: "detach", export: "aiUsage" },
  { column: aiSettings.updatedBy, cleanup: "detach", export: "aiSettingsChanged" },
];

/** Profile fields of an anonymised users row. Matches DELETED_USER in lib/events/service.ts. */
export const DELETED_PROFILE = {
  nickname: "изтрит участник",
  avatarInitials: "",
  avatarColor: "#5D5348",
  avatarUrl: null,
  city: null,
  neighborhood: null,
  usualAvailability: null,
  companySize: null,
  roleId: null,
  preferredVenues: [],
  favoriteMeze: [],
  interests: [],
  earnedBadges: [],
  nonAlcoholicPreferred: false,
  radarActive: false,
  radarMessage: null,
  ageConfirmedAt: null,
} satisfies Partial<typeof users.$inferInsert>;

/** Chat line and notification for attendees of an event cancelled by account deletion. */
export const ACCOUNT_DELETED_CANCEL_TEXT = "Организаторът изтри профила си, затова сбирката е отменена.";

/** Per-user limits for the GDPR routes: [max requests, window seconds]. */
export const GDPR_LIMITS = {
  export: [5, 3600],
  deleteAccount: [5, 3600],
} as const satisfies Record<string, readonly [number, number]>;
