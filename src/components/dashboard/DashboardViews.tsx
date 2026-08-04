'use client';

import {useState} from 'react';
import {Bell, Check, Clock, MapPin, Upload} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {Hub, SessionUser} from '@/data/types';
import {DASHBOARD_RUNS, DEMO_PERSONAS, MEDIA_TASKS, NOTIFICATIONS, PEOPLE, TRAINING_MODULES} from '@/data/dashboard';
import {useDashboardStore} from '@/lib/dashboard-store';
import {Card, PageHeader, PrimaryButton, StatCard, StatusBadge} from './DashboardUI';

export function RunsView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const {state, toggleRun} = useDashboardStore();
  const runs = DASHBOARD_RUNS.filter((run) => run.status === 'approved' || run.leader === user.name);
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.runsTitle')} body={t('pages.runsBody')} />
      <div className="grid gap-4 md:grid-cols-2">
        {runs.map((run) => {
          const joined = state.joinedRuns.includes(run.id);
          return (
            <Card key={run.id}>
              <div className="flex items-start justify-between gap-3"><StatusBadge status={run.status} /><span className="text-xs text-navy/45">{run.date}</span></div>
              <h3 className="mt-4 text-lg font-semibold text-navy">{run.title}</h3>
              <p className="mt-2 flex items-center gap-2 text-sm text-navy/55"><MapPin size={14} /> {run.hubId} · {run.participants} {t('participants')}</p>
              <button onClick={() => toggleRun(run.id)} className={`mt-5 w-full rounded-full py-2.5 text-sm font-semibold ${joined ? 'bg-navy/5 text-navy' : 'bg-orange text-white'}`}>
                {joined ? t('actions.leaveRun') : t('actions.joinRun')}
              </button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function TrainingView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const {state, toggleModule} = useDashboardStore();
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.trainingTitle')} body={t('pages.trainingBody')} />
      {(['tracker', 'leader'] as const).map((path) => {
        const locked = path === 'leader' && user.earnedLevel === 'cityzen' && state.completedModules.filter((id) => id.startsWith('tracker')).length < 3;
        const modules = TRAINING_MODULES.filter((module) => module.path === path);
        const completed = modules.filter((module) => state.completedModules.includes(module.id)).length;
        return (
          <Card key={path} className={locked ? 'opacity-60' : ''}>
            <div className="flex items-center justify-between">
              <div><h3 className="font-semibold text-navy">{t(`training.${path}Title`)}</h3><p className="mt-1 text-xs text-navy/50">{completed}/{modules.length} {t('training.complete')}</p></div>
              <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-600">{locked ? t('training.locked') : `${Math.round(completed / modules.length * 100)}%`}</span>
            </div>
            <div className="mt-5 grid gap-3 lg:grid-cols-3">
              {modules.map((module) => {
                const done = state.completedModules.includes(module.id);
                return (
                  <button key={module.id} disabled={locked} onClick={() => toggleModule(module.id)} className="rounded-xl border border-navy/10 p-4 text-left hover:border-cyan">
                    <div className="flex items-center justify-between"><Clock size={16} className="text-cyan" /><span className="text-xs text-navy/45">{module.duration}</span></div>
                    <p className="mt-3 text-sm font-semibold text-navy">{module.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-navy/50">{module.summary}</p>
                    <p className={`mt-3 text-xs font-semibold ${done ? 'text-green-600' : 'text-orange'}`}>{done ? `✓ ${t('training.completed')}` : t('training.markComplete')}</p>
                  </button>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

export function HostView({hubs}: {hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const [submitted, setSubmitted] = useState(false);
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.hostTitle')} body={t('pages.hostBody')} />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <form onSubmit={(event) => {event.preventDefault(); setSubmitted(true);}} className="space-y-4">
            {submitted ? <div className="rounded-xl bg-green-50 p-4 text-sm text-green-700">{t('host.submitted')}</div> : null}
            <Field label={t('host.runTitle')}><input required className="input" placeholder={t('host.runTitlePlaceholder')} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('host.date')}><input type="date" required className="input" /></Field>
              <Field label={t('host.hub')}><select className="input">{hubs.map((hub) => <option key={hub.id}>{hub.name}</option>)}</select></Field>
            </div>
            <Field label={t('host.route')}><input required className="input" placeholder={t('host.routePlaceholder')} /></Field>
            <Field label={t('host.description')}><textarea required className="input min-h-28" /></Field>
            <PrimaryButton type="submit">{t('host.submit')}</PrimaryButton>
          </form>
        </Card>
        <Card><h3 className="font-semibold text-navy">{t('host.myRuns')}</h3><div className="mt-3 space-y-3">{DASHBOARD_RUNS.slice(2).map((run) => <div key={run.id} className="rounded-xl border border-navy/10 p-4"><div className="flex justify-between gap-3"><p className="text-sm font-semibold text-navy">{run.title}</p><StatusBadge status={run.status} /></div><p className="mt-1 text-xs text-navy/45">{run.date}</p></div>)}</div></Card>
      </div>
    </div>
  );
}

function Field({label, children}: {label: string; children: React.ReactNode}) {
  return <label className="block text-xs font-medium text-navy/65">{label}<div className="mt-1.5">{children}</div></label>;
}

export function ApprovalsView() {
  const t = useTranslations('Dashboard');
  const [approved, setApproved] = useState<string[]>([]);
  const pending = DASHBOARD_RUNS.filter((run) => run.status === 'pending' || run.status === 'changes');
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.approvalsTitle')} body={t('pages.approvalsBody')} />
      <div className="grid gap-4">
        {pending.map((run) => <Card key={run.id} className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="flex-1"><div className="flex gap-2"><StatusBadge status={approved.includes(run.id) ? 'approved' : run.status} /></div><h3 className="mt-3 font-semibold text-navy">{run.title}</h3><p className="mt-1 text-xs text-navy/50">{run.leader} · {run.date} · {run.participants} {t('participants')}</p></div><div className="flex gap-2"><button className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy">{t('actions.requestChanges')}</button><button onClick={() => setApproved([...approved, run.id])} className="rounded-full bg-orange px-4 py-2 text-xs font-semibold text-white">{t('actions.approve')}</button></div></Card>)}
      </div>
    </div>
  );
}

export function HubsView({hubs}: {hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const [showForm, setShowForm] = useState(false);
  return <div className="mx-auto max-w-6xl space-y-7"><PageHeader title={t('pages.hubsTitle')} body={t('pages.hubsBody')} action={<PrimaryButton onClick={() => setShowForm(!showForm)}>{t('actions.createHub')}</PrimaryButton>} />{showForm ? <Card><div className="grid gap-4 md:grid-cols-3"><input className="input" placeholder={t('hubs.city')} /><input className="input" placeholder={t('hubs.country')} /><PrimaryButton>{t('actions.save')}</PrimaryButton></div></Card> : null}<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{hubs.map((hub) => <Card key={hub.id}><p className="text-xs font-semibold uppercase tracking-eyebrow text-cyan">{hub.country}</p><h3 className="mt-2 font-semibold text-navy">{hub.name}</h3><p className="mt-2 text-xs text-navy/50">{hub.status} · {hub.major ? t('hubs.major') : t('hubs.local')}</p></Card>)}</div></div>;
}

export function MediaView() {
  const t = useTranslations('Dashboard');
  return <div className="mx-auto max-w-6xl space-y-7"><PageHeader title={t('pages.mediaTitle')} body={t('pages.mediaBody')} action={<PrimaryButton>{t('actions.addEvent')}</PrimaryButton>} /><div className="grid gap-4 md:grid-cols-3">{MEDIA_TASKS.map((task) => <Card key={task.id}><Upload size={20} className="text-orange" /><p className="mt-4 text-sm font-semibold text-navy">{task.event}</p><p className="mt-1 text-xs text-navy/50">{task.hub}</p><div className="mt-4 flex items-center justify-between"><span className="text-xs font-semibold text-cyan">{task.need}</span><span className="text-xs text-navy/45">{task.due}</span></div><button className="mt-4 w-full rounded-full border border-navy/15 py-2 text-xs font-semibold text-navy">{t('actions.upload')}</button></Card>)}</div></div>;
}

export function PeopleView() {
  const t = useTranslations('Dashboard');
  return <div className="mx-auto max-w-6xl space-y-7"><PageHeader title={t('pages.peopleTitle')} body={t('pages.peopleBody')} /><Card className="overflow-x-auto p-0"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b border-navy/10 bg-navy/[.02] text-xs text-navy/50"><tr><th className="p-4">{t('people.name')}</th><th>{t('people.level')}</th><th>{t('people.staffRole')}</th><th>{t('people.hub')}</th><th /></tr></thead><tbody>{PEOPLE.map((person) => <tr key={person.id} className="border-b border-navy/10"><td className="p-4 font-semibold text-navy">{person.name}</td><td>{person.level}</td><td>{person.staff}</td><td>{person.hub}</td><td><button className="text-xs font-semibold text-orange">{t('actions.manage')}</button></td></tr>)}</tbody></table></Card></div>;
}

export function NotificationsView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const {state, markRead} = useDashboardStore();
  const audience = [user.earnedLevel, ...user.staffRoles, 'all'];
  const items = NOTIFICATIONS.filter((item) => item.audience.some((role) => audience.includes(role)));
  return <div className="mx-auto max-w-4xl space-y-7"><PageHeader title={t('pages.notificationsTitle')} body={t('pages.notificationsBody')} /><Card className="p-0">{items.map((item) => {const read = state.readNotifications.includes(item.id); return <button key={item.id} onClick={() => markRead(item.id)} className={`flex w-full gap-4 border-b border-navy/10 p-5 text-left ${read ? 'opacity-55' : ''}`}><span className={`mt-1 flex h-9 w-9 items-center justify-center rounded-full ${read ? 'bg-navy/5' : 'bg-orange-50 text-orange'}`}>{read ? <Check size={16} /> : <Bell size={16} />}</span><span className="flex-1"><span className="block text-sm font-semibold text-navy">{item.title}</span><span className="mt-1 block text-xs text-navy/55">{item.body}</span></span><span className="text-xs text-navy/40">{item.createdAt}</span></button>;})}</Card></div>;
}

export function SettingsView({user, hubs}: {user: SessionUser; hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const [saved, setSaved] = useState(false);
  return <div className="mx-auto max-w-4xl space-y-7"><PageHeader title={t('pages.settingsTitle')} body={t('pages.settingsBody')} /><div className="grid gap-6 md:grid-cols-2"><Card><h3 className="font-semibold text-navy">{t('settings.profile')}</h3><div className="mt-4 space-y-4"><Field label={t('people.name')}><input className="input" defaultValue={user.name} /></Field><Field label={t('people.hub')}><select className="input" defaultValue={user.hubId ?? ''}><option value="">{t('settings.allHubs')}</option>{hubs.map((hub) => <option key={hub.id} value={hub.id}>{hub.name}</option>)}</select></Field><PrimaryButton onClick={() => setSaved(true)}>{saved ? t('settings.saved') : t('actions.save')}</PrimaryButton></div></Card><Card><h3 className="font-semibold text-navy">{t('settings.access')}</h3><p className="mt-4 text-xs text-navy/50">{t('settings.earnedLevel')}</p><p className="mt-1 text-sm font-semibold text-navy">{t(`roles.${user.earnedLevel}`)}</p><p className="mt-4 text-xs text-navy/50">{t('settings.staffRoles')}</p><p className="mt-1 text-sm font-semibold text-navy">{user.staffRoles.length ? user.staffRoles.map((role) => t(`roles.${role}`)).join(', ') : t('settings.none')}</p><div className="mt-6 border-t border-navy/10 pt-5"><label className="flex items-center justify-between text-sm text-navy"><span>{t('settings.emailNotifications')}</span><input type="checkbox" defaultChecked /></label></div></Card></div></div>;
}

export function NetworkStats() {
  const t = useTranslations('Dashboard');
  return <div className="grid gap-3 sm:grid-cols-3"><StatCard label={t('stats.hubs')} value="13" /><StatCard label={t('stats.coordinators')} value={String(DEMO_PERSONAS.filter((p) => p.staffRoles.includes('hub-coordinator')).length)} tone="cyan" /><StatCard label={t('stats.pendingApprovals')} value="1" tone="navy" /></div>;
}
