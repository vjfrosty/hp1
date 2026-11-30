import { JoinGroupView } from "@/components/groups/join-group-view";

export const metadata = { title: "Покана за дружина — АЙДЕ ПО ЕДНА!" };

/** /groups/join?code=… — the link a member shares (components/groups/invite-code.ts). */
export default async function JoinGroupPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  return <JoinGroupView code={typeof code === "string" ? code : ""} />;
}
