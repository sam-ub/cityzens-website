import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {ReportView} from '@/components/dashboard/ReportView';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{run?: string}>;
}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'generate-report')) redirect({href: '/dashboard', locale});
  // `?run=<id>` (the data portal's "View report") opens with that run picked.
  const {run} = await searchParams;
  const initialRunId = run && /^\d+$/.test(run) ? Number(run) : null;
  return <ReportView initialRunId={initialRunId} />;
}
