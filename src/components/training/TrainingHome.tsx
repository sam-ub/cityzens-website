'use client';

import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  LockKeyhole,
  Route,
  Sparkles,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import type {TrainingTrack} from '@/data/training';
import {getTrackItems} from '@/data/training';
import {useDashboardStore} from '@/lib/dashboard-store';
import {getFirstIncompleteItem, getTrackProgress, isTrackUnlocked} from '@/lib/training';
import {cn} from '@/lib/utils';

function ProgressRing({value, label}: {value: number; label: string}) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - value / 100);
  return (
    <div className="relative h-28 w-28 shrink-0" role="img" aria-label={`${label}: ${value}%`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="#F3722E"
          strokeLinecap="round"
          strokeWidth="7"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <strong className="text-2xl font-semibold">{value}%</strong>
        <span className="text-[9px] uppercase tracking-eyebrow text-white/55">{label}</span>
      </div>
    </div>
  );
}

export function TrainingHome({user, tracks}: {user: SessionUser; tracks: TrainingTrack[]}) {
  const t = useTranslations('Dashboard.training');
  const {state} = useDashboardStore();
  const completed = state.completedTrainingItems;
  const trackerProgress = getTrackProgress(tracks[0], completed);
  const leaderProgress = getTrackProgress(tracks[1], completed);
  const completedTotal = trackerProgress.completed + leaderProgress.completed;
  const itemTotal = trackerProgress.total + leaderProgress.total;
  const overallPercent = itemTotal ? Math.round((completedTotal / itemTotal) * 100) : 0;

  const activeTrack = tracks.find((track) => {
    const unlocked = isTrackUnlocked(track, user, completed);
    return unlocked && !getTrackProgress(track, completed).complete;
  }) ?? tracks[0];
  const nextItem = getFirstIncompleteItem(activeTrack, completed);

  return (
    <div className="mx-auto max-w-7xl space-y-8 pb-10">
      <section className="relative overflow-hidden rounded-[28px] bg-navy px-6 py-7 text-white shadow-sm md:px-9 md:py-9">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-cyan/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-orange/15 blur-3xl" />
        <div className="relative grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-eyebrow text-orange">
              <Sparkles size={14} aria-hidden /> {t('academy')}
            </div>
            <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight md:text-4xl">{t('heroTitle')}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-soft md:text-base">{t('heroBody')}</p>
            {nextItem ? (
              <Link
                href={`/dashboard/training/${activeTrack.slug}/${nextItem.slug}`}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-orange px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-600"
              >
                {completedTotal ? t('continueLearning') : t('startLearning')}
                <ArrowRight size={16} aria-hidden />
              </Link>
            ) : null}
          </div>
          <div className="flex items-center gap-5 rounded-2xl border border-white/10 bg-white/[.06] p-4 backdrop-blur-sm">
            <ProgressRing value={overallPercent} label={t('overall')} />
            <dl className="grid gap-3 pr-3 text-sm">
              <div><dt className="text-white/50">{t('tracks')}</dt><dd className="mt-0.5 font-semibold">2</dd></div>
              <div><dt className="text-white/50">{t('learningItems')}</dt><dd className="mt-0.5 font-semibold">{itemTotal}</dd></div>
              <div><dt className="text-white/50">{t('completed')}</dt><dd className="mt-0.5 font-semibold">{completedTotal}</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('choosePath')}</p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight text-navy">{t('twoTracks')}</h3>
        </div>
        <p className="max-w-xl text-sm text-navy/50">{t('tracksBody')}</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {tracks.map((track, trackIndex) => {
          const unlocked = isTrackUnlocked(track, user, completed);
          const progress = getTrackProgress(track, completed);
          const items = getTrackItems(track);
          const firstIncomplete = getFirstIncompleteItem(track, completed);
          const href = unlocked ? `/dashboard/training/${track.slug}` : '/dashboard/training';
          return (
            <article
              key={track.id}
              className={cn(
                'group relative overflow-hidden rounded-3xl border bg-white shadow-sm transition duration-300',
                unlocked ? 'border-navy/10 hover:-translate-y-0.5 hover:shadow-lg' : 'border-navy/5 opacity-90',
              )}
            >
              <div className={cn('h-1.5', track.accent === 'orange' ? 'bg-orange' : 'bg-cyan')} />
              <div className="p-6 md:p-7">
                <div className="flex items-start justify-between gap-4">
                  <div className={cn(
                    'flex h-12 w-12 items-center justify-center rounded-2xl',
                    track.accent === 'orange' ? 'bg-orange-50 text-orange' : 'bg-cyan-50 text-cyan-600',
                  )}>
                    {unlocked ? <Route size={23} aria-hidden /> : <LockKeyhole size={21} aria-hidden />}
                  </div>
                  <span className="rounded-full bg-navy/[.04] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-eyebrow text-navy/45">{track.code}</span>
                </div>
                <p className="mt-6 text-xs font-semibold text-navy/45">{t('become')} {track.shortTitle}</p>
                <h4 className="mt-1 max-w-xl text-xl font-semibold leading-tight text-navy md:text-2xl">{track.title}</h4>
                <p className="mt-3 max-w-xl text-sm leading-6 text-navy/55">{track.description}</p>

                <div className="mt-6 flex items-center justify-between text-xs">
                  <span className="text-navy/50">{track.modules.length} {t('modules')} · {items.length} {t('items')}</span>
                  <span className="font-semibold text-navy">{progress.percent}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy/[.07]">
                  <div
                    className={cn('h-full rounded-full transition-all duration-700', track.accent === 'orange' ? 'bg-orange' : 'bg-cyan')}
                    style={{width: `${progress.percent}%`}}
                  />
                </div>

                <ol className="mt-6 space-y-2">
                  {track.modules.slice(0, 4).map((module, moduleIndex) => {
                    const moduleComplete = module.items.every((item) => completed.includes(item.id));
                    return (
                      <li key={module.id} className="flex items-center gap-3 rounded-xl bg-navy/[.025] px-3 py-2.5">
                        <span className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
                          moduleComplete ? 'bg-cyan text-white' : 'bg-white text-navy/45 shadow-sm',
                        )}>
                          {moduleComplete ? <Check size={13} aria-hidden /> : String(moduleIndex + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-navy/70">{module.title}</span>
                        <span className="text-[10px] text-navy/35">{module.items.length}</span>
                      </li>
                    );
                  })}
                </ol>
                {track.modules.length > 4 ? <p className="mt-2 pl-10 text-[11px] text-navy/40">+ {track.modules.length - 4} {t('moreModules')}</p> : null}

                {unlocked ? (
                  <div className="mt-7 flex flex-wrap gap-3">
                    <Link href={href} className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800">
                      {progress.completed ? t('viewCourse') : t('exploreCourse')} <ArrowRight size={15} aria-hidden />
                    </Link>
                    {firstIncomplete && progress.completed ? (
                      <Link href={`/dashboard/training/${track.slug}/${firstIncomplete.slug}`} className="inline-flex items-center rounded-full border border-navy/10 px-5 py-2.5 text-sm font-semibold text-navy hover:border-orange">
                        {t('resume')}
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-7 flex items-center gap-3 rounded-2xl bg-cyan-50 p-4 text-sm text-cyan-600">
                    <LockKeyhole size={18} className="shrink-0" aria-hidden />
                    <span>{t('completeTrackerFirst')}</span>
                  </div>
                )}
              </div>
              <span className="pointer-events-none absolute -bottom-16 -right-10 text-[160px] font-semibold leading-none text-navy/[.025]">{trackIndex + 1}</span>
            </article>
          );
        })}
      </div>

      <section className="rounded-3xl border border-navy/10 bg-white p-6 shadow-sm md:p-8">
        <div className="grid gap-7 lg:grid-cols-[.8fr_1.5fr] lg:items-start">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-orange"><Award size={21} aria-hidden /></div>
            <p className="mt-5 text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('learningJourney')}</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-navy">{t('howItWorks')}</h3>
            <p className="mt-3 text-sm leading-6 text-navy/55">{t('howItWorksBody')}</p>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              {icon: BookOpen, title: t('stepLearn'), body: t('stepLearnBody')},
              {icon: Sparkles, title: t('stepPractice'), body: t('stepPracticeBody')},
              {icon: Award, title: t('stepUnlock'), body: t('stepUnlockBody')},
            ].map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="rounded-2xl bg-[#f7f8fb] p-5">
                  <div className="flex items-center justify-between">
                    <Icon size={19} className="text-cyan" aria-hidden />
                    <span className="text-[10px] font-semibold text-navy/30">0{index + 1}</span>
                  </div>
                  <h4 className="mt-6 text-sm font-semibold text-navy">{step.title}</h4>
                  <p className="mt-2 text-xs leading-5 text-navy/50">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    </div>
  );
}

