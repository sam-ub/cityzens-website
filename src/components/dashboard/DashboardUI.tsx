import type {ReactNode} from 'react';
import {cn} from '@/lib/utils';

export function PageHeader({eyebrow, title, body, action}: {eyebrow?: string; title: string; body: string; action?: ReactNode}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow ? <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{eyebrow}</p> : null}
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-navy">{title}</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy/55">{body}</p>
      </div>
      {action}
    </div>
  );
}

export function Card({children, className}: {children: ReactNode; className?: string}) {
  return <section className={cn('rounded-2xl border border-navy/10 bg-white p-5 shadow-sm', className)}>{children}</section>;
}

export function StatCard({label, value, note, tone = 'orange'}: {label: string; value: string; note?: string; tone?: 'orange' | 'cyan' | 'navy'}) {
  const tones = {orange: 'bg-orange-50 text-orange', cyan: 'bg-cyan-50 text-cyan-600', navy: 'bg-navy text-white'};
  return (
    <div className={cn('rounded-2xl p-5', tones[tone])}>
      <p className="text-xs opacity-70">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      {note ? <p className="mt-1 text-xs opacity-65">{note}</p> : null}
    </div>
  );
}

export function StatusBadge({status}: {status: string}) {
  const tone =
    status === 'approved' ? 'bg-green-50 text-green-700' :
    status === 'pending' ? 'bg-amber-50 text-amber-700' :
    status === 'changes' ? 'bg-red-50 text-red-700' :
    'bg-navy/5 text-navy/60';
  return <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase', tone)}>{status}</span>;
}

export function PrimaryButton({children, onClick, type = 'button'}: {children: ReactNode; onClick?: () => void; type?: 'button' | 'submit'}) {
  return <button type={type} onClick={onClick} className="rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600">{children}</button>;
}
