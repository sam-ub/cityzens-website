'use client';

import dynamic from 'next/dynamic';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {MapPin, Users} from 'lucide-react';
import type {SessionUser} from '@/data/types';
import {
  apiFetch,
  HUBS,
  MEDIA,
  PROJECTS,
  RUNS,
  USERS,
  isApiError,
  type BookingOut,
  type HubOut,
  type MediaUploadOut,
  type ProjectOut,
  type RunOut,
  type RunParticipantInput,
  type RunWrite,
  type UserListOut,
} from '@/lib/api';
import {can, hasLevel} from '@/lib/permissions';
import {hubCenter, hubCountry} from '@/lib/runs/hub-geo';
import {Card, PageHeader, PrimaryButton, StatusBadge} from './DashboardUI';

const RunRouteMap = dynamic(() => import('./RunRouteMap'), {ssr: false});
const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

function Field({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <label className="block text-xs font-medium text-navy/65">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function messageFrom(error: unknown) {
  return isApiError(error) ? error.message : 'Something went wrong. Please try again.';
}

function hubId(hub: HubOut) {
  return hub.id ?? hub._id ?? 0;
}

function hubLabel(hub: HubOut) {
  return hub.hub_name ?? hub.name ?? hub.hub_city ?? hub.city ?? `Hub ${hubId(hub)}`;
}

function projectLabel(project: ProjectOut) {
  return project.project_name ?? project.name ?? project.title ?? `Project ${project.id}`;
}

function runStatus(run: RunOut) {
  return run.cct_status || 'published';
}

function canViewRunParticipants(user: SessionUser, run: RunOut) {
  if (user.staffRoles.includes('admin') || user.staffRoles.includes('supervisor')) return true;
  if (user.staffRoles.includes('hub-coordinator')) {
    return user.hubId != null && String(run.hub_ref_id ?? '') === user.hubId;
  }
  return hasLevel(user, 'run-leader') && run.organiser_id != null && String(run.organiser_id) === user.id;
}

function participantName(booking: BookingOut) {
  const name = [booking.runner_first_name, booking.runner_last_name].filter(Boolean).join(' ').trim();
  return name || 'Unnamed participant';
}

function routeCoordinates(route: RunOut['route']): Array<[number, number]> {
  if (!route) return [];
  return route.type === 'Feature' ? route.geometry.coordinates : route.coordinates;
}

function distanceKm(points: Array<[number, number]>) {
  const radians = (value: number) => (value * Math.PI) / 180;
  let metres = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [lng1, lat1] = points[index - 1];
    const [lng2, lat2] = points[index];
    const dLat = radians(lat2 - lat1);
    const dLng = radians(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
    metres += 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return metres / 1000;
}

type RunFormProps = {
  user: SessionUser;
  initial?: RunOut;
  submitLabel?: string;
  onSaved: (run: RunOut) => void;
};

export function RunForm({user, initial, submitLabel = 'Create run', onSaved}: RunFormProps) {
  const fixedHub = !user.staffRoles.some((role) => role === 'supervisor' || role === 'admin');
  const ownHubId = initial?.hub_ref_id ?? user.hubId ?? null;
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [projects, setProjects] = useState<ProjectOut[]>([]);
  const [name, setName] = useState(initial?.run_name ?? '');
  const [description, setDescription] = useState(initial?.run_description ?? '');
  const [image, setImage] = useState(initial?.run_image ?? '');
  const [date, setDate] = useState(initial?.date ?? '');
  const [time, setTime] = useState(initial?.starting_time?.slice(0, 5) ?? '');
  const [address, setAddress] = useState(initial?.starting_address ?? '');
  const [country, setCountry] = useState(initial?.country ?? '');
  const [selectedHubId, setSelectedHubId] = useState(ownHubId != null ? String(ownHubId) : '');
  const [projectId, setProjectId] = useState(String(initial?.project_id ?? ''));
  const [whatsappLink, setWhatsappLink] = useState(initial?.whatsapp_group_chat_link ?? '');
  const [coordinates, setCoordinates] = useState<Array<[number, number]>>(
    () => routeCoordinates(initial?.route),
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    void Promise.all([
      apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal}),
      apiFetch<ProjectOut[]>(PROJECTS.list, {signal: abort.signal}).catch(() => []),
    ])
      .then(([hubList, projectList]) => {
        setHubs(hubList);
        setProjects(projectList);
        const assigned = hubList.find((hub) => String(hubId(hub)) === String(ownHubId ?? ''));
        if (assigned) {
          setSelectedHubId(String(hubId(assigned)));
          setCountry((value) => value || hubCountry(assigned));
        }
      })
      .catch((loadError) => {
        if (!abort.signal.aborted) setError(messageFrom(loadError));
      });
    return () => abort.abort();
  }, [ownHubId]);

  // Run leaders and coordinators may only host for the hub on their profile.
  const hubOptions = useMemo(
    () => (fixedHub ? hubs.filter((hub) => String(hubId(hub)) === String(ownHubId ?? '')) : hubs),
    [fixedHub, hubs, ownHubId],
  );
  const countries = useMemo(
    () => [...new Set(hubOptions.map(hubCountry))].sort((a, b) => a.localeCompare(b)),
    [hubOptions],
  );
  const visibleHubs = useMemo(
    () => hubOptions.filter((hub) => !country || hubCountry(hub) === country),
    [hubOptions, country],
  );
  const mapCenter = useMemo(() => {
    const hub = hubs.find((value) => String(hubId(value)) === selectedHubId);
    return hub ? hubCenter(hub) : null;
  }, [hubs, selectedHubId]);
  const missingHub = fixedHub && hubs.length > 0 && hubOptions.length === 0;

  async function upload(file: File) {
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('run_name', name.trim() || 'run');
      const result = await apiFetch<MediaUploadOut>(MEDIA.runImages, {method: 'POST', body: form});
      const value = result.file_url ?? result.url ?? result.image_url ?? result.object_key ?? result.key;
      if (!value) throw new Error('Upload response did not include an image URL or key.');
      setImage(value);
    } catch (uploadError) {
      setError(messageFrom(uploadError));
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (coordinates.length < 2) {
      setError('Add at least two route points on the map.');
      return;
    }
    if (!image) {
      setError('Upload a flyer image.');
      return;
    }
    const body: RunWrite = {
      run_name: name,
      description,
      image_url: image,
      date,
      start_time: time,
      starting_address: address,
      country,
      hub_ref_id: Number(selectedHubId),
      ...(projectId ? {project_id: Number(projectId)} : {}),
      ...(whatsappLink.trim() ? {whatsapp_link: whatsappLink.trim()} : {}),
      route: {
        type: 'Feature',
        properties: {},
        geometry: {type: 'LineString', coordinates},
      },
    };
    setSaving(true);
    try {
      const saved = await apiFetch<RunOut>(initial ? RUNS.byId(initial.id) : RUNS.list, {
        method: initial ? 'PATCH' : 'POST',
        body,
      });
      onSaved(saved);
      if (!initial) {
        setName('');
        setDescription('');
        setImage('');
        setDate('');
        setTime('');
        setAddress('');
        setWhatsappLink('');
        setProjectId('');
        setCoordinates([]);
      }
    } catch (saveError) {
      setError(messageFrom(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Field label="Run name">
        <input className="input" required value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Description">
        <textarea className="input min-h-28" required value={description} onChange={(event) => setDescription(event.target.value)} />
      </Field>
      <Field label="Flyer image">
        <input
          className="input"
          type="file"
          accept="image/*"
          required={!image}
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
        {image ? <span className="mt-1 block break-all text-xs text-green-700">Uploaded: {image}</span> : null}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input className="input" type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Starting time">
          <input className="input" type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
        </Field>
      </div>
      <Field label="Meeting address">
        <input className="input" required value={address} onChange={(event) => setAddress(event.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Country">
          <select
            className="input"
            required
            disabled={fixedHub}
            value={country}
            onChange={(event) => {
              setCountry(event.target.value);
              setSelectedHubId('');
            }}
          >
            <option value="">Select country</option>
            {countries.map((value) => <option key={value}>{value}</option>)}
          </select>
        </Field>
        <Field label="Hub">
          <select
            className="input"
            required
            disabled={fixedHub}
            value={selectedHubId}
            onChange={(event) => {
              const value = event.target.value;
              setSelectedHubId(value);
              const hub = hubs.find((entry) => String(hubId(entry)) === value);
              if (hub) setCountry(hubCountry(hub));
            }}
          >
            <option value="">Select hub</option>
            {visibleHubs.map((hub) => <option key={hubId(hub)} value={hubId(hub)}>{hubLabel(hub)}</option>)}
          </select>
        </Field>
      </div>
      {missingHub ? (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          Your profile is not linked to a hub yet, so a run cannot be created. Ask your hub
          coordinator or a supervisor to set your hub.
        </p>
      ) : null}
      {projects.length ? (
        <Field label="Project (optional)">
          <select className="input" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">No project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{projectLabel(project)}</option>)}
          </select>
        </Field>
      ) : null}
      <Field label="WhatsApp group link (optional)">
        <input className="input" type="url" value={whatsappLink} onChange={(event) => setWhatsappLink(event.target.value)} />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-navy/65">Route</legend>
        <RunRouteMap coordinates={coordinates} onChange={setCoordinates} center={mapCenter} />
        <div className="mt-2 flex items-center gap-2">
          <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold" disabled={!coordinates.length} onClick={() => setCoordinates((value) => value.slice(0, -1))}>Undo point</button>
          <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold" disabled={!coordinates.length} onClick={() => setCoordinates([])}>Clear route</button>
          <span className="text-xs text-navy/50">{coordinates.length} points · {distanceKm(coordinates).toFixed(2)} km preview</span>
        </div>
      </fieldset>
      <PrimaryButton type="submit" disabled={saving || uploading || !selectedHubId || missingHub}>
        {saving ? 'Saving…' : uploading ? 'Uploading image…' : submitLabel}
      </PrimaryButton>
    </form>
  );
}

export type RunsTab = 'upcoming' | 'past' | 'create';

/** Upcoming and past runs for everyone, plus run creation for those allowed. */
export function RunsAndEventsView({user, initialTab = 'upcoming'}: {user: SessionUser; initialTab?: RunsTab}) {
  const canCreate = can(user, 'create-run');
  const [tab, setTab] = useState<RunsTab>(
    initialTab === 'create' && !canCreate ? 'upcoming' : initialTab,
  );
  const tabs: Array<[RunsTab, string]> = [
    ['upcoming', 'Upcoming runs'],
    ['past', 'Past runs'],
    ...(canCreate ? ([['create', 'Create a run']] as Array<[RunsTab, string]>) : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Runs and events">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={
              tab === id
                ? 'rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white'
                : 'rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy/70 hover:text-navy'
            }
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'upcoming' ? <RealRunsView user={user} /> : null}
      {tab === 'past' ? <PastRunsView user={user} /> : null}
      {tab === 'create' && canCreate ? <HostRunsView user={user} /> : null}
    </div>
  );
}

function archiveDates(years: number) {
  const today = new Date();
  const to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  to.setUTCDate(to.getUTCDate() - 1);
  const from = new Date(to);
  from.setUTCFullYear(from.getUTCFullYear() - years);
  from.setUTCDate(from.getUTCDate() + 1);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function PastRunsView({user}: {user: SessionUser}) {
  const [runs, setRuns] = useState<RunOut[]>([]);
  const [years, setYears] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<RunOut | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const dates = archiveDates(years);
      const params = new URLSearchParams({
        upcoming: 'false',
        personal: 'true',
        from_date: dates.from,
        to_date: dates.to,
      });
      setRuns(await apiFetch<RunOut[]>(`${RUNS.list}?${params.toString()}`));
    } catch (loadError) {
      setError(messageFrom(loadError));
    } finally {
      setLoading(false);
    }
  }, [years]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-7">
      <PageHeader
        title="Past runs"
        body="Runs you attended, plus runs from your hub if you manage one."
      />
      {loading ? <p role="status" className="text-sm text-navy/50">Loading past runs…</p> : null}
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {!loading && !error && !runs.length ? (
        <Card><p className="text-sm text-navy/55">No past runs were found in this period.</p></Card>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        {runs.map((run) => (
          <Card key={run.id}>
            {run.run_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={run.run_image} alt="" className="mb-4 aspect-[16/8] w-full rounded-xl object-cover" />
            ) : null}
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={runStatus(run)} />
                {run.is_joined ? (
                  <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                    You attended
                  </span>
                ) : null}
              </div>
              <span className="text-xs text-navy/45">
                {run.date} {run.starting_time?.slice(0, 5)}
              </span>
            </div>
            <h2 className="mt-4 text-lg font-semibold text-navy">{run.run_name || 'Untitled run'}</h2>
            <p className="mt-2 text-sm text-navy/60">{run.run_description}</p>
            <p className="mt-3 flex items-center gap-2 text-sm text-navy/55">
              <MapPin size={14} /> {run.starting_address || run.city || run.country}
            </p>
            <p className="mt-2 flex items-center gap-2 text-sm text-navy/55">
              <Users size={14} /> {run.participant_count ?? 0} participants
              {run.run_distance != null ? ` · ${Number(run.run_distance).toFixed(2)} km` : ''}
            </p>
            {canViewRunParticipants(user, run) ? (
              <button
                type="button"
                onClick={() => setViewing(run)}
                className="mt-5 rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
              >
                View participants
              </button>
            ) : null}
          </Card>
        ))}
      </div>
      {viewing ? <ParticipantList run={viewing} onClose={() => setViewing(null)} /> : null}
      {!error ? (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => setYears((value) => value + 1)}
            className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy disabled:opacity-40"
          >
            {loading ? 'Loading…' : 'Load older runs'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function HostRunsView({user}: {user: SessionUser}) {
  const [runs, setRuns] = useState<RunOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewing, setViewing] = useState<RunOut | null>(null);
  const autoPublishes = user.staffRoles.some((role) =>
    ['hub-coordinator', 'supervisor', 'admin'].includes(role),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRuns(await apiFetch<RunOut[]>(RUNS.mine));
    } catch (loadError) {
      setError(messageFrom(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title="Create a run" body="Plan a route and publish or submit it according to your role." />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_.75fr]">
        <Card>
          {notice ? <p role="status" className="mb-4 rounded-xl bg-green-50 p-3 text-sm text-green-700">{notice}</p> : null}
          <RunForm
            user={user}
            submitLabel={autoPublishes ? 'Create and publish run' : 'Submit run'}
            onSaved={() => {
              setNotice(autoPublishes ? 'Run published.' : 'Run submitted.');
              void load();
            }}
          />
        </Card>
        <Card>
          <h2 className="font-semibold text-navy">My runs</h2>
          {loading ? <p className="mt-4 text-sm text-navy/50">Loading runs…</p> : null}
          {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}
          {!loading && !error && !runs.length ? <p className="mt-4 text-sm text-navy/50">You have not created any runs yet.</p> : null}
          <div className="mt-4 space-y-3">
            {runs.map((run) => (
              <div key={run.id} className="rounded-xl border border-navy/10 p-4">
                <div className="flex justify-between gap-3">
                  <p className="text-sm font-semibold text-navy">{run.run_name || 'Untitled run'}</p>
                  <StatusBadge status={runStatus(run)} />
                </div>
                <p className="mt-1 text-xs text-navy/45">{run.date || 'No date'}</p>
                {canViewRunParticipants(user, run) ? (
                  <button
                    type="button"
                    onClick={() => setViewing(run)}
                    className="mt-3 rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy"
                  >
                    View participants
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      </div>
      {viewing ? <ParticipantList run={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

function ParticipantList({run, onClose}: {run: RunOut; onClose: () => void}) {
  const [participants, setParticipants] = useState<BookingOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    void apiFetch<BookingOut[]>(RUNS.participants(run.id), {signal: abort.signal})
      .then((rows) => setParticipants(rows))
      .catch((loadError) => {
        if (!abort.signal.aborted) setError(messageFrom(loadError));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [run.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" role="dialog" aria-modal="true" aria-labelledby="participants-title">
      <Card className="max-h-[85vh] w-full max-w-3xl overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="participants-title" className="text-lg font-semibold text-navy">
              Participants · {run.run_name || 'Untitled run'}
            </h2>
            <p className="mt-1 text-xs text-navy/50">{run.participant_count ?? participants.length} registered</p>
          </div>
          <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy" onClick={onClose}>
            Close
          </button>
        </div>
        {loading ? <p role="status" className="mt-5 text-sm text-navy/50">Loading participants…</p> : null}
        {error ? <p role="alert" className="mt-5 text-sm text-red-700">{error}</p> : null}
        {!loading && !error && !participants.length ? (
          <p className="mt-5 text-sm text-navy/55">No participants are registered for this run yet.</p>
        ) : null}
        {!loading && !error && participants.length ? (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-navy/10 text-xs uppercase tracking-wide text-navy/45">
                <tr>
                  <th className="pb-3 pr-3 font-semibold">Name</th>
                  <th className="pb-3 pr-3 font-semibold">Email</th>
                  <th className="pb-3 pr-3 font-semibold">Shirt size</th>
                  <th className="pb-3 font-semibold">WhatsApp</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((person) => (
                  <tr key={person.id} className="border-b border-navy/10 last:border-0">
                    <td className="py-3 pr-3 font-semibold text-navy">{participantName(person)}</td>
                    <td className="py-3 pr-3 break-all text-navy/70">{person.email_address || '—'}</td>
                    <td className="py-3 pr-3 text-navy/70">{person.runner_shirt_size || '—'}</td>
                    <td className="py-3 text-navy/70">{person.whatsapp_number || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

function JoinForm({run, onDone, onCancel}: {run: RunOut; onDone: () => void; onCancel: () => void}) {
  const [shirtSize, setShirtSize] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch(RUNS.join(run.id), {
        method: 'POST',
        body: {shirt_size: shirtSize, whatsapp_number: whatsapp},
      });
      onDone();
    } catch (joinError) {
      setError(messageFrom(joinError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" role="dialog" aria-modal="true" aria-labelledby="join-title">
      <Card className="w-full max-w-md">
        <h2 id="join-title" className="text-lg font-semibold text-navy">Join {run.run_name}</h2>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          <Field label="Shirt size">
            <select className="input" required value={shirtSize} onChange={(event) => setShirtSize(event.target.value)}>
              <option value="">Select size</option>
              {SHIRT_SIZES.map((size) => <option key={size}>{size}</option>)}
            </select>
          </Field>
          <Field label="WhatsApp number">
            <input className="input" type="tel" required value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="+234…" />
          </Field>
          <div className="flex gap-2">
            <PrimaryButton type="submit" disabled={saving}>{saving ? 'Joining…' : 'Confirm join'}</PrimaryButton>
            <button type="button" className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold" onClick={onCancel}>Cancel</button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function ParticipantManager({run}: {run: RunOut}) {
  const [search, setSearch] = useState('');
  const [hubFilter, setHubFilter] = useState('');
  const [users, setUsers] = useState<UserListOut[]>([]);
  const [selected, setSelected] = useState<Record<number, RunParticipantInput>>({});
  const [emails, setEmails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const searchUsers = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (hubFilter) params.set('hub_id', hubFilter);
    try {
      setUsers(await apiFetch<UserListOut[]>(`${USERS.list}?${params}`));
    } catch (loadError) {
      setError(messageFrom(loadError));
    }
  }, [hubFilter, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => void searchUsers(), 250);
    return () => window.clearTimeout(timer);
  }, [searchUsers]);

  function toggle(person: UserListOut) {
    setSelected((current) => {
      const next = {...current};
      if (next[person.id]) delete next[person.id];
      else next[person.id] = {user_id: person.id};
      return next;
    });
  }

  async function addParticipants() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch(RUNS.participants(run.id), {
        method: 'POST',
        body: {participants: Object.values(selected)},
      });
      setSelected({});
      setMessage('Participants added.');
    } catch (addError) {
      setError(messageFrom(addError));
    } finally {
      setBusy(false);
    }
  }

  async function sendInvitations(event: React.FormEvent) {
    event.preventDefault();
    const values = emails.split(/[\s,;]+/).map((email) => email.trim()).filter(Boolean);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch(RUNS.invitations(run.id), {method: 'POST', body: {emails: values}});
      setEmails('');
      setMessage('Invitations sent.');
    } catch (inviteError) {
      setError(messageFrom(inviteError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold text-navy">Manage participants · {run.run_name}</h2>
      {message ? <p role="status" className="mt-3 text-sm text-green-700">{message}</p> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Field label="Search registered users">
          <input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" />
        </Field>
        <Field label="Hub ID filter (optional)">
          <input className="input" inputMode="numeric" value={hubFilter} onChange={(event) => setHubFilter(event.target.value)} />
        </Field>
      </div>
      <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
        {users.map((person) => {
          const entry = selected[person.id];
          return (
            <div key={person.id} className="rounded-xl border border-navy/10 p-3">
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1" checked={Boolean(entry)} onChange={() => toggle(person)} />
                <span><span className="block font-semibold text-navy">{person.first_name} {person.last_name}</span><span className="text-xs text-navy/50">{person.email}</span></span>
              </label>
              {entry ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <select
                    aria-label={`Shirt size override for ${person.first_name}`}
                    className="input"
                    value={entry.shirt_size ?? ''}
                    onChange={(event) => setSelected((current) => ({...current, [person.id]: {...entry, shirt_size: event.target.value || undefined}}))}
                  >
                    <option value="">Shirt size (use profile)</option>
                    {SHIRT_SIZES.map((size) => <option key={size}>{size}</option>)}
                  </select>
                  <input
                    aria-label={`WhatsApp override for ${person.first_name}`}
                    className="input"
                    type="tel"
                    placeholder={person.whatsapp_number || 'WhatsApp number'}
                    value={entry.whatsapp_number ?? ''}
                    onChange={(event) => setSelected((current) => ({...current, [person.id]: {...entry, whatsapp_number: event.target.value || undefined}}))}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        disabled={busy || !Object.keys(selected).length}
        onClick={() => void addParticipants()}
        className="mt-4 rounded-full bg-orange px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        Add selected participants
      </button>
      <form className="mt-7 border-t border-navy/10 pt-5" onSubmit={sendInvitations}>
        <Field label="Invite by email">
          <textarea className="input min-h-24" required value={emails} onChange={(event) => setEmails(event.target.value)} placeholder="one@example.com, two@example.com" />
        </Field>
        <p className="mt-2 text-xs text-navy/50">Separate addresses with commas or new lines. Existing registered emails will be reported as conflicts and are not invited again.</p>
        <button type="submit" disabled={busy || !emails.trim()} className="mt-3 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Send invitations</button>
      </form>
    </Card>
  );
}

export function RealRunsView({user}: {user: SessionUser}) {
  const canManage = user.staffRoles.some((role) => ['hub-coordinator', 'supervisor', 'admin'].includes(role));
  const [runs, setRuns] = useState<RunOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState<RunOut | null>(null);
  const [managing, setManaging] = useState<RunOut | null>(null);
  const [viewing, setViewing] = useState<RunOut | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRuns(await apiFetch<RunOut[]>(RUNS.list));
    } catch (loadError) {
      setError(messageFrom(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function leave(run: RunOut) {
    setBusyId(run.id);
    setError('');
    try {
      await apiFetch(RUNS.join(run.id), {method: 'DELETE'});
      await load();
    } catch (leaveError) {
      setError(messageFrom(leaveError));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title="Upcoming runs" body="Join a published Cityzens run and manage your booking." />
      {loading ? <p role="status" className="text-sm text-navy/50">Loading upcoming runs…</p> : null}
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {!loading && !error && !runs.length ? <Card><p className="text-sm text-navy/55">There are no published upcoming runs right now.</p></Card> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {runs.map((run) => (
          <Card key={run.id}>
            {run.run_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={run.run_image} alt="" className="mb-4 aspect-[16/8] w-full rounded-xl object-cover" />
            ) : null}
            <div className="flex items-start justify-between gap-3">
              <StatusBadge status={runStatus(run)} />
              <span className="text-xs text-navy/45">{run.date} {run.starting_time?.slice(0, 5)}</span>
            </div>
            <h2 className="mt-4 text-lg font-semibold text-navy">{run.run_name || 'Untitled run'}</h2>
            <p className="mt-2 text-sm text-navy/60">{run.run_description}</p>
            <p className="mt-3 flex items-center gap-2 text-sm text-navy/55"><MapPin size={14} /> {run.starting_address || run.city || run.country}</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-navy/55"><Users size={14} /> {run.participant_count ?? 0} participants {run.run_distance != null ? `· ${Number(run.run_distance).toFixed(2)} km` : ''}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {run.is_joined ? (
                <button type="button" disabled={busyId === run.id} onClick={() => void leave(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy disabled:opacity-40">{busyId === run.id ? 'Leaving…' : 'Leave run'}</button>
              ) : (
                <button type="button" onClick={() => setJoining(run)} className="rounded-full bg-orange px-4 py-2 text-sm font-semibold text-white">Join run</button>
              )}
              {canViewRunParticipants(user, run) ? (
                <button type="button" onClick={() => setViewing(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy">View participants</button>
              ) : null}
              {canManage ? <button type="button" onClick={() => setManaging(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy">Manage participants</button> : null}
            </div>
          </Card>
        ))}
      </div>
      {joining ? <JoinForm run={joining} onCancel={() => setJoining(null)} onDone={() => { setJoining(null); void load(); }} /> : null}
      {viewing ? <ParticipantList run={viewing} onClose={() => setViewing(null)} /> : null}
      {managing ? <ParticipantManager run={managing} /> : null}
    </div>
  );
}

export function RealApprovalsView({user}: {user: SessionUser}) {
  const [runs, setRuns] = useState<RunOut[]>([]);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [participantsRun, setParticipantsRun] = useState<RunOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRuns(await apiFetch<RunOut[]>(RUNS.pending));
    } catch (loadError) {
      setError(messageFrom(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function action(run: RunOut, kind: 'approve' | 'reject') {
    setBusyId(run.id);
    setError('');
    try {
      await apiFetch(kind === 'approve' ? RUNS.approve(run.id) : RUNS.reject(run.id), {method: 'POST'});
      if (viewingId === run.id) setViewingId(null);
      if (editingId === run.id) setEditingId(null);
      window.dispatchEvent(new Event('cityzens:approvals-changed'));
      await load();
    } catch (actionError) {
      setError(messageFrom(actionError));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title="Run approvals" body="Review pending runs scoped to your role and hub." />
      {loading ? <p role="status" className="text-sm text-navy/50">Loading pending runs…</p> : null}
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {!loading && !error && !runs.length ? <Card><p className="text-sm text-navy/55">No runs are waiting for approval.</p></Card> : null}
      <div className="space-y-4">
        {runs.map((run) => (
          <Card key={run.id}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                <StatusBadge status={runStatus(run)} />
                <h2 className="mt-3 font-semibold text-navy">{run.run_name || 'Untitled run'}</h2>
                <p className="mt-1 text-xs text-navy/50">
                  {run.date} · {run.starting_address} · {run.hub_name || `Hub ${run.hub_ref_id}`}
                </p>
                <p className="mt-1 text-xs text-navy/50">
                  Created by {run.organiser_email_address || 'Email unavailable'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setViewingId(viewingId === run.id ? null : run.id);
                    setEditingId(null);
                  }}
                  className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy"
                >
                  {viewingId === run.id ? 'Close' : 'View'}
                </button>
                {canViewRunParticipants(user, run) ? (
                  <button
                    type="button"
                    onClick={() => setParticipantsRun(run)}
                    className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy"
                  >
                    View participants
                  </button>
                ) : null}
                <button type="button" disabled={busyId === run.id} onClick={() => void action(run, 'reject')} className="rounded-full border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 disabled:opacity-40">Reject</button>
                <button type="button" disabled={busyId === run.id} onClick={() => void action(run, 'approve')} className="rounded-full bg-orange px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{busyId === run.id ? 'Working…' : 'Approve'}</button>
              </div>
            </div>
            {viewingId === run.id ? (
              <div className="mt-6 space-y-6 border-t border-navy/10 pt-6">
                <div className="grid gap-6 lg:grid-cols-2">
                  <div>
                    {run.run_image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={run.run_image}
                        alt={`Flyer for ${run.run_name || 'pending run'}`}
                        className="aspect-[16/10] w-full rounded-xl bg-navy/5 object-contain"
                      />
                    ) : (
                      <div className="flex aspect-[16/10] items-center justify-center rounded-xl bg-navy/5 text-sm text-navy/45">
                        No flyer image was supplied.
                      </div>
                    )}
                    <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-navy/45">Hub</dt><dd className="mt-1 font-semibold text-navy">{run.hub_name || `Hub ${run.hub_ref_id}`}</dd></div>
                      <div><dt className="text-xs text-navy/45">Creator email</dt><dd className="mt-1 break-all font-semibold text-navy">{run.organiser_email_address || 'Unavailable'}</dd></div>
                      <div><dt className="text-xs text-navy/45">Date and time</dt><dd className="mt-1 font-semibold text-navy">{run.date || 'No date'} {run.starting_time?.slice(0, 5)}</dd></div>
                      <div><dt className="text-xs text-navy/45">Distance</dt><dd className="mt-1 font-semibold text-navy">{run.run_distance != null ? `${Number(run.run_distance).toFixed(2)} km` : 'Unavailable'}</dd></div>
                    </dl>
                    <p className="mt-5 text-sm leading-6 text-navy/65">{run.run_description}</p>
                  </div>
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-navy">Planned route</h3>
                    {routeCoordinates(run.route).length > 1 ? (
                      <RunRouteMap coordinates={routeCoordinates(run.route)} onChange={() => {}} readOnly />
                    ) : (
                      <div className="flex h-96 items-center justify-center rounded-xl bg-navy/5 text-sm text-navy/45">
                        Route data is unavailable.
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingId(editingId === run.id ? null : run.id)}
                  className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy"
                >
                  {editingId === run.id ? 'Cancel editing' : 'Edit run'}
                </button>
                {editingId === run.id ? (
                  <div className="border-t border-navy/10 pt-6">
                    <RunForm
                      user={user}
                      initial={run}
                      submitLabel="Save pending run"
                      onSaved={() => {
                        setEditingId(null);
                        window.dispatchEvent(new Event('cityzens:approvals-changed'));
                        void load();
                      }}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </Card>
        ))}
      </div>
      {participantsRun ? (
        <ParticipantList run={participantsRun} onClose={() => setParticipantsRun(null)} />
      ) : null}
    </div>
  );
}
