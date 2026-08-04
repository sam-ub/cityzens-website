import {getSession} from '@/lib/auth';
import {TrainingView} from '@/components/dashboard/DashboardViews';

export default async function Page() {
  const user = await getSession();
  return user ? <TrainingView user={user} /> : null;
}
