'use client';

import {useEffect, useMemo, useState} from 'react';
import Image from 'next/image';
import {
  Bell, Check, Download, MapPin, Network,
  ShieldCheck, Trophy, Upload, Users, UserRound,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {Hub, Post, SessionUser} from '@/data/types';
import {
  DASHBOARD_RUNS,
  DEMO_PERSONAS,
  MEDIA_TASKS,
  NOTIFICATIONS,
  PEOPLE,
  RESOURCES,
} from '@/data/dashboard';
import {can} from '@/lib/permissions';
import {readProfile, saveProfile, type Gender} from '@/lib/profile';
import {useDashboardStore} from '@/lib/dashboard-store';
import {Card, PageHeader, PrimaryButton, StatCard, StatusBadge} from './DashboardUI';

function Field({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <label className="block text-xs font-medium text-navy/65">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export function RunsView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const {state, toggleRun, registerParticipant} = useDashboardStore();
  const canRegister = can(user, 'register-participants');
  const [runId, setRunId] = useState(DASHBOARD_RUNS.find((run) => run.status === 'approved')?.id ?? '');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [registered, setRegistered] = useState(false);
  const runs = DASHBOARD_RUNS.filter((run) => run.status === 'approved' || run.leader === user.name);

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.runsTitle')} body={t('pages.runsBody')} />
      <div className="grid gap-4 md:grid-cols-2">
        {runs.map((run) => {
          const joined = state.joinedRuns.includes(run.id);
          return (
            <Card key={run.id}>
              <div className="flex items-start justify-between gap-3">
                <StatusBadge status={run.status} />
                <span className="text-xs text-navy/45">{run.date}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-navy">{run.title}</h3>
              <p className="mt-2 flex items-center gap-2 text-sm text-navy/55">
                <MapPin size={14} /> {run.hubId} · {run.participants} {t('participants')}
              </p>
              <button
                onClick={() => toggleRun(run.id)}
                className={`mt-5 w-full rounded-full py-2.5 text-sm font-semibold ${joined ? 'bg-navy/5 text-navy' : 'bg-orange text-white'}`}
              >
                {joined ? t('actions.leaveRun') : t('actions.joinRun')}
              </button>
            </Card>
          );
        })}
      </div>

      {canRegister ? (
        <Card>
          <h3 className="font-semibold text-navy">{t('register.title')}</h3>
          <p className="mt-1 text-sm text-navy/55">{t('register.body')}</p>
          <form
            className="mt-5 grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!runId || !name || !email) return;
              registerParticipant({runId, name, email});
              setName('');
              setEmail('');
              setRegistered(true);
            }}
          >
            <Field label={t('register.selectRun')}>
              <select className="input" value={runId} onChange={(event) => setRunId(event.target.value)} required>
                {DASHBOARD_RUNS.filter((run) => run.status === 'approved' || run.status === 'pending').map((run) => (
                  <option key={run.id} value={run.id}>{run.title}</option>
                ))}
              </select>
            </Field>
            <Field label={t('people.name')}>
              <input className="input" value={name} onChange={(event) => setName(event.target.value)} required />
            </Field>
            <Field label={t('invite.email')}>
              <input type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </Field>
            <div className="flex items-end">
              <PrimaryButton type="submit">{t('register.submit')}</PrimaryButton>
            </div>
          </form>
          {registered ? <p className="mt-4 text-sm text-green-700">{t('register.success')}</p> : null}
          {state.registeredParticipants.length > 0 ? (
            <div className="mt-6 space-y-2 border-t border-navy/10 pt-4">
              <p className="text-xs font-semibold uppercase tracking-eyebrow text-navy/45">{t('register.recent')}</p>
              {state.registeredParticipants.slice(0, 5).map((person) => (
                <div key={person.id} className="flex justify-between gap-3 text-sm">
                  <span className="font-medium text-navy">{person.name}</span>
                  <span className="text-navy/50">{person.email}</span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

export function HostView({hubs}: {hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const {incrementRunsCreated} = useDashboardStore();
  const [submitted, setSubmitted] = useState(false);
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.hostTitle')} body={t('pages.hostBody')} />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              incrementRunsCreated();
              setSubmitted(true);
            }}
            className="space-y-4"
          >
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
        <Card>
          <h3 className="font-semibold text-navy">{t('host.myRuns')}</h3>
          <div className="mt-3 space-y-3">
            {DASHBOARD_RUNS.slice(2).map((run) => (
              <div key={run.id} className="rounded-xl border border-navy/10 p-4">
                <div className="flex justify-between gap-3">
                  <p className="text-sm font-semibold text-navy">{run.title}</p>
                  <StatusBadge status={run.status} />
                </div>
                <p className="mt-1 text-xs text-navy/45">{run.date}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function ApprovalsView() {
  const t = useTranslations('Dashboard');
  const [approved, setApproved] = useState<string[]>([]);
  const pending = DASHBOARD_RUNS.filter((run) => run.status === 'pending' || run.status === 'changes');
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.approvalsTitle')} body={t('pages.approvalsBody')} />
      <div className="grid gap-4">
        {pending.map((run) => (
          <Card key={run.id} className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <StatusBadge status={approved.includes(run.id) ? 'approved' : run.status} />
              <h3 className="mt-3 font-semibold text-navy">{run.title}</h3>
              <p className="mt-1 text-xs text-navy/50">{run.leader} · {run.date} · {run.participants} {t('participants')}</p>
            </div>
            <div className="flex gap-2">
              <button className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy">{t('actions.requestChanges')}</button>
              <button onClick={() => setApproved([...approved, run.id])} className="rounded-full bg-orange px-4 py-2 text-xs font-semibold text-white">{t('actions.approve')}</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function HubsView({hubs}: {hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const [showForm, setShowForm] = useState(false);
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.hubsTitle')} body={t('pages.hubsBody')} action={<PrimaryButton onClick={() => setShowForm(!showForm)}>{t('actions.createHub')}</PrimaryButton>} />
      {showForm ? (
        <Card>
          <div className="grid gap-4 md:grid-cols-3">
            <input className="input" placeholder={t('hubs.city')} />
            <input className="input" placeholder={t('hubs.country')} />
            <PrimaryButton>{t('actions.save')}</PrimaryButton>
          </div>
        </Card>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {hubs.map((hub) => (
          <Card key={hub.id}>
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-cyan">{hub.country}</p>
            <h3 className="mt-2 font-semibold text-navy">{hub.name}</h3>
            <p className="mt-2 text-xs text-navy/50">{hub.status} · {hub.major ? t('hubs.major') : t('hubs.local')}</p>
            <p className="mt-3 text-xs text-navy/55">
              {PEOPLE.filter((person) => person.hubId === hub.id).length} {t('people.members')}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function MediaView() {
  const t = useTranslations('Dashboard');
  const {incrementBlogs} = useDashboardStore();
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader
        title={t('pages.mediaTitle')}
        body={t('pages.mediaBody')}
        action={<PrimaryButton onClick={() => incrementBlogs()}>{t('actions.addBlog')}</PrimaryButton>}
      />
      <div className="grid gap-4 md:grid-cols-3">
        {MEDIA_TASKS.map((task) => (
          <Card key={task.id}>
            <Upload size={20} className="text-orange" />
            <p className="mt-4 text-sm font-semibold text-navy">{task.event}</p>
            <p className="mt-1 text-xs text-navy/50">{task.hub}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-cyan">{task.need}</span>
              <span className="text-xs text-navy/45">{task.due}</span>
            </div>
            <button className="mt-4 w-full rounded-full border border-navy/15 py-2 text-xs font-semibold text-navy">{t('actions.upload')}</button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PeopleView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const canSeeAll = can(user, 'manage-people') || user.staffRoles.includes('admin');
  const people = useMemo(
    () => (canSeeAll ? PEOPLE : PEOPLE.filter((person) => person.hubId === user.hubId)),
    [canSeeAll, user.hubId],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader
        title={canSeeAll ? t('pages.peopleTitle') : t('pages.hubPeopleTitle')}
        body={canSeeAll ? t('pages.peopleBody') : t('pages.hubPeopleBody')}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label={t('people.total')} value={String(people.length)} />
        <StatCard icon={Trophy} label={t('roles.run-leader')} value={String(people.filter((p) => p.earnedLevel === 'run-leader').length)} tone="cyan" />
        <StatCard icon={UserRound} label={t('roles.runner')} value={String(people.filter((p) => p.earnedLevel === 'runner').length)} tone="navy" />
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-navy/10 bg-navy/[.02] text-xs text-navy/50">
            <tr>
              <th className="p-4">{t('people.name')}</th>
              <th>{t('people.level')}</th>
              <th>{t('people.staffRole')}</th>
              <th>{t('people.hub')}</th>
              <th>{t('badges.points')}</th>
              <th>{t('badges.badge')}</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id} className="border-b border-navy/10">
                <td className="p-4 font-semibold text-navy">{person.name}</td>
                <td>{t(`roles.${person.earnedLevel}`)}</td>
                <td>{person.staffRoles.length ? person.staffRoles.map((role) => t(`roles.${role}`)).join(', ') : t('settings.none')}</td>
                <td>{person.hubName}</td>
                <td>{person.points}</td>
                <td>
                  <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-semibold uppercase text-orange">
                    {t(`badges.tiers.${person.badge.toLowerCase()}`)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export function InviteView() {
  const t = useTranslations('Dashboard');
  const {state, addInvite} = useDashboardStore();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <PageHeader title={t('pages.inviteTitle')} body={t('pages.inviteBody')} />
      <Card>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!email.trim()) return;
            addInvite(email);
            setEmail('');
            setSent(true);
          }}
        >
          <Field label={t('invite.email')}>
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t('invite.placeholder')}
              className="input"
            />
          </Field>
          <PrimaryButton type="submit">{t('invite.send')}</PrimaryButton>
          {sent ? <p className="text-sm text-green-700">{t('invite.success')}</p> : null}
        </form>
        {state.invites.length > 0 ? (
          <div className="mt-6 border-t border-navy/10 pt-4">
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-navy/45">{t('invite.recent')}</p>
            <ul className="mt-3 space-y-2">
              {state.invites.slice(0, 8).map((invite) => (
                <li key={invite.id} className="flex justify-between text-sm">
                  <span className="text-navy">{invite.email}</span>
                  <span className="text-navy/45">{new Date(invite.createdAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export function ReportView() {
  const t = useTranslations('Dashboard');
  const [selectedRuns, setSelectedRuns] = useState<string[]>([]);
  const [timeseries, setTimeseries] = useState(false);
  const [generated, setGenerated] = useState(false);

  function toggleRun(id: string) {
    setSelectedRuns((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
    setGenerated(false);
  }

  function toggleAll() {
    setSelectedRuns((current) =>
      current.length === DASHBOARD_RUNS.length ? [] : DASHBOARD_RUNS.map((run) => run.id),
    );
    setGenerated(false);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.reportTitle')} body={t('pages.reportBody')} />

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-navy">{t('report.filters')}</h3>
            <button type="button" onClick={toggleAll} className="text-xs font-semibold text-orange">
              {selectedRuns.length === DASHBOARD_RUNS.length ? t('report.clearAll') : t('report.selectAll')}
            </button>
          </div>
          <p className="mt-1 text-xs text-navy/50">{t('report.selectRuns')}</p>

          <div className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
            {DASHBOARD_RUNS.map((run) => {
              const checked = selectedRuns.includes(run.id);
              return (
                <label
                  key={run.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 transition ${
                    checked ? 'border-orange bg-orange-50' : 'border-navy/10 hover:border-navy/20'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleRun(run.id)}
                    className="mt-1"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-navy">{run.title}</span>
                    <span className="mt-1 block text-xs text-navy/50">{run.date} · {run.hubId}</span>
                  </span>
                </label>
              );
            })}
          </div>

          <label className="mt-5 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-navy/10 px-3 py-3">
            <span>
              <span className="block text-sm font-semibold text-navy">{t('report.timeseries')}</span>
              <span className="mt-1 block text-xs text-navy/50">{t('report.timeseriesHint')}</span>
            </span>
            <input
              type="checkbox"
              checked={timeseries}
              onChange={(event) => {
                setTimeseries(event.target.checked);
                setGenerated(false);
              }}
            />
          </label>

          <button
            type="button"
            disabled={selectedRuns.length === 0}
            onClick={() => setGenerated(true)}
            className="mt-5 w-full rounded-full bg-orange py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('report.generate')}
          </button>
        </aside>

        <section className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm md:p-8">
          {!generated ? (
            <div className="flex min-h-[22rem] flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-navy">{t('report.emptyTitle')}</p>
              <p className="mt-2 max-w-md text-sm text-navy/55">{t('report.emptyBody')}</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('report.ready')}</p>
                <h3 className="mt-2 text-xl font-semibold text-navy">{t('report.previewTitle')}</h3>
                <p className="mt-1 text-sm text-navy/55">
                  {t('report.previewBody', {
                    count: selectedRuns.length,
                    timeseries: timeseries ? t('report.timeseriesOn') : t('report.timeseriesOff'),
                  })}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard icon={Users} label={t('report.selectedRuns')} value={String(selectedRuns.length)} />
                <StatCard
                  icon={Network}
                  label={t('report.hubsCovered')}
                  value={String(new Set(DASHBOARD_RUNS.filter((run) => selectedRuns.includes(run.id)).map((run) => run.hubId)).size)}
                  tone="cyan"
                />
                <StatCard
                  icon={ShieldCheck}
                  label={t('report.mode')}
                  value={timeseries ? t('report.timeseriesOn') : t('report.timeseriesOff')}
                  tone="navy"
                />
              </div>

              <div className="divide-y divide-navy/10 rounded-xl border border-navy/10">
                {DASHBOARD_RUNS.filter((run) => selectedRuns.includes(run.id)).map((run) => (
                  <div key={run.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-navy">{run.title}</p>
                      <p className="text-xs text-navy/50">{run.date} · {run.leader}</p>
                    </div>
                    <StatusBadge status={run.status} />
                  </div>
                ))}
              </div>

              <button className="inline-flex items-center gap-2 rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy">
                <Download size={14} /> {t('report.download')}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function ResourcesView() {
  const t = useTranslations('Dashboard');
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.resourcesTitle')} body={t('pages.resourcesBody')} />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {RESOURCES.map((resource) => (
          <Card key={resource.id}>
            <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-cyan">{resource.category}</p>
            <h3 className="mt-3 text-sm font-semibold text-navy">{resource.title}</h3>
            <p className="mt-2 text-xs text-navy/50">{resource.format}</p>
            <button className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-orange">
              <Download size={14} /> {t('resources.open')}
            </button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function NotificationsView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const {state, markRead} = useDashboardStore();
  const audience = [user.earnedLevel, ...user.staffRoles, 'all'];
  const items = NOTIFICATIONS.filter((item) => item.audience.some((role) => audience.includes(role)));
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeader title={t('pages.notificationsTitle')} body={t('pages.notificationsBody')} />
      <Card className="p-0">
        {items.map((item) => {
          const read = state.readNotifications.includes(item.id);
          return (
            <button
              key={item.id}
              onClick={() => markRead(item.id)}
              className={`flex w-full gap-4 border-b border-navy/10 p-5 text-left ${read ? 'opacity-55' : ''}`}
            >
              <span className={`mt-1 flex h-9 w-9 items-center justify-center rounded-full ${read ? 'bg-navy/5' : 'bg-orange-50 text-orange'}`}>
                {read ? <Check size={16} /> : <Bell size={16} />}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-semibold text-navy">{item.title}</span>
                <span className="mt-1 block text-xs text-navy/55">{item.body}</span>
              </span>
              <span className="text-xs text-navy/40">{item.createdAt}</span>
            </button>
          );
        })}
      </Card>
    </div>
  );
}

export function SettingsView({user, hubs}: {user: SessionUser; hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const [saved, setSaved] = useState(false);
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeader title={t('pages.settingsTitle')} body={t('pages.settingsBody')} />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h3 className="font-semibold text-navy">{t('settings.profile')}</h3>
          <div className="mt-4 space-y-4">
            <Field label={t('people.name')}><input className="input" defaultValue={user.name} /></Field>
            <Field label={t('people.hub')}>
              <select className="input" defaultValue={user.hubId ?? ''}>
                <option value="">{t('settings.allHubs')}</option>
                {hubs.map((hub) => <option key={hub.id} value={hub.id}>{hub.name}</option>)}
              </select>
            </Field>
            <PrimaryButton onClick={() => setSaved(true)}>{saved ? t('settings.saved') : t('actions.save')}</PrimaryButton>
          </div>
        </Card>
        <Card>
          <h3 className="font-semibold text-navy">{t('settings.access')}</h3>
          <p className="mt-4 text-xs text-navy/50">{t('settings.earnedLevel')}</p>
          <p className="mt-1 text-sm font-semibold text-navy">{t(`roles.${user.earnedLevel}`)}</p>
          <p className="mt-4 text-xs text-navy/50">{t('settings.staffRoles')}</p>
          <p className="mt-1 text-sm font-semibold text-navy">
            {user.staffRoles.length ? user.staffRoles.map((role) => t(`roles.${role}`)).join(', ') : t('settings.none')}
          </p>
          <div className="mt-6 border-t border-navy/10 pt-5">
            <label className="flex items-center justify-between text-sm text-navy">
              <span>{t('settings.emailNotifications')}</span>
              <input type="checkbox" defaultChecked />
            </label>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function BlogView({posts}: {posts: Post[]}) {
  const t = useTranslations('Dashboard');

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.blogTitle')} body={t('pages.blogBody')} />
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {posts.map((post) => (
          <article key={post.id} className="overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
            <div className="relative aspect-[16/10] overflow-hidden bg-navy/5">
              <Image src={post.image} alt="" fill className="object-cover transition duration-300 hover:scale-[1.02]" />
            </div>
            <div className="p-5">
              <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{post.category}</p>
              <h2 className="mt-2 text-lg font-semibold leading-snug text-navy">{post.title}</h2>
              <p className="mt-2 text-sm leading-6 text-navy/55">{post.excerpt}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

const PROFILE_GENDERS: Gender[] = ['woman', 'man', 'nonBinary', 'preferNot'];

export function ProfileView({user, hubs}: {user: SessionUser; hubs: Hub[]}) {
  const t = useTranslations('Dashboard');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [country, setCountry] = useState('');
  const [hubId, setHubId] = useState(user.hubId ?? '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const profile = readProfile();
    if (!profile) return;
    setPhone(profile.phone);
    setGender(profile.gender);
    setCountry(profile.country);
    setHubId(profile.hubId);
  }, []);

  const countries = useMemo(
    () => [...new Set(hubs.map((hub) => hub.country))].sort((a, b) => a.localeCompare(b)),
    [hubs],
  );
  const availableHubs = country ? hubs.filter((hub) => hub.country === country) : hubs;

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeader title={t('pages.profileTitle')} body={t('pages.profileBody')} />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Card>
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-orange text-xl font-semibold text-white">
            {user.initials}
          </div>
          <h2 className="mt-4 text-lg font-semibold text-navy">{user.name}</h2>
          <p className="mt-1 text-sm text-navy/50">{user.email}</p>
          <div className="mt-5 border-t border-navy/10 pt-5">
            <p className="text-xs text-navy/45">{t('settings.earnedLevel')}</p>
            <p className="mt-1 text-sm font-semibold text-navy">{t(`roles.${user.earnedLevel}`)}</p>
          </div>
        </Card>

        <Card>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!gender || !country || !hubId) return;
              saveProfile({phone, gender, country, hubId});
              setSaved(true);
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('people.name')}><input className="input bg-navy/[0.03]" value={user.name} readOnly /></Field>
              <Field label={t('profile.email')}><input className="input bg-navy/[0.03]" value={user.email} readOnly /></Field>
            </div>
            <Field label={t('profile.phone')}>
              <input type="tel" className="input" value={phone} onChange={(event) => { setPhone(event.target.value); setSaved(false); }} required />
            </Field>
            <Field label={t('profile.gender')}>
              <select className="input" value={gender} onChange={(event) => { setGender(event.target.value as Gender); setSaved(false); }} required>
                <option value="" disabled>{t('profile.selectGender')}</option>
                {PROFILE_GENDERS.map((value) => <option key={value} value={value}>{t(`profile.genders.${value}`)}</option>)}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('profile.country')}>
                <select className="input" value={country} onChange={(event) => { setCountry(event.target.value); setHubId(''); setSaved(false); }} required>
                  <option value="" disabled>{t('profile.selectCountry')}</option>
                  {countries.map((value) => <option key={value} value={value}>{value}</option>)}
                  <option value="other">{t('profile.other')}</option>
                </select>
              </Field>
              <Field label={t('people.hub')}>
                <select className="input" value={hubId} onChange={(event) => { setHubId(event.target.value); setSaved(false); }} required>
                  <option value="" disabled>{t('profile.selectHub')}</option>
                  {availableHubs.map((hub) => <option key={hub.id} value={hub.id}>{hub.name}</option>)}
                  <option value="other">{t('profile.other')}</option>
                </select>
              </Field>
            </div>
            <PrimaryButton type="submit">{saved ? t('settings.saved') : t('actions.save')}</PrimaryButton>
          </form>
        </Card>
      </div>
    </div>
  );
}

export function NetworkStats() {
  const t = useTranslations('Dashboard');
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <StatCard icon={Network} label={t('stats.hubs')} value="13" />
      <StatCard icon={Users} label={t('stats.coordinators')} value={String(DEMO_PERSONAS.filter((p) => p.staffRoles.includes('hub-coordinator')).length)} tone="cyan" />
      <StatCard icon={ShieldCheck} label={t('stats.pendingApprovals')} value="1" tone="navy" />
    </div>
  );
}

