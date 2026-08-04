import {getSession} from '@/lib/auth';
import {NotificationsView} from '@/components/dashboard/DashboardViews';

export default async function Page() {
  const user = await getSession();
  return user ? <NotificationsView user={user} /> : null;
}
