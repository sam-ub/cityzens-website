'use client';

import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Download,
  FileQuestion,
  ListChecks,
  LockKeyhole,
  PlayCircle,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import type {TrainingItem, TrainingTrack} from '@/data/training';
import {getTrackItems} from '@/data/training';
import {apiFetchBlob, TRAINING} from '@/lib/api';
import {useDashboardStore} from '@/lib/dashboard-store';
import {getFirstIncompleteItem, getTrackProgress, isTrackUnlocked} from '@/lib/training';
import {cn} from '@/lib/utils';

function ItemIcon({item, completed, locked}: {item: TrainingItem; completed: boolean; locked: boolean}) {
  if (completed) return <CheckCircle2 size={18} className="text-cyan" aria-hidden />;
  if (locked) return <LockKeyhole size={16} className="text-navy/25" aria-hidden />;
  if (item.kind === 'quiz') return <FileQuestion size={17} className="text-orange" aria-hidden />;
  return <PlayCircle size={17} className="text-cyan" aria-hidden />;
}

export function TrainingCourse({
  track,
  user,
  prerequisite = null,
  migratedTitles = {},
  migratedModuleTitles = {},
}: {
  track: TrainingTrack;
  user: SessionUser;
  prerequisite?: {slug: string; shortTitle: string} | null;
  migratedTitles?: Record<string, string>;
  migratedModuleTitles?: Record<string, string>;
}) {
  const t = useTranslations('Dashboard.training');
  const {state} = useDashboardStore();
  const completed = state.completedTrainingItems;
  const unlocked = isTrackUnlocked(track, user, completed);
  const progress = getTrackProgress(track, completed);
  const items = getTrackItems(track);
  const nextItem = getFirstIncompleteItem(track, completed);
  const [downloading, setDownloading] = useState(false);
  const [certificateError, setCertificateError] = useState(false);

  async function downloadCertificate() {
    setDownloading(true);
    setCertificateError(false);
    try {
      const {blob, filename} = await apiFetchBlob(TRAINING.certificate(track.id));
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = filename || `cityzens-${track.id}-certificate.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(href);
    } catch {
      setCertificateError(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7 pb-10">
      <Link href="/dashboard/training" className="inline-flex items-center gap-2 text-xs font-semibold text-navy/55 transition hover:text-orange">
        <ArrowLeft size={15} aria-hidden /> {t('backToTraining')}
      </Link>

      <section className="relative overflow-hidden rounded-[28px] bg-navy p-6 text-white md:p-9">
        <div className={cn(
          'absolute -right-20 -top-24 h-80 w-80 rounded-full blur-3xl',
          track.accent === 'orange' ? 'bg-orange/20' : 'bg-cyan/20',
        )} />
        <div className="relative grid gap-7 lg:grid-cols-[1fr_280px] lg:items-end">
          <div>
            <div className="flex items-center gap-3">
              <span className={cn(
                'rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-eyebrow',
                track.accent === 'orange' ? 'bg-orange text-white' : 'bg-cyan text-white',
              )}>{track.code}</span>
              <span className="text-xs text-white/45">{track.modules.length} {t('modules')} · {items.length} {t('items')}</span>
            </div>
            <h2 className="mt-5 max-w-3xl text-3xl font-semibold leading-tight tracking-tight md:text-4xl">{track.title}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-soft md:text-base">{track.description}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[.06] p-5 backdrop-blur-sm">
            <div className="flex items-end justify-between gap-3">
              <div><p className="text-xs text-white/45">{t('courseProgress')}</p><p className="mt-1 text-3xl font-semibold">{progress.percent}%</p></div>
              <p className="pb-1 text-xs text-white/55">{progress.completed}/{progress.total}</p>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-orange transition-all duration-700" style={{width: `${progress.percent}%`}} /></div>
            {unlocked && nextItem ? (
              <Link href={`/dashboard/training/${track.slug}/${nextItem.slug}`} className="mt-5 flex items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-orange hover:text-white">
                {progress.completed ? t('continueLearning') : t('startCourse')} <ArrowRight size={15} aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {!unlocked && prerequisite ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-cyan/20 bg-cyan-50 p-5 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-cyan shadow-sm"><LockKeyhole size={20} aria-hidden /></div>
          <div className="flex-1"><h3 className="text-sm font-semibold text-navy">{t('prerequisiteRequired')}</h3><p className="mt-1 text-xs leading-5 text-navy/55">{t('prerequisiteBody', {track: prerequisite.shortTitle})}</p></div>
          <Link href={`/dashboard/training/${prerequisite.slug}`} className="inline-flex items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-xs font-semibold text-white">{t('viewPrerequisite')} <ArrowRight size={14} /></Link>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_290px]">
        <section>
          <div className="mb-4 flex items-end justify-between gap-4">
            <div><p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('curriculum')}</p><h3 className="mt-1 text-2xl font-semibold tracking-tight text-navy">{t('courseContent')}</h3></div>
            <span className="text-xs text-navy/45">{track.modules.length} {t('modules')}</span>
          </div>

          <div className="space-y-3">
            {track.modules.map((module, moduleIndex) => {
              const moduleCompleted = module.items.filter((item) => completed.includes(item.id)).length;
              const isActiveModule = module.items.some((item) => item.id === nextItem?.id);
              return (
                <details key={module.id} open={isActiveModule || moduleIndex === 0} className="group overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
                  <summary className="flex cursor-pointer list-none items-center gap-4 p-5 marker:hidden md:p-6">
                    <span className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold',
                      moduleCompleted === module.items.length ? 'bg-cyan text-white' : 'bg-navy text-white',
                    )}>
                      {moduleCompleted === module.items.length ? <Check size={17} aria-hidden /> : String(moduleIndex + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-5 text-navy md:text-base">{migratedModuleTitles[module.id] ?? module.title}</span>
                      <span className="mt-1 block text-xs text-navy/45">{moduleCompleted}/{module.items.length} {t('itemsComplete')}</span>
                    </span>
                    <ChevronDown size={18} className="shrink-0 text-navy/35 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="border-t border-navy/10 bg-[#fbfcfd] px-4 py-4 md:px-6">
                    <p className="max-w-3xl text-xs leading-5 text-navy/55">{module.description}</p>
                    <ul className="mt-4 divide-y divide-navy/[.07] overflow-hidden rounded-xl border border-navy/[.07] bg-white">
                      {module.items.map((item) => {
                        const itemCompleted = completed.includes(item.id);
                        const content = (
                          <>
                            <ItemIcon item={item} completed={itemCompleted} locked={!unlocked} />
                            <span className="min-w-0 flex-1 text-xs font-medium leading-5 text-navy/75 sm:text-sm">{migratedTitles[item.id] ?? item.title}</span>
                            <span className="hidden rounded-full bg-navy/[.04] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wide text-navy/40 sm:inline">{item.kind === 'quiz' ? t('quiz') : item.duration ?? t('lesson')}</span>
                            {unlocked ? <ArrowRight size={14} className="text-navy/25" aria-hidden /> : null}
                          </>
                        );
                        return (
                          <li key={item.id}>
                            {unlocked ? (
                              <Link href={`/dashboard/training/${track.slug}/${item.slug}`} className="flex items-center gap-3 px-3 py-3 transition hover:bg-orange-50 md:px-4">{content}</Link>
                            ) : (
                              <div className="flex items-center gap-3 px-3 py-3 opacity-60 md:px-4">{content}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </details>
              );
            })}
          </div>
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-orange"><Award size={20} aria-hidden /></div>
            <h3 className="mt-4 text-sm font-semibold text-navy">{t('certificateTitle')}</h3>
            <p className="mt-2 text-xs leading-5 text-navy/50">{progress.complete ? t('certificateEmailed') : t('certificateBody')}</p>
            <div className="mt-5 flex items-center gap-2 rounded-xl bg-navy/[.035] p-3 text-xs text-navy/55">
              {progress.complete ? <CheckCircle2 size={17} className="text-cyan" /> : <Circle size={17} className="text-navy/25" />}
              {progress.complete ? t('certificateReady') : t('finishAllItems')}
            </div>
            {progress.complete ? (
              <>
                <button
                  type="button"
                  onClick={downloadCertificate}
                  disabled={downloading}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-orange disabled:opacity-60"
                >
                  <Download size={15} aria-hidden />
                  {downloading ? t('certificateDownloading') : t('certificateDownload')}
                </button>
                {certificateError ? (
                  <p className="mt-2 text-xs leading-5 text-orange">{t('certificateError')}</p>
                ) : null}
              </>
            ) : null}
          </div>
          <div className="rounded-2xl bg-navy p-5 text-white">
            <ListChecks size={20} className="text-cyan" aria-hidden />
            <h3 className="mt-4 text-sm font-semibold">{t('whatYouWillLearn')}</h3>
            <ul className="mt-3 space-y-3">
              {track.modules.slice(0, 3).flatMap((module) => module.outcomes.slice(0, 1)).map((outcome) => (
                <li key={outcome} className="flex gap-2 text-xs leading-5 text-white/60"><Check size={14} className="mt-0.5 shrink-0 text-orange" /> {outcome}</li>
              ))}
            </ul>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-navy/10 bg-white p-4 text-xs text-navy/55">
            <BookOpen size={18} className="shrink-0 text-cyan" aria-hidden />
            <span>{t('selfPaced')}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
