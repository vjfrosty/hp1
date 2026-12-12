import { apiJson, createEvent, expect, feedIds, myId, test } from "../fixtures";
import { e2eUsers } from "../users";

test("a block hides each side's events from the other, in the feed and on the detail route", async ({ signIn }) => {
  const { bob } = e2eUsers();
  const alice = await signIn("alice");
  const bobPage = await signIn("bob");
  const bobId = await myId(bobPage);

  const aliceEvent = await createEvent(alice);
  const bobEvent = await createEvent(bobPage);

  // Control: before the block each sees the other's event.
  expect(await feedIds(bobPage)).toContain(aliceEvent.id);
  expect(await feedIds(alice)).toContain(bobEvent.id);
  await bobPage.goto("/feed");
  await expect(bobPage.getByText(aliceEvent.title)).toBeVisible();

  // Bob joins, so Alice sees him at her table and blocks him from there.
  expect((await apiJson(bobPage, "POST", `/api/events/${aliceEvent.id}/rsvp`, { status: "confirmed" })).status).toBe(200);
  await alice.goto(`/events/${aliceEvent.id}`);
  alice.once("dialog", (dialog) => void dialog.accept());
  await alice.getByRole("button", { name: `Блокирай ${bob.nickname}` }).click();
  await expect(alice.getByText(`${bob.nickname} е блокиран.`)).toBeVisible();

  try {
    // Bob no longer sees Alice's event: not in the feed, 404 on the detail.
    expect(await feedIds(bobPage)).not.toContain(aliceEvent.id);
    expect((await apiJson(bobPage, "GET", `/api/events/${aliceEvent.id}`)).status).toBe(404);
    const feedLoaded = bobPage.waitForResponse((r) => new URL(r.url()).pathname === "/api/events" && r.ok());
    await bobPage.goto("/feed");
    await feedLoaded;
    await expect(bobPage.getByText(aliceEvent.title)).toHaveCount(0);
    await bobPage.goto(`/events/${aliceEvent.id}`);
    await expect(bobPage.getByRole("heading", { name: "Сбирката не е намерена или е частна" })).toBeVisible();

    // And the other direction: Alice no longer sees Bob's event.
    expect(await feedIds(alice)).not.toContain(bobEvent.id);
    expect((await apiJson(alice, "GET", `/api/events/${bobEvent.id}`)).status).toBe(404);
  } finally {
    // Other specs need Alice and Bob unblocked.
    expect((await apiJson(alice, "DELETE", `/api/blocks/${bobId}`)).status).toBe(200);
  }
});
