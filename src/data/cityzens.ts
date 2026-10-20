/**
 * Cityzens featured on the homepage ("Meet the Cityzens").
 *
 * Words and photos are from the "Stories of Change" section of the UrbanBetter
 * 2025–2026 Annual Impact Report (pages 71–80). Quotes are short excerpts in
 * the person's own words; "…" marks where words were left out.
 *
 * Shown four at a time. People without a photo show as a quote card and go
 * at the end. Photos live in /public/cityzens/. Only add someone who has
 * agreed to their photo and words being public; for anyone under 18, get
 * guardian consent and use a first name only.
 */
export type FeaturedCityzen = {
  id: string;
  name: string;
  age?: number;
  hub: string;
  role: string;
  /** Host organisation, shown after the hub (hub hosts and coordinators). */
  org?: string;
  quote: string;
  /** Path under /public, e.g. '/cityzens/ada.jpg'. Leave empty for a quote-only card. */
  photo: string;
  sample?: boolean;
};

export const FEATURED_CITYZENS: FeaturedCityzen[] = [
  // Page 1
  {
    id: 'usman-musa',
    name: 'Usman Musa',
    hub: 'Abuja Hub',
    role: 'Run Leader',
    quote: 'I have gained valuable experience on how to monitor the Air Quality Index of a place to support advocacy for a cleaner and healthier Air.',
    photo: '/cityzens/usman-musa.jpg',
  },
  {
    id: 'sheilyan-kamara',
    name: 'Sheilyan A.B. Kamara',
    hub: 'Freetown Hub',
    role: 'Run Leader',
    quote: 'Being a Cityzen changed how I see my community. I now know that everyday things I used to overlook are real environmental risks worth speaking up about.',
    photo: '/cityzens/sheilyan-kamara.jpg',
  },
  {
    id: 'lord-offei-darko',
    name: 'Lord Offei-Darko',
    hub: 'Accra Hub',
    role: 'Hub Coordinator',
    quote: 'Young people do not necessarily need to occupy formal decision-making positions to shape urban priorities.',
    photo: '/cityzens/lord-offei-darko.jpg',
  },
  {
    id: 'kultida-ruechai',
    name: 'Kultida Ruechai',
    hub: 'Bangkok Hub',
    role: 'Hub Coordinator',
    quote: 'Young people already have valuable experiences and observations—they need the right tools, platforms and connections to bring these into the conversation.',
    photo: '/cityzens/kultida-ruechai.jpg',
  },
  // Page 2
  {
    id: 'onodjohwo-favour',
    name: 'Onodjohwo Favour',
    hub: 'Abuja Hub',
    role: 'Hub Coordinator',
    quote: 'With the right knowledge, tools and opportunities, young people can also contribute to generating evidence about the conditions in their cities.',
    photo: '/cityzens/onodjohwo-favour.jpg',
  },
  {
    id: 'sydnella-pratt',
    name: 'Sydnella Pratt',
    hub: 'Freetown Hub',
    role: 'Hub Coordinator',
    quote: 'When youth generate the evidence themselves, they move from waiting to be heard to actually driving the conversation.',
    photo: '/cityzens/sydnella-pratt.jpg',
  },
  {
    id: 'hilda-offei-darko',
    name: 'Hilda Offei-Darko',
    hub: 'Accra Hub',
    role: 'Run Leader',
    quote: 'Collecting air-quality data during runs … turned something I could feel but could not easily explain into something I could measure, discuss and use to engage others.',
    // Group photo of the Accra runners, as used in the report.
    photo: '/cityzens/hilda-offei-darko.jpg',
  },
  {
    id: 'adotei-akwei',
    name: 'Adotei Jacob Nii Akwei',
    hub: 'Accra Hub',
    role: 'Hub Host',
    org: 'Green Africa Youth Organization',
    quote: 'People are no longer just saying “the air is bad” or “our streets are unsafe”; they are asking questions, collecting evidence and thinking about what can actually be done.',
    photo: '/cityzens/adotei-akwei.jpg',
  },
  // Page 3: two hosts, then two quote-only cards
  {
    id: 'weyinmi-okotie',
    name: 'Weyinmi Okotie',
    hub: 'Abuja Hub',
    role: 'Hub Host',
    org: 'Green Knowledge Foundation',
    quote: 'We have started building a space in Abuja where young people can become more knowledgeable about the environmental issues affecting the city … and find opportunities to solve and advocate for solutions.',
    photo: '/cityzens/weyinmi-okotie.jpg',
  },
  {
    id: 'hassan-senesie',
    name: 'Hassan Hindolo Senesie',
    hub: 'Freetown Hub',
    role: 'Hub Host',
    org: 'Youth Climate Council Sierra Leone',
    quote: 'It gives our members and the wider community a place to connect ideas with action.',
    photo: '/cityzens/hassan-senesie.jpg',
  },
  {
    id: 'fahsai-chainarong',
    name: 'Fahsai Chainarong',
    hub: 'Bangkok Hub',
    role: 'Run Leader',
    quote: 'Being part of the Hub has shown me that young people can contribute by observing, collecting data and sharing what they experience in their own communities.',
    photo: '',
  },
  {
    id: 'tyla-nxumalo',
    name: 'Tyla Nxumalo',
    hub: 'Johannesburg Hub',
    role: 'Hub Coordinator',
    quote: 'Young people do not want solutions imposed on them. They have innovative and creative ideas about air pollution, climate change and the challenges their communities face.',
    photo: '',
  },
];
