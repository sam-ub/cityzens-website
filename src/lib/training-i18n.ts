import type {Locale} from '@/i18n/routing';
import type {MigratedTrainingItem} from '@/data/training-content';
import type {
  QuizQuestion,
  TrainingItem,
  TrainingModule,
  TrainingTrack,
  TrainingTrackId,
} from '@/data/training';
import {getTrainingTranslations} from '@/data/training-i18n';
import type {TrainingItemCopy} from '@/data/training-i18n/types';

/**
 * Applies translated copy on top of the English training data.
 *
 * Server-only: the overlays pull in every lesson body, so importing this from a
 * client component would ship the whole curriculum to the browser.
 */

function localizeQuestions(
  questions: QuizQuestion[] | undefined,
  copy: TrainingItemCopy | undefined,
): QuizQuestion[] | undefined {
  if (!questions?.length || !copy?.questions?.length) return questions;
  const byId = new Map(copy.questions.map((question) => [question.id, question]));
  return questions.map((question) => {
    const translated = byId.get(question.id);
    // Answer keys are indexes into `options`, so a translation that drops or
    // reorders an option would silently mark the wrong answer correct.
    if (!translated || translated.options.length !== question.options.length) {
      return question;
    }
    return {
      ...question,
      prompt: translated.prompt || question.prompt,
      options: translated.options,
      explanation: translated.explanation || question.explanation,
    };
  });
}

export function localizeTrack(track: TrainingTrack, locale: Locale): TrainingTrack {
  if (locale === 'en') return track;
  const translations = getTrainingTranslations(locale);
  const trackCopy = translations.tracks[track.id];

  const modules: TrainingModule[] = track.modules.map((module) => {
    const moduleCopy = translations.modules[module.id];
    if (!moduleCopy) return module;

    const items: TrainingItem[] = module.items.map((item) => {
      const itemCopy = moduleCopy.items?.[item.id];
      if (!itemCopy) return item;
      return {
        ...item,
        title: itemCopy.title || item.title,
        questions: localizeQuestions(item.questions, itemCopy),
      };
    });

    return {
      ...module,
      title: moduleCopy.title || module.title,
      description: moduleCopy.description || module.description,
      outcomes: moduleCopy.outcomes?.length ? moduleCopy.outcomes : module.outcomes,
      practicePrompt: moduleCopy.practicePrompt || module.practicePrompt,
      items,
    };
  });

  return {
    ...track,
    title: trackCopy?.title || track.title,
    shortTitle: trackCopy?.shortTitle || track.shortTitle,
    description: trackCopy?.description || track.description,
    modules,
  };
}

export function localizeTracks(tracks: TrainingTrack[], locale: Locale): TrainingTrack[] {
  return tracks.map((track) => localizeTrack(track, locale));
}

export function localizeMigratedItem(
  item: MigratedTrainingItem | null,
  moduleId: string,
  locale: Locale,
): MigratedTrainingItem | null {
  if (!item || locale === 'en') return item;
  const translations = getTrainingTranslations(locale);
  const itemCopy = translations.modules[moduleId]?.items?.[item.currentItemId];
  const contentHtml = translations.lessons[item.currentItemId];

  return {
    ...item,
    title: itemCopy?.title || item.title,
    contentHtml: contentHtml || item.contentHtml,
    questions: localizeQuestions(item.questions, itemCopy),
  };
}

/**
 * The English UI overrides item and module titles with the legacy course
 * labels. Translated tracks already carry those labels (they were translated
 * from the same source), so non-English locales pass empty override maps and
 * let the localized track supply every title.
 */
export function migratedTitleOverrides<T>(overrides: T, locale: Locale): T | Record<string, never> {
  return locale === 'en' ? overrides : {};
}
