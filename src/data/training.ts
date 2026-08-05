import type {EarnedLevel} from './types';

export type TrainingTrackId = 'run-tracker' | 'run-leader';
export type TrainingItemKind = 'lesson' | 'quiz';

export type QuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correctOption: number;
  explanation: string;
};

export type TrainingItem = {
  id: string;
  slug: string;
  title: string;
  kind: TrainingItemKind;
  duration?: string;
  questions?: QuizQuestion[];
  videos?: Array<{title: string; embedUrl: string}>;
};

export type TrainingModule = {
  id: string;
  title: string;
  description: string;
  outcomes: string[];
  practicePrompt: string;
  items: TrainingItem[];
};

export type TrainingTrack = {
  id: TrainingTrackId;
  slug: TrainingTrackId;
  title: string;
  shortTitle: string;
  code: string;
  description: string;
  targetLevel: EarnedLevel;
  prerequisiteTrackId?: TrainingTrackId;
  accent: 'orange' | 'cyan';
  modules: TrainingModule[];
};

type ItemDefinition = string | {
  title: string;
  kind?: TrainingItemKind;
  duration?: string;
  questions?: QuizQuestion[];
  videos?: TrainingItem['videos'];
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/#([a-z0-9]+)/g, '$1')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function makeItems(moduleId: string, definitions: ItemDefinition[]): TrainingItem[] {
  return definitions.map((definition, index) => {
    const item = typeof definition === 'string' ? {title: definition} : definition;
    const kind = item.kind ?? (item.title.startsWith('Quiz:') ? 'quiz' : 'lesson');
    const order = String(index + 1).padStart(2, '0');
    return {
      id: `${moduleId}-${order}`,
      slug: `${moduleId}-${order}-${slugify(item.title)}`,
      title: item.title,
      kind,
      duration: item.duration,
      questions: item.questions,
      videos: item.videos,
    };
  });
}

function q(
  id: string,
  prompt: string,
  options: string[],
  correctOption: number,
  explanation: string,
): QuizQuestion {
  return {id, prompt, options, correctOption, explanation};
}

const PHYSICAL_ACTIVITY_QUIZ = [
  q('pa-1', 'Which set best represents the main domains of physical activity?', ['Exercise only', 'Leisure, transport, work and household activity', 'Sport and running only', 'Walking to work only'], 1, 'Physical activity happens across leisure, transport, work and household life.'),
  q('pa-2', 'Which street feature most directly supports active travel?', ['Disconnected pavements', 'Long crossings without refuge', 'Connected, accessible walking and cycling routes', 'More parking entrances'], 2, 'Connected and accessible routes make walking, wheeling and cycling safer and easier.'),
  q('pa-3', 'Why does public-space design matter for physical activity?', ['It shifts all responsibility to individuals', 'It can make everyday movement safer and more convenient', 'It only benefits elite athletes', 'It removes the need for community input'], 1, 'Supportive environments make healthy movement a practical everyday choice.'),
  q('pa-4', 'Which observation suggests a barrier to physical activity?', ['Shade and seating', 'Safe crossings', 'Good lighting', 'Blocked or missing pavements'], 3, 'Blocked or missing pavements create access and safety barriers.'),
  q('pa-5', 'Active cities can support both health and climate goals by…', ['Making short car journeys more attractive', 'Enabling more walking, wheeling and cycling', 'Removing public transport', 'Separating people from public space'], 1, 'Active travel supports health while reducing dependence on polluting trips.'),
];

const AIR_POLLUTION_QUIZ = [
  q('air-1', 'What is the clearest reason to monitor air quality at street level?', ['To replace all official monitoring', 'To understand local exposure patterns and support action', 'To measure temperature only', 'To identify individual medical conditions'], 1, 'Street-level observations help reveal local patterns that can inform engagement and action.'),
  q('air-2', 'Which is a common urban source of air pollution?', ['Vehicle exhaust', 'Pedestrian crossings', 'Street trees', 'Cycle parking'], 0, 'Transport emissions are a common source of urban air pollution.'),
  q('air-3', 'Air pollution can affect health by increasing the risk of…', ['Respiratory and cardiovascular disease', 'Improved lung function', 'Better sleep for everyone', 'Reduced inflammation'], 0, 'Air pollution is linked to respiratory and cardiovascular harm.'),
  q('air-4', 'Why are air pollution and climate change often addressed together?', ['They are completely unrelated', 'Some sources and pollutants affect both health and climate', 'Climate action always worsens air quality', 'Only weather determines pollution'], 1, 'Reducing shared sources can create benefits for both health and climate.'),
  q('air-5', 'Which public-space feature can help reduce exposure?', ['Keeping people beside idling traffic', 'Routes separated from major traffic where possible', 'Removing vegetation everywhere', 'Closing all walking routes'], 1, 'Route choice and separation from major traffic can reduce exposure.'),
];

const SOCIAL_ADVOCACY_QUIZ = [
  q('social-1', 'A strong evidence-based social post should connect…', ['A problem, credible evidence and a clear action', 'Only a logo and several hashtags', 'An unrelated image and no audience', 'Technical data without context'], 0, 'Effective advocacy connects the issue, supporting evidence and an action people can take.'),
  q('social-2', 'What is the best role for a campaign hashtag?', ['Replace the campaign message', 'Help people find and connect related content', 'Hide the intended audience', 'Guarantee policy change'], 1, 'A focused hashtag connects related posts and makes participation easier to follow.'),
  q('social-3', 'Which content choice is most likely to build trust?', ['Claims without a source', 'Clear context, accurate evidence and consented stories', 'Posting private participant data', 'Changing facts to increase reach'], 1, 'Accuracy, context and consent are essential to credible advocacy.'),
  q('social-4', 'A call to action should be…', ['Specific and realistic', 'Hidden at the end', 'Different in every post', 'Impossible to complete'], 0, 'People are more likely to act when the request is clear and achievable.'),
  q('social-5', 'Before publishing a participant story, a Cityzen should first…', ['Assume consent', 'Confirm consent and protect personal information', 'Tag every stakeholder', 'Remove the evidence'], 1, 'Consent and privacy should be checked before sharing someone’s story.'),
];

const TRACKER_MODULES: TrainingModule[] = [
  {
    id: 'tracker-01',
    title: 'Recapping the Runners course',
    description: 'Reconnect with UrbanBetter, the Cityzens movement and the role of a Run Tracker.',
    outcomes: [
      'Explain who UrbanBetter Cityzens is and why healthier cities need citizen participation.',
      'Describe how Runners, Run Trackers and Run Leaders contribute to collective action.',
      'Recognise the journey from gathering evidence to advocacy.',
    ],
    practicePrompt: 'Think about one health or climate challenge you have noticed on a route in your city.',
    items: makeItems('tracker-01', [
      {
        title: 'Recapping Runner Course',
        duration: '8 min',
        videos: [
          {title: 'Runner training introduction', embedUrl: 'https://www.youtube.com/embed/6s-xjU1_SKA'},
          {title: 'Why Cityzens need your help', embedUrl: 'https://www.youtube.com/embed/1eJQlCuE4Os'},
        ],
      },
    ]),
  },
  {
    id: 'tracker-02',
    title: 'Physical activity, health, walkability and public space',
    description: 'Understand how public space shapes movement, health and environmental sustainability.',
    outcomes: [
      'Recognise the different domains of physical activity.',
      'Explain how physical activity supports physical and mental health.',
      'Identify public-space features that support or hinder active travel.',
    ],
    practicePrompt: 'Observe a familiar street and list two features that help movement and two that make it harder.',
    items: makeItems('tracker-02', [
      'Welcome to Module 2: Physical activity, health, walkability and public space',
      'What are the domains of physical activity?',
      {title: 'How does physical activity impact health?', duration: '1 min'},
      'Why do we need to champion this?',
      'What do environments that support physical activity look like?',
      'Why are active cities good for health and environmental sustainability?',
      'What supports or hinders physical activity?',
      {title: 'Quiz: Physical activity, health, walkability and public space', kind: 'quiz', questions: PHYSICAL_ACTIVITY_QUIZ},
    ]),
  },
  {
    id: 'tracker-03',
    title: 'Air pollution: health, monitoring and climate change',
    description: 'Learn what air pollution is, where it comes from and why street-level monitoring matters.',
    outcomes: [
      'Describe common air pollutants and their urban sources.',
      'Explain connections between air pollution, health and climate change.',
      'Identify local features that may improve or worsen air quality.',
    ],
    practicePrompt: 'On your next route, note possible pollution sources and places where exposure might be lower.',
    items: makeItems('tracker-03', [
      'Welcome to Module 3: Air pollution: health, monitoring and climate change',
      'What is air pollution?',
      'Where does air pollution come from?',
      'How does air pollution impact human health?',
      'How does air pollution affect climate change?',
      'Why do we measure air pollution?',
      'How does action on air pollution impact climate and health?',
      'What promotes or decreases air quality?',
      {title: 'Quiz: Air pollution: health, monitoring and climate change', kind: 'quiz', questions: AIR_POLLUTION_QUIZ},
    ]),
  },
  {
    id: 'tracker-04',
    title: 'Leveraging social media for effective advocacy',
    description: 'Turn evidence and lived experience into focused, responsible and engaging public stories.',
    outcomes: [
      'Recognise the components of an effective social campaign.',
      'Use hashtags and stakeholder engagement with purpose.',
      'Create credible content with a clear evidence-based call to action.',
    ],
    practicePrompt: 'Draft one post that connects an observation, why it matters and one action your audience can take.',
    items: makeItems('tracker-04', [
      'Introduction to social media advocacy',
      'Key components of a social media campaign',
      'Story',
      'Using hashtags effectively',
      'Creating engaging content',
      'People',
      'Action',
      'Elements of an evidence-based campaign',
      'Time to lace up your thoughts',
      {title: 'Quiz: Leveraging social media for effective advocacy', kind: 'quiz', questions: SOCIAL_ADVOCACY_QUIZ},
    ]),
  },
];

const LEADER_MODULES: TrainingModule[] = [
  {
    id: 'leader-01',
    title: 'Run Leader roles and responsibilities',
    description: 'Connect earlier learning to the practical responsibilities of leading Cityzens activations.',
    outcomes: ['Clarify the responsibilities of a Run Leader.', 'Connect physical activity, air quality and advocacy learning.', 'Use Cityzens tools, sensors and the information hub responsibly.'],
    practicePrompt: 'Write the three responsibilities you would prioritise when welcoming a new activation team.',
    items: makeItems('leader-01', [
      'Learning objectives', 'Introduction to UrbanBetter', 'Who is UrbanBetter?', 'Your role in our work towards better cities',
      'Introduction: roles and responsibilities of a Run Leader', 'Physical activity, health, walkability and public space',
      'Air pollution and health', 'Observations by Run Leaders', 'Technical training on the information hub and wearable sensors',
      'Leveraging social media for effective advocacy', 'Using the UrbanBetter Cityzens website', 'End of Module 1',
    ]),
  },
  {
    id: 'leader-02',
    title: 'A deeper dive into air pollution',
    description: 'Build the knowledge needed to interpret air-quality observations and communicate them responsibly.',
    outcomes: ['Distinguish common pollutants and sources.', 'Connect pollution, climate and health impacts.', 'Explain why air quality matters for people who are physically active.'],
    practicePrompt: 'Prepare a two-sentence explanation of local air quality for participants before a run.',
    items: makeItems('leader-02', [
      'Learning objectives', 'Introduction', 'Highlight', 'What are the common types of air pollutants?', 'Highlight: pollutant types',
      'What are the common types of air pollutants? (continued)', 'Highlight: pollution sources',
      'How does action on air pollution impact climate and health?', 'What features promote or decrease air quality?',
      'Highlight: public-space features', 'How does air quality affect athletes?', 'Highlight: physical activity and exposure',
      'Quiz: A deeper dive into air pollution: health, monitoring and climate change',
    ]),
  },
  {
    id: 'leader-03',
    title: 'Organising a running activation',
    description: 'Use a structured canvas to plan a safe, inclusive and useful data-gathering activation.',
    outcomes: ['Apply the activation planning canvas.', 'Assign and rotate team roles effectively.', 'Set a useful data question and manage run information online.'],
    practicePrompt: 'Draft a simple activation hypothesis and identify what evidence would help test it.',
    items: makeItems('leader-03', [
      'Learning objectives', 'Designing and organising a running activation in your city', 'Assigning roles and responsibilities',
      'Data and hypothesis', 'Highlight: defining the question', 'Data and hypothesis (continued)', 'Highlight: evidence',
      'Data and hypothesis in practice', 'Diverge, converge and park', 'Highlight: generating ideas',
      'Diverge, converge and park (continued)', 'Highlight: making decisions', 'Assigning roles and logistics', 'Summary',
      'Quiz: Organising a running activation',
    ]),
  },
  {
    id: 'leader-04',
    title: 'Preparing for an upcoming activation',
    description: 'Coordinate people, equipment, communications, safety and follow-up before fieldwork begins.',
    outcomes: ['Prepare the team and equipment before a run.', 'Manage participant safety and data collection during the activation.', 'Submit data and close the loop after the event.'],
    practicePrompt: 'Create a short pre-run checklist covering people, place, equipment, communication and safety.',
    items: makeItems('leader-04', [
      'Learning objectives', 'Preparing for your upcoming running activation for #Cityzens4CleanAir', 'Pre-run planning',
      'Highlight: participant communication', 'Pre-run planning (continued)', 'Highlight: equipment checks',
      'Pre-run roles and logistics', 'During the run', 'Highlight: safety and data quality', 'During the run (continued)',
      'Post-run activities', 'Tips for your day in the field', 'Quiz: Preparing for your upcoming running activation',
    ]),
  },
  {
    id: 'leader-05',
    title: 'Analysing activation data',
    description: 'Facilitate a team process that turns observations into insights, messages and recommendations.',
    outcomes: ['Lead a structured data-reflection session.', 'Move from observations to causes, impacts and possible responses.', 'Develop insights, messages and actionable recommendations.'],
    practicePrompt: 'Choose one observation and move it through: what happened, why it matters, why it exists and what could change.',
    items: makeItems('leader-05', [
      'Learning objectives', 'Analysing activation data', 'Step-by-step canvas guide for a data analysis session', 'What did you see?',
      'Highlight: observations', 'What’s happening?', 'How does it affect our lives?', 'Why do these issues exist?',
      'What can we do about these?', 'What would you do differently?', 'PLUS', 'From insight to key message',
      'Highlight: key messages', 'From message to recommendation', 'Highlight: recommendations', 'Planning the output',
      'Quiz: Analysing activation data',
    ]),
  },
  {
    id: 'leader-06',
    title: 'Storytelling for #Cityzens4CleanAir',
    description: 'Craft clear stories using conversion, concept, community and content.',
    outcomes: ['Define a clear story goal and central message.', 'Develop content that is credible and meaningful to a community.', 'Plan distribution and measure whether the story moved people to act.'],
    practicePrompt: 'Write a one-sentence story concept that connects a person, a place, evidence and a desired change.',
    items: makeItems('leader-06', [
      'Learning objectives', 'Introduction', 'Conversion', 'Concept', 'Highlight: the central message', 'Concept (continued)',
      'Highlight: a clear narrative', 'Concept in practice', 'Community', 'Content', 'Highlight: content choices',
      'Content (continued)', 'Highlight: distribution', 'Content planning',
      'Quiz: Storytelling: crafting effective stories for #Cityzens4CleanAir',
    ]),
  },
  {
    id: 'leader-07',
    title: 'Precision advocacy and public engagement',
    description: 'Identify stakeholders and use focused engagement strategies to amplify evidence-based advocacy.',
    outcomes: ['Map and prioritise relevant stakeholders.', 'Tailor communication to different audiences.', 'Use public-engagement frameworks to build reach, participation and influence.'],
    practicePrompt: 'Map one decision-maker, one community group and one amplifier for an issue in your city.',
    items: makeItems('leader-07', [
      'Learning objectives', 'Introduction', 'Plan before you create', 'Decentralise and engage', 'Know your stakeholders',
      'Highlight: stakeholder mapping', 'Know your stakeholders (continued)', 'Highlight: influence and interest',
      'Stakeholder communication', 'Highlight: tailoring the message', 'Building an engaged community',
      'Highlight: participation', 'Be entertaining: engage and captivate your audience',
      'Be on message: consistency and clarity in your communication', 'Highlight: message discipline', 'Summary',
      'Highlight: bonfires, fireworks and wildfires', 'Quiz: Precision advocacy and public engagement strategies',
    ]),
  },
  {
    id: 'leader-08',
    title: 'Using the Cityzens website',
    description: 'Use the platform to publish runs, join activity and work with the visualisation map.',
    outcomes: ['Add and manage a new run.', 'Join an existing activation.', 'Use the visualisation map to access citizen-science data.'],
    practicePrompt: 'Outline the information a participant needs before they can confidently join your run.',
    items: makeItems('leader-08', [
      'Learning objectives', 'Adding new runs for Run Leaders', 'Joining a run', 'Using the visualisation map',
      'Best practices and tips', 'Summary and next steps',
    ]),
  },
];

export const TRAINING_TRACKS: TrainingTrack[] = [
  {
    id: 'run-tracker',
    slug: 'run-tracker',
    title: 'Run Trackers: Contributing to data collection',
    shortTitle: 'Run Tracker',
    code: 'Track 01',
    description: 'Learn to observe public space, gather credible street-level evidence and communicate what it means.',
    targetLevel: 'run-tracker',
    accent: 'orange',
    modules: TRACKER_MODULES,
  },
  {
    id: 'run-leader',
    slug: 'run-leader',
    title: 'Run Leaders: Organising campaigns and mobilising Cityzens',
    shortTitle: 'Run Leader',
    code: 'Track 02',
    description: 'Plan safe activations, lead teams and turn evidence into stories, engagement and advocacy.',
    targetLevel: 'run-leader',
    prerequisiteTrackId: 'run-tracker',
    accent: 'cyan',
    modules: LEADER_MODULES,
  },
];

export const TRAINING_ITEMS = TRAINING_TRACKS.flatMap((track) =>
  track.modules.flatMap((module) => module.items),
);

export const TOTAL_TRAINING_ITEMS = TRAINING_ITEMS.length;

export function getTrainingTrack(slug: string) {
  return TRAINING_TRACKS.find((track) => track.slug === slug);
}

export function getTrainingItem(track: TrainingTrack, itemSlug: string) {
  for (const module of track.modules) {
    const item = module.items.find((candidate) => candidate.slug === itemSlug);
    if (item) return {module, item};
  }
  return null;
}

export function getTrackItems(track: TrainingTrack) {
  return track.modules.flatMap((module) => module.items);
}

export function getAdjacentTrainingItems(track: TrainingTrack, itemId: string) {
  const items = getTrackItems(track);
  const index = items.findIndex((item) => item.id === itemId);
  return {
    index,
    previous: index > 0 ? items[index - 1] : null,
    next: index >= 0 && index < items.length - 1 ? items[index + 1] : null,
  };
}
