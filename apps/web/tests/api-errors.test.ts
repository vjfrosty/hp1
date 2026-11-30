import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { API_ERROR_CODES, IMAGE_URL_ERROR, createEventSchema, validate } from "../../../packages/shared/src/index.ts";
import {
  ApiError,
  ERROR_TEXT,
  OFFLINE_TEXT,
  OfflineError,
  SessionExpiredError,
  errorText,
  getJson,
  sendJson,
} from "../lib/api/client.ts";

const CYRILLIC = /[Ѐ-ӿ]/;
const validEvent = {
  title: "Петъчна маса",
  startsAt: new Date(Date.now() + 86_400_000).toISOString(),
  city: "София",
  neighborhood: "Лозенец",
  venueType: "механа",
  maxAttendees: 6,
};
const realFetch = globalThis.fetch;
const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function respond(status: number, body: unknown) {
  globalThis.fetch = (async () => Response.json(body, { status })) as typeof fetch;
}

function setOnline(onLine: boolean) {
  Object.defineProperty(globalThis, "navigator", { value: { onLine }, configurable: true });
}

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
});

test("every server error code has Bulgarian text", () => {
  assert.deepEqual(Object.keys(ERROR_TEXT).sort(), [...API_ERROR_CODES].sort());
  for (const code of API_ERROR_CODES) assert.match(ERROR_TEXT[code], CYRILLIC, code);
});

test("errorText: server message, then code, then status", () => {
  assert.equal(errorText(409, { error: "conflict", message: "Сбирката е отменена" }), "Сбирката е отменена");
  assert.equal(errorText(429, { error: "rate_limited" }), ERROR_TEXT.rate_limited);
  assert.equal(errorText(403, { error: "age_required" }), ERROR_TEXT.age_required);
  assert.equal(errorText(500, { error: "Something English" }), "Грешка 500. Опитайте отново.");
  assert.equal(errorText(502, null), "Грешка 502. Опитайте отново.");
});

test("validate: our Bulgarian schema messages pass through, zod's English defaults do not", () => {
  const past = { ...validEvent, startsAt: "2020-01-01T19:00:00+02:00" };
  assert.deepEqual(validate(createEventSchema, past), { ok: false, message: "Сбирката трябва да е в бъдещето" });
  assert.deepEqual(validate(createEventSchema, { ...validEvent, coverImageUrl: "https://tracker.example/p.gif" }), {
    ok: false,
    message: IMAGE_URL_ERROR,
  });
  // Wrong type and missing body: zod's own text ("Invalid input: expected string…") is dropped.
  assert.deepEqual(validate(createEventSchema, { ...validEvent, title: 42 }), { ok: false });
  assert.deepEqual(validate(createEventSchema, undefined), { ok: false });
  assert.equal(validate(createEventSchema, validEvent).ok, true);
});

test("sendJson maps a coded error to ApiError with Bulgarian text and the status", async () => {
  setOnline(true);
  respond(429, { error: "rate_limited" });
  await assert.rejects(sendJson("/api/x", "POST", {}), (err: unknown) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.status, 429);
    assert.equal(err.code, "rate_limited");
    assert.equal(err.message, ERROR_TEXT.rate_limited);
    return true;
  });
  respond(400, { error: "invalid", message: "Сбирката трябва да е в бъдещето" });
  await assert.rejects(sendJson("/api/x", "POST", {}), { message: "Сбирката трябва да е в бъдещето" });
});

test("401 becomes SessionExpiredError (sign-in prompt), 403 does not", async () => {
  respond(401, { error: "unauthorized" });
  await assert.rejects(getJson("/api/me"), SessionExpiredError);
  respond(403, { error: "forbidden" });
  await assert.rejects(getJson("/api/me"), (err: unknown) => err instanceof ApiError && err.status === 403);
});

test("offline writes fail fast and never reach the network", async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return Response.json({});
  }) as typeof fetch;
  setOnline(false);
  await assert.rejects(sendJson("/api/events/1/rsvp", "POST", { status: "confirmed" }), OfflineError);
  assert.equal(calls, 0);
});

test("a network failure is reported as offline in Bulgarian", async () => {
  setOnline(true);
  globalThis.fetch = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  await assert.rejects(sendJson("/api/x", "POST", {}), { name: "OfflineError", message: OFFLINE_TEXT });
});
