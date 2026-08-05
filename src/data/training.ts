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

const LEADER_AIR_POLLUTION_QUIZ = [
  q('leader-air-1', 'You are an athlete and run in an area where there are no clear sidewalks. Because of this, you have to run in between cars on the road. You notice that the emissions from the cars are sometimes black and you can smell it quite strongly. Why are athletes sometimes more affected by poor air quality compared to the general public?', ['During intense physical activity the amount of air you breathe increases, thus exposing athletes to more pollutants.', 'Stadiums are often built near major roads to help with accessibility to the stadium.', 'Runners often run in between cars when there are no walkable sidewalks available during training, exposing them to a wide range of potentially harmful pollutants from emissions.', 'All of the above', 'A & C'], 3, 'All of these factors can increase an athlete’s exposure to harmful air pollution.'),
  q('leader-air-2', 'How do we effectively address common air pollutants?', ['Measure and monitor it', 'Identify and understand pollution sources', 'Make data accessible to the public', 'All of the above', 'A & C'], 3, 'Effective action combines monitoring, source identification and accessible public information.'),
  q('leader-air-3', 'There are six types of common air pollutants. Which type of common pollutant do most wearable sensors measure?', ['Particulate Matter 10 (PM10)', 'Sulphur Dioxide (SO2)', 'Particulate Matter 2.5 (PM2.5)', 'Nitrogen Dioxide (NO2)'], 2, 'Most wearable air-quality sensors used in Cityzens activations measure PM2.5.'),
  q('leader-air-4', 'What are the common sources of the air pollutant Particulate Matter (PM)? Select the most accurate answer.', ['Road traffic, industrial processes, residential heating, agricultural activities, and natural sources like dust and wildfires.', 'Motor vehicle emissions, power plants, industrial facilities, and residential or commercial heating.', 'Fossil fuel combustion in power plants, industrial boilers, and motor vehicles.', 'Agricultural activities and water treatment plants.'], 0, 'Particulate matter can come from traffic, industry, heating, agriculture and natural sources.'),
  q('leader-air-5', 'When it comes to cooking and heating, what can you advocate for that can improve health and the climate?', ['Use renewable fuels, cleaner production methods, and filters in factories to remove particles from emissions before releasing them into the air.', 'Promote clean cooking and heating solutions including clean stoves and boilers.', 'Switch to cleaner, renewable energy sources and stop supporting subsidies for polluting fuels.', 'Encourage less nitrogen fertiliser use, increase how well soil uses nitrogen, and manage fertilisers and manure better.'], 1, 'Clean stoves, boilers and heating solutions directly reduce harmful household emissions.'),
];

const LEADER_ACTIVATION_PLANNING_QUIZ = [
  q('leader-plan-1', 'Why do we review past data and generate hypotheses around why the observations occurred?', ['It is not necessary; we can just do a run and invite people to join us.', 'The data informs the questions we ask about air quality in a specific area and ultimately which runs we will do to investigate the findings.', 'We cannot run without knowing the air quality of a route.', 'We look at data only because the UrbanBetter team wants us to analyse air quality.'], 1, 'Past data and local context help the team frame useful questions and plan an activation that can investigate them.'),
  q('leader-plan-2', 'You revisit a parked idea to investigate a Wednesday 6 p.m. pollution spike in a specific neighbourhood. What should you do now?', ['Run on Wednesday immediately because it is after work.', 'Check the latest quarter’s data to confirm whether the spike still occurs at that time and place.', 'Discard it because every activation needs a completely new idea.', 'Change it to Saturday because weekend runs are more fun.'], 1, 'A previously parked idea should be checked against current evidence before it becomes an activation.'),
  q('leader-plan-3', 'Why is it important to assign roles and responsibilities to each Run Leader during a planning session?', ['Everyone is clear about their responsibility and can contribute to a successful run.', 'It is not important because every Run Leader can do all the work.', 'Roles can rotate between activations, from organising supplies to carrying a sensor.', 'All of the above', 'A & C'], 4, 'Clear, rotating responsibilities help the team cover every essential task.'),
  q('leader-plan-4', 'Why do we create hypotheses for the static sensor data that we analyse?', ['Only scientists need hypotheses.', 'They help us form potential explanations for the data we observe.', 'They can inform the next activation used to investigate whether our assumptions are right or wrong.', 'B & C', 'A & B'], 3, 'A hypothesis explains a pattern provisionally and gives the next activation something useful to investigate.'),
  q('leader-plan-5', 'Why do we diverge before we converge when planning potential runs?', ['Starting with practicalities can exclude an idea that may be a strong fit.', 'It allows the group to use the data and hear ideas from everyone, not only the loudest voices.', 'It is pointless; the first good idea should always be selected.', 'A & B'], 3, 'Diverging protects promising ideas and broad participation before the group evaluates and narrows its options.'),
];

const LEADER_FIELD_PREPARATION_QUIZ = [
  q('leader-field-1', 'Why is it important to arrive early for your running activation?', ['To get the best parking spot', 'To prepare and start recording the wearable sensor session on time', 'To have a group breakfast', 'To brief and motivate runners, including important observations and safety information', 'A & C', 'B & D'], 5, 'Arriving early allows the team to prepare its equipment and participants properly.'),
  q('leader-field-2', 'How should you carry the wearable sensor during the run?', ['In your backpack', 'In your hand, on a lanyard around your neck, or attached to clothing or a backpack above the waist', 'In your pocket', 'In a separate bag'], 1, 'The sensor should be exposed to the surrounding air, positioned above the waist and carried securely.'),
  q('leader-field-3', 'What is a critical step before starting data collection with the wearable sensor app?', ['Calibrate the sensor manually', 'Ensure the wearable sensor’s intake and exhaust are not covered', 'Check the weather forecast', 'Take a group picture'], 1, 'Uncovered intake and exhaust openings are essential for reliable sensor readings.'),
  q('leader-field-4', 'Why is it important to name and tag your session in the Cityzens app?', ['To impress others with your creativity', 'To connect the Cityzens observations to the correct event and make them easier to combine with wearable sensor data', 'Only to follow a compulsory protocol', 'To receive rewards from the organisers'], 1, 'Accurate session labels allow observations and sensor data to be joined to the correct activation.'),
  q('leader-field-5', 'Why should Run Leaders wear their Cityzens T-shirts during an activation?', ['To be visible and easily recognised by runners and the public.', 'It is not important; it only looks cool.', 'To help runners identify who can answer questions about Cityzens, air quality or the run.', 'B & C', 'A & C'], 4, 'Visible Cityzens clothing helps participants recognise the people leading and supporting the activation.'),
];

const LEADER_DATA_ANALYSIS_QUIZ = [
  q('leader-data-1', 'What does the “SHOWED+” step in the data-analysis canvas involve?', ['Reviewing static sensor data from the last quarter', 'Creating a long list of potential runs', 'Discussing what was seen, what happened and what can be done differently', 'Uploading new run information on the website'], 2, 'SHOWED+ guides the group through its observations, their meaning and possible improvements.'),
  q('leader-data-2', 'What is the primary role of the facilitator during a data-analysis session?', ['Provide refreshments', 'Keep the group on task and prevent it from getting lost in details', 'Document every key point alone', 'Map the route for the next run'], 1, 'The facilitator protects the process, pace and focus of the group’s analysis.'),
  q('leader-data-3', 'Why is it important to identify key messages during the data-analysis session?', ['To create engaging social media content only', 'To map the next running route', 'To decide on refreshments for the next run', 'To inform stakeholders and support policy recommendations'], 3, 'Key messages turn evidence into information that can support stakeholder engagement and recommendations.'),
  q('leader-data-4', 'Which methods are used to collect data during running activations?', ['Wearable sensors', 'Static sensors', 'The Cityzens mobile app for multimedia observations', 'A & B', 'A & C'], 4, 'Activations combine wearable sensor readings with contextual observations captured in the Cityzens app.'),
  q('leader-data-5', 'What is the value of combining wearable-sensor data with observations from the Cityzens app?', ['Taking photos is simply part of a normal running routine.', 'Static sensors already provide all the information needed.', 'It contextualises sensor measurements with lived-environment data to clarify pollution and walkability risks and assets.', 'It helps participants look technically impressive.'], 2, 'Combining measurements and lived observations gives the team a more useful picture of the place and possible solutions.'),
];

const LEADER_STORYTELLING_QUIZ = [
  q('leader-story-1', 'An important air-quality date is approaching, but you cannot complete another run before then. What should you do?', ['Post nothing until the next run.', 'Organise an immediate run only to stage a photograph.', 'Plan content capture so each activation produces material that can be used now and on relevant future dates.', 'Reuse exactly the same content for every important date.'], 2, 'A thoughtful content plan makes each activation useful beyond the day it happens.'),
  q('leader-story-2', 'How can you effectively mobilise people for an upcoming run?', ['Share the Cityzens run link directly through channels such as WhatsApp.', 'Share the event poster with people you know.', 'Publish the poster and tag previous participants and people you want to invite.', 'Only promote runs that you personally lead.', 'B & C', 'A, B & C'], 5, 'Direct invitations, reusable event materials and public amplification can work together to mobilise participants.'),
  q('leader-story-3', 'Why do we need to be clear about the story we want to tell in our posts?', ['Social media is temporary, so clarity does not matter.', 'A clear intention helps us communicate the message effectively.', 'Every Run Leader must publish identical air-quality content.', 'Planning always prevents creativity.'], 1, 'A clear communication goal keeps the evidence, narrative and action aligned.'),
  q('leader-story-4', 'Which hashtag should always be used when posting about the Cityzens for Clean Air initiative?', ['#CleanAir', '#citizens4cleanair', '#Cityzens4CleanAir', '#AirPollutionYourCity'], 2, '#Cityzens4CleanAir connects each post to the shared campaign.'),
  q('leader-story-5', 'What are the four components used to develop a clear and engaging story?', ['Evidence, narrative, story and advocacy', 'Conversion, concept, community and content', 'Photos, videos, text and emojis', 'Likes, shares, comments and followers'], 1, 'The framework connects conversion, concept, community and content.'),
];

const LEADER_ADVOCACY_QUIZ = [
  q('leader-advocacy-1', 'What are local city officials most likely to find useful about the Cityzens for Clean Air initiative?', ['That friends run around different neighbourhoods', 'That environmental conditions affect air quality and some can be improved with their help', 'That participants have fun during runs', 'That air quality affects communities and residents are collecting evidence and raising awareness', 'B & C', 'B & D'], 5, 'Officials can act on evidence about local conditions and on informed community demand.'),
  q('leader-advocacy-2', 'Why is it important to start with the end in mind when crafting your story?', ['To ensure you have enough content', 'To know what you want to achieve and how to measure success', 'To make the story longer', 'To avoid using visuals'], 1, 'Starting with the intended change provides a goal and a way to assess whether the story worked.'),
  q('leader-advocacy-3', 'Why should you tag UrbanBetter’s social media pages in relevant air-quality content?', ['So the organisation can police every post.', 'So UrbanBetter can engage with and amplify the message.', 'So air-quality messages are decentralised across people and organisations with different perspectives.', 'B & C', 'A & B'], 3, 'Tagging enables amplification while helping the campaign reach audiences through multiple trusted voices.'),
  q('leader-advocacy-4', 'How can you amplify your air-quality message online?', ['Tag relevant stakeholders.', 'Use campaign hashtags and hashtags connected to relevant dates.', 'Ask other Run Leaders and Cityzens to engage with and share the content.', 'All of the above'], 3, 'Stakeholder tags, discoverable hashtags and coordinated community engagement all extend reach.'),
  q('leader-advocacy-5', 'What does precision advocacy mean?', ['Advocacy aimed at broad audiences with generic messages.', 'Advocacy focused only on social media campaigns.', 'Using data to generate insights and advocacy messages, then using targeted communication to engage specific stakeholders and influencers.', 'Advocacy that avoids stakeholder engagement and tailored communication.'], 2, 'Precision advocacy joins evidence-based messages with targeted engagement of people who can influence change.'),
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
      {title: 'Quiz: A deeper dive into air pollution: health, monitoring and climate change', kind: 'quiz', questions: LEADER_AIR_POLLUTION_QUIZ},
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
      {title: 'Quiz: Organising a running activation', kind: 'quiz', questions: LEADER_ACTIVATION_PLANNING_QUIZ},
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
      'Post-run activities', 'Tips for your day in the field',
      {title: 'Quiz: Preparing for your upcoming running activation', kind: 'quiz', questions: LEADER_FIELD_PREPARATION_QUIZ},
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
      {title: 'Quiz: Analysing activation data', kind: 'quiz', questions: LEADER_DATA_ANALYSIS_QUIZ},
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
      {title: 'Quiz: Storytelling: crafting effective stories for #Cityzens4CleanAir', kind: 'quiz', questions: LEADER_STORYTELLING_QUIZ},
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
      'Highlight: bonfires, fireworks and wildfires',
      {title: 'Quiz: Precision advocacy and public engagement strategies', kind: 'quiz', questions: LEADER_ADVOCACY_QUIZ},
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
