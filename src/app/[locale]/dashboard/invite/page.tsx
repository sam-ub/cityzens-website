import {getSession} from '@/lib/auth';
import {InviteView} from '@/components/dashboard/DashboardViews';

export default async function Page() {
  const user = await getSession();
  return user ? <InviteView /> : null;
}
