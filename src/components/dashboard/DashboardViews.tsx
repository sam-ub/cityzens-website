'use client';

import {useEffect, useMemo, useState} from 'react';
import Image from 'next/image';
import {useRouter} from 'next/navigation';
import {
  Bell, Check, Download, Network,
  ShieldCheck, Trophy, Upload, Users, UserRound,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {Hub, Post, SessionUser} from '@/data/types';
import {
  apiFetch,
  HUBS,
  MEDIA,
  USERS,
  type HubOut,
  type PeopleSummary,
  type MediaUploadOut,
  type NetworkSummary,
  type UserOut,
  type UserListOut,
} from '@/lib/api';
import {
  MEDIA_TASKS,
  RESOURCES,
} from '@/data/dashboard';
import {can} from '@/lib/permissions';
import {type Gender} from '@/lib/profile';
import {saveProfileAction} from '@/app/[locale]/dashboard/profile/actions';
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

export function HubsView() {
  const t = useTranslations('Dashboard');
  const [showForm, setShowForm] = useState(false);
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [hubName, setHubName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [address, setAddress] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void apiFetch<HubOut[]>(HUBS.list).then(setHubs).catch(() => setError('Hubs could not be loaded.'));
  }, []);

  async function createHub(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const created = await apiFetch<HubOut>(HUBS.list, {
        method: 'POST',
        body: {
          hub_name: hubName,
          hub_city: city,
          country,
          hub_address: address || null,
          hosting_organisation: organisation || null,
        },
      });
      setHubs((current) => [...current, created].sort((a, b) => (a.hub_name ?? '').localeCompare(b.hub_name ?? '')));
      setHubName('');
      setCity('');
      setCountry('');
      setAddress('');
      setOrganisation('');
      setShowForm(false);
    } catch {
      setError('The hub could not be created.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.hubsTitle')} body={t('pages.hubsBody')} action={<PrimaryButton onClick={() => setShowForm(!showForm)}>{t('actions.createHub')}</PrimaryButton>} />
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {showForm ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={createHub}>
            <Field label="Hub name"><input className="input" required value={hubName} onChange={(event) => setHubName(event.target.value)} /></Field>
            <Field label={t('hubs.city')}><input className="input" required value={city} onChange={(event) => setCity(event.target.value)} /></Field>
            <Field label={t('hubs.country')}><input className="input" required value={country} onChange={(event) => setCountry(event.target.value)} /></Field>
            <Field label="Hub address (optional)"><input className="input" value={address} onChange={(event) => setAddress(event.target.value)} /></Field>
            <Field label="Hosting organisation (optional)"><input className="input" value={organisation} onChange={(event) => setOrganisation(event.target.value)} /></Field>
            <div className="flex items-end"><PrimaryButton type="submit" disabled={saving}>{saving ? 'Saving…' : t('actions.save')}</PrimaryButton></div>
          </form>
        </Card>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {hubs.map((hub) => (
          <Card key={hub.id ?? hub._id}>
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-cyan">{hub.country}</p>
            <h3 className="mt-2 font-semibold text-navy">{hub.hub_name ?? hub.name}</h3>
            <p className="mt-1 text-xs text-navy/50">{hub.hub_city ?? hub.city}{hub.hub_address ? ` · ${hub.hub_address}` : ''}</p>
            {hub.hosting_organisation ? <p className="mt-1 text-xs text-navy/50">Hosted by {hub.hosting_organisation}</p> : null}
            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-navy/45">Total members</dt><dd className="font-semibold text-navy">{hub.members?.total ?? 0}</dd></div>
              <div><dt className="text-navy/45">Runners</dt><dd className="font-semibold text-navy">{hub.members?.runners ?? 0}</dd></div>
              <div><dt className="text-navy/45">Run trackers</dt><dd className="font-semibold text-navy">{hub.members?.run_trackers ?? 0}</dd></div>
              <div><dt className="text-navy/45">Run leaders</dt><dd className="font-semibold text-navy">{hub.members?.run_leaders ?? 0}</dd></div>
              <div><dt className="text-navy/45">Coordinators</dt><dd className="font-semibold text-navy">{hub.members?.hub_coordinators ?? 0}</dd></div>
              <div><dt className="text-navy/45">Supervisors</dt><dd className="font-semibold text-navy">{hub.members?.supervisors ?? 0}</dd></div>
              <div><dt className="text-navy/45">Admins</dt><dd className="font-semibold text-navy">{hub.members?.admins ?? 0}</dd></div>
            </dl>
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
  const isAdmin = user.staffRoles.includes('admin');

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

  async function changeRole(person: UserListOut, role: string) {
    setError('');
    try {
      const updated = await apiFetch<UserListOut>(USERS.role(person.id), {
        method: 'PATCH',
        body: {role},
      });
      setPeople((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      setError('The role could not be updated.');
    }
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
        <table className="w-full min-w-[1040px] text-left text-sm">
          <thead className="border-b border-navy/10 bg-navy/[.02] text-xs text-navy/50">
            <tr>
              <th className="p-4">{t('people.name')}</th>
              <th>{t('people.email')}</th>
              <th>{t('people.role')}</th>
              <th>{t('people.hub')}</th>
              <th>{t('people.whatsapp')}</th>
              <th>Last login</th>
              <th>Training completed</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id} className="border-b border-navy/10">
                <td className="p-4 font-semibold text-navy">{`${person.first_name} ${person.last_name}`.trim()}</td>
                <td>{person.email}</td>
                <td>
                  {isAdmin ? (
                    <select
                      className="input min-w-40 py-2"
                      value={person.role}
                      disabled={person.role === 'admin'}
                      title={person.role === 'admin' ? "Another admin's role cannot be changed" : undefined}
                      onChange={(event) => void changeRole(person, event.target.value)}
                    >
                      {roles.map(([value, key]) => <option key={value} value={value}>{t(`roles.${key}`)}</option>)}
                    </select>
                  ) : t(`roles.${roles.find(([value]) => value === person.role)?.[1] ?? 'runner'}`)}
                </td>
                <td>{hubName(person.hub_id)}</td>
                <td>{person.whatsapp_number || '—'}</td>
                <td>{person.last_login_at ? new Date(person.last_login_at).toLocaleString() : 'Never'}</td>
                <td>{person.training_completed}</td>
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

export function ProfileView({user}: {user: SessionUser}) {
  const t = useTranslations('Dashboard');
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [country, setCountry] = useState('');
  const [hubId, setHubId] = useState(user.hubId ?? '');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [email, setEmail] = useState(user.email);
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    void Promise.all([
      apiFetch<UserOut>(USERS.me, {signal: abort.signal}),
      apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal}),
    ])
      .then(([profile, hubList]) => {
        setHubs(hubList);
        setFirstName(profile.first_name);
        setLastName(profile.last_name);
        setEmail(profile.email);
        setPhone(profile.whatsapp_number ?? '');
        setGender((profile.sex === 'unknown' ? '' : profile.sex) as Gender | '');
        setCountry(profile.user_location_country ?? '');
        setHubId(profile.hub_id == null ? '' : String(profile.hub_id));
        setBio(profile.short_bio ?? '');
        setPhotoUrl(profile.profile_photo_url);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError('Your profile could not be loaded.');
      });
    return () => abort.abort();
  }, []);

  const countries = useMemo(
    () => [...new Set(hubs.map((hub) => hub.country).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)),
    [hubs],
  );
  const availableHubs = country ? hubs.filter((hub) => hub.country === country) : hubs;

  async function uploadPhoto(file: File) {
    setUploading(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const result = await apiFetch<MediaUploadOut>(MEDIA.profileImages, {
        method: 'POST',
        body,
      });
      if (!result.file_url) throw new Error('Upload response did not include a URL.');
      setPhotoUrl(result.file_url);
      setSaved(false);
    } catch {
      setError('Your profile photo could not be uploaded.');
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!gender || !country || !hubId) return;
    setSaving(true);
    setError('');
    const result = await saveProfileAction({
      first_name: firstName,
      last_name: lastName,
      whatsapp_number: phone,
      sex: gender,
      user_location_country: country,
      hub_id: Number(hubId),
      short_bio: bio.trim() || null,
      profile_photo_url: photoUrl,
    });
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeader title={t('pages.profileTitle')} body={t('pages.profileBody')} />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Card>
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-orange text-xl font-semibold text-white">
              {user.initials}
            </div>
          )}
          <h2 className="mt-4 text-lg font-semibold text-navy">{`${firstName} ${lastName}`.trim() || user.name}</h2>
          <p className="mt-1 text-sm text-navy/50">{email}</p>
          <div className="mt-5 border-t border-navy/10 pt-5">
            <p className="text-xs text-navy/45">{t('settings.earnedLevel')}</p>
            <p className="mt-1 text-sm font-semibold text-navy">{t(`roles.${user.earnedLevel}`)}</p>
          </div>
        </Card>

        <Card>
          <form className="space-y-4" onSubmit={submit}>
            {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name"><input className="input" required value={firstName} onChange={(event) => { setFirstName(event.target.value); setSaved(false); }} /></Field>
              <Field label="Last name"><input className="input" required value={lastName} onChange={(event) => { setLastName(event.target.value); setSaved(false); }} /></Field>
            </div>
            <Field label={t('profile.email')}><input className="input bg-navy/[0.03]" value={email} readOnly /></Field>
            <Field label="Profile photo">
              <input className="input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPhoto(file); }} />
            </Field>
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
                </select>
              </Field>
              <Field label={t('people.hub')}>
                <select className="input" value={hubId} onChange={(event) => { setHubId(event.target.value); setSaved(false); }} required>
                  <option value="" disabled>{t('profile.selectHub')}</option>
                  {availableHubs.map((hub) => {
                    const id = hub.id ?? hub._id;
                    if (id == null) return null;
                    return <option key={id} value={id}>{hub.hub_name ?? hub.name ?? hub.hub_city ?? hub.city ?? `Hub ${id}`}</option>;
                  })}
                </select>
              </Field>
            </div>
            <Field label="Description">
              <textarea className="input min-h-28" maxLength={2000} value={bio} onChange={(event) => { setBio(event.target.value); setSaved(false); }} />
            </Field>
            <PrimaryButton type="submit" disabled={saving || uploading}>{saving ? 'Saving…' : saved ? t('settings.saved') : t('actions.save')}</PrimaryButton>
          </form>
        </Card>
      </div>
    </div>
  );
}

export function NetworkStats() {
  const t = useTranslations('Dashboard');
  const [summary, setSummary] = useState<NetworkSummary | null>(null);

  useEffect(() => {
    void apiFetch<NetworkSummary>(HUBS.networkSummary).then(setSummary).catch(() => setSummary(null));
  }, []);

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard icon={Network} label={t('stats.hubs')} value={String(summary?.hubs ?? 0)} />
      <StatCard icon={Users} label="Total members" value={String(summary?.total ?? 0)} tone="navy" />
      <StatCard icon={UserRound} label="Runners" value={String(summary?.runners ?? 0)} />
      <StatCard icon={Trophy} label="Run trackers" value={String(summary?.run_trackers ?? 0)} tone="cyan" />
      <StatCard icon={ShieldCheck} label="Run leaders" value={String(summary?.run_leaders ?? 0)} />
      <StatCard icon={Users} label="Hub coordinators" value={String(summary?.hub_coordinators ?? 0)} tone="cyan" />
      <StatCard icon={ShieldCheck} label="Supervisors" value={String(summary?.supervisors ?? 0)} tone="navy" />
      <StatCard icon={ShieldCheck} label="Admins" value={String(summary?.admins ?? 0)} />
    </div>
  );
}

