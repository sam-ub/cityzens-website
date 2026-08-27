/**
 * The catch-all proxy at [...path]/route.ts requires at least one path
 * segment, so a bare `/api` request falls through to `[locale]` and would
 * otherwise 404 as an HTML page. This keeps the API surface uniformly JSON.
 */
export function GET(): Response {
  return Response.json({detail: 'Not Found'}, {status: 404});
}
