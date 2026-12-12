// Shared fixtures: one signed-in browser context per user, plus API helpers
// that ride on that context's Clerk session cookie.
import { clerk } from "@clerk/testing/playwright";
import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

import { e2eUsers, type E2EUserKey } from "./users";

export { expect };

type Who = E2EUserKey | { email: string };

export interface SignInOptions {
  /** Record the 18+ confirmation through the API (default true). */
  confirmAge?: boolean;
}

type Fixtures = {
  /** A new browser context signed in as `who`, opened on the landing page. */
  signIn: (who: Who, options?: SignInOptions) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  signIn: async ({ browser, baseURL, serviceWorkers }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async (who, { confirmAge = true } = {}) => {
      const email = typeof who === "string" ? e2eUsers()[who].email : who.email;
      const context = await browser.newContext({ baseURL, serviceWorkers, locale: "bg-BG", timezoneId: "Europe/Sofia" });
      contexts.push(context);
      const page = await context.newPage();
      await page.goto("/");
      await clerk.signIn({ page, emailAddress: email });
      if (confirmAge) {
        const res = await page.request.post("/api/me/age-confirmation", { data: { confirmed: true } });
        expect(res.status(), "age confirmation").toBe(200);
      }
      return page;
    });
    for (const context of contexts) await context.close();
  },
});

/** A unique suffix for titles and names, so reruns on the same database never collide. */
export function runId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export async function apiJson<T>(page: Page, method: "GET" | "POST" | "PATCH" | "DELETE", path: string, data?: unknown): Promise<{ status: number; body: T }> {
  const res = await page.request.fetch(path, { method, data });
  const body = (await res.json().catch(() => null)) as T;
  return { status: res.status(), body };
}

export interface EventJson {
  id: string;
  title: string;
  inviteCode?: string | null;
  exactAddress?: string;
  myStatus: string | null;
}

/** POST /api/events as the page's user: a public event in София two days from now. */
export async function createEvent(page: Page, overrides: Record<string, unknown> = {}): Promise<EventJson> {
  const input = {
    title: `E2E сбирка ${runId()}`,
    startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    city: "София",
    neighborhood: "Лозенец",
    venueName: "Механа E2E",
    exactAddress: `ул. Тестова ${runId()}`,
    venueType: "механа",
    maxAttendees: 6,
    ...overrides,
  };
  const { status, body } = await apiJson<EventJson>(page, "POST", "/api/events", input);
  expect(status, "create event").toBe(201);
  return body;
}

export async function myId(page: Page): Promise<string> {
  const { status, body } = await apiJson<{ id: string }>(page, "GET", "/api/me");
  expect(status).toBe(200);
  return body.id;
}

/** The ids in Bob's (or anyone's) feed for София, straight from the API. */
export async function feedIds(page: Page): Promise<string[]> {
  const { status, body } = await apiJson<EventJson[]>(page, "GET", `/api/events?scope=feed&city=${encodeURIComponent("София")}`);
  expect(status).toBe(200);
  return body.map((e) => e.id);
}
