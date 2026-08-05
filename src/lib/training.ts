import type {SessionUser} from '@/data/types';
import type {TrainingTrack} from '@/data/training';
import {getTrackItems, getTrainingTrack} from '@/data/training';
import {hasLevel} from './permissions';

export function getTrackProgress(track: TrainingTrack, completedItemIds: string[]) {
  const items = getTrackItems(track);
  const completed = items.filter((item) => completedItemIds.includes(item.id)).length;
  const total = items.length;
  return {
    completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
    complete: total > 0 && completed === total,
  };
}

export function isTrackUnlocked(
  track: TrainingTrack,
  user: SessionUser,
  completedItemIds: string[],
) {
  if (!track.prerequisiteTrackId) return true;
  if (hasLevel(user, 'run-tracker')) return true;
  const prerequisite = getTrainingTrack(track.prerequisiteTrackId);
  return prerequisite
    ? getTrackProgress(prerequisite, completedItemIds).complete
    : false;
}

export function getFirstIncompleteItem(track: TrainingTrack, completedItemIds: string[]) {
  const items = getTrackItems(track);
  return items.find((item) => !completedItemIds.includes(item.id)) ?? items[0] ?? null;
}

