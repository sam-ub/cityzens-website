'use client';

import {ArrowRight, CheckCircle2} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import {DASHBOARD_RUNS, MEDIA_TASKS} from '@/data/dashboard';
import {TOTAL_TRAINING_ITEMS} from '@/data/training';
import {can, hasLevel} from '@/lib/permissions';
import {useDashboardStore} from '@/lib/dashboard-store';
import {Card, PageHeader, StatCard, StatusBadge} from './DashboardUI';

export function DashboardHome({user, hubName}: {user: SessionUser; hubName: string | null}) {
  const t = useTranslations('Dashboard');
  const {state} = useDashboardStore();
  const isAdmin = user.staffRoles.includes('admin');
  const coordinator = user.staffRoles.includes('hub-coordinator');
  const supervisor = user.staffRoles.includes('supervisor');
  const comms = user.staffRoles.includes('comms');
  const leader = hasLevel(user, 'run-leader');
  const tracker = hasLevel(user, 'run-tracker');
  const relevantRuns = supervisor || isAdmin
    ? DASHBOARD_RUNS
    : DASHBOARD_RUNS.filter((run) => !user.hubId || run.hubId === user.hubId);

  const nextAction = !tracker
    ? {title: t('home.startTracker'), body: t('home.startTrackerBody'), href: '/dashboard/training'}
    : !leader
      ? {title: t('home.startLeader'), body: t('home.startLeaderBody'), href: '/dashboard/training'}
      : coordinator || supervisor || isAdmin
        ? {title: t('home.reviewRuns'), body: t('home.reviewRunsBody'), href: '/dashboard/approvals'}
        : comms
          ? {title: t('home.addMedia'), body: t('home.addMediaBody'), href: '/dashboard/media'}
          : {title: t('home.createRun'), body: t('home.createRunBody'), href: '/dashboard/host'};

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader
        eyebrow={hubName ?? t('home.network')}
        title={t('home.title')}
        body={t('home.body')}
      />

      <section className="relative overflow-hidden rounded-3xl bg-navy p-6 text-white md:p-8">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan/20 blur-2xl" />
        <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('home.nextStep')}</p>
        <h3 className="mt-3 max-w-xl text-2xl font-semibold">{nextAction.title}</h3>
        <p className="mt-2 max-w-xl text-sm text-ink-soft">{nextAction.body}</p>
        <Link href={nextAction.href} className="mt-5 inline-flex items-center gap-2 rounded-full bg-orange px-5 py-2.5 text-sm font-semibold">
          {t('home.takeAction')} <ArrowRight size={15} />
        </Link>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t('stats.runsJoined')} value={String(2 + state.joinedRuns.length)} note={t('stats.thisYear')} />
        <StatCard label={t('stats.training')} value={`${state.completedTrainingItems.length}/${TOTAL_TRAINING_ITEMS}`} tone="cyan" />
        {can(user, 'approve-run') ? (
          <StatCard label={t('stats.pendingApprovals')} value={String(relevantRuns.filter((run) => run.status === 'pending').length)} tone="navy" />
        ) : (
          <StatCard label={t('stats.level')} value={t(`roles.${user.earnedLevel}`)} tone="navy" />
        )}
        {comms || isAdmin ? (
          <StatCard label={t('stats.mediaTasks')} value={String(MEDIA_TASKS.length)} />
        ) : (
          <StatCard label={t('stats.upcomingRuns')} value={String(relevantRuns.filter((run) => run.status === 'approved').length)} />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-navy">{can(user, 'approve-run') ? t('home.workQueue') : t('upcoming')}</h3>
            <Link href={can(user, 'approve-run') ? '/dashboard/approvals' : '/dashboard/runs'} className="text-xs font-semibold text-orange">{t('viewAll')}</Link>
          </div>
          <div className="mt-4 divide-y divide-navy/10">
            {relevantRuns.slice(0, 4).map((run) => (
              <div key={run.id} className="flex items-center gap-3 py-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-sm font-semibold text-orange">
                  {new Date(`${run.date}T12:00:00`).getDate()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-navy">{run.title}</p>
                  <p className="text-xs text-navy/50">{run.leader} · {run.participants} {t('participants')}</p>
                </div>
                <StatusBadge status={run.status} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="font-semibold text-navy">{t('home.progress')}</h3>
          <p className="mt-1 text-xs text-navy/50">{t('home.progressBody')}</p>
          <div className="mt-5 space-y-4">
            {(['cityzen', 'run-tracker', 'run-leader'] as const).map((level, index) => {
              const done = ['cityzen', 'run-tracker', 'run-leader'].indexOf(user.earnedLevel) >= index;
              return (
                <div key={level} className="flex items-center gap-3">
                  <CheckCircle2 size={20} className={done ? 'text-cyan' : 'text-navy/20'} />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-navy">{t(`roles.${level}`)}</p>
                    {index < 2 ? <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy/10"><div className={`h-full bg-cyan ${done ? 'w-full' : 'w-0'}`} /></div> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
