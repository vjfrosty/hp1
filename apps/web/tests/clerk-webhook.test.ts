/**
 * POST /api/webhooks/clerk accepts only Svix-signed payloads. The signature is
 * built here from the documented Svix scheme (HMAC-SHA256 over
 * "<svix-id>.<svix-timestamp>.<body>", keyed by the base64 part of
 * "whsec_…"), independently of the verifier under test.
 */
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { register } from "node:module";
import { test } from "node:test";

// `server-only` throws outside a React Server build; the route's helpers import it.
register(
  "data:text/javascript," +
    encodeURIComponent(
      `export async function resolve(s, c, next) {
        return s === "server-only" ? { url: "data:text/javascript,", shortCircuit: true } : next(s, c);
      }`,
    ),
);

const secretBytes = randomBytes(24);
process.env.CLERK_WEBHOOK_SIGNING_SECRET = `whsec_${secretBytes.toString("base64")}`;
const { POST } = await import("../app/api/webhooks/clerk/route.ts");

/** An event type the handler acknowledges without touching the database. */
const payload = JSON.stringify({ type: "session.created", object: "event", data: { id: "sess_e2e" } });

function signedRequest(body: string, { key = secretBytes, timestamp = Math.floor(Date.now() / 1000) } = {}): Request {
  const id = `msg_${randomBytes(8).toString("hex")}`;
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request("http://localhost/api/webhooks/clerk", {
    method: "POST",
    headers: { "content-type": "application/json", "svix-id": id, "svix-timestamp": String(timestamp), "svix-signature": `v1,${signature}` },
    body,
  });
}

// The route's type is NextRequest; it only reads the standard Request surface.
const call = (req: Request) => POST(req as Parameters<typeof POST>[0]);

test("clerk webhook: a correctly signed payload is accepted", async () => {
  const res = await call(signedRequest(payload));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { received: true });
});

test("clerk webhook: a tampered body is rejected", async () => {
  const req = signedRequest(payload);
  const tampered = new Request(req, { body: payload.replace("sess_e2e", "sess_evil") });
  assert.equal((await call(tampered)).status, 400);
});

test("clerk webhook: a signature from another secret is rejected", async () => {
  assert.equal((await call(signedRequest(payload, { key: randomBytes(24) }))).status, 400);
});

test("clerk webhook: a replayed (stale) signature is rejected", async () => {
  assert.equal((await call(signedRequest(payload, { timestamp: Math.floor(Date.now() / 1000) - 3600 }))).status, 400);
});

test("clerk webhook: missing Svix headers are rejected", async () => {
  const res = await call(new Request("http://localhost/api/webhooks/clerk", { method: "POST", body: payload }));
  assert.equal(res.status, 400);
});
