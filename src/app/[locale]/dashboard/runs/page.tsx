import {getSession} from '@/lib/auth';
import {RunsView} from '@/components/dashboard/DashboardViews';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{tab?: string}>;
}) {
  const user = await getSession();
  if (!user) return null;
  const {tab} = await searchParams;
  const initialTab = tab === 'create' || tab === 'past' ? tab : 'upcoming';
  return <RunsView user={user} initialTab={initialTab} />;
}
