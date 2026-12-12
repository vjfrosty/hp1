import type { Request } from "@playwright/test";

import { apiJson, createEvent, expect, test } from "../fixtures";

// The production service worker stays in the loop: it must not queue the write either.
test.use({ serviceWorkers: "allow" });

const OFFLINE_TEXT = "Няма връзка. Офлайн можете само да разглеждате. Опитайте отново, когато сте онлайн.";

test("offline RSVP shows the Bulgarian offline error and is not replayed on reconnect", async ({ signIn }) => {
  const alice = await signIn("alice");
  const event = await createEvent(alice);
  const bob = await signIn("bob");

  const rsvpRequests: Request[] = [];
  bob.context().on("request", (req) => {
    if (req.method() === "POST" && new URL(req.url()).pathname === `/api/events/${event.id}/rsvp`) rsvpRequests.push(req);
  });

  await bob.goto(`/events/${event.id}`);
  const join = bob.getByRole("button", { name: "Идвам!", exact: true });
  await expect(join).toBeEnabled();
  const swReady = await bob.evaluate(() =>
    Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 15_000))]),
  );
  expect(swReady, "service worker active").toBe(true);

  await bob.context().setOffline(true);
  await join.click();
  await expect(bob.getByText(OFFLINE_TEXT)).toBeVisible();

  // Back online, SerwistProvider (reloadOnOnline) reloads the page. Give a
  // queued write every chance to replay: the reload, refetches, the 4 s polls.
  const reloaded = bob.waitForEvent("load");
  await bob.context().setOffline(false);
  await reloaded;
  await bob.waitForTimeout(6_000);
  expect(rsvpRequests).toHaveLength(0);
  expect((await apiJson<{ myStatus: string | null }>(bob, "GET", `/api/events/${event.id}`)).body.myStatus).toBeNull();

  // Control: online, the same click sends exactly one RSVP, and the listener sees it.
  await join.click();
  await expect(bob.getByRole("button", { name: "Идвам! (Потвърдено ✓)" })).toBeVisible();
  expect(rsvpRequests).toHaveLength(1);
});
