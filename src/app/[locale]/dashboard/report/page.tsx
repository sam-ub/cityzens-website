import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {ReportView} from '@/components/dashboard/ReportView';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{run?: string; compare?: string}>;
}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'generate-report')) redirect({href: '/dashboard', locale});
  // `?run=<id>` (the data portal's "View report") opens with that run picked.
  // `?compare=1,2,3` (the compare page's "Report") opens a 2–4 run comparison.
  const {run, compare} = await searchParams;
  const initialRunId = run && /^\d+$/.test(run) ? Number(run) : null;
  const initialCompareIds = (compare ?? '')
    .split(',')
    .filter((id) => /^\d+$/.test(id))
    .map(Number)
    .slice(0, 4);
  return <ReportView initialRunId={initialRunId} initialCompareIds={initialCompareIds} />;
}
