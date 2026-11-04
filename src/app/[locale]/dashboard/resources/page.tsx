import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {apiFetch, USERS} from '@/lib/api';
import type {UserStats} from '@/lib/api';
import {getAccessToken, getSession} from '@/lib/auth';
import {ResourcesView} from '@/components/guides/ResourcesPage';

/** How many runs they have created, for the roadmap's "Create your own run" tick. */
async function loadRunsCreated(): Promise<number | null> {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    const stats = await apiFetch<UserStats>(USERS.meStats, {token});
    return stats.leadership?.runs_created ?? null;
  } catch {
    return null;
  }
}

/* Every signed-in Cityzen gets the roadmap and the guides; templates are for leaders and staff. */
export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [user, runsCreated] = await Promise.all([getSession(), loadRunsCreated()]);
  if (!user) return null;
  return <ResourcesView user={user} runsCreated={runsCreated} />;
}
