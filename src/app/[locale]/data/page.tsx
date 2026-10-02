import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {getSession} from '@/lib/auth';
import {DataPortalShell} from '@/components/data-portal/DataPortalShell';

export default async function DataPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{run?: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  // `/data?run=<id>` (e.g. "View evidence" on a run card) opens straight on that run.
  const {run} = await searchParams;
  const initialRunId = run && /^\d+$/.test(run) ? Number(run) : null;

  // The portal itself is public. Downloading the raw CSVs is for signed-in
  // users only, so the session is checked here, on the server, and the shell
  // only ever renders the download control when one exists.
  const session = await getSession();

  return (
    <DataPortalShell initialRunId={initialRunId} canDownload={session !== null} />
  );
}
