import {notFound} from 'next/navigation';
import {TrainingPlayer} from '@/components/training/TrainingPlayer';
import {
  getMigratedTrainingItem,
  getMigratedTrainingModuleTitles,
  getMigratedTrainingTitles,
} from '@/data/training-content';
import {TRAINING_TRACKS, getTrainingItem, getTrainingTrack} from '@/data/training';
import {getSession} from '@/lib/auth';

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
  params: Promise<{track: string; item: string}>;
}) {
  const {track: trackSlug, item: itemSlug} = await params;
  const track = getTrainingTrack(trackSlug);
  if (!track) notFound();
  const result = getTrainingItem(track, itemSlug);
  if (!result) notFound();
  const user = await getSession();
  return user ? (
    <TrainingPlayer
      track={track}
      module={result.module}
      item={result.item}
      user={user}
      migratedContent={getMigratedTrainingItem(result.item.id)}
      migratedTitles={getMigratedTrainingTitles(track.id)}
      migratedModuleTitles={getMigratedTrainingModuleTitles(track.id)}
    />
  ) : null;
}
