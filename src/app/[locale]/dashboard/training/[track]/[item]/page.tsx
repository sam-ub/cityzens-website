import {notFound} from 'next/navigation';
import type {Locale} from '@/i18n/routing';
import {TrainingPlayer} from '@/components/training/TrainingPlayer';
import {
  getMigratedTrainingItem,
  getMigratedTrainingModuleTitles,
  getMigratedTrainingTitles,
} from '@/data/training-content';
import {TRAINING_TRACKS, getTrainingItem, getTrainingTrack} from '@/data/training';
import {getSession} from '@/lib/auth';
import {localizeMigratedItem, localizeTracks, migratedTitleOverrides} from '@/lib/training-i18n';

export function generateStaticParams() {
  return TRAINING_TRACKS.flatMap((track) =>
    track.modules.flatMap((module) =>
      module.items.map((item) => ({track: track.slug, item: item.slug})),
    ),
  );
}

export default async function Page({
  params,
}: {
  params: Promise<{locale: Locale; track: string; item: string}>;
}) {
  const [{locale, track: trackSlug, item: itemSlug}, user] = await Promise.all([
    params,
    getSession(),
  ]);
  if (!getTrainingTrack(trackSlug)) notFound();

  const tracks = localizeTracks(TRAINING_TRACKS, locale);
  const track = tracks.find((candidate) => candidate.slug === trackSlug);
  if (!track) notFound();
  const result = getTrainingItem(track, itemSlug);
  if (!result) notFound();
  const prerequisite = track.prerequisiteTrackId
    ? tracks.find((candidate) => candidate.id === track.prerequisiteTrackId) ?? null
    : null;

  return user ? (
    <TrainingPlayer
      track={track}
      module={result.module}
      item={result.item}
      user={user}
      prerequisite={prerequisite}
      migratedContent={localizeMigratedItem(
        getMigratedTrainingItem(result.item.id),
        result.module.id,
        locale,
      )}
      migratedTitles={migratedTitleOverrides(getMigratedTrainingTitles(track.id), locale)}
      migratedModuleTitles={migratedTitleOverrides(getMigratedTrainingModuleTitles(track.id), locale)}
    />
  ) : null;
}
