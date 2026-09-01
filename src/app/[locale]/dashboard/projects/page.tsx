import type {Locale} from '@/i18n/routing';
import {redirect} from '@/i18n/navigation';
import {getSession, can} from '@/lib/auth';
import {ProjectWorkspace} from '@/components/projects/ProjectWorkspace';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'view-projects')) {
    redirect({href: '/dashboard', locale});
    return null;
  }

  return <ProjectWorkspace canCreate={can(user, 'create-project')} />;
}
