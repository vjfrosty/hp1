import type { z } from 'zod';

/**
 * Stable error codes for every API error body: `{ error: ApiErrorCode, message?: string }`.
 * The server picks the code; the client turns it into Bulgarian text. `message`
 * is optional extra detail and is always Bulgarian when present.
 */
export const API_ERROR_CODES = [
  'unauthorized',
  'auth_not_configured',
  'age_required',
  'forbidden',
  'not_found',
  'conflict',
  'invalid',
  'rate_limited',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  error: ApiErrorCode;
  message?: string;
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}

/** Marks zod's built-in (English) messages so they never reach users. */
const BUILT_IN = '\u0000built-in';

/**
 * safeParse for an API boundary. On failure, `message` is the first issue's
 * text only when the schema set it (our schemas write Bulgarian); zod's own
 * English defaults are dropped so the client shows the text for `invalid`.
 */
export function validate<S extends z.ZodType>(
  schema: S,
  raw: unknown,
): { ok: true; data: z.infer<S> } | { ok: false; message?: string } {
  // A message set on the schema wins over this per-parse map (zod 4 precedence).
  const parsed = schema.safeParse(raw, { error: () => BUILT_IN });
  if (parsed.success) return { ok: true, data: parsed.data };
  const message = parsed.error.issues[0]?.message;
  return message && message !== BUILT_IN ? { ok: false, message } : { ok: false };
}
