import {getSession} from '@/lib/auth';
import {TrainingHome} from '@/components/training/TrainingHome';

export default async function Page() {
  const user = await getSession();
  return user ? <TrainingHome user={user} /> : null;
}
