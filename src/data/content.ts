import type {
  HeroBeat,
  CycleStage,
  WhoWeAreSlide,
  ImpactStat,
  Testimonial,
  EventItem,
  Person,
  Post,
} from './types';

/**
 * The hero cycles through these in order. "the streets" stays fixed; the
 * lead verb and trailing accent swap to trace run → insight → decisions → air.
 */
export const heroBeats: HeroBeat[] = [
  {
    id: 'run',
    lead: 'Run',
    headline: ['the streets'],
    accent: 'for evidence.',
    body: 'Young people moving through their own cities, carrying sensors that log what nobody has measured.',
    image: '/hero/01-run.jpg',
  },
  {
    id: 'insight',
    lead: 'Map',
    headline: ['the streets'],
    accent: 'into insight.',
    body: 'Thousands of readings, turned into a picture of the air, heat and noise a city actually lives with.',
    image: '/hero/02-insight.jpg',
  },
  {
    id: 'decisions',
    lead: 'Carry',
    headline: ['the streets'],
    accent: 'into decisions.',
    body: 'Findings carried into the rooms where streets get planned, by the people who breathe them.',
    image: '/hero/03-decisions.jpg',
  },
  {
    id: 'future',
    lead: 'Leave',
    headline: ['the streets'],
    accent: 'breathing better.',
    body: 'Cleaner air, cooler streets, and neighbourhoods built around the people already living in them.',
    image: '/hero/04-future.jpg',
  },
];

export const cycleStages: CycleStage[] = [
  {
    id: 'scoping',
    index: 1,
    name: 'Scoping',
    summary: 'Priority places and issues',
    detail:
      'We identify where the need is sharpest — which streets, which neighbourhoods, which questions nobody has data on yet.',
    image: '/scenes/stage-01-scoping.jpg',
  },
  {
    id: 'activating',
    index: 2,
    name: 'Activating',
    summary: 'Cityzens collect data',
    detail:
      'Cityzens mobilise. Runs become collection routes, and participants carry sensors through the streets they live on.',
    image: '/scenes/stage-02-activating.jpg',
  },
  {
    id: 'diagnosing',
    index: 3,
    name: 'Diagnosing',
    summary: 'Analysis into insight',
    detail:
      'Raw readings become findings. We analyse what was collected and establish what it actually shows.',
    image: '/scenes/stage-03-diagnosing.jpg',
  },
  {
    id: 'messaging',
    index: 4,
    name: 'Messaging',
    summary: 'Shaped by evidence',
    detail:
      'The message is built from what the evidence supports — not the other way round.',
    image: '/scenes/stage-04-messaging.jpg',
  },
  {
    id: 'drafting',
    index: 5,
    name: 'Drafting',
    summary: 'Insight into a brief',
    detail:
      'We prepare a brief that summarises the insight and names the action it calls for.',
    image: '/scenes/stage-05-drafting.jpg',
  },
  {
    id: 'campaign',
    index: 6,
    name: 'Campaign',
    summary: 'Messages go public',
    detail:
      'Key messages move across public channels and social platforms, building the constituency for change.',
    image: '/scenes/stage-06-campaign.jpg',
  },
  {
    id: 'collective-action',
    index: 7,
    name: 'Collective action',
    summary: 'Decision-makers engage',
    detail:
      'We put the findings in front of decision-makers, with partners alongside us. Then the cycle sharpens where we scope next.',
    image: '/scenes/stage-07-collective-action.jpg',
  },
];

/** Held still on the left while the entries below scroll past it. */
export const whoWeAreStatement =
  'We accelerate youth-led, evidence-informed, locally rooted action for healthier, climate-resilient urban futures.';

export const whoWeAreSlides: WhoWeAreSlide[] = [
  {
    id: 'leaders',
    title: 'Cultivate Next-Generation Leaders',
    body: 'Equipping and connecting young civic, city, and research leaders to shape healthier, climate-resilient urban futures.',
    image: '/scenes/who-01-empower.jpg',
  },
  {
    id: 'evidence',
    title: 'Youth Generate Contextually Relevant Evidence',
    body: 'Youth-led citizen science and research grounded in lived realities and local priorities.',
    image: '/scenes/who-03-evidence.jpg',
  },
  {
    id: 'coalitions',
    title: 'Build Coalitions for Collective Action',
    body: 'Connecting evidence, communities, and decision-makers to strengthen participatory governance, accountability, and locally rooted action.',
    image: '/scenes/stage-07-collective-action.jpg',
  },
  {
    id: 'influence',
    title: 'Shift Narratives, Expand Regional and Global Influence',
    body: 'Building legitimacy and inspiring courageous leadership.',
    image: '/scenes/who-03-systems.jpg',
  },
];

export const impactStats: ImpactStat[] = [
  { id: 'readings', value: '14,800', label: 'air quality readings logged' },
  { id: 'mobilised', value: '100+', label: 'youth mobilised in climate week' },
  { id: 'briefs', value: '9', label: 'briefs put to decision-makers' },
  { id: 'campaigns', value: '100+', label: 'campaigns' },
  { id: 'hubs-created', value: '15', label: 'hubs created' },
  { id: 'countries', value: '10+', label: 'countries' },
];

export const testimonials: Testimonial[] = [
  {
    id: 't1',
    quote:
      'We stopped waiting to be asked what the air was like. We measured it, and then they had to answer us.',
    name: 'Amara',
    country: 'Ghana',
    accent: 'orange',
  },
  {
    id: 't2',
    quote:
      'Hosting a run taught me more about advocacy than any workshop I have sat through.',
    name: 'Kwame',
    country: 'South Africa',
    accent: 'cyan',
  },
  {
    id: 't3',
    quote:
      'I knew the road was bad. Now I can show exactly how bad, and to whom.',
    name: 'Sofia',
    country: 'Colombia',
    accent: 'orange',
  },
  {
    id: 't4',
    quote:
      'Placeholder testimonial — replace this with an approved participant comment.',
    name: 'Participant name',
    country: 'Country to be confirmed',
    accent: 'cyan',
  },
  {
    id: 't5',
    quote:
      'Placeholder testimonial — replace this with an approved participant comment.',
    name: 'Participant name',
    country: 'Country to be confirmed',
    accent: 'orange',
  },
];

export const events: EventItem[] = [
  {
    id: 'hotsteppers',
    date: '2026-06-14',
    title: 'Hotsteppers',
    summary:
      'A high-energy activation mixing run culture, music, and street-level air sensing across Lagos corridors.',
    image: '/hero/01-run.jpg',
    hubIds: ['lagos'],
    hashtags: ['Hotsteppers', 'CityzensLagos'],
    kind: 'program',
  },
  {
    id: 'e1',
    date: '2026-07-26',
    title: 'Lagos Hub morning run',
    summary: '7:00am waterfront run with sensors along the Lekki shoreline.',
    image: '/posts/first-run.jpg',
    hubIds: ['lagos'],
    hashtags: ['LagosRun', 'Cityzens'],
    kind: 'run',
  },
  {
    id: 'c4ciii',
    date: '2026-07-30',
    title: 'C4CIII',
    summary:
      'Cityzens for Climate III — a multi-hub campaign week turning youth evidence into public demand.',
    image: '/posts/climate-week.jpg',
    hubIds: ['lagos', 'accra', 'nairobi', 'johannesburg'],
    hashtags: ['C4CIII', 'CityzensForClimate'],
    kind: 'program',
  },
  {
    id: 'e2',
    date: '2026-08-02',
    title: 'Accra Hub data walk',
    summary: '8:00am citizen-science walk through Osu collecting heat and air readings.',
    image: '/scenes/who-02-data.jpg',
    hubIds: ['accra'],
    hashtags: ['AccraDataWalk', 'Cityzens'],
    kind: 'data-walk',
  },
  {
    id: 'ogudu-activation',
    date: '2026-08-16',
    title: 'Ogudu Activation',
    summary:
      'Neighbourhood activation in Ogudu — community run, local hosts, and a shared data brief.',
    image: '/scenes/stage-02-activating.jpg',
    hubIds: ['lagos'],
    hashtags: ['OguduActivation', 'CityzensLagos'],
    kind: 'program',
  },
  {
    id: 'e3',
    date: '2026-08-09',
    title: 'Hub host training',
    summary: 'Online academy session for hub hosts — two hours on run design and data capture.',
    image: '/scenes/stage-04-messaging.jpg',
    hubIds: ['lagos'],
    hashtags: ['HubHost', 'CityzensAcademy'],
    kind: 'training',
  },
  {
    id: 'kampala-street-sense',
    date: '2026-09-06',
    title: 'Kampala Street Sense',
    summary:
      'A city-wide data walk across Kampala’s hills — heat, air, and walkability mapped by local cityzens.',
    image: '/scenes/stage-07-collective-action.jpg',
    hubIds: ['kampala'],
    hashtags: ['KampalaStreetSense', 'Cityzens'],
    kind: 'program',
  },
  {
    id: 'bangkok-heat-run',
    date: '2026-09-20',
    title: 'Bangkok Heat Run',
    summary:
      'Morning run and heat-mapping activation through Bangkok’s densest corridors.',
    image: '/scenes/stage-06-campaign.jpg',
    hubIds: ['bangkok'],
    hashtags: ['BangkokHeatRun', 'Cityzens'],
    kind: 'program',
  },
];

export const people: Person[] = [
  { id: 'p1', name: 'Amara K.', role: 'Accra Hub lead', image: '/people/amara.jpg' },
  { id: 'p2', name: 'Kwame O.', role: 'Johannesburg Hub lead', image: '/people/kwame.jpg' },
  { id: 'p3', name: 'Sofia R.', role: 'Bogota Hub lead', image: '/people/sofia.jpg' },
  { id: 'p4', name: 'Dammy A.', role: 'Geointelligence', image: '/people/dammy.jpg' },
];

export const posts: Post[] = [
  {
    id: 'post-1',
    category: 'Cityzens for climate',
    title: 'How 100 young people moved four cities in one week',
    excerpt: 'What the climate week campaign changed, and what it did not.',
    href: '/blog/climate-week',
    image: '/posts/climate-week.jpg',
  },
  {
    id: 'post-2',
    category: 'Citizen science',
    title: 'What 14,800 readings told us about Lagos air',
    excerpt: 'Six months of sensor data from the Lekki corridor.',
    href: '/blog/lagos-air',
    image: '/posts/lagos-air.jpg',
  },
  {
    id: 'post-3',
    category: 'Hubs',
    title: 'Starting a hub: what the first ninety days look like',
    excerpt: 'Notes from three hub leads on getting from zero to a first run.',
    href: '/blog/first-ninety-days',
    image: '/posts/first-run.jpg',
  },
];
