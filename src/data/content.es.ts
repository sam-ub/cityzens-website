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
    lead: 'Recorre',
    headline: ['las calles'],
    accent: 'por evidencia.',
    body: 'Jóvenes que recorren sus propias ciudades con sensores que registran lo que nadie ha medido.',
    image: '/hero/01-run.jpg'
  },
  {
    id: 'insight',
    lead: 'Mapea',
    headline: ['las calles'],
    accent: 'en claridad.',
    body: 'Miles de mediciones se transforman en una imagen real del aire, el calor y el ruido de una ciudad.',
    image: '/hero/02-insight.jpg'
  },
  {
    id: 'decisions',
    lead: 'Lleva',
    headline: ['las calles'],
    accent: 'a decisiones.',
    body: 'Quienes respiran estas calles llevan los resultados a las salas donde se planifican.',
    image: '/hero/03-decisions.jpg'
  },
  {
    id: 'future',
    lead: 'Deja',
    headline: ['las calles'],
    accent: 'respirando mejor.',
    body: 'Aire más limpio, calles más frescas y barrios diseñados para quienes ya viven en ellos.',
    image: '/hero/04-future.jpg'
  }
];

export const cycleStages: CycleStage[] = [
  {
    id: 'scoping',
    index: 1,
    name: 'Definición',
    summary: 'Lugares y problemas prioritarios',
    detail: 'Identificamos dónde es más urgente actuar: qué calles, qué barrios y qué preguntas aún no tienen datos.',
    image: '/scenes/stage-01-scoping.jpg'
  },
  {
    id: 'activating',
    index: 2,
    name: 'Activación',
    summary: 'Los cityzens recopilan datos',
    detail: 'Los cityzens se movilizan. Las carreras se convierten en rutas de recogida y los participantes llevan sensores por las calles donde viven.',
    image: '/scenes/stage-02-activating.jpg'
  },
  {
    id: 'diagnosing',
    index: 3,
    name: 'Diagnóstico',
    summary: 'Del análisis al conocimiento',
    detail: 'Las mediciones se convierten en resultados. Analizamos lo recogido y determinamos qué demuestra realmente.',
    image: '/scenes/stage-03-diagnosing.jpg'
  },
  {
    id: 'messaging',
    index: 4,
    name: 'Mensaje',
    summary: 'Guiado por la evidencia',
    detail: 'El mensaje se construye a partir de lo que demuestra la evidencia, no al revés.',
    image: '/scenes/stage-04-messaging.jpg'
  },
  {
    id: 'drafting',
    index: 5,
    name: 'Redacción',
    summary: 'Del conocimiento a una propuesta',
    detail: 'Preparamos una propuesta que resume el conocimiento y define la acción necesaria.',
    image: '/scenes/stage-05-drafting.jpg'
  },
  {
    id: 'campaign',
    index: 6,
    name: 'Campaña',
    summary: 'Los mensajes llegan al público',
    detail: 'Los mensajes clave circulan por canales públicos y redes sociales para crear una comunidad que impulse el cambio.',
    image: '/scenes/stage-06-campaign.jpg'
  },
  {
    id: 'collective-action',
    index: 7,
    name: 'Acción colectiva',
    summary: 'Participan quienes deciden',
    detail: 'Presentamos los resultados a quienes toman decisiones, junto con nuestros aliados. Después, el ciclo afina nuestro próximo objetivo.',
    image: '/scenes/stage-07-collective-action.jpg'
  }
];

export const whoWeAreStatement =
  'Aceleramos la acción liderada por jóvenes, basada en evidencia y arraigada localmente para lograr futuros urbanos más saludables y resilientes al clima.';

export const whoWeAreSlides: WhoWeAreSlide[] = [
  {
    id: 'leaders',
    title: 'Cultivamos la Próxima Generación de Líderes',
    body: 'Equipamos y conectamos a jóvenes líderes cívicos, urbanos y de investigación para dar forma a futuros urbanos más saludables y resilientes al clima.',
    image: '/scenes/who-01-empower.jpg'
  },
  {
    id: 'evidence',
    title: 'La Juventud Genera Evidencia Relevante para su Contexto',
    body: 'Ciencia ciudadana e investigación lideradas por jóvenes, basadas en las realidades vividas y las prioridades locales.',
    image: '/scenes/who-03-evidence.jpg'
  },
  {
    id: 'coalitions',
    title: 'Construimos Coaliciones para la Acción Colectiva',
    body: 'Conectamos evidencia, comunidades y responsables de la toma de decisiones para fortalecer la gobernanza participativa, la rendición de cuentas y la acción arraigada localmente.',
    image: '/scenes/stage-07-collective-action.jpg'
  },
  {
    id: 'influence',
    title: 'Cambiamos Narrativas y Ampliamos la Influencia Regional y Global',
    body: 'Construimos legitimidad e inspiramos un liderazgo valiente.',
    image: '/scenes/who-03-systems.jpg'
  }
];

export const impactStats: ImpactStat[] = [
  {id: 'readings', value: '14.800', label: 'mediciones de calidad del aire registradas'},
  {id: 'mobilised', value: '100+', label: 'jóvenes movilizados durante la semana del clima'},
  {id: 'briefs', value: '9', label: 'propuestas presentadas a quienes toman decisiones'},
  {id: 'campaigns', value: '100+', label: 'campañas'},
  {id: 'hubs-created', value: '15', label: 'centros creados'},
  {id: 'countries', value: '10+', label: 'países'}
];

export const testimonials: Testimonial[] = [
  {
    id: 't1',
    quote: 'Dejamos de esperar a que nos preguntaran cómo era el aire. Lo medimos y entonces tuvieron que respondernos.',
    name: 'Amara',
    country: 'Ghana',
    accent: 'orange'
  },
  {
    id: 't2',
    quote: 'Organizar una carrera me enseñó más sobre incidencia que cualquier taller al que haya asistido.',
    name: 'Kwame',
    country: 'Sudáfrica',
    accent: 'cyan'
  },
  {
    id: 't3',
    quote: 'Sabía que la carretera estaba mal. Ahora puedo demostrar exactamente cuánto y a quién corresponde actuar.',
    name: 'Sofia',
    country: 'Colombia',
    accent: 'orange'
  },
  {
    id: 't4',
    quote: 'Testimonio provisional: sustituir por un comentario aprobado de una persona participante.',
    name: 'Nombre de participante',
    country: 'País por confirmar',
    accent: 'cyan'
  },
  {
    id: 't5',
    quote: 'Testimonio provisional: sustituir por un comentario aprobado de una persona participante.',
    name: 'Nombre de participante',
    country: 'País por confirmar',
    accent: 'orange'
  }
];

export const events: EventItem[] = [
  {
    id: 'hotsteppers',
    date: '2026-06-14',
    title: 'Hotsteppers',
    summary:
      'Una activación de alta energía que combina cultura del running, música y sensores de aire en Lagos.',
    image: '/hero/01-run.jpg',
    hubIds: ['lagos'],
    hashtags: ['Hotsteppers', 'CityzensLagos'],
    kind: 'program'
  },
  {
    id: 'e1',
    date: '2026-07-26',
    title: 'Carrera matinal del centro de Lagos',
    summary: 'Carrera a las 7:00 por el paseo marítimo de Lekki con sensores.',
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
      'Cityzens for Climate III — una semana de campaña multi-centro que convierte evidencia juvenil en demanda pública.',
    image: '/posts/climate-week.jpg',
    hubIds: ['lagos', 'accra', 'nairobi', 'johannesburg'],
    hashtags: ['C4CIII', 'CityzensForClimate'],
    kind: 'program'
  },
  {
    id: 'e2',
    date: '2026-08-02',
    title: 'Caminata de datos del centro de Accra',
    summary: 'Caminata de ciencia ciudadana a las 8:00 por Osu midiendo calor y aire.',
    image: '/scenes/who-02-data.jpg',
    hubIds: ['accra'],
    hashtags: ['AccraDataWalk', 'Cityzens'],
    kind: 'data-walk'
  },
  {
    id: 'ogudu-activation',
    date: '2026-08-16',
    title: 'Activación de Ogudu',
    summary:
      'Activación vecinal en Ogudu: carrera comunitaria, anfitriones locales y un informe de datos compartido.',
    image: '/scenes/stage-02-activating.jpg',
    hubIds: ['lagos'],
    hashtags: ['OguduActivation', 'CityzensLagos'],
    kind: 'program'
  },
  {
    id: 'e3',
    date: '2026-08-09',
    title: 'Formación para responsables de centro',
    summary: 'Sesión online de dos horas sobre diseño de carreras y captura de datos.',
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
      'Una caminata de datos por las colinas de Kampala: calor, aire y caminabilidad mapeados por cityzens locales.',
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
      'Carrera matinal y activación de mapeo de calor por los corredores más densos de Bangkok.',
    image: '/scenes/stage-06-campaign.jpg',
    hubIds: ['bangkok'],
    hashtags: ['BangkokHeatRun', 'Cityzens'],
    kind: 'program'
  }
];

export const people: Person[] = [
  {id: 'p1', name: 'Amara K.', role: 'Responsable del centro de Accra', image: '/people/amara.jpg'},
  {id: 'p2', name: 'Kwame O.', role: 'Responsable del centro de Johannesburgo', image: '/people/kwame.jpg'},
  {id: 'p3', name: 'Sofia R.', role: 'Responsable del centro de Bogotá', image: '/people/sofia.jpg'},
  {id: 'p4', name: 'Dammy A.', role: 'Geointeligencia', image: '/people/dammy.jpg'}
];

export const posts: Post[] = [
  {
    id: 'post-1',
    category: 'Cityzens por el clima',
    title: 'Cómo 100 jóvenes movilizaron cuatro ciudades en una semana',
    excerpt: 'Qué cambió la campaña de la semana del clima y qué no.',
    href: '/blog/climate-week',
    image: '/posts/climate-week.jpg'
  },
  {
    id: 'post-2',
    category: 'Ciencia ciudadana',
    title: 'Lo que 14.800 mediciones revelaron sobre el aire de Lagos',
    excerpt: 'Seis meses de datos de sensores del corredor de Lekki.',
    href: '/blog/lagos-air',
    image: '/posts/lagos-air.jpg'
  },
  {
    id: 'post-3',
    category: 'Centros',
    title: 'Crear un centro: así son los primeros noventa días',
    excerpt: 'Tres responsables cuentan cómo pasaron de cero a su primera carrera.',
    href: '/blog/first-ninety-days',
    image: '/posts/first-run.jpg'
  }
];
