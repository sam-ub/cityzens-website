import {notFound} from 'next/navigation';
import {TrainingCourse} from '@/components/training/TrainingCourse';
import {getMigratedTrainingModuleTitles, getMigratedTrainingTitles} from '@/data/training-content';
import {TRAINING_TRACKS, getTrainingTrack} from '@/data/training';
import {getSession} from '@/lib/auth';

export function generateStaticParams() {
  return TRAINING_TRACKS.map((track) => ({track: track.slug}));
}

export default async function Page({params}: {params: Promise<{track: string}>}) {
  const {track: slug} = await params;
  const [track, user] = [getTrainingTrack(slug), await getSession()];
  if (!track) notFound();
  return user ? (
    <TrainingCourse
      track={track}
      user={user}
      migratedTitles={getMigratedTrainingTitles(track.id)}
      migratedModuleTitles={getMigratedTrainingModuleTitles(track.id)}
    />
  ) : null;
}
