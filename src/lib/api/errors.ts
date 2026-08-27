/**
 * Typed error for every failure that can come out of `apiFetch` — a backend
 * error response, a proxy failure, a timeout, or a network error. Callers
 * only ever need to catch `ApiError` and read `.status` / `.message`.
 *
 * The backend's error body is bimodal:
 *   - most 4xx:  { "detail": "Incorrect email or password." }
 *   - 422:       { "detail": [{ loc, msg, type }, ...] }
 * `toApiError` normalizes both into the same flat `.message`, while keeping
 * the structured 422 issues on `.issues` for later per-field form binding.
 *
 * `.message` is raw English straight from the backend — don't render it
 * directly in UI. Map `.status` to a translated key and keep `.message` for
 * logs/dev until there's a proper i18n error mapping.
 */

export type ValidationIssue = {
  loc: (string | number)[];
  msg: string;
  type: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly issues?: ValidationIssue[];
  readonly body?: unknown;

  constructor(
    status: number,
    message: string,
    options?: {issues?: ValidationIssue[]; body?: unknown},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.issues = options?.issues;
    this.body = options?.body;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError || (value as {name?: unknown})?.name === 'ApiError';
}

const MAX_ISSUES_IN_MESSAGE = 5;

function flattenIssues(issues: ValidationIssue[]): string {
  const parts = issues.slice(0, MAX_ISSUES_IN_MESSAGE).map((issue) => {
    // Drop the leading 'body' / 'query' / 'path' marker — it's not useful
    // to a caller, just the field name (if any) after it.
    const field = issue.loc.slice(1).join('.');
    return field ? `${field}: ${issue.msg}` : issue.msg;
  });
  if (issues.length > MAX_ISSUES_IN_MESSAGE) {
    parts.push(`and ${issues.length - MAX_ISSUES_IN_MESSAGE} more`);
  }
  return parts.join('; ');
}

const MAX_RAW_MESSAGE_LENGTH = 200;

/**
 * Turn a non-2xx `Response` into an `ApiError`. Reads the body as text first
 * and parses it manually — never call `response.json()` directly here, since
 * an HTML error page (a 502 from some intermediary, say) throws an opaque
 * `SyntaxError` and loses the original status.
 */
export async function toApiError(response: Response): Promise<ApiError> {
  const raw = await response.text().catch(() => '');

  if (!raw) {
    return new ApiError(response.status, response.statusText || 'Request failed');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new ApiError(response.status, response.statusText || 'Request failed', {
      body: raw.slice(0, MAX_RAW_MESSAGE_LENGTH),
    });
  }

  const detail = (parsed as {detail?: unknown} | null)?.detail;

  if (typeof detail === 'string') {
    return new ApiError(response.status, detail, {body: parsed});
  }

  if (Array.isArray(detail)) {
    const issues = detail as ValidationIssue[];
    return new ApiError(response.status, flattenIssues(issues), {issues, body: parsed});
  }

  return new ApiError(
    response.status,
    JSON.stringify(parsed).slice(0, MAX_RAW_MESSAGE_LENGTH),
    {body: parsed},
  );
}
