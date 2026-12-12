/** Group invite links. Pure, so the groups UI and the tests share it. */

/** The link a member shares: opens /groups/join with the code filled in. */
export function groupInviteUrl(origin: string, code: string): string {
  return `${origin}/groups/join?code=${encodeURIComponent(code)}`;
}

/**
 * The code from what a user pasted: the bare code or a whole invite link.
 * Returns "" when nothing usable is there.
 */
export function inviteCodeFromInput(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  try {
    const fromLink = new URL(trimmed).searchParams.get("code");
    if (fromLink !== null) return fromLink.trim();
  } catch {
    // Not a URL: treat it as the code itself.
  }
  return trimmed;
}
