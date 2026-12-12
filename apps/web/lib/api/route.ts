import "server-only";

import { validate, type ApiErrorBody, type ApiErrorCode } from "@hp1/shared";
import type { z } from "zod";

/** JSON response that no cache (browser, CDN, service worker) may store. */
export function privateJson(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "private, no-store");
  return Response.json(data, { ...init, headers });
}

/**
 * Error body `{ error: code, message? }`. The client maps the code to Bulgarian
 * text; `message`, when given, must already be Bulgarian and is shown instead.
 */
export function errorJson(status: number, code: ApiErrorCode, message?: string, init: ResponseInit = {}): Response {
  const body: ApiErrorBody = message ? { error: code, message } : { error: code };
  return privateJson(body, { ...init, status });
}

export const badRequest = (message?: string) => errorJson(400, "invalid", message);
export const unauthorized = () => errorJson(401, "unauthorized");
export const forbidden = (message?: string) => errorJson(403, "forbidden", message);
export const ageRequired = () => errorJson(403, "age_required");
export const notFound = (message?: string) => errorJson(404, "not_found", message);
export const conflict = (message?: string) => errorJson(409, "conflict", message);
export const authNotConfigured = () => errorJson(503, "auth_not_configured");

/** Parses and validates a JSON body. Returns the data or a 400 response. */
export async function parseBody<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: Response }> {
  const result = validate(schema, await req.json().catch(() => undefined));
  return result.ok ? result : { ok: false, response: badRequest(result.message) };
}

/** Validates a uuid route param; null when malformed (answer 404). */
export function uuidParam(value: string): string | null {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
}
