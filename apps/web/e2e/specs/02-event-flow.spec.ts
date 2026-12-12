import type { Page, Response } from "@playwright/test";

import { expect, runId, test, type EventJson } from "../fixtures";
import { e2eUsers } from "../users";

/** Every GET /api/events/<id> body this page receives, as raw text. */
function recordEventResponses(page: Page, eventId: () => string | undefined): Promise<string>[] {
  const bodies: Promise<string>[] = [];
  page.on("response", (res: Response) => {
    const id = eventId();
    if (id && res.request().method() === "GET" && new URL(res.url()).pathname === `/api/events/${id}`) {
      bodies.push(res.text());
    }
  });
  return bodies;
}

test("private manual-approval event: invite, request, approve, chat; the address only after approval", async ({ signIn }) => {
  const { bob } = e2eUsers();
  const title = `E2E частна ${runId()}`;
  const address = `ул. Тайна ${runId()}, вход Б`;
  const alice = await signIn("alice");

  // Alice creates the event through the form.
  await alice.goto("/events/new");
  await alice.getByLabel("1. Име на събитието").fill(title);
  const day = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Sofia" });
  await alice.locator("#ev-date").fill(day);
  await alice.locator("#ev-city").selectOption("София");
  await alice.getByLabel(/Точен адрес/).fill(address);
  await alice.getByLabel(/Частна сбирка/).check();
  const created = alice.waitForResponse((r) => new URL(r.url()).pathname === "/api/events" && r.request().method() === "POST");
  await alice.getByRole("button", { name: "Свикай дружината" }).click();
  const createdRes = await created;
  expect(createdRes.status()).toBe(201);
  const event = (await createdRes.json()) as EventJson & { manualApproval: boolean; isPrivate: boolean };
  expect(event).toMatchObject({ title, exactAddress: address, isPrivate: true, manualApproval: true });
  expect(event.inviteCode).toBeTruthy();
  await expect(alice).toHaveURL(new RegExp(`/events/${event.id}$`));

  // Bob follows the invite link and asks to join.
  const bobPage = await signIn("bob");
  const bobBodies = recordEventResponses(bobPage, () => event.id);
  await bobPage.goto(`/i/${event.inviteCode}`);
  await expect(bobPage.getByRole("heading", { name: title })).toBeVisible();
  await bobPage.getByRole("link", { name: "Виж поканата" }).click();
  await expect(bobPage).toHaveURL(new RegExp(`/events/${event.id}\\?invite=`));

  const rsvp = bobPage.waitForResponse((r) => r.url().endsWith(`/api/events/${event.id}/rsvp`));
  await bobPage.getByRole("button", { name: "Заяви участие" }).click();
  const rsvpRes = await rsvp;
  expect(rsvpRes.status()).toBe(200);
  const rsvpText = await rsvpRes.text();
  expect(JSON.parse(rsvpText)).toMatchObject({ myStatus: "pending_approval" });
  await expect(bobPage.getByRole("button", { name: "Заявката чака одобрение" })).toBeVisible();

  // Before approval: no response Bob received carries the address.
  await bobPage.reload();
  await expect(bobPage.getByRole("button", { name: "Заявката чака одобрение" })).toBeVisible();
  const before = await Promise.all(bobBodies.splice(0));
  expect(before.length).toBeGreaterThan(0);
  for (const text of [...before, rsvpText]) {
    expect(text).not.toContain(address);
    expect(JSON.parse(text).exactAddress ?? "").toBe("");
  }
  await expect(bobPage.getByText(address)).toHaveCount(0);

  // Alice approves Bob.
  await alice.reload();
  const pendingRow = alice.locator("div", { has: alice.getByText(bob.nickname, { exact: true }) }).filter({
    has: alice.getByRole("button", { name: "Одобри" }),
  });
  const approved = alice.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/api/events/${event.id}/attendees/`));
  await pendingRow.last().getByRole("button", { name: "Одобри" }).click();
  expect((await approved).status()).toBe(200);

  // After approval Bob's event response carries the address, and the page shows it.
  await bobPage.reload();
  await expect(bobPage.getByText(address)).toBeVisible();
  const after = (await Promise.all(bobBodies.splice(0))).map((t) => JSON.parse(t) as EventJson);
  expect(after.at(-1)).toMatchObject({ myStatus: "confirmed", exactAddress: address });

  // Both chat.
  const bobLine = `Здравей от Боб ${runId()}`;
  const aliceLine = `Добре дошъл, Боб ${runId()}`;
  await bobPage.getByRole("tab", { name: "Казанът къкри" }).click();
  await bobPage.getByRole("textbox", { name: "Съобщение" }).fill(bobLine);
  await bobPage.getByRole("textbox", { name: "Съобщение" }).press("Enter");
  await expect(bobPage.getByText(bobLine)).toBeVisible();

  await alice.getByRole("tab", { name: "Казанът къкри" }).click();
  await expect(alice.getByText(bobLine)).toBeVisible();
  await alice.getByRole("textbox", { name: "Съобщение" }).fill(aliceLine);
  await alice.getByRole("textbox", { name: "Съобщение" }).press("Enter");
  await expect(alice.getByText(aliceLine)).toBeVisible();
  // Bob's chat polls every few seconds.
  await expect(bobPage.getByText(aliceLine)).toBeVisible({ timeout: 20_000 });
});
