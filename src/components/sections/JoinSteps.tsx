import Image from 'next/image';
import {useTranslations} from 'next-intl';
import {Check} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {anton, sectionTitle} from '@/lib/fonts';

/* How to join, in four steps, ending with the two ways in: become a Cityzen
   or host a run. Training comes before the first run: collecting data takes
   the Run Tracker course, organising runs the Run Leader course. */

const STEPS = [
  {key: 'one', img: '/lived/nairobi-start-crowd.jpg'},
  {key: 'two', img: '/lived/run-leader-sensor.jpg'},
  {key: 'three', img: '/lived/lagos-pack-run.jpg'},
  {key: 'four', img: '/lived/run-leaders-sensors.jpg'},
] as const;

export function JoinSteps() {
  const t = useTranslations('JoinSteps');

  return (
    <section id="join" className="scroll-mt-20 bg-cyan-50 px-4 py-20 md:px-8 md:py-28 lg:px-20">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('eyebrow')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
              {t('titleOne')}
              <br />
              <span className="text-cyan">{t('titleTwo')}</span>
            </h2>
          </div>
          <ul className="flex flex-wrap gap-2">
            {(['free', 'noExperience', 'sensors'] as const).map((k) => (
              <li key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-extrabold text-navy">
                <Check size={15} strokeWidth={3} className="text-cyan-600" aria-hidden />
                {t(`chips.${k}`)}
              </li>
            ))}
          </ul>
        </div>

        <ol className="mt-12 grid gap-5 md:grid-cols-2 md:gap-6 xl:grid-cols-4">
          {STEPS.map((step, i) => {
            const last = i === STEPS.length - 1;
            return (
              <li
                key={step.key}
                className={cn('flex flex-col gap-4 rounded-[26px] p-6 md:p-7', last ? 'bg-cyan text-[#04121C]' : 'bg-white text-navy')}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={cn(
                      anton.className,
                      'flex h-16 w-16 items-center justify-center rounded-full text-3xl text-white md:h-[76px] md:w-[76px] md:text-4xl',
                      last ? 'bg-navy' : 'bg-cyan',
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className={cn('rounded-full px-3 py-1.5 text-[13px] font-extrabold', last ? 'bg-white' : 'bg-cyan-50')}>
                    {t(`steps.${step.key}.time`)}
                  </span>
                </div>
                <h3 className="text-2xl font-extrabold leading-tight tracking-[-0.02em] md:text-[28px]">{t(`steps.${step.key}.title`)}</h3>
                <p className={cn('text-base leading-relaxed', last ? 'text-[#04121C]' : 'text-ink-body')}>{t(`steps.${step.key}.body`)}</p>
                <div className="relative mt-auto aspect-[3/2] overflow-hidden rounded-[18px]">
                  <Image src={step.img} alt="" fill sizes="(min-width: 1280px) 300px, (min-width: 768px) 50vw, 100vw" className="object-cover" />
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-12 flex flex-col items-center gap-4 text-center">
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/register"
              className="inline-flex min-h-[60px] items-center justify-center rounded-full bg-orange px-9 text-lg font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600"
            >
              {t('becomeCityzen')}
            </Link>
            <Link
              href="/register?intent=host"
              className="inline-flex min-h-[60px] items-center justify-center rounded-full border-2 border-navy px-9 text-lg font-extrabold text-navy transition-colors hover:bg-navy hover:text-white"
            >
              {t('hostRun')}
            </Link>
          </div>
          <p className="text-[15px] font-bold text-ink-body">{t('footnote')}</p>
        </div>
      </div>
    </section>
  );
}
