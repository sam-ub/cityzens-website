# Cityzens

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
    page.tsx              landing page — assembles all sections in narrative order
    login/ register/      auth stubs, forms post to /dashboard
    dashboard/
      layout.tsx          role-gated sidebar
      page.tsx            stats + upcoming
      runs/ training/ host/ data/ settings/
  components/
    sections/
      index.tsx           hero, spark, impact, voices, events, blog, people, goal, join
      WhoWeAreSection     3-slide pinned scroll
      CycleSection        7-stage pinned scroll — the centrepiece
      GlobeSection        lazy-loads the globe
    globe/HubGlobe.tsx    deck.gl GlobeView
    ui/                   Button, Eyebrow, Section, Stat, Nav, Footer
  data/                   content as typed TS
  lib/
    content.ts            async accessors — swap these for fetch() when the API lands
    auth.ts               session stub + role permission table
    motion.ts             reduced-motion hook, shared reveal variants
```

## Swapping in the API

Every component reads through `src/lib/content.ts`. Each function is already
async and returns the shape a real endpoint would. Replace the bodies:

```ts
export async function getHubs(): Promise<Hub[]> {
  const res = await fetch(`${process.env.API_URL}/hubs`, {
    next: { revalidate: 300 },
  });
  return res.json();
}
```

No component changes.

## Auth

`src/lib/auth.ts` returns a hardcoded demo user so the dashboard is navigable.
Replace `getSession()` with your provider. The `PERMISSIONS` table drives which
sidebar items each role sees — that is the only place role logic lives.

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
exported SVG scenes as placeholders.

## Motion

Three sections use scroll. Only two pin:

- **WhoWeAre** — pins for 3 viewport heights, scrubs 3 slides
- **Cycle** — pins for 8 viewport heights, scrubs 7 stages
- **Globe** — does not pin; rotates on its own

`prefers-reduced-motion` disables all pinning. WhoWeAre falls back to a stacked
layout, Cycle renders as a static ring, the globe stops rotating.

## Known gaps

- deck.gl is ~300kb gzipped. It lazy-loads, but test on a mid-range Android
  before shipping — this is the highest-risk element on the page.
- Blog post title still references "four cities"; update once the real climate
  week numbers are confirmed.
- Two hub entries are placeholders (`tbc-1`, `tbc-2`) pending city names.
