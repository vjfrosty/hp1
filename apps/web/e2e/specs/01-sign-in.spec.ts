import { resetAgeConfirmation } from "../db";
import { apiJson, createEvent, expect, test } from "../fixtures";
import { e2eUsers } from "../users";

test("signed out: pages redirect to sign-in and the API answers 401", async ({ page }) => {
  await page.goto("/feed");
  await expect(page).toHaveURL(/\/sign-in/);
  expect((await page.request.get("/api/me")).status()).toBe(401);
});

test("sign-in, then the age gate blocks writes until the user confirms 18+", async ({ signIn }) => {
  const alice = e2eUsers().alice;
  await resetAgeConfirmation(alice.clerkId);
  const page = await signIn("alice", { confirmAge: false });

  await page.goto("/feed");
  const gate = page.getByRole("dialog", { name: "Не е важно колко е ракията. Важно е кой е на масата." });
  await expect(gate).toBeVisible();

  // The server refuses a write before the confirmation, whatever the UI shows.
  const early = await apiJson<{ error: string }>(page, "POST", "/api/events", {});
  expect(early).toEqual({ status: 403, body: expect.objectContaining({ error: "age_required" }) });

  await gate.getByRole("button", { name: /Потвърждавам, че имам 18\+ години/ }).click();
  await expect(gate).toBeHidden();

  const me = await apiJson<{ nickname: string; ageConfirmed: boolean; isAdmin: boolean }>(page, "GET", "/api/me");
  expect(me.body).toMatchObject({ nickname: alice.nickname, ageConfirmed: true, isAdmin: false });

  // The flag lives on the server: after a reload the gate stays closed once /api/me answers.
  const meLoaded = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/me" && r.ok());
  await page.reload();
  await meLoaded;
  await expect(gate).toBeHidden();
  await createEvent(page);
});
