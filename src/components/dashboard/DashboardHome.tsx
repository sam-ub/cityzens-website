'use client';

import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  Flag,
  GraduationCap,
  ImageIcon,
  MapPinned,
  Network,
  Route,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import {DASHBOARD_RUNS, MEDIA_TASKS, PEOPLE, RESOURCES} from '@/data/dashboard';
import {TOTAL_TRAINING_ITEMS} from '@/data/training';
import type {UserStats} from '@/lib/api';
import {can, hasLevel} from '@/lib/permissions';
import {useDashboardStore} from '@/lib/dashboard-store';
import {Card, PageHeader, SectionHeading, StatCard, StatusBadge} from './DashboardUI';

const LEVELS = ['runner', 'run-tracker', 'run-leader'] as const;

export function DashboardHome({
  user,
  hubName,
  stats,
}: {
  user: SessionUser;
  hubName: string | null;
  stats?: UserStats | null;
}) {
  const t = useTranslations('Dashboard');
  const locale = useLocale();
  const {state} = useDashboardStore();
  const isAdmin = user.staffRoles.includes('admin');
  const coordinator = user.staffRoles.includes('hub-coordinator');
  const supervisor = user.staffRoles.includes('supervisor');
  const comms = user.staffRoles.includes('comms');
  const leader = hasLevel(user, 'run-leader') || can(user, 'create-run');
  const tracker = hasLevel(user, 'run-tracker');
  const staffSummary = coordinator || supervisor || isAdmin || comms;
  const networkWide = supervisor || isAdmin;
  const relevantRuns = networkWide
    ? DASHBOARD_RUNS
    : DASHBOARD_RUNS.filter((run) => !user.hubId || run.hubId === user.hubId);
  const hubPeople = PEOPLE.filter((person) => person.hubId === user.hubId);
  const awaitingApproval = stats?.leadership?.awaiting_approval ?? relevantRuns.filter((run) => run.status === 'pending' || run.status === 'changes').length;
  const runsCreated = stats?.leadership?.runs_created ?? Math.max(state.runsCreated, relevantRuns.filter((run) => run.status !== 'draft').length);
  const trainingDone = state.completedTrainingItems.length;
  const trainingPercent = Math.round((trainingDone / TOTAL_TRAINING_ITEMS) * 100);
  const joinedRunData = DASHBOARD_RUNS.filter((run) => state.joinedRuns.includes(run.id));
  const totalKilometres = stats?.km_collected ?? joinedRunData.reduce((total, run) => total + run.distanceKm, 0);
  const totalObservationPoints = stats?.points_collected ?? joinedRunData.reduce((total, run) => total + run.observationPoints, 0);

  const nextAction = !tracker
    ? {title: t('home.startTracker'), body: t('home.startTrackerBody'), href: '/dashboard/training'}
    : !leader
      ? {title: t('home.startLeader'), body: t('home.startLeaderBody'), href: '/dashboard/training'}
      : coordinator || supervisor || isAdmin
        ? {title: t('home.reviewRuns'), body: t('home.reviewRunsBody'), href: '/dashboard/approvals'}
        : comms
          ? {title: t('home.addMedia'), body: t('home.addMediaBody'), href: '/dashboard/media'}
          : {title: t('home.createRun'), body: t('home.createRunBody'), href: '/dashboard/host'};

  const queueRuns = relevantRuns.slice(0, 4);
  const currentLevelIndex = LEVELS.indexOf(user.earnedLevel);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        eyebrow={hubName ?? t('home.network')}
        title={t('home.title')}
        body={t('home.body')}
      />

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 via-navy to-navy-700 p-6 text-white md:p-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-cyan/25 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-orange/20 blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-eyebrow text-orange">
              <span className="h-1.5 w-1.5 rounded-full bg-orange" aria-hidden />
              {t('home.nextStep')}
            </span>
            <h3 className="mt-4 max-w-xl text-2xl font-semibold tracking-tight md:text-[28px]">{nextAction.title}</h3>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">{nextAction.body}</p>
            <Link
              href={nextAction.href}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-orange px-5 py-2.5 text-sm font-semibold transition hover:bg-orange-600"
            >
              {t('home.takeAction')} <ArrowRight size={15} />
            </Link>
          </div>

          <div className="w-full rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm md:w-56">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">{t('stats.level')}</p>
            <p className="mt-1 text-lg font-semibold">{t(`roles.${user.earnedLevel}`)}</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-cyan transition-all" style={{width: `${trainingPercent}%`}} />
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">
              {t('stats.training')} · {trainingDone}/{TOTAL_TRAINING_ITEMS}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeading title={t('sections.activity')} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard icon={Route} label={t('stats.totalKilometres')} value={`${totalKilometres.toFixed(1)} km`} note={t('stats.collected')} />
          <StatCard icon={MapPinned} label={t('stats.observationPoints')} value={String(totalObservationPoints)} note={t('stats.collected')} tone="cyan" />
          <StatCard icon={GraduationCap} label={t('stats.training')} value={`${trainingDone}/${TOTAL_TRAINING_ITEMS}`} tone="cyan" />
          {can(user, 'approve-run') ? (
            <StatCard icon={ShieldCheck} label={t('stats.pendingApprovals')} value={String(relevantRuns.filter((run) => run.status === 'pending').length)} tone="navy" />
          ) : (
            <StatCard icon={Trophy} label={t('stats.level')} value={t(`roles.${user.earnedLevel}`)} tone="navy" />
          )}
          {comms || isAdmin ? (
            <StatCard icon={ImageIcon} label={t('stats.mediaTasks')} value={String(MEDIA_TASKS.length)} />
          ) : (
            <StatCard icon={CalendarDays} label={t('stats.upcomingRuns')} value={String(relevantRuns.filter((run) => run.status === 'approved').length)} />
          )}
        </div>
      </section>

      {leader || staffSummary ? (
        <section className="space-y-3">
          <SectionHeading title={t('sections.leadership')} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Flag} label={t('stats.runsCreated')} value={String(runsCreated)} />
            <StatCard icon={ShieldCheck} label={t('stats.awaitingApproval')} value={String(awaitingApproval)} tone="cyan" />
            <StatCard icon={BookOpen} label={t('stats.resourcesAvailable')} value={String(RESOURCES.length)} tone="navy" />
            <StatCard icon={FileText} label={t('stats.blogPosts')} value={String(state.blogsCreated)} />
          </div>
        </section>
      ) : null}

      {staffSummary ? (
        <section className="space-y-3">
          <SectionHeading title={networkWide || comms ? t('sections.network') : t('sections.overview')} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Users}
              label={coordinator && !networkWide ? t('people.members') : t('people.total')}
              value={String(coordinator && !networkWide ? hubPeople.length : PEOPLE.length)}
            />
            <StatCard icon={Network} label={t('stats.hubs')} value="13" tone="cyan" />
            <StatCard
              icon={Users}
              label={t('stats.coordinators')}
              value={String(PEOPLE.filter((person) => person.staffRoles.includes('hub-coordinator')).length)}
              tone="navy"
            />
            <StatCard icon={ImageIcon} label={t('stats.mediaTasks')} value={String(MEDIA_TASKS.length)} />
          </div>
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-navy/10 px-5 py-4">
            <h3 className="text-sm font-semibold text-navy">{can(user, 'approve-run') ? t('home.workQueue') : t('upcoming')}</h3>
            <Link
              href={can(user, 'approve-run') ? '/dashboard/approvals' : '/dashboard/runs'}
              className="inline-flex items-center gap-1 text-xs font-semibold text-orange transition hover:gap-2"
            >
              {t('viewAll')} <ArrowRight size={13} />
            </Link>
          </div>
          <div className="divide-y divide-navy/[0.07]">
            {queueRuns.map((run) => {
              const date = new Date(`${run.date}T12:00:00`);
              return (
                <div key={run.id} className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-navy/[0.02]">
                  <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-orange-50 leading-none text-orange">
                    <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">
                      {date.toLocaleDateString(locale, {month: 'short'})}
                    </span>
                    <span className="mt-0.5 text-sm font-semibold">{date.getDate()}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-navy">{run.title}</p>
                    <p className="mt-0.5 truncate text-xs text-navy/50">
                      {run.leader} · {run.participants} {t('participants')}
                    </p>
                  </div>
                  <StatusBadge status={run.status} />
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-semibold text-navy">{t('home.progress')}</h3>
          <p className="mt-1 text-xs text-navy/50">{t('home.progressBody')}</p>
          <ol className="mt-5 space-y-1">
            {LEVELS.map((level, index) => {
              const done = currentLevelIndex >= index;
              const current = currentLevelIndex === index;
              return (
                <li key={level} className="relative flex gap-3 pb-5 last:pb-0">
                  {index < LEVELS.length - 1 ? (
                    <span
                      className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 rounded-full ${currentLevelIndex > index ? 'bg-cyan' : 'bg-navy/10'}`}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                      done ? 'border-cyan bg-cyan text-white' : 'border-navy/15 bg-white text-navy/30'
                    }`}
                  >
                    {done ? <Check size={14} strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  </span>
                  <div className="pt-0.5">
                    <p className={`text-sm font-medium ${done ? 'text-navy' : 'text-navy/45'}`}>{t(`roles.${level}`)}</p>
                    {current ? (
                      <span className="mt-1 inline-flex rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-600">
                        {t('stats.level')}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </div>
  );
}
