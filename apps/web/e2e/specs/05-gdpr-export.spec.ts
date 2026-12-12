import { readFile } from "node:fs/promises";

import { createEvent, expect, myId, test } from "../fixtures";
import { e2eUsers } from "../users";

test("GDPR export downloads rakien-pasport-gdpr-export.json with the user's own data", async ({ signIn }) => {
  const { alice, bob } = e2eUsers();
  const page = await signIn("alice");
  const event = await createEvent(page);
  const localId = await myId(page);

  await page.goto("/profile");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Изтегли моите данни (GDPR JSON)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("rakien-pasport-gdpr-export.json");

  const text = await readFile(await file.path(), "utf8");
  const data = JSON.parse(text) as {
    format: string;
    profile: { id: string; clerkUserId: string; nickname: string };
    eventsOrganised: { id: string; title: string }[];
  };
  expect(data.format).toBe("hp1-gdpr-export");
  expect(data.profile).toMatchObject({ id: localId, clerkUserId: alice.clerkId, nickname: alice.nickname });
  expect(data.eventsOrganised.map((e) => e.title)).toContain(event.title);
  // Another user's Clerk id never appears in Alice's export.
  expect(text).not.toContain(bob.clerkId);
});
