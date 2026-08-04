import type {
  HeroBeat,
  CycleStage,
  WhoWeAreSlide,
  ImpactStat,
  Testimonial,
  EventItem,
  Person,
  Post
} from './types';

export const heroBeats: HeroBeat[] = [
  {
    id: 'run',
    lead: 'Parcourez',
    headline: ['les rues'],
    accent: 'pour des preuves.',
    body: 'Des jeunes parcourent leurs propres villes avec des capteurs qui enregistrent ce que personne n’a encore mesuré.',
    image: '/hero/01-run.jpg'
  },
  {
    id: 'insight',
    lead: 'Cartographiez',
    headline: ['les rues'],
    accent: 'en lecture.',
    body: 'Des milliers de relevés dessinent une image réelle de l’air, de la chaleur et du bruit vécus dans une ville.',
    image: '/hero/02-insight.jpg'
  },
  {
    id: 'decisions',
    lead: 'Portez',
    headline: ['les rues'],
    accent: 'aux décisions.',
    body: 'Les habitants qui respirent dans ces rues portent les résultats là où elles sont aménagées.',
    image: '/hero/03-decisions.jpg'
  },
  {
    id: 'future',
    lead: 'Laissez',
    headline: ['les rues'],
    accent: 'mieux respirer.',
    body: 'Un air plus pur, des rues plus fraîches et des quartiers conçus autour de celles et ceux qui y vivent déjà.',
    image: '/hero/04-future.jpg'
  }
];

export const cycleStages: CycleStage[] = [
  {
    id: 'scoping',
    index: 1,
    name: 'Cadrage',
    summary: 'Lieux et enjeux prioritaires',
    detail: 'Nous repérons les besoins les plus urgents : quelles rues, quels quartiers et quelles questions manquent encore de données.',
    image: '/scenes/stage-01-scoping.jpg'
  },
  {
    id: 'activating',
    index: 2,
    name: 'Mobilisation',
    summary: 'Les cityzens collectent des données',
    detail: 'Les cityzens se mobilisent. Les courses deviennent des parcours de collecte et les participants transportent des capteurs dans leurs rues.',
    image: '/scenes/stage-02-activating.jpg'
  },
  {
    id: 'diagnosing',
    index: 3,
    name: 'Diagnostic',
    summary: 'De l’analyse à la compréhension',
    detail: 'Les relevés bruts deviennent des constats. Nous analysons les données collectées pour établir ce qu’elles démontrent réellement.',
    image: '/scenes/stage-03-diagnosing.jpg'
  },
  {
    id: 'messaging',
    index: 4,
    name: 'Message',
    summary: 'Façonné par les preuves',
    detail: 'Le message est construit à partir de ce que les preuves permettent d’affirmer, et non l’inverse.',
    image: '/scenes/stage-04-messaging.jpg'
  },
  {
    id: 'drafting',
    index: 5,
    name: 'Rédaction',
    summary: 'De l’analyse à une note',
    detail: 'Nous préparons une note qui résume les enseignements et précise l’action nécessaire.',
    image: '/scenes/stage-05-drafting.jpg'
  },
  {
    id: 'campaign',
    index: 6,
    name: 'Campagne',
    summary: 'Les messages deviennent publics',
    detail: 'Les messages clés circulent sur les canaux publics et les réseaux sociaux afin de rassembler les soutiens au changement.',
    image: '/scenes/stage-06-campaign.jpg'
  },
  {
    id: 'collective-action',
    index: 7,
    name: 'Action collective',
    summary: 'Les décideurs s’engagent',
    detail: 'Nous présentons les résultats aux décideurs, aux côtés de nos partenaires. Le cycle affine ensuite notre prochain cadrage.',
    image: '/scenes/stage-07-collective-action.jpg'
  }
];

export const whoWeAreStatement =
  'Nous accélérons l’action menée par les jeunes, fondée sur des données probantes et ancrée localement, pour des avenirs urbains plus sains et résilients au climat.';

export const whoWeAreSlides: WhoWeAreSlide[] = [
  {
    id: 'leaders',
    title: 'Cultiver la Prochaine Génération de Leaders',
    body: 'Équiper et relier les jeunes leaders civiques, urbains et scientifiques afin de façonner des avenirs urbains plus sains et résilients au climat.',
    image: '/scenes/who-01-empower.jpg'
  },
  {
    id: 'evidence',
    title: 'Les Jeunes Produisent des Données Adaptées au Contexte',
    body: 'Des sciences citoyennes et des recherches menées par les jeunes, ancrées dans les réalités vécues et les priorités locales.',
    image: '/scenes/who-03-evidence.jpg'
  },
  {
    id: 'coalitions',
    title: 'Créer des Coalitions pour l’Action Collective',
    body: 'Relier les données, les communautés et les décideurs afin de renforcer la gouvernance participative, la responsabilité et l’action ancrée localement.',
    image: '/scenes/stage-07-collective-action.jpg'
  },
  {
    id: 'influence',
    title: 'Faire Évoluer les Récits et Élargir l’Influence Régionale et Mondiale',
    body: 'Renforcer la légitimité et inspirer un leadership courageux.',
    image: '/scenes/who-03-systems.jpg'
  }
];

export const impactStats: ImpactStat[] = [
  {id: 'readings', value: '14 800', label: 'relevés de qualité de l’air enregistrés'},
  {id: 'mobilised', value: '100+', label: 'jeunes mobilisés pendant la semaine du climat'},
  {id: 'briefs', value: '9', label: 'notes présentées aux décideurs'},
  {id: 'campaigns', value: '100+', label: 'campagnes'},
  {id: 'hubs-created', value: '15', label: 'pôles créés'},
  {id: 'countries', value: '10+', label: 'pays'}
];

export const testimonials: Testimonial[] = [
  {
    id: 't1',
    quote: 'Nous avons cessé d’attendre qu’on nous demande comment était l’air. Nous l’avons mesuré, et ils ont dû nous répondre.',
    name: 'Amara',
    country: 'Ghana',
    accent: 'orange'
  },
  {
    id: 't2',
    quote: 'Organiser une course m’a davantage appris sur le plaidoyer que tous les ateliers auxquels j’ai participé.',
    name: 'Kwame',
    country: 'Afrique du Sud',
    accent: 'cyan'
  },
  {
    id: 't3',
    quote: 'Je savais que la route était mauvaise. Je peux maintenant montrer exactement à quel point, et à qui agir.',
    name: 'Sofia',
    country: 'Colombie',
    accent: 'orange'
  },
  {
    id: 't4',
    quote: 'Témoignage provisoire — à remplacer par le commentaire validé d’une personne participante.',
    name: 'Nom de la personne',
    country: 'Pays à confirmer',
    accent: 'cyan'
  },
  {
    id: 't5',
    quote: 'Témoignage provisoire — à remplacer par le commentaire validé d’une personne participante.',
    name: 'Nom de la personne',
    country: 'Pays à confirmer',
    accent: 'orange'
  }
];

export const events: EventItem[] = [
  {
    id: 'hotsteppers',
    date: '2026-06-14',
    title: 'Hotsteppers',
    summary:
      'Une activation énergique qui mêle culture de la course, musique et mesures de l’air dans les rues de Lagos.',
    image: '/hero/01-run.jpg',
    hubIds: ['lagos'],
    hashtags: ['Hotsteppers', 'CityzensLagos'],
    kind: 'program'
  },
  {
    id: 'e1',
    date: '2026-07-26',
    title: 'Course matinale du pôle de Lagos',
    summary: 'Course à 7 h 00 sur le front de mer de Lekki avec des capteurs.',
    image: '/posts/first-run.jpg',
    hubIds: ['lagos'],
    hashtags: ['LagosRun', 'Cityzens'],
    kind: 'run'
  },
  {
    id: 'c4ciii',
    date: '2026-07-30',
    title: 'C4CIII',
    summary:
      'Cityzens for Climate III — une semaine de campagne multi-pôles qui transforme les preuves des jeunes en demande publique.',
    image: '/posts/climate-week.jpg',
    hubIds: ['lagos', 'accra', 'nairobi', 'johannesburg'],
    hashtags: ['C4CIII', 'CityzensForClimate'],
    kind: 'program'
  },
  {
    id: 'e2',
    date: '2026-08-02',
    title: 'Marche de collecte du pôle d’Accra',
    summary: 'Marche de science citoyenne à 8 h 00 à Osu pour mesurer chaleur et air.',
    image: '/scenes/who-02-data.jpg',
    hubIds: ['accra'],
    hashtags: ['AccraDataWalk', 'Cityzens'],
    kind: 'data-walk'
  },
  {
    id: 'ogudu-activation',
    date: '2026-08-16',
    title: 'Activation d’Ogudu',
    summary:
      'Activation de quartier à Ogudu : course communautaire, hôtes locaux et note de données partagée.',
    image: '/scenes/stage-02-activating.jpg',
    hubIds: ['lagos'],
    hashtags: ['OguduActivation', 'CityzensLagos'],
    kind: 'program'
  },
  {
    id: 'e3',
    date: '2026-08-09',
    title: 'Formation des responsables de pôle',
    summary: 'Session en ligne de deux heures sur la conception des courses et la collecte de données.',
    image: '/scenes/stage-04-messaging.jpg',
    hubIds: ['lagos'],
    hashtags: ['HubHost', 'CityzensAcademy'],
    kind: 'training'
  },
  {
    id: 'kampala-street-sense',
    date: '2026-09-06',
    title: 'Kampala Street Sense',
    summary:
      'Une marche de collecte à travers les collines de Kampala — chaleur, air et marchabilité cartographiés par les cityzens locaux.',
    image: '/scenes/stage-07-collective-action.jpg',
    hubIds: ['kampala'],
    hashtags: ['KampalaStreetSense', 'Cityzens'],
    kind: 'program'
  },
  {
    id: 'bangkok-heat-run',
    date: '2026-09-20',
    title: 'Bangkok Heat Run',
    summary:
      'Course matinale et activation de cartographie de la chaleur dans les corridors les plus denses de Bangkok.',
    image: '/scenes/stage-06-campaign.jpg',
    hubIds: ['bangkok'],
    hashtags: ['BangkokHeatRun', 'Cityzens'],
    kind: 'program'
  }
];

export const people: Person[] = [
  {id: 'p1', name: 'Amara K.', role: 'Responsable du pôle d’Accra', image: '/people/amara.jpg'},
  {id: 'p2', name: 'Kwame O.', role: 'Responsable du pôle de Johannesburg', image: '/people/kwame.jpg'},
  {id: 'p3', name: 'Sofia R.', role: 'Responsable du pôle de Bogotá', image: '/people/sofia.jpg'},
  {id: 'p4', name: 'Dammy A.', role: 'Géointelligence', image: '/people/dammy.jpg'}
];

export const posts: Post[] = [
  {
    id: 'post-1',
    category: 'Cityzens pour le climat',
    title: 'Comment 100 jeunes ont mobilisé quatre villes en une semaine',
    excerpt: 'Ce que la campagne de la semaine du climat a changé — et ce qu’elle n’a pas changé.',
    href: '/blog/climate-week',
    image: '/posts/climate-week.jpg'
  },
  {
    id: 'post-2',
    category: 'Sciences citoyennes',
    title: 'Ce que 14 800 relevés ont révélé sur l’air de Lagos',
    excerpt: 'Six mois de données issues des capteurs du corridor de Lekki.',
    href: '/blog/lagos-air',
    image: '/posts/lagos-air.jpg'
  },
  {
    id: 'post-3',
    category: 'Pôles',
    title: 'Créer un pôle : les quatre-vingt-dix premiers jours',
    excerpt: 'Trois responsables racontent le passage de zéro à leur première course.',
    href: '/blog/first-ninety-days',
    image: '/posts/first-run.jpg'
  }
];
