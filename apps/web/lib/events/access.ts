import type { RSVPStatus } from "@hp1/shared";

/** What the server knows about one viewer's relation to one event. */
export interface ViewerContext {
  viewerId: string;
  organizerId: string;
  isPrivate: boolean;
  friendsOnly: boolean;
  /** Viewer's own RSVP row status, if any. */
  myStatus: RSVPStatus | null;
  /** Viewer is a member of the event's group. */
  isGroupMember: boolean;
  /** Request came through the event's invite code. */
  viaInvite: boolean;
  /** Viewer and organiser block each other (either direction). */
  blocked: boolean;
}

/**
 * May the viewer see this event at all? Private and friends-only events are
 * hidden from the feed and radar for non-members (AGENTS.md rule 4).
 */
export function canViewEvent(c: ViewerContext): boolean {
  if (c.viewerId === c.organizerId) return true;
  if (c.blocked) return false;
  if (c.myStatus !== null) return true;
  if (c.viaInvite) return true;
  if (c.friendsOnly) return c.isGroupMember;
  return !c.isPrivate;
}

/**
 * Did the invite code decide what this viewer gets? True when access failed
 * even with the code (`null`: wrong code, unknown or hidden event) or when only
 * the code grants it. Only these lookups count against the invite rate limit;
 * refetches by the organiser, an RSVP'd viewer, a group member or anyone on a
 * public event keep the code in the URL but test nothing.
 */
export function inviteDecidesAccess(c: ViewerContext | null): boolean {
  return c === null || !canViewEvent({ ...c, viaInvite: false });
}

/** May the viewer see exact_address, the attendee list and the chat? */
export function canSeePrivateDetails(c: Pick<ViewerContext, "viewerId" | "organizerId" | "myStatus">): boolean {
  return c.viewerId === c.organizerId || c.myStatus === "confirmed";
}

/** May the viewer RSVP? Same as view, minus blocks (already in canViewEvent). */
export function canRsvp(c: ViewerContext, isCancelled: boolean): boolean {
  return !isCancelled && c.viewerId !== c.organizerId && canViewEvent(c);
}
