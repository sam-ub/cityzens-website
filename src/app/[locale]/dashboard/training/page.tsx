import type {Locale} from '@/i18n/routing';
import {getSession} from '@/lib/auth';
import {localizeTracks} from '@/lib/training-i18n';
import {TRAINING_TRACKS} from '@/data/training';
import {TrainingHome} from '@/components/training/TrainingHome';

export default async function Page({params}: {params: Promise<{locale: Locale}>}) {
  const [{locale}, user] = await Promise.all([params, getSession()]);
  return user ? <TrainingHome user={user} tracks={localizeTracks(TRAINING_TRACKS, locale)} /> : null;
}
