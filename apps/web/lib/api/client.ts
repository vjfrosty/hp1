/**
 * Same-origin fetch helpers. Clerk's session cookie travels with every request,
 * so no bearer token is needed for the web app.
 */
import { isApiErrorCode, type ApiErrorCode } from "@hp1/shared";

/** Bulgarian text for every server error code. The one place codes become words. */
export const ERROR_TEXT: Record<ApiErrorCode, string> = {
  unauthorized: "Сесията ви изтече. Влезте отново, за да продължите.",
  auth_not_configured: "Входът временно не работи. Опитайте по-късно.",
  age_required: "Първо потвърдете, че сте навършили 18 години.",
  forbidden: "Нямате права за това действие.",
  not_found: "Не е намерено.",
  conflict: "Някой току-що промени това. Опреснете и опитайте отново.",
  invalid: "Невалидни данни. Проверете полетата.",
  rate_limited: "Твърде много опити. Изчакайте малко и опитайте отново.",
};

export const OFFLINE_TEXT = "Няма връзка. Офлайн можете само да разглеждате. Опитайте отново, когато сте онлайн.";

/**
 * Text to show for a failed response: the server's Bulgarian `message` if it
 * sent one, else the text for its code, else a generic line with the status.
 */
export function errorText(status: number, body: unknown): string {
  const { error, message } = (typeof body === "object" && body !== null ? body : {}) as { error?: unknown; message?: unknown };
  if (typeof message === "string" && message) return message;
  if (isApiErrorCode(error)) return ERROR_TEXT[error];
  return `Грешка ${status}. Опитайте отново.`;
}

/** A 401: the one failure a user fixes by signing in again (DentAnnotate pattern). */
export class SessionExpiredError extends Error {
  readonly status = 401;
  constructor() {
    super(ERROR_TEXT.unauthorized);
    this.name = "SessionExpiredError";
  }
}

export function isSessionExpired(error: unknown): error is SessionExpiredError {
  return error instanceof SessionExpiredError;
}

/** No network. Writes are never queued (AGENTS.md rule 11), so the user retries by hand. */
export class OfflineError extends Error {
  constructor() {
    super(OFFLINE_TEXT);
    this.name = "OfflineError";
  }
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | null,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function failure(response: Response): Promise<Error> {
  // 403 is deliberately not a session error: signing in again does not fix it.
  if (response.status === 401) return new SessionExpiredError();
  const body: unknown = await response.json().catch(() => null);
  const code = (body as { error?: unknown } | null)?.error;
  return new ApiError(response.status, isApiErrorCode(code) ? code : null, errorText(response.status, body));
}

/** fetch() that turns a network failure (offline, DNS, dropped connection) into OfflineError. */
async function request(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch {
    throw new OfflineError();
  }
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await request(path, { cache: "no-store" });
  if (!response.ok) throw await failure(response);
  return (await response.json()) as T;
}

/** A file download (e.g. the GDPR export), with the same error mapping as getJson. */
export async function getBlob(path: string): Promise<Blob> {
  const response = await request(path, { cache: "no-store" });
  if (!response.ok) throw await failure(response);
  return response.blob();
}

export async function sendJson<T>(path: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<T> {
  // Offline is read-only: fail now rather than send a write the user has forgotten about.
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new OfflineError();
  const response = await request(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response);
  return (await response.json()) as T;
}
