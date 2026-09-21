import {getSession} from '@/lib/auth';
import {FeedbackManagement} from '@/components/dashboard/FeedbackManagement';

export default async function Page() {
  const user = await getSession();
  if (!user) return null;

  return (
    <FeedbackManagement
      user={user}
      isAdmin={user.staffRoles.includes('admin')}
    />
  );
}
