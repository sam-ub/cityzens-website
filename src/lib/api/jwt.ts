/**
 * Reads the `exp` claim out of a JWT without verifying its signature. This
 * is only ever used to size a cookie's `maxAge` so it expires alongside the
 * token it holds — actual authorization is enforced by the backend on every
 * request regardless of what this returns. Never use this for anything
 * security-sensitive.
 */
export function decodeJwtExpirySeconds(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8'),
    ) as {exp?: unknown};
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/**
 * Seconds from now until the token expires, clamped to be non-negative.
 * Falls back to `fallbackSeconds` if the token can't be parsed.
 */
export function maxAgeFromToken(token: string, fallbackSeconds: number): number {
  const exp = decodeJwtExpirySeconds(token);
  if (exp === null) return fallbackSeconds;
  return Math.max(0, exp - Math.floor(Date.now() / 1000));
}
