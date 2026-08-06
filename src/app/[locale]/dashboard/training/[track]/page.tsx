import {notFound} from 'next/navigation';
import type {Locale} from '@/i18n/routing';
import {TrainingCourse} from '@/components/training/TrainingCourse';
import {getMigratedTrainingModuleTitles, getMigratedTrainingTitles} from '@/data/training-content';
import {TRAINING_TRACKS, getTrainingTrack} from '@/data/training';
import {getSession} from '@/lib/auth';
import {localizeTracks, migratedTitleOverrides} from '@/lib/training-i18n';

export function generateStaticParams() {
  return TRAINING_TRACKS.map((track) => ({track: track.slug}));
}

export default async function Page({
  params,
}: {
  params: Promise<{locale: Locale; track: string}>;
}) {
  const [{locale, track: slug}, user] = await Promise.all([params, getSession()]);
  if (!getTrainingTrack(slug)) notFound();

  const tracks = localizeTracks(TRAINING_TRACKS, locale);
  const track = tracks.find((candidate) => candidate.slug === slug);
  if (!track) notFound();
  const prerequisite = track.prerequisiteTrackId
    ? tracks.find((candidate) => candidate.id === track.prerequisiteTrackId) ?? null
    : null;

  return user ? (
    <TrainingCourse
      track={track}
      user={user}
      prerequisite={prerequisite}
      migratedTitles={migratedTitleOverrides(getMigratedTrainingTitles(track.id), locale)}
      migratedModuleTitles={migratedTitleOverrides(getMigratedTrainingModuleTitles(track.id), locale)}
    />
  ) : null;
}
