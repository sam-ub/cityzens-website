import generatedContent from './training-content.generated.json';
import legacyCurriculum from './training-curriculum.generated.json';
import type {QuizQuestion, TrainingTrackId} from './training';

export type MigratedTrainingAsset = {
  src: string;
  title?: string;
  alt?: string;
};

export type MigratedTrainingLink = {
  href: string;
  label: string;
};

export type MigratedTrainingItem = {
  currentItemId: string;
  legacyId: number;
  kind: 'lesson' | 'quiz';
  title: string;
  duration: string | null;
  sourceUrl: string;
  sourcePostType?: string;
  sourceTitle?: string;
  contentHtml?: string;
  images?: MigratedTrainingAsset[];
  videos?: MigratedTrainingAsset[];
  links?: MigratedTrainingLink[];
  questions?: QuizQuestion[];
  quizSettings?: {
    timeValue: number;
    timeType: string;
    attemptsAllowed: number;
    passingGrade: number;
    questionOrder: string;
  };
};

type MigratedTrainingModule = {
  id: string;
  legacyTopicId: number | null;
  title: string;
  description: string;
  items: MigratedTrainingItem[];
};

type MigratedTrainingTrack = {
  id: TrainingTrackId;
  legacyCourseId: number;
  sourceUrl: string;
  modules: MigratedTrainingModule[];
};

const tracks = generatedContent.tracks as MigratedTrainingTrack[];
const curriculumTracks = legacyCurriculum.tracks as MigratedTrainingTrack[];
const contentByItemId = new Map(
  tracks.flatMap((track) => track.modules.flatMap((module) => module.items))
    .map((item) => [item.currentItemId, item]),
);

export function getMigratedTrainingItem(itemId: string) {
  return contentByItemId.get(itemId) ?? null;
}

export function getMigratedTrainingTitles(trackId: TrainingTrackId) {
  const track = curriculumTracks.find((candidate) => candidate.id === trackId);
  return Object.fromEntries(
    track?.modules.flatMap((module) => module.items.map((item) => [item.currentItemId, item.title])) ?? [],
  );
}

export function getMigratedTrainingModuleTitles(trackId: TrainingTrackId) {
  const track = curriculumTracks.find((candidate) => candidate.id === trackId);
  return Object.fromEntries(track?.modules.map((module) => [module.id, module.title]) ?? []);
}
