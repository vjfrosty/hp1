import { apiJson, expect, runId, test } from "../fixtures";

test("joining a group needs its invite code; Alice's invite link lets Bob in", async ({ signIn }) => {
  const alice = await signIn("alice");
  const created = await apiJson<{ id: string; name: string; inviteCode?: string; isMember: boolean }>(alice, "POST", "/api/groups", {
    name: `E2E дружина ${runId()}`,
    city: "София",
  });
  expect(created.status).toBe(201);
  const group = created.body;
  expect(group.isMember).toBe(true);
  expect(group.inviteCode).toBeTruthy();

  const bob = await signIn("bob");
  // The API refuses a join without the code, or with a wrong one.
  expect((await apiJson(bob, "POST", `/api/groups/${group.id}/membership`, {})).status).toBe(403);
  expect((await apiJson(bob, "POST", `/api/groups/${group.id}/membership`, { code: "wrongcode1234" })).status).toBe(403);

  // In the UI a wrong code shows the server's Bulgarian error and Bob stays outside.
  await bob.goto(`/groups/${group.id}`);
  await bob.getByRole("button", { name: "Присъедини се" }).click();
  await bob.getByLabel("Код или линк за покана от член на дружината").fill("wrongcode1234");
  await bob.getByRole("button", { name: "Влез с кода" }).click();
  await expect(bob.getByText("Невалиден код за покана")).toBeVisible();
  expect((await apiJson<{ isMember: boolean }>(bob, "GET", `/api/groups/${group.id}`)).body.isMember).toBe(false);

  // Alice's invite link fills the code in; one tap joins.
  await bob.goto(`/groups/join?code=${encodeURIComponent(group.inviteCode!)}`);
  await bob.getByRole("button", { name: "Влез с кода" }).click();
  await expect(bob).toHaveURL(new RegExp(`/groups/${group.id}$`));
  await expect(bob.getByRole("button", { name: "Член си ✓" })).toBeVisible();
  expect((await apiJson<{ isMember: boolean }>(bob, "GET", `/api/groups/${group.id}`)).body.isMember).toBe(true);
});
