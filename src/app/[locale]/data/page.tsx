import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {DataPortalShell} from '@/components/data-portal/DataPortalShell';

export default async function DataPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{
    run?: string;
    compare?: string;
    hotspot?: string;
    session?: string;
    compare_sessions?: string;
    scope?: string;
  }>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  // `/data?run=<id>` (e.g. "View evidence" on a run card) opens straight on that run.
  const {run, compare, hotspot, session, compare_sessions: compareSessions, scope} = await searchParams;
  // `/data?scope=lagos` opens the Scoping view (open sensors) on that city.
  const initialScope = scope && /^[a-z-]{2,40}$/.test(scope) ? scope : null;
  const initialRunId = run && /^\d+$/.test(run) ? Number(run) : null;
  // `/data?run=29&hotspot=2` opens the run with its second-worst hotspot selected.
  const initialHotspot = hotspot && /^\d+$/.test(hotspot) ? Number(hotspot) : null;
  // `/data?compare=29,180,14` opens a comparison of up to four runs.
  const idList = (value: string | undefined) =>
    value ? value.split(',').filter((id) => /^\d+$/.test(id)).map(Number).slice(0, 4) : null;
  const initialCompareIds = idList(compare);
  // `/data?session=<id>` opens one AirCasting session; `compare_sessions=` compares them.
  const initialSessionId = session && /^\d+$/.test(session) ? Number(session) : null;
  const initialCompareSessionIds = idList(compareSessions);

  // The portal itself is public. Downloading the raw CSVs is for signed-in
  // users only, so the session is checked here, on the server, and the shell
  // only ever renders the download control when one exists.
  const user = await getSession();

  return (
    <DataPortalShell
      initialRunId={initialRunId}
      initialHotspot={initialHotspot}
      initialCompareIds={initialCompareIds}
      initialSessionId={initialSessionId}
      initialCompareSessionIds={initialCompareSessionIds}
      initialScope={initialScope}
      canDownload={user !== null}
      canReport={user !== null && can(user, 'generate-report')}
      canStoryMap={user !== null && can(user, 'view-story-map')}
      // The data agent is for the same group (run leaders and staff); the
      // backend enforces it too.
      canUseAgent={user !== null && can(user, 'generate-report')}
    />
  );
}
