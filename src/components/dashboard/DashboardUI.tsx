import type {LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';
import {cn} from '@/lib/utils';

export function PageHeader({eyebrow, title, body, action}: {eyebrow?: string; title: string; body: string; action?: ReactNode}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow ? <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{eyebrow}</p> : null}
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-navy sm:text-2xl">{title}</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy/55">{body}</p>
      </div>
      {action ? <div className="w-full shrink-0 sm:w-auto">{action}</div> : null}
    </div>
  );
}

export function Card({children, className}: {children: ReactNode; className?: string}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-navy/10 bg-white p-4 shadow-[0_1px_2px_rgba(1,19,67,0.04)] sm:p-5',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionHeading({title, action}: {title: string; action?: ReactNode}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="h-4 w-1 rounded-full bg-orange" aria-hidden />
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy/55">{title}</h3>
      </div>
      {action}
    </div>
  );
}

const STAT_TONES = {
  orange: {icon: 'bg-orange-50 text-orange', accent: 'bg-orange'},
  cyan: {icon: 'bg-cyan-50 text-cyan-600', accent: 'bg-cyan'},
  navy: {icon: 'bg-navy/5 text-navy', accent: 'bg-navy'},
};

export function StatCard({
  label,
  value,
  note,
  tone = 'orange',
  icon: Icon,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: 'orange' | 'cyan' | 'navy';
  icon?: LucideIcon;
}) {
  const styles = STAT_TONES[tone];

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgba(1,19,67,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-navy/15 hover:shadow-[0_14px_28px_-16px_rgba(1,19,67,0.35)]">
      <span
        className={cn('absolute inset-y-0 left-0 w-[3px] opacity-0 transition-opacity group-hover:opacity-100', styles.accent)}
        aria-hidden
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-navy/45">{label}</p>
        {Icon ? (
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', styles.icon)}>
            <Icon size={18} aria-hidden />
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          'mt-4 font-semibold tracking-tight text-navy tabular-nums',
          value.length > 9 ? 'text-xl' : 'text-3xl',
        )}
      >
        {value}
      </p>
      {note ? <p className="mt-1 text-xs text-navy/45">{note}</p> : null}
    </div>
  );
}

export function StatusBadge({status}: {status: string}) {
  const tone =
    ['approved', 'publish', 'published', 'working', 'resolved'].includes(status) ? 'border-green-200 bg-green-50 text-green-700' :
    ['pending', 'in_progress'].includes(status) ? 'border-amber-200 bg-amber-50 text-amber-700' :
    ['changes', 'rejected', 'faulty'].includes(status) ? 'border-red-200 bg-red-50 text-red-700' :
    'border-navy/10 bg-navy/5 text-navy/60';
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide', tone)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {status}
    </span>
  );
}

export function PrimaryButton({children, onClick, type = 'button', disabled = false}: {children: ReactNode; onClick?: () => void; type?: 'button' | 'submit'; disabled?: boolean}) {
  return <button type={type} onClick={onClick} disabled={disabled} className="rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40">{children}</button>;
}
