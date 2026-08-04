import {getSession} from '@/lib/auth';
import {RunsView} from '@/components/dashboard/DashboardViews';

export default async function Page() {
  const user = await getSession();
  return user ? <RunsView user={user} /> : null;
}
