# Cityzens##

Landing page, auth stubs and dashboard shell for Cityzens — the youth arm of UrbanBetter.

## Run it

```bash
npm install
npm run dev
```

## Structure

```
src/
  app/
    [locale]/             every route is locale-prefixed — /en, /es, /fr
      page.tsx            landing page — assembles all sections in narrative order
      login/ register/    auth stubs, forms post to /dashboard
      dashboard/
        layout.tsx        role-gated sidebar
        page.tsx          stats + upcoming
        runs/ training/ host/ data/ settings/ and more — see permissions.ts
  components/
    sections/
      index.tsx           Hero, ImpactSection, ProgramCard, EventsSection,
                          BlogSection, PeopleSection, SponsorsSection,
                          GoalSection, JoinSection
      WhoWeAreSection     3-slide pinned scroll
      CycleSection        7-stage pinned scroll — the centrepiece
      MapSection          hub map
    globe/HubMap.tsx      maplibre-gl hub map
    ui/
      index.tsx           Button, Eyebrow, Section, Stat
      Chrome.tsx          Nav, Footer, LanguageSwitcher
  data/                   content as typed TS
  lib/
    content.ts            async accessors — swap these for fetch() when the API lands
    auth.ts               session stub
    permissions.ts        role permission table — drives dashboard nav
    dashboard-store.ts    prototype state, persisted to localStorage
    training.ts           training track/module definitions
    motion.ts             reduced-motion hook, shared reveal variants
```

## Swapping in the API

Every component reads through `src/lib/content.ts`. Each function is already
async and returns the shape a real endpoint would. Replace the bodies with
calls through the API layer described below. No component changes.

### API layer (`src/lib/api/`)

- `endpoints.ts` — every backend path, as relative constants/functions
  (`AUTH.login`, `HUBS.byId(id)`, ...). Import these instead of writing URL
  strings. Only `/health` and `/auth/*` are implemented on the backend today
  — the rest are declared but return 404 until their routers grow routes;
  each block says so.
- `client.ts` — `apiFetch<T>(path, options)`, the one fetch entrypoint.
  Resolves its base URL depending on where it runs: **server** components
  call the backend directly via `API_URL` (they're already server-side, so
  proxying would be a wasted hop); **browser** calls go through the
  same-origin proxy at `/api` instead.
- `src/app/api/[...path]/route.ts` — that proxy. It hides the backend origin
  from the browser, sidesteps CORS, and is where an httpOnly auth cookie
  (once one exists) gets read and turned into an `Authorization` header
  server-side. It only forwards paths under `PROXY_ALLOWED_PREFIXES` in
  `endpoints.ts` — anything else 404s without reaching the backend.
- `errors.ts` — `ApiError`, normalizing the backend's two error shapes
  (`{"detail": "message"}` and the 422 `{"detail": [{loc,msg,type}, ...]}`
  array) into one `.status` / `.message` a caller can catch generically.

**Important:** route handlers live outside `[locale]`, so calls are
`/api/auth/login`, never `/en/api/auth/login`.

```ts
import {apiFetch, HEALTH} from '@/lib/api';

const status = await apiFetch<{status: string}>(HEALTH);
```

Set `API_URL` in `.env.local` (see `.env.example`) — server-only, never
`NEXT_PUBLIC_`, so the backend address never ships to the browser.

## Auth

`src/lib/auth.ts` returns a demo persona so the dashboard is navigable —
`getSession()` reads a persona cookie and falls back to the first of
`DEMO_PERSONAS`. Replace it with your provider. `src/lib/permissions.ts` decides
which sidebar items each role sees, via `can()` and `navFor()` — that is the
only place role logic lives.

## Assets you still need

| Path | What |
|---|---|
| `public/hero.mp4` `public/hero.webm` | Hero background loop, 8–12s |
| `public/hero-poster.jpg` | First frame, shown while video loads |
| `public/scenes/stage-01..07-*.svg` | Seven cycle stage scenes |
| `public/scenes/who-01..03-*.svg` | Three who-we-are slide images |
| `public/people/*.jpg` | Team portraits |
| `public/posts/*.jpg` | Blog thumbnails |

Until these exist the page renders with broken image slots. Drop in the
exported SVG scenes as placeholders...

## Motion

Two sections pin on scroll:

- **WhoWeAre** — pins for 3 viewport heights, scrubs 3 slides
- **Cycle** — pins for 8 viewport heights, scrubs 7 stages

`prefers-reduced-motion` disables all pinning. WhoWeAre falls back to a stacked
layout, Cycle renders as a static ring.

## Known gaps

- Blog post title still references "four cities"; update once the real climate
  week numbers are confirmed.
- Two hub entries are placeholders (`tbc-1`, `tbc-2`) pending city names.
