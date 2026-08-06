import type {TrainingTrackId} from '@/data/training';

/**
 * Translated copy overlays for the training portal.
 *
 * English stays the structural source of truth in `training.ts` and
 * `training-content.generated.json`. These overlays only carry display strings,
 * so ids, slugs, ordering and quiz answer keys can never drift per locale.
 */

export type TrainingQuestionCopy = {
  id: string;
  prompt: string;
  options: string[];
  explanation?: string;
};

export type TrainingItemCopy = {
  title?: string;
  questions?: TrainingQuestionCopy[];
};

export type TrainingModuleCopy = {
  title?: string;
  description?: string;
  outcomes?: string[];
  practicePrompt?: string;
  items?: Record<string, TrainingItemCopy>;
};

export type TrainingTrackCopy = {
  title?: string;
  shortTitle?: string;
  description?: string;
};

export type TrainingMetaFile = {
  track: TrainingTrackId;
  tracks?: Record<string, TrainingTrackCopy>;
  modules?: Record<string, TrainingModuleCopy>;
};

/** Maps a training item id to its translated lesson body HTML. */
export type TrainingLessonFile = Record<string, string>;

export type TrainingTranslations = {
  tracks: Record<string, TrainingTrackCopy>;
  modules: Record<string, TrainingModuleCopy>;
  lessons: Record<string, string>;
};
