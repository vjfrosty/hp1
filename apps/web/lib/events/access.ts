import type { RSVPStatus } from "@hp1/shared";

/** What the server knows about one viewer's relation to one event. */
export interface ViewerContext {
  viewerId: string;
  organizerId: string;
  isPrivate: boolean;
  friendsOnly: boolean;
  /** Viewer's own RSVP row status, if any. */
  myStatus: RSVPStatus | null;
  /** The organiser rejected the viewer's request (event_attendees.rejected_at). Final. */
  rejected: boolean;
  /** Viewer is a member of the event's group. */
  isGroupMember: boolean;
  /** Request came through the event's invite code. */
  viaInvite: boolean;
  /** Viewer and organiser block each other (either direction). */
  blocked: boolean;
}

/**
 * An RSVP row that still opens a private or friends-only event: not declined
 * and not rejected. A declined or rejected viewer needs the invite code (or
 * group membership) again.
 */
export function isActiveRsvp(myStatus: RSVPStatus | null, rejected: boolean): boolean {
  return myStatus !== null && myStatus !== "declined" && !rejected;
}

/**
 * May the viewer see this event at all? Private and friends-only events are
 * hidden from the feed and radar for non-members (AGENTS.md rule 6).
 */
export function canViewEvent(c: ViewerContext): boolean {
  if (c.viewerId === c.organizerId) return true;
  if (c.blocked) return false;
  if (c.viaInvite || isActiveRsvp(c.myStatus, c.rejected)) return true;
  if (c.friendsOnly) return c.isGroupMember;
  return !c.isPrivate;
}

/** May the viewer see exact_address, the attendee list and the chat? */
export function canSeePrivateDetails(c: Pick<ViewerContext, "viewerId" | "organizerId" | "myStatus">): boolean {
  return c.viewerId === c.organizerId || c.myStatus === "confirmed";
}

/** May the viewer RSVP? Same as view, except a rejected viewer may not re-request. */
export function canRsvp(c: ViewerContext, isCancelled: boolean): boolean {
  return !isCancelled && c.viewerId !== c.organizerId && !c.rejected && canViewEvent(c);
}
