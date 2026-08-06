'use client';

import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileQuestion,
  Lightbulb,
  List,
  LockKeyhole,
  Menu,
  MessageSquareText,
  PlayCircle,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {MigratedTrainingItem} from '@/data/training-content';
import type {SessionUser} from '@/data/types';
import type {TrainingItem, TrainingModule, TrainingTrack} from '@/data/training';
import {getAdjacentTrainingItems, getTrackItems} from '@/data/training';
import {useDashboardStore} from '@/lib/dashboard-store';
import {getTrackProgress, isTrackUnlocked} from '@/lib/training';
import {cn} from '@/lib/utils';

function TrainingItemIcon({item, completed, active}: {item: TrainingItem; completed: boolean; active: boolean}) {
  if (completed) return <CheckCircle2 size={18} className="text-cyan" aria-hidden />;
  if (item.kind === 'quiz') return <FileQuestion size={17} className={active ? 'text-orange' : 'text-navy/35'} aria-hidden />;
  return <PlayCircle size={17} className={active ? 'text-orange' : 'text-navy/35'} aria-hidden />;
}

function Curriculum({
  track,
  activeItem,
  completedItems,
  migratedTitles,
  migratedModuleTitles,
  onNavigate,
}: {
  track: TrainingTrack;
  activeItem: TrainingItem;
  completedItems: string[];
  migratedTitles: Record<string, string>;
  migratedModuleTitles: Record<string, string>;
  onNavigate?: () => void;
}) {
  const t = useTranslations('Dashboard.training');
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-navy/10 px-5 py-5">
        <div><p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('curriculum')}</p><h3 className="mt-1 text-base font-semibold text-navy">{t('courseContent')}</h3></div>
        <span className="text-xs text-navy/45">{getTrackItems(track).length} {t('items')}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3 [scrollbar-gutter:stable]">
        {track.modules.map((module, moduleIndex) => {
          const activeModule = module.items.some((item) => item.id === activeItem.id);
          const completedCount = module.items.filter((item) => completedItems.includes(item.id)).length;
          return (
            <details key={module.id} open={activeModule} className="group border-b border-navy/[.07]">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 marker:hidden">
                <span className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold',
                  completedCount === module.items.length ? 'bg-cyan text-white' : activeModule ? 'bg-navy text-white' : 'bg-navy/[.05] text-navy/45',
                )}>
                  {completedCount === module.items.length ? <Check size={15} /> : String(moduleIndex + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-5 text-navy">{migratedModuleTitles[module.id] ?? module.title}</span>
                  <span className="mt-1 block text-[11px] text-navy/45">{completedCount}/{module.items.length}</span>
                </span>
                <ChevronDown size={16} className="text-navy/30 transition group-open:rotate-180" />
              </summary>
              <ul className="pb-3">
                {module.items.map((item) => {
                  const active = item.id === activeItem.id;
                  const completed = completedItems.includes(item.id);
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/dashboard/training/${track.slug}/${item.slug}`}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-start gap-3 border-l-2 py-3 pl-7 pr-5 text-[13px] leading-5 transition',
                          active ? 'border-orange bg-orange-50 font-semibold text-navy' : 'border-transparent text-navy/55 hover:bg-navy/[.025] hover:text-navy',
                        )}
                      >
                        <span className="mt-0.5"><TrainingItemIcon item={item} completed={completed} active={active} /></span>
                        <span className="flex-1">{migratedTitles[item.id] ?? item.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function QuizExperience({
  item,
  module,
  displayTitle,
  quizSettings,
  onAttempt,
}: {
  item: TrainingItem;
  module: TrainingModule;
  displayTitle: string;
  quizSettings?: MigratedTrainingItem['quizSettings'];
  onAttempt: (score: number, total: number, passed: boolean) => void;
}) {
  const t = useTranslations('Dashboard.training');
  const {state} = useDashboardStore();
  const questions = item.questions ?? [];
  const previousAttempt = state.quizAttempts[item.id];
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{score: number; total: number; passed: boolean} | null>(null);
  const passingGrade = quizSettings?.passingGrade ?? 80;
  const passingScore = Math.ceil(questions.length * (passingGrade / 100));

  if (!questions.length) {
    return (
      <div className="rounded-3xl border border-cyan/20 bg-cyan-50 p-6 md:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-cyan shadow-sm"><FileQuestion size={22} aria-hidden /></div>
        <h3 className="mt-5 text-xl font-semibold text-navy">{t('assessmentReadyTitle')}</h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-navy/55">{t('assessmentMigrationBody')}</p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-cyan-600 shadow-sm"><Sparkles size={14} /> {t('frontendReady')}</div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="space-y-5">
        <div className={cn('rounded-3xl border p-6 text-center md:p-9', result.passed ? 'border-cyan/20 bg-cyan-50' : 'border-orange/20 bg-orange-50')}>
          <div className={cn('mx-auto flex h-16 w-16 items-center justify-center rounded-full text-white', result.passed ? 'bg-cyan' : 'bg-orange')}>
            {result.passed ? <Award size={28} aria-hidden /> : <RotateCcw size={25} aria-hidden />}
          </div>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-eyebrow text-navy/40">{t('yourScore')}</p>
          <p className="mt-1 text-4xl font-semibold text-navy">{result.score}/{result.total}</p>
          <h3 className="mt-4 text-xl font-semibold text-navy">{result.passed ? t('assessmentPassed') : t('keepLearning')}</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-navy/55">{result.passed ? t('assessmentPassedBody') : t('assessmentRetryBody', {score: passingScore})}</p>
          {!result.passed ? (
            <button type="button" onClick={() => {setStarted(true); setCurrent(0); setAnswers({}); setResult(null);}} className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"><RotateCcw size={15} /> {t('tryAgain')}</button>
          ) : null}
        </div>
        <section className="overflow-hidden rounded-3xl border border-navy/10 bg-white" aria-labelledby="answer-review-title">
          <div className="border-b border-navy/10 px-5 py-5 md:px-7">
            <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('knowledgeCheck')}</p>
            <h3 id="answer-review-title" className="mt-1 text-lg font-semibold text-navy">{t('reviewAnswers')}</h3>
          </div>
          <ol className="divide-y divide-navy/[.07]">
            {questions.map((question, questionIndex) => {
              const selectedIndex = answers[question.id];
              const correct = selectedIndex === question.correctOption;
              return (
                <li key={question.id} className="p-5 md:p-7">
                  <div className="flex items-start gap-3">
                    <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white', correct ? 'bg-cyan' : 'bg-orange')}>
                      {correct ? <Check size={14} aria-hidden /> : questionIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold leading-6 text-navy">{question.prompt}</p>
                      <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                        <div className={cn('rounded-2xl border p-3', correct ? 'border-cyan/20 bg-cyan-50' : 'border-orange/20 bg-orange-50')}>
                          <dt className="font-semibold uppercase tracking-[0.12em] text-navy/40">{t('yourAnswer')}</dt>
                          <dd className="mt-1.5 leading-5 text-navy/70">{question.options[selectedIndex]}</dd>
                        </div>
                        {!correct ? (
                          <div className="rounded-2xl border border-cyan/20 bg-cyan-50 p-3">
                            <dt className="font-semibold uppercase tracking-[0.12em] text-navy/40">{t('correctAnswer')}</dt>
                            <dd className="mt-1.5 leading-5 text-navy/70">{question.options[question.correctOption]}</dd>
                          </div>
                        ) : null}
                      </dl>
                      {question.explanation ? <p className="mt-3 text-xs leading-5 text-navy/50">{question.explanation}</p> : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="overflow-hidden rounded-3xl border border-navy/10 bg-white">
        <div className="bg-navy p-6 text-white md:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange text-white"><FileQuestion size={22} aria-hidden /></div>
          <p className="mt-6 text-[10px] font-semibold uppercase tracking-eyebrow text-cyan">{t('knowledgeCheck')}</p>
          <h3 className="mt-2 max-w-2xl text-2xl font-semibold leading-tight">{displayTitle}</h3>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-soft">{t('quizIntro')}</p>
        </div>
        <div className="grid gap-3 p-6 sm:grid-cols-3 md:p-8">
          <div className="rounded-2xl bg-[#f7f8fb] p-4"><p className="text-xs text-navy/45">{t('questions')}</p><p className="mt-2 text-2xl font-semibold text-navy">{questions.length}</p></div>
          <div className="rounded-2xl bg-[#f7f8fb] p-4"><p className="text-xs text-navy/45">{t('passMark')}</p><p className="mt-2 text-2xl font-semibold text-navy">{passingGrade}%</p></div>
          <div className="rounded-2xl bg-[#f7f8fb] p-4"><p className="text-xs text-navy/45">{t('timeLimit')}</p><p className="mt-2 text-lg font-semibold text-navy">{quizSettings?.timeValue ? `${quizSettings.timeValue} ${quizSettings.timeType}` : t('none')}</p></div>
        </div>
        <div className="flex flex-col gap-3 border-t border-navy/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between md:px-8">
          <p className="text-xs text-navy/45">{previousAttempt ? t('lastScore', {score: previousAttempt.score, total: previousAttempt.total}) : t('attemptWhenReady')}</p>
          <button type="button" onClick={() => setStarted(true)} className="inline-flex items-center justify-center gap-2 rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">{t('startQuiz')} <ArrowRight size={15} /></button>
        </div>
      </div>
    );
  }

  const question = questions[current];
  const answer = answers[question.id];
  const isLast = current === questions.length - 1;

  function finish() {
    const score = questions.reduce((total, candidate) => total + (answers[candidate.id] === candidate.correctOption ? 1 : 0), 0);
    const passed = score >= passingScore;
    setResult({score, total: questions.length, passed});
    onAttempt(score, questions.length, passed);
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-navy/10 bg-white">
      <div className="flex items-center justify-between border-b border-navy/10 px-5 py-4 md:px-7">
        <p className="text-xs font-semibold text-navy">{t('questionOf', {current: current + 1, total: questions.length})}</p>
        <span className="text-xs text-navy/40">{Math.round(((current + 1) / questions.length) * 100)}%</span>
      </div>
      <div className="h-1 bg-navy/[.06]"><div className="h-full bg-orange transition-all" style={{width: `${((current + 1) / questions.length) * 100}%`}} /></div>
      <fieldset className="p-5 md:p-8">
        <legend className="max-w-3xl text-lg font-semibold leading-7 text-navy md:text-xl">{question.prompt}</legend>
        <div className="mt-6 grid gap-3">
          {question.options.map((option, optionIndex) => {
            const selected = answer === optionIndex;
            return (
              <label key={option} className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition', selected ? 'border-orange bg-orange-50' : 'border-navy/10 hover:border-cyan')}>
                <input type="radio" name={question.id} value={optionIndex} checked={selected} onChange={() => setAnswers({...answers, [question.id]: optionIndex})} className="sr-only" />
                <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', selected ? 'border-orange bg-orange text-white' : 'border-navy/20 bg-white')}>{selected ? <Check size={12} /> : null}</span>
                <span className="text-sm leading-6 text-navy/70">{option}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex items-center justify-between border-t border-navy/10 px-5 py-4 md:px-8">
        <button type="button" disabled={current === 0} onClick={() => setCurrent(current - 1)} className="inline-flex items-center gap-2 text-sm font-semibold text-navy disabled:opacity-30"><ArrowLeft size={15} /> {t('back')}</button>
        <button
          type="button"
          disabled={answer === undefined}
          onClick={() => isLast ? finish() : setCurrent(current + 1)}
          className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-35"
        >
          {isLast ? t('submitQuiz') : t('nextQuestion')} <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}

function LessonOverview({
  item,
  module,
  migratedContent,
  displayTitle,
}: {
  item: TrainingItem;
  module: TrainingModule;
  migratedContent: MigratedTrainingItem | null;
  displayTitle: string;
}) {
  const t = useTranslations('Dashboard.training');
  const hasEmbeddedVideo = migratedContent?.contentHtml?.includes('<iframe') ?? false;
  const hasMigratedBody = Boolean(migratedContent?.contentHtml);
  return (
    <div className="space-y-8">
      {!hasEmbeddedVideo ? item.videos?.map((video) => (
        <figure key={video.embedUrl} className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-navy/10 bg-navy shadow-sm">
          <div className="aspect-video w-full min-w-0 overflow-hidden"><iframe src={video.embedUrl} title={video.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="block h-full w-full max-w-full border-0" /></div>
          <figcaption className="px-4 py-3 text-xs text-white/60">{video.title}</figcaption>
        </figure>
      )) : null}

      {hasMigratedBody ? (
        <section className="overflow-hidden rounded-3xl border border-navy/10 bg-white p-5 shadow-sm md:p-8">
          <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('lessonOverview')}</p>
          <div
            className="mt-5 text-base leading-7 text-navy/75 [&_a]:font-semibold [&_a]:text-cyan-600 [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-orange [&_blockquote]:bg-orange-50 [&_blockquote]:px-5 [&_blockquote]:py-3 [&_figcaption]:mt-2 [&_figcaption]:text-sm [&_figcaption]:text-navy/50 [&_figure]:my-7 [&_h1]:mb-4 [&_h1]:text-3xl [&_h1]:font-semibold [&_h2]:mb-4 [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mb-3 [&_h3]:mt-7 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:mb-3 [&_h4]:mt-6 [&_h4]:text-lg [&_h4]:font-semibold [&_h5]:mb-2 [&_h5]:mt-5 [&_h5]:text-base [&_h5]:font-semibold [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full [&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-2xl [&_li]:my-2 [&_ol]:my-5 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-4 [&_strong]:font-semibold [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-navy/10 [&_td]:p-3 [&_th]:border [&_th]:border-navy/10 [&_th]:bg-navy/[.04] [&_th]:p-3 [&_ul]:my-5 [&_ul]:list-disc [&_ul]:pl-6"
            dangerouslySetInnerHTML={{__html: migratedContent?.contentHtml ?? ''}}
          />
        </section>
      ) : (
        <>
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('lessonOverview')}</p>
            <p className="mt-3 max-w-3xl text-lg leading-8 text-navy/70">{module.description}</p>
            <p className="mt-4 max-w-3xl text-base leading-7 text-navy/60">{t('lessonFocus', {lesson: displayTitle})}</p>
          </section>

          <section className="rounded-3xl bg-navy p-6 text-white md:p-8">
            <div className="flex items-center gap-3"><Target size={20} className="text-orange" aria-hidden /><h3 className="text-lg font-semibold">{t('learningOutcomes')}</h3></div>
            <ul className="mt-5 grid gap-3 md:grid-cols-2">
              {module.outcomes.map((outcome) => (
                <li key={outcome} className="flex gap-3 rounded-2xl bg-white/[.06] p-4 text-[15px] leading-7 text-white/75"><CheckCircle2 size={18} className="mt-1 shrink-0 text-cyan" aria-hidden /> {outcome}</li>
              ))}
            </ul>
          </section>

          <section className="grid gap-4 md:grid-cols-3">
            {[
              {icon: BookOpen, label: t('learn'), body: t('learnCardBody')},
              {icon: Lightbulb, label: t('notice'), body: t('noticeCardBody')},
              {icon: Sparkles, label: t('apply'), body: t('applyCardBody')},
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm">
                  <Icon size={19} className="text-cyan" aria-hidden />
                  <h3 className="mt-5 text-base font-semibold text-navy">{card.label}</h3>
                  <p className="mt-2 text-sm leading-6 text-navy/55">{card.body}</p>
                </div>
              );
            })}
          </section>

          <section className="rounded-2xl border border-orange/15 bg-orange-50 p-5 md:p-6">
            <div className="flex gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-orange shadow-sm"><MessageSquareText size={18} aria-hidden /></div>
              <div><p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('reflection')}</p><h3 className="mt-2 text-base font-semibold leading-6 text-navy">{module.practicePrompt}</h3><p className="mt-2 text-sm leading-6 text-navy/55">{t('saveReflection')}</p></div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export function TrainingPlayer({
  track,
  module,
  item,
  user,
  prerequisite = null,
  migratedContent,
  migratedTitles = {},
  migratedModuleTitles = {},
}: {
  track: TrainingTrack;
  module: TrainingModule;
  item: TrainingItem;
  user: SessionUser;
  prerequisite?: {slug: string; shortTitle: string} | null;
  migratedContent: MigratedTrainingItem | null;
  migratedTitles?: Record<string, string>;
  migratedModuleTitles?: Record<string, string>;
}) {
  const t = useTranslations('Dashboard.training');
  const {state, completeTrainingItem, recordQuizAttempt, saveTrainingNote} = useDashboardStore();
  const [tab, setTab] = useState<'overview' | 'notes'>('overview');
  const [curriculumOpen, setCurriculumOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const items = useMemo(() => getTrackItems(track), [track]);
  const adjacent = getAdjacentTrainingItems(track, item.id);
  const progress = getTrackProgress(track, state.completedTrainingItems);
  const completed = state.completedTrainingItems.includes(item.id);
  const unlocked = isTrackUnlocked(track, user, state.completedTrainingItems);
  const displayTitle = migratedTitles[item.id] ?? migratedContent?.title ?? item.title;
  const quizItem = migratedContent?.questions?.length ? {...item, questions: migratedContent.questions} : item;

  useEffect(() => {
    setNote(state.trainingNotes[item.id] ?? '');
  }, [item.id, state.trainingNotes]);

  useEffect(() => {
    setCurriculumOpen(false);
    setTab('overview');
    setSaved(false);
  }, [item.id]);

  useEffect(() => {
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') setCurriculumOpen(false);
    }
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  if (!unlocked) {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-3xl items-center justify-center py-10">
        <div className="w-full rounded-3xl border border-navy/10 bg-white p-7 text-center shadow-sm md:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cyan-50 text-cyan"><LockKeyhole size={27} /></div>
          <p className="mt-6 text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('prerequisiteRequired')}</p>
          <h2 className="mt-2 text-2xl font-semibold text-navy">{t('lessonLocked')}</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-navy/55">{t('lessonLockedBody', {track: prerequisite?.shortTitle ?? 'Run Tracker'})}</p>
          <Link href={`/dashboard/training/${prerequisite?.slug ?? 'run-tracker'}`} className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">{t('viewPrerequisite')} <ArrowRight size={15} /></Link>
        </div>
      </div>
    );
  }

  const previousHref = adjacent.previous ? `/dashboard/training/${track.slug}/${adjacent.previous.slug}` : null;
  const nextHref = adjacent.next ? `/dashboard/training/${track.slug}/${adjacent.next.slug}` : null;

  // Quizzes only count once passed, so advancing past one must not complete it.
  const completeOnAdvance = () => {
    if (item.kind === 'lesson' && !completed) completeTrainingItem(item.id);
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1450px] pb-8 lg:h-[calc(100dvh-137px)] lg:pb-0">
      <section className="rounded-3xl border border-navy/10 bg-white shadow-sm lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden">
        <header className="sticky top-[73px] z-20 shrink-0 rounded-t-[23px] bg-navy text-white lg:static">
          <div className="flex items-center gap-3 px-4 py-4 md:px-6">
            <Link href={`/dashboard/training/${track.slug}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20" aria-label={t('backToCourse')}><ArrowLeft size={17} /></Link>
            <div className="min-w-0 flex-1"><p className="truncate text-base font-semibold">{track.shortTitle}</p><p className="mt-0.5 truncate text-xs text-white/50">{migratedModuleTitles[module.id] ?? module.title}</p></div>
            <div className="hidden min-w-52 sm:block"><div className="flex justify-between text-xs text-white/55"><span>{t('courseProgress')}</span><span>{progress.percent}%</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-orange" style={{width: `${progress.percent}%`}} /></div></div>
            <button type="button" onClick={() => setCurriculumOpen(true)} aria-label={t('courseContent')} className="flex h-9 items-center gap-2 rounded-full bg-white/10 px-3 text-xs font-semibold lg:hidden"><Menu size={16} /> <span className="hidden sm:inline">{t('courseContent')}</span></button>
          </div>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)] lg:min-h-0 lg:flex-1 lg:grid-cols-[340px_minmax(0,1fr)]">
          <aside className="hidden min-h-0 overflow-hidden border-r border-navy/10 bg-white lg:block">
            <Curriculum track={track} activeItem={item} completedItems={state.completedTrainingItems} migratedTitles={migratedTitles} migratedModuleTitles={migratedModuleTitles} />
          </aside>

          <main className="min-w-0 bg-[#f7f8fb] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-gutter:stable]" data-training-content>
            <div className="border-b border-navy/10 bg-white px-5 pt-6 md:px-8 md:pt-8">
              <div className="mx-auto max-w-4xl">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-eyebrow">
                  <span className={item.kind === 'quiz' ? 'text-orange' : 'text-cyan-600'}>{item.kind === 'quiz' ? t('quiz') : t('lesson')}</span>
                  <span className="text-navy/20">/</span>
                  <span className="text-navy/40">{t('itemOf', {current: adjacent.index + 1, total: items.length})}</span>
                  {completed ? <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-1 text-cyan-600"><Check size={12} /> {t('completed')}</span> : null}
                </div>
                <h1 className="mt-3 max-w-3xl text-2xl font-semibold leading-tight tracking-tight text-navy md:text-3xl">{displayTitle}</h1>
                <p className="mt-3 max-w-3xl text-base leading-7 text-navy/55">{module.description}</p>
                <div className="mt-7 flex gap-6" role="tablist" aria-label={t('lessonTabs')}>
                  {(['overview', 'notes'] as const).map((value) => (
                    <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={cn('flex items-center gap-2 border-b-2 pb-3 text-[15px] font-semibold transition', tab === value ? 'border-orange text-navy' : 'border-transparent text-navy/40 hover:text-navy')}>
                      {value === 'overview' ? <BookOpen size={16} /> : <MessageSquareText size={16} />}
                      {value === 'overview' ? t('overview') : t('notes')}
                      {value === 'notes' && state.trainingNotes[item.id] ? <Circle size={6} fill="currentColor" className="text-orange" /> : null}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-6 md:px-8 md:py-8">
              <div className="mx-auto max-w-4xl">
                {tab === 'overview' ? (
                  item.kind === 'quiz' ? (
                    <QuizExperience item={quizItem} module={module} displayTitle={displayTitle} quizSettings={migratedContent?.quizSettings} onAttempt={(score, total, passed) => recordQuizAttempt(item.id, {score, total, passed})} />
                  ) : (
                    <LessonOverview item={item} module={module} migratedContent={migratedContent} displayTitle={displayTitle} />
                  )
                ) : (
                  <section className="rounded-3xl border border-navy/10 bg-white p-5 shadow-sm md:p-8">
                    <div className="flex items-start gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan-50 text-cyan"><MessageSquareText size={20} /></div>
                      <div><h2 className="text-lg font-semibold text-navy">{t('yourNotes')}</h2><p className="mt-1 text-sm leading-6 text-navy/55">{t('notesBody')}</p></div>
                    </div>
                    <label htmlFor={`note-${item.id}`} className="sr-only">{t('yourNotes')}</label>
                    <textarea id={`note-${item.id}`} value={note} onChange={(event) => {setNote(event.target.value); setSaved(false);}} placeholder={t('notesPlaceholder')} className="mt-6 min-h-64 w-full resize-y rounded-2xl border border-navy/10 bg-[#f7f8fb] p-4 text-base leading-7 text-navy outline-none placeholder:text-navy/30 focus:border-cyan" />
                    <div className="mt-4 flex items-center justify-between gap-3"><p className="text-[10px] text-navy/35">{t('savedInBrowser')}</p><button type="button" onClick={() => {saveTrainingNote(item.id, note); setSaved(true);}} className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"><Save size={15} /> {saved ? t('saved') : t('saveNote')}</button></div>
                  </section>
                )}
              </div>
            </div>

            <footer className="border-t border-navy/10 bg-white px-4 py-4 md:px-8">
              <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  {previousHref ? <Link href={previousHref} className="inline-flex items-center gap-2 rounded-full border border-navy/10 px-4 py-2.5 text-xs font-semibold text-navy hover:border-cyan"><ArrowLeft size={14} /> {t('previous')}</Link> : <Link href={`/dashboard/training/${track.slug}`} className="inline-flex items-center gap-2 rounded-full border border-navy/10 px-4 py-2.5 text-xs font-semibold text-navy"><List size={14} /> {t('courseContent')}</Link>}
                  {nextHref ? <Link href={nextHref} onClick={completeOnAdvance} className="inline-flex items-center gap-2 rounded-full border border-navy/10 px-4 py-2.5 text-xs font-semibold text-navy hover:border-cyan">{t('next')} <ArrowRight size={14} /></Link> : null}
                </div>
                {item.kind === 'lesson' ? (
                  <button type="button" disabled={completed} onClick={() => completeTrainingItem(item.id)} className={cn('inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition', completed ? 'bg-cyan-50 text-cyan-600' : 'bg-orange text-white hover:bg-orange-600')}>
                    {completed ? <><CheckCircle2 size={16} /> {t('completed')}</> : <><Check size={16} /> {t('markLessonComplete')}</>}
                  </button>
                ) : null}
              </div>
            </footer>
          </main>
        </div>
      </section>

      {curriculumOpen ? (
        <div className="fixed inset-0 z-50 bg-navy/45 lg:hidden" role="dialog" aria-modal="true" aria-label={t('courseContent')} onClick={() => setCurriculumOpen(false)}>
          <aside className="flex h-full w-[min(88vw,360px)] flex-col overflow-hidden bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-navy/10 px-5 py-4"><span className="text-sm font-semibold text-navy">{track.shortTitle}</span><button type="button" onClick={() => setCurriculumOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/[.05] text-navy" aria-label={t('closeCurriculum')}><X size={18} /></button></div>
            <div className="min-h-0 flex-1">
              <Curriculum track={track} activeItem={item} completedItems={state.completedTrainingItems} migratedTitles={migratedTitles} migratedModuleTitles={migratedModuleTitles} onNavigate={() => setCurriculumOpen(false)} />
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
