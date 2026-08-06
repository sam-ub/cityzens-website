import type {Locale} from '@/i18n/routing';
import type {
  TrainingLessonFile,
  TrainingMetaFile,
  TrainingTranslations,
} from './types';

import esMetaTracker from './es/meta-run-tracker.json';
import esMetaLeader from './es/meta-run-leader.json';
import esTracker01 from './es/lessons/tracker-01.json';
import esTracker02 from './es/lessons/tracker-02.json';
import esTracker03 from './es/lessons/tracker-03.json';
import esTracker04 from './es/lessons/tracker-04.json';
import esLeader01 from './es/lessons/leader-01.json';
import esLeader02 from './es/lessons/leader-02.json';
import esLeader03 from './es/lessons/leader-03.json';
import esLeader04 from './es/lessons/leader-04.json';
import esLeader05 from './es/lessons/leader-05.json';
import esLeader06 from './es/lessons/leader-06.json';
import esLeader07 from './es/lessons/leader-07.json';
import esLeader08 from './es/lessons/leader-08.json';

import frMetaTracker from './fr/meta-run-tracker.json';
import frMetaLeader from './fr/meta-run-leader.json';
import frTracker01 from './fr/lessons/tracker-01.json';
import frTracker02 from './fr/lessons/tracker-02.json';
import frTracker03 from './fr/lessons/tracker-03.json';
import frTracker04 from './fr/lessons/tracker-04.json';
import frLeader01 from './fr/lessons/leader-01.json';
import frLeader02 from './fr/lessons/leader-02.json';
import frLeader03 from './fr/lessons/leader-03.json';
import frLeader04 from './fr/lessons/leader-04.json';
import frLeader05 from './fr/lessons/leader-05.json';
import frLeader06 from './fr/lessons/leader-06.json';
import frLeader07 from './fr/lessons/leader-07.json';
import frLeader08 from './fr/lessons/leader-08.json';

const EMPTY: TrainingTranslations = {tracks: {}, modules: {}, lessons: {}};

function build(metaFiles: unknown[], lessonFiles: unknown[]): TrainingTranslations {
  const translations: TrainingTranslations = {tracks: {}, modules: {}, lessons: {}};
  for (const file of metaFiles as TrainingMetaFile[]) {
    Object.assign(translations.tracks, file.tracks ?? {});
    Object.assign(translations.modules, file.modules ?? {});
  }
  for (const file of lessonFiles as TrainingLessonFile[]) {
    Object.assign(translations.lessons, file);
  }
  return translations;
}

const byLocale: Partial<Record<Locale, TrainingTranslations>> = {
  es: build(
    [esMetaTracker, esMetaLeader],
    [
      esTracker01, esTracker02, esTracker03, esTracker04,
      esLeader01, esLeader02, esLeader03, esLeader04,
      esLeader05, esLeader06, esLeader07, esLeader08,
    ],
  ),
  fr: build(
    [frMetaTracker, frMetaLeader],
    [
      frTracker01, frTracker02, frTracker03, frTracker04,
      frLeader01, frLeader02, frLeader03, frLeader04,
      frLeader05, frLeader06, frLeader07, frLeader08,
    ],
  ),
};

export function getTrainingTranslations(locale: Locale): TrainingTranslations {
  return byLocale[locale] ?? EMPTY;
}
