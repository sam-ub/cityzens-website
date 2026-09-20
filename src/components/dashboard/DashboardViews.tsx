'use client';

import {useEffect, useMemo, useState} from 'react';
import Image from 'next/image';
import {
  Bell, Check, Download, Network,
  ShieldCheck, Trophy, Upload, Users, UserRound,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {Hub, Post, SessionUser} from '@/data/types';
import {
  apiFetch,
  HUBS,
  USERS,
  type HubOut,
  type PeopleSummary,
  type UserListOut,
} from '@/lib/api';
import {
  DEMO_PERSONAS,
  MEDIA_TASKS,
  PEOPLE,
  RESOURCES,
} from '@/data/dashboard';
import {can} from '@/lib/permissions';
import {readProfile, saveProfile, type Gender} from '@/lib/profile';
import {useDashboardStore} from '@/lib/dashboard-store';
import {useNotifications} from '@/lib/notifications-store';
import {Card, PageHeader, PrimaryButton, StatCard} from './DashboardUI';
import {
  RealApprovalsView,
  RunsAndEventsView,
  type RunsTab,
} from './RunsManagement';

function Field({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <label className="block text-xs font-medium text-navy/65">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export function RunsView({user, initialTab}: {user: SessionUser; initialTab?: RunsTab}) {
  return <RunsAndEventsView user={user} initialTab={initialTab} />;
}

export function ApprovalsView({user}: {user: SessionUser}) {
  return <RealApprovalsView user={user} />;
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
  const [people, setPeople] = useState<UserListOut[]>([]);
  const [summary, setSummary] = useState<PeopleSummary>({
    total: 0,
    runners: 0,
    run_trackers: 0,
    run_leaders: 0,
  });
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [hubFilter, setHubFilter] = useState(canSeeAll ? '' : user.hubId ?? '');
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pageSize = 100;

  useEffect(() => {
    const abort = new AbortController();
    void apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal})
      .then(setHubs)
      .catch(() => {
        if (!abort.signal.aborted) setHubs([]);
      });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams();
    if (hubFilter) params.set('hub_id', hubFilter);
    const path = params.size ? `${USERS.summary}?${params.toString()}` : USERS.summary;
    void apiFetch<PeopleSummary>(path, {signal: abort.signal})
      .then(setSummary)
      .catch(() => {
        if (!abort.signal.aborted) {
          setSummary({total: 0, runners: 0, run_trackers: 0, run_leaders: 0});
        }
      });
    return () => abort.abort();
  }, [hubFilter]);

  useEffect(() => {
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
      });
      if (hubFilter) params.set('hub_id', hubFilter);
      if (roleFilter) params.set('role', roleFilter);
      if (search.trim()) params.set('q', search.trim());
      setLoading(true);
      setError('');
      void apiFetch<UserListOut[]>(`${USERS.list}?${params.toString()}`, {
        signal: abort.signal,
      })
        .then((items) => {
          setPeople(items);
          setHasNextPage(items.length === pageSize);
        })
        .catch(() => {
          if (!abort.signal.aborted) {
            setPeople([]);
            setHasNextPage(false);
            setError('People could not be loaded. Please try again.');
          }
        })
        .finally(() => {
          if (!abort.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [hubFilter, page, roleFilter, search]);

  function percentage(value: number) {
    if (!summary.total || !value) return '0%';
    const share = (value / summary.total) * 100;
    // Whole numbers erase small-but-real shares: 3 of 1373 rounds down to 0%.
    return `${share < 10 ? share.toFixed(1) : Math.round(share)}%`;
  }

  function hubName(hubId: number | null) {
    if (hubId == null) return t('settings.none');
    const hub = hubs.find((item) => (item.id ?? item._id) === hubId);
    return hub?.hub_name ?? hub?.name ?? hub?.hub_city ?? hub?.city ?? `Hub ${hubId}`;
  }

  const roles = [
    ['runner', 'runner'],
    ['run_tracker', 'run-tracker'],
    ['run_leader', 'run-leader'],
    ['hub_coordinator', 'hub-coordinator'],
    ['hub_supervisor', 'supervisor'],
    ['comms', 'comms'],
    ['admin', 'admin'],
  ] as const;

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader
        title={canSeeAll ? t('pages.peopleTitle') : t('pages.hubPeopleTitle')}
        body={canSeeAll ? t('pages.peopleBody') : t('pages.hubPeopleBody')}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label={t('people.total')} value={String(summary.total)} note="100%" />
        <StatCard icon={UserRound} label={t('roles.runner')} value={String(summary.runners)} note={percentage(summary.runners)} tone="navy" />
        <StatCard icon={Trophy} label={t('roles.run-tracker')} value={String(summary.run_trackers)} note={percentage(summary.run_trackers)} tone="cyan" />
        <StatCard icon={ShieldCheck} label={t('roles.run-leader')} value={String(summary.run_leaders)} note={percentage(summary.run_leaders)} />
      </div>
      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          {canSeeAll ? (
            <Field label={t('people.hub')}>
              <select
                className="input"
                value={hubFilter}
                onChange={(event) => {
                  setHubFilter(event.target.value);
                  setPage(0);
                }}
              >
                <option value="">{t('settings.allHubs')}</option>
                {hubs.map((hub) => {
                  const id = hub.id ?? hub._id;
                  if (id == null) return null;
                  return <option key={id} value={id}>{hub.hub_name ?? hub.name ?? hub.hub_city ?? hub.city ?? `Hub ${id}`}</option>;
                })}
              </select>
            </Field>
          ) : null}
          <Field label={t('people.role')}>
            <select
              className="input"
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setPage(0);
              }}
            >
              <option value="">{t('filters.all')}</option>
              {roles.map(([value, key]) => <option key={value} value={value}>{t(`roles.${key}`)}</option>)}
            </select>
          </Field>
          <Field label={t('people.search')}>
            <input
              className="input"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
              placeholder={t('people.searchPlaceholder')}
            />
          </Field>
        </div>
      </Card>
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-navy/10 bg-navy/[.02] text-xs text-navy/50">
            <tr>
              <th className="p-4">{t('people.name')}</th>
              <th>{t('people.email')}</th>
              <th>{t('people.role')}</th>
              <th>{t('people.hub')}</th>
              <th>{t('people.whatsapp')}</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id} className="border-b border-navy/10">
                <td className="p-4 font-semibold text-navy">{`${person.first_name} ${person.last_name}`.trim()}</td>
                <td>{person.email}</td>
                <td>{t(`roles.${roles.find(([value]) => value === person.role)?.[1] ?? 'runner'}`)}</td>
                <td>{hubName(person.hub_id)}</td>
                <td>{person.whatsapp_number || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading ? <p role="status" className="p-4 text-sm text-navy/50">Loading people…</p> : null}
        {!loading && !error && !people.length ? <p className="p-4 text-sm text-navy/50">No people match these filters.</p> : null}
        <div className="flex items-center justify-between border-t border-navy/10 p-4">
          <span className="text-xs text-navy/50">Page {page + 1}</span>
          <div className="flex gap-2">
            <button type="button" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)} className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold disabled:opacity-40">Previous</button>
            <button type="button" disabled={loading || !hasNextPage} onClick={() => setPage((value) => value + 1)} className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold disabled:opacity-40">Next</button>
          </div>
        </div>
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

export function NotificationsView() {
  const t = useTranslations('Dashboard');
  const {items, unread, loading, markRead, markAllRead} = useNotifications();
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeader
        title={t('pages.notificationsTitle')}
        body={t('pages.notificationsBody')}
        action={unread > 0 ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
          >
            Mark all as read
          </button>
        ) : undefined}
      />
      <Card className="p-0">
        {loading ? <p className="p-5 text-sm text-navy/50">Loading notifications…</p> : null}
        {!loading && !items.length ? <p className="p-5 text-sm text-navy/50">You have no notifications yet.</p> : null}
        {items.map((item) => {
          const read = item.read_at !== null;
          return (
            <button
              key={item.id}
              onClick={async () => {
                await markRead(item.id);
                if (item.href) window.location.href = item.href;
              }}
              className={`flex w-full gap-4 border-b border-navy/10 p-5 text-left ${read ? 'opacity-55' : ''}`}
            >
              <span className={`mt-1 flex h-9 w-9 items-center justify-center rounded-full ${read ? 'bg-navy/5' : 'bg-orange-50 text-orange'}`}>
                {read ? <Check size={16} /> : <Bell size={16} />}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-semibold text-navy">{item.title}</span>
                <span className="mt-1 block text-xs text-navy/55">{item.body}</span>
              </span>
              <span className="text-xs text-navy/40">
                {new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(item.created_at))}
              </span>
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
            <p className="text-sm text-navy">
              Email notifications are enabled for important account and staff activity.
            </p>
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

