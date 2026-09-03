import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {ReportView} from '@/components/dashboard/ReportView';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'generate-report')) redirect({href: '/dashboard', locale});
  return <ReportView />;
}
