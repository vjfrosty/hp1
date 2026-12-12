import { apiJson, createEvent, expect, myId, test } from "../fixtures";
import { clerkBackend, ensureClerkUser, throwawayUser } from "../users";

test("delete account: signed out, gone at Clerk, and signing up again makes a new user", async ({ signIn }) => {
  const clerk = clerkBackend();
  const spec = throwawayUser("delete");
  const first = await ensureClerkUser(clerk, spec);
  const leftovers = [first.clerkId];

  try {
    const page = await signIn({ email: spec.email });
    const oldLocalId = await myId(page);
    const event = await createEvent(page);

    await page.goto("/profile");
    await page.getByRole("button", { name: "Изтрий профила и личните данни" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("ИЗТРИЙ");
    const deleted = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/me" && r.request().method() === "DELETE");
    await dialog.getByRole("button", { name: "Изтрий завинаги" }).click();
    expect((await deleted).status()).toBe(200);

    // Signed out and sent home.
    await expect(page).toHaveURL(/\/$/);
    await page.waitForFunction(() => window.Clerk?.loaded && !window.Clerk.user);
    expect((await page.request.get("/api/me")).status()).toBe(401);

    // Gone at Clerk: the Backend API answers 404.
    await expect(clerk.users.getUser(first.clerkId)).rejects.toMatchObject({ status: 404 });

    // The same email signs up again as a new user with a fresh local row.
    const again = await ensureClerkUser(clerk, spec);
    leftovers.push(again.clerkId);
    expect(again.clerkId).not.toBe(first.clerkId);
    const rejoined = await signIn({ email: spec.email }, { confirmAge: false });
    const me = await apiJson<{ id: string; ageConfirmed: boolean }>(rejoined, "GET", "/api/me");
    expect(me.status).toBe(200);
    expect(me.body.id).not.toBe(oldLocalId);
    expect(me.body.ageConfirmed).toBe(false);
    // The cleanup cancelled the deleted user's upcoming event.
    expect(await apiJson(rejoined, "GET", `/api/events/${event.id}`)).toMatchObject({ status: 200, body: { isCancelled: true } });
  } finally {
    for (const id of leftovers) await clerk.users.deleteUser(id).catch(() => undefined);
  }
});
