import { apiJson, createEvent, expect, feedIds, runId, test } from "../fixtures";

test("non-admins get 403 from the admin API and are sent away from the admin page", async ({ signIn }) => {
  const bob = await signIn("bob");
  expect((await apiJson(bob, "GET", "/api/admin/reports")).status).toBe(403);
  expect((await apiJson(bob, "POST", "/api/admin/reports/00000000-0000-4000-8000-000000000000", { action: "hide" })).status).toBe(403);
  await bob.goto("/admin/reports");
  await expect(bob).toHaveURL(/\/feed$/);
});

test("Bob reports Alice's event, the admin hides it, and it is gone for both", async ({ signIn }) => {
  const alice = await signIn("alice");
  const bob = await signIn("bob");
  const event = await createEvent(alice);
  const note = `E2E сигнал ${runId()}`;

  // Bob reports the event from its page.
  await bob.goto(`/events/${event.id}`);
  await bob.getByRole("button", { name: "Докладвай сбирка" }).click();
  const dialog = bob.getByRole("dialog", { name: "Докладвай за модерация" });
  await dialog.getByPlaceholder("Какво се случи?").fill(note);
  await dialog.getByRole("button", { name: "Изпрати сигнал" }).click();
  await expect(bob.getByText("Сигналът е изпратен. Модератор ще го прегледа.")).toBeVisible();

  // The admin (ADMIN_USER_IDS) hides it from the queue.
  const admin = await signIn("admin");
  expect((await apiJson<{ isAdmin: boolean }>(admin, "GET", "/api/me")).body.isAdmin).toBe(true);
  await admin.goto("/admin/reports");
  const item = admin.getByRole("listitem").filter({ hasText: note });
  await expect(item).toContainText(event.title);
  admin.once("dialog", (d) => void d.accept());
  await item.getByRole("button", { name: "Скрий" }).click();
  await expect(admin.getByText(/^Скрито\. Затворени сигнали: \d+\.$/)).toBeVisible();

  // Gone for the organiser and for Bob.
  for (const page of [alice, bob]) {
    expect((await apiJson(page, "GET", `/api/events/${event.id}`)).status).toBe(404);
    expect(await feedIds(page)).not.toContain(event.id);
  }
  await bob.goto(`/events/${event.id}`);
  await expect(bob.getByRole("heading", { name: "Сбирката не е намерена или е частна" })).toBeVisible();
});
