import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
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
  pollOptions,
  pollVotes,
  polls,
  pushSubscriptions,
  quorumSlots,
  quorumVotes,
  reports,
  users,
  wisdom,
} from "@/lib/db/schema";
import type { UserRow } from "@/lib/db/users";

import type { ExportSection } from "./plan";

/**
 * One query per export section. Rows on other people's events, polls and
 * chronicles carry only what the user already saw (a title, a date), never an
 * exact address or another attendee's details.
 */
const SECTIONS: Record<ExportSection, (userId: string) => Promise<unknown[]>> = {
  eventsOrganised: (me) => db.select().from(events).where(eq(events.organizerId, me)),
  rsvps: (me) =>
    db
      .select({
        eventId: eventAttendees.eventId,
        eventTitle: events.title,
        eventStartsAt: events.startsAt,
        eventCity: events.city,
        status: eventAttendees.status,
        isOrganizer: eventAttendees.isOrganizer,
        nonAlcoholic: eventAttendees.nonAlcoholic,
        lateMinutes: eventAttendees.lateMinutes,
        excuse: eventAttendees.excuse,
        rejectedAt: eventAttendees.rejectedAt,
        joinedAt: eventAttendees.joinedAt,
      })
      .from(eventAttendees)
      .innerJoin(events, eq(events.id, eventAttendees.eventId))
      .where(eq(eventAttendees.userId, me)),
  messages: (me) =>
    db
      .select({
        id: eventMessages.id,
        eventId: eventMessages.eventId,
        eventTitle: events.title,
        text: eventMessages.text,
        sticker: eventMessages.sticker,
        locationCard: eventMessages.locationCard,
        isPinned: eventMessages.isPinned,
        createdAt: eventMessages.createdAt,
      })
      .from(eventMessages)
      .innerJoin(events, eq(events.id, eventMessages.eventId))
      .where(eq(eventMessages.senderId, me)),
  reactions: (me) =>
    db
      .select({ messageId: messageReactions.messageId, emoji: messageReactions.emoji })
      .from(messageReactions)
      .where(eq(messageReactions.userId, me)),
  pollsCreated: (me) =>
    db
      .select({
        id: polls.id,
        eventId: polls.eventId,
        question: polls.question,
        isOfficialCourt: polls.isOfficialCourt,
        createdAt: polls.createdAt,
      })
      .from(polls)
      .where(eq(polls.createdBy, me)),
  pollVotes: (me) =>
    db
      .select({ pollId: pollVotes.pollId, question: polls.question, option: pollOptions.label })
      .from(pollVotes)
      .innerJoin(polls, eq(polls.id, pollVotes.pollId))
      .innerJoin(pollOptions, eq(pollOptions.id, pollVotes.optionId))
      .where(eq(pollVotes.userId, me)),
  contributions: (me) =>
    db
      .select({
        id: contributions.id,
        eventId: contributions.eventId,
        eventTitle: events.title,
        item: contributions.item,
        category: contributions.category,
        status: contributions.status,
        createdAt: contributions.createdAt,
      })
      .from(contributions)
      .innerJoin(events, eq(events.id, contributions.eventId))
      .where(eq(contributions.assignedToUserId, me)),
  groupsCreated: (me) =>
    db
      .select({
        id: groups.id,
        name: groups.name,
        motto: groups.motto,
        city: groups.city,
        regularSchedule: groups.regularSchedule,
        createdAt: groups.createdAt,
      })
      .from(groups)
      .where(eq(groups.createdBy, me)),
  groupMemberships: (me) =>
    db
      .select({ groupId: groupMembers.groupId, groupName: groups.name, joinedAt: groupMembers.joinedAt })
      .from(groupMembers)
      .innerJoin(groups, eq(groups.id, groupMembers.groupId))
      .where(eq(groupMembers.userId, me)),
  quorumVotes: (me) =>
    db
      .select({
        slotId: quorumVotes.slotId,
        groupId: quorumSlots.groupId,
        label: quorumSlots.label,
        startsAt: quorumSlots.startsAt,
      })
      .from(quorumVotes)
      .innerJoin(quorumSlots, eq(quorumSlots.id, quorumVotes.slotId))
      .where(eq(quorumVotes.userId, me)),
  chroniclesAuthored: (me) =>
    db
      .select({
        id: chronicles.id,
        eventId: chronicles.eventId,
        groupId: chronicles.groupId,
        title: chronicles.title,
        city: chronicles.city,
        officialDecision: chronicles.officialDecision,
        story: chronicles.story,
        photoUrl: chronicles.photoUrl,
        visibility: chronicles.visibility,
        consentConfirmed: chronicles.consentConfirmed,
        createdAt: chronicles.createdAt,
      })
      .from(chronicles)
      .where(eq(chronicles.authorId, me)),
  chronicleTags: (me) =>
    db
      .select({
        chronicleId: chronicleTags.chronicleId,
        chronicleTitle: chronicles.title,
        consentGivenAt: chronicleTags.consentGivenAt,
      })
      .from(chronicleTags)
      .innerJoin(chronicles, eq(chronicles.id, chronicleTags.chronicleId))
      .where(eq(chronicleTags.userId, me)),
  chronicleLikes: (me) =>
    db
      .select({ chronicleId: chronicleLikes.chronicleId, chronicleTitle: chronicles.title })
      .from(chronicleLikes)
      .innerJoin(chronicles, eq(chronicles.id, chronicleLikes.chronicleId))
      .where(eq(chronicleLikes.userId, me)),
  wisdomAuthored: (me) =>
    db
      .select({
        id: wisdom.id,
        quote: wisdom.quote,
        context: wisdom.context,
        consentGiven: wisdom.consentGiven,
        sharedToGroup: wisdom.sharedToGroup,
        groupId: wisdom.groupId,
        createdAt: wisdom.createdAt,
      })
      .from(wisdom)
      .where(eq(wisdom.authorId, me)),
  wisdomAboutMe: (me) =>
    db
      .select({
        id: wisdom.id,
        quote: wisdom.quote,
        context: wisdom.context,
        consentGiven: wisdom.consentGiven,
        createdAt: wisdom.createdAt,
      })
      .from(wisdom)
      .where(eq(wisdom.quotedUserId, me)),
  notifications: (me) =>
    db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        body: notifications.body,
        eventId: notifications.eventId,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, me)),
  reportsFiled: (me) =>
    db
      .select({
        id: reports.id,
        targetType: reports.targetType,
        targetId: reports.targetId,
        reason: reports.reason,
        status: reports.status,
        handledAt: reports.handledAt,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(eq(reports.reporterId, me)),
  reportsHandled: (me) =>
    db
      .select({ id: reports.id, targetType: reports.targetType, status: reports.status, handledAt: reports.handledAt })
      .from(reports)
      .where(eq(reports.handledBy, me)),
  blocks: (me) =>
    db
      .select({ blockedId: blocks.blockedId, blockedNickname: users.nickname, createdAt: blocks.createdAt })
      .from(blocks)
      .innerJoin(users, eq(users.id, blocks.blockedId))
      .where(eq(blocks.blockerId, me)),
  pushSubscriptions: (me) =>
    db
      .select({ endpoint: pushSubscriptions.endpoint, createdAt: pushSubscriptions.createdAt })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, me)),
  aiUsage: (me) =>
    db
      .select({
        callType: aiTelemetry.callType,
        model: aiTelemetry.model,
        success: aiTelemetry.success,
        createdAt: aiTelemetry.createdAt,
      })
      .from(aiTelemetry)
      .where(eq(aiTelemetry.userId, me)),
  aiSettingsChanged: (me) =>
    db
      .select({ key: aiSettings.key, updatedAt: aiSettings.updatedAt })
      .from(aiSettings)
      .where(eq(aiSettings.updatedBy, me)),
};

const EXPORT_SECTIONS = Object.keys(SECTIONS) as ExportSection[];

/** Everything stored about the user: the profile row plus every section. */
export async function buildExport(user: UserRow): Promise<Record<string, unknown>> {
  const rows = await Promise.all(EXPORT_SECTIONS.map((section) => SECTIONS[section](user.id)));
  return {
    format: "hp1-gdpr-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: user,
    ...Object.fromEntries(EXPORT_SECTIONS.map((section, i) => [section, rows[i]])),
  };
}
