'use client';

import dynamic from 'next/dynamic';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Check, Copy, Link2, MapPin, MousePointer2, Radio, Users} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import {guideHref} from '@/data/guides';
import {
  apiFetch,
  HUBS,
  MEDIA,
  PROJECTS,
  RUNS,
  USERS,
  isApiError,
  type AssignableSensorOut,
  type BookingOut,
  type GoogleRouteImportOut,
  type HubOut,
  type JoinRunOut,
  type MediaUploadOut,
  type ProjectOut,
  type RunOut,
  type RunParticipantInput,
  type RunWrite,
  type UserListOut,
} from '@/lib/api';
import {can, hasLevel} from '@/lib/permissions';
import {hubCenter, hubCountry} from '@/lib/runs/hub-geo';
import {RunConsent, runConsentBody} from '@/components/runs/RunConsent';
import {Card, PageHeader, PrimaryButton, StatusBadge} from './DashboardUI';
import {HeatDataUpload} from './HeatDataUpload';
import {StoryPhotosDialog} from './StoryPhotosDialog';
import {Toast, useToast, type ToastTone} from './Toast';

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

function isPublicRun(run: RunOut) {
  return ['approved', 'publish', 'published'].includes(runStatus(run));
}

function isBangkokRun(run: RunOut) {
  return run.city?.trim().toLowerCase() === 'bangkok';
}

/** Public run URL with a copy control. Only render for published runs. */
function RunShareLink({slug}: {slug: string}) {
  const locale = useLocale();
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  const path = `/${locale}/run/${slug}`;

  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <div className="mt-4 rounded-xl border border-cyan/25 bg-cyan-50/60 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-navy/45">Run link</p>
      <Link
        href={`/run/${slug}`}
        className="mt-1 block break-all text-sm font-medium text-cyan-700 underline"
      >
        {origin ? `${origin}${path}` : path}
      </Link>
      <button
        type="button"
        disabled={!origin}
        onClick={async () => {
          await navigator.clipboard.writeText(`${origin}${path}`);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        }}
        className="mt-2 inline-flex items-center gap-2 rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy disabled:opacity-40"
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? 'Copied' : 'Copy link'}
      </button>
    </div>
  );
}

function canViewRunParticipants(user: SessionUser, run: RunOut) {
  if (user.staffRoles.includes('admin') || user.staffRoles.includes('supervisor')) return true;
  if (user.staffRoles.includes('hub-coordinator')) {
    return user.hubId != null && String(run.hub_ref_id ?? '') === user.hubId;
  }
  return hasLevel(user, 'run-leader') && run.organiser_id != null && String(run.organiser_id) === user.id;
}

/** Story-map photos: the run's own hub coordinator, hub supervisors and admins (the backend checks the same). */
function canManageStoryPhotos(user: SessionUser, run: RunOut) {
  if (user.staffRoles.includes('admin') || user.staffRoles.includes('supervisor')) return true;
  return (
    can(user, 'manage-story-photos') &&
    user.staffRoles.includes('hub-coordinator') &&
    user.hubId != null &&
    String(run.hub_ref_id ?? '') === user.hubId
  );
}

function DeleteRunButton({
  run,
  disabled,
  onDeleted,
  onError,
}: {
  run: RunOut;
  disabled?: boolean;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function remove() {
    const name = run.run_name || 'this run';
    if (!window.confirm(`Delete ${name}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await apiFetch<void>(RUNS.byId(run.id), {method: 'DELETE'});
      onDeleted();
    } catch (error) {
      onError(messageFrom(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={() => void remove()}
      className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-40"
    >
      {busy ? 'Deleting…' : 'Delete run'}
    </button>
  );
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
  /** Surfaces save failures as a toast, since the submit button is often far
      below the inline error. */
  onNotify?: (message: string, tone?: ToastTone) => void;
};

type RouteMethod = 'draw' | 'google';

export function RunForm({user, initial, submitLabel = 'Create run', onSaved, onNotify}: RunFormProps) {
  const locale = useLocale();
  const fixedHub = !user.staffRoles.some((role) => role === 'supervisor' || role === 'admin');
  const ownHubId = initial?.hub_ref_id ?? user.hubId ?? null;
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [projects, setProjects] = useState<ProjectOut[]>([]);
  const [sensors, setSensors] = useState<AssignableSensorOut[]>([]);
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
  const [selectedSensors, setSelectedSensors] = useState<string[]>(
    initial?.sensor_package_names ?? [],
  );
  const [showOtherSensors, setShowOtherSensors] = useState(false);
  const [createdRun, setCreatedRun] = useState<RunOut | null>(null);
  const [copied, setCopied] = useState(false);
  const [coordinates, setCoordinates] = useState<Array<[number, number]>>(
    () => routeCoordinates(initial?.route),
  );
  const [routeMethod, setRouteMethod] = useState<RouteMethod>('draw');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [importingRoute, setImportingRoute] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The confirmation renders above a long form, so the submit button is
  // usually off-screen from it. Without scrolling back, a successful save
  // looks like nothing happened.
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    void Promise.all([
      apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal}),
      apiFetch<ProjectOut[]>(PROJECTS.list, {signal: abort.signal}).catch(() => []),
      apiFetch<AssignableSensorOut[]>(RUNS.sensors, {signal: abort.signal}),
    ])
      .then(([hubList, projectList, sensorList]) => {
        setHubs(hubList);
        setProjects(projectList);
        setSensors(sensorList);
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
  const ownHubSensors = useMemo(
    () => sensors.filter((sensor) => String(sensor.hub_id ?? '') === selectedHubId),
    [selectedHubId, sensors],
  );
  const otherHubSensors = useMemo(
    () => sensors.filter((sensor) => String(sensor.hub_id ?? '') !== selectedHubId),
    [selectedHubId, sensors],
  );
  const unavailableSelectedSensors = useMemo(() => {
    const available = new Set(sensors.map((sensor) => sensor.sensor_package_name));
    return selectedSensors.filter((name) => !available.has(name));
  }, [selectedSensors, sensors]);

  function toggleSensor(sensorName: string) {
    setSelectedSensors((current) =>
      current.includes(sensorName)
        ? current.filter((name) => name !== sensorName)
        : [...current, sensorName],
    );
  }

  function selectAllOwnHubSensors() {
    const ownNames = ownHubSensors.map((sensor) => sensor.sensor_package_name);
    setSelectedSensors((current) => [...new Set([...current, ...ownNames])]);
  }

  const shareUrl = createdRun
    ? `${typeof window === 'undefined' ? '' : window.location.origin}/${locale}/run/${createdRun.public_slug}`
    : '';
  const createdRunIsPublic = createdRun ? isPublicRun(createdRun) : false;

  function fail(message: string) {
    setError(message);
    onNotify?.(message, 'error');
  }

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
      fail(messageFrom(uploadError));
    } finally {
      setUploading(false);
    }
  }

  function chooseRouteMethod(method: RouteMethod) {
    if (method === routeMethod) return;
    setRouteMethod(method);
    setCoordinates([]);
    setGoogleMapsUrl('');
    setError('');
  }

  async function importGoogleRoute() {
    const url = googleMapsUrl.trim();
    if (!url) {
      fail('Paste a Google Maps directions link.');
      return;
    }

    setImportingRoute(true);
    setError('');
    try {
      const result = await apiFetch<GoogleRouteImportOut>(RUNS.importGoogleRoute, {
        method: 'POST',
        body: {url},
      });
      setCoordinates(result.route.geometry.coordinates);
    } catch (importError) {
      setCoordinates([]);
      fail(messageFrom(importError));
    } finally {
      setImportingRoute(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (coordinates.length < 2) {
      fail(
        routeMethod === 'google'
          ? 'Import a Google Maps route before saving.'
          : 'Add at least two route points on the map.',
      );
      return;
    }
    if (!image) {
      fail('Upload a flyer image.');
      return;
    }
    if (!selectedSensors.length) {
      fail('Select at least one working sensor for this run.');
      return;
    }
    if (unavailableSelectedSensors.length) {
      fail('Remove unavailable sensors before saving this run.');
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
      whatsapp_link: whatsappLink.trim(),
      sensor_package_names: selectedSensors,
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
        setCreatedRun(saved);
        setName('');
        setDescription('');
        setImage('');
        setDate('');
        setTime('');
        setAddress('');
        setWhatsappLink('');
        setSelectedSensors([]);
        setProjectId('');
        setCoordinates([]);
        setRouteMethod('draw');
        setGoogleMapsUrl('');
      }
      formRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    } catch (saveError) {
      fail(messageFrom(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form ref={formRef} className="scroll-mt-24 space-y-4" onSubmit={submit}>
      {createdRun ? (
        <div className="rounded-xl border border-cyan/30 bg-cyan-50 p-4">
          <p className="font-semibold text-navy">
            {createdRunIsPublic ? 'Run created — share this link' : 'Run submitted for approval'}
          </p>
          <p className="mt-1 break-all text-sm text-navy/65">{shareUrl}</p>
          {createdRunIsPublic ? (
            <button
              type="button"
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
              onClick={async () => {
                await navigator.clipboard.writeText(shareUrl);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied' : 'Copy run link'}
            </button>
          ) : (
            <p className="mt-2 text-xs font-medium text-navy/55">
              This link will become public when the run is approved.
            </p>
          )}
        </div>
      ) : null}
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
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt="Uploaded flyer"
            className="mt-2 aspect-[16/8] w-full rounded-xl border border-navy/10 object-cover"
          />
        ) : null}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input className="input" type="date" min={new Date().toISOString().slice(0, 10)} required value={date} onChange={(event) => setDate(event.target.value)} />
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
      <Field label="WhatsApp group link">
        <input
          className="input"
          type="url"
          required
          value={whatsappLink}
          onChange={(event) => setWhatsappLink(event.target.value)}
          placeholder="https://chat.whatsapp.com/…"
        />
      </Field>
      <fieldset className="rounded-xl border border-navy/10 p-4">
        <legend className="px-1 font-semibold text-navy">Sensors</legend>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-navy/50">Select at least one working sensor for this run.</p>
          <button
            type="button"
            disabled={!ownHubSensors.length}
            onClick={selectAllOwnHubSensors}
            className="rounded-full border border-cyan/40 px-3 py-1.5 text-xs font-semibold text-cyan-600 disabled:opacity-40"
          >
            Select all in this hub
          </button>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {ownHubSensors.map((sensor) => (
            <label
              key={sensor.sensor_package_name}
              className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-navy/10 p-3"
            >
              <input
                type="checkbox"
                checked={selectedSensors.includes(sensor.sensor_package_name)}
                onChange={() => toggleSensor(sensor.sensor_package_name)}
              />
              <Radio size={16} className="shrink-0 text-cyan-600" />
              <span className="min-w-0 truncate text-sm text-navy">{sensor.sensor_package_name}</span>
            </label>
          ))}
        </div>
        {!ownHubSensors.length ? (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            No working sensors are assigned to this hub.
          </p>
        ) : null}
        {unavailableSelectedSensors.length ? (
          <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <p className="font-semibold">Previously assigned but no longer working:</p>
            {unavailableSelectedSensors.map((name) => (
              <label key={name} className="mt-2 flex items-center gap-2">
                <input type="checkbox" checked onChange={() => toggleSensor(name)} />
                <span className="break-all">{name}</span>
              </label>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="mt-4 text-sm font-semibold text-cyan-600"
          onClick={() => setShowOtherSensors((value) => !value)}
        >
          {showOtherSensors ? 'Hide sensors from other hubs' : 'Add sensor from another hub'}
        </button>
        {showOtherSensors ? (
          <div className="mt-3 grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
            {otherHubSensors.map((sensor) => (
              <label
                key={sensor.sensor_package_name}
                className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-navy/10 p-3"
              >
                <input
                  type="checkbox"
                  checked={selectedSensors.includes(sensor.sensor_package_name)}
                  onChange={() => toggleSensor(sensor.sensor_package_name)}
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-navy">{sensor.sensor_package_name}</span>
                  <span className="block truncate text-xs text-navy/45">
                    {sensor.hub_name ?? sensor.city ?? 'Unassigned hub'}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ) : null}
        <p className="mt-3 text-xs font-medium text-navy/55">
          {selectedSensors.length} sensor{selectedSensors.length === 1 ? '' : 's'} selected
        </p>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="mb-1.5 text-xs font-medium text-navy/65">Route</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={routeMethod === 'draw'}
            onClick={() => chooseRouteMethod('draw')}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
              routeMethod === 'draw'
                ? 'border-cyan/50 bg-cyan-50 text-navy'
                : 'border-navy/10 text-navy/60 hover:border-navy/20'
            }`}
          >
            <MousePointer2 size={18} className="shrink-0 text-cyan-600" />
            <span>
              <span className="block text-sm font-semibold">Draw on map</span>
              <span className="block text-xs opacity-70">Click to add each route point</span>
            </span>
          </button>
          <button
            type="button"
            aria-pressed={routeMethod === 'google'}
            onClick={() => chooseRouteMethod('google')}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
              routeMethod === 'google'
                ? 'border-cyan/50 bg-cyan-50 text-navy'
                : 'border-navy/10 text-navy/60 hover:border-navy/20'
            }`}
          >
            <Link2 size={18} className="shrink-0 text-cyan-600" />
            <span>
              <span className="block text-sm font-semibold">Import Google Maps link</span>
              <span className="block text-xs opacity-70">Use a shared directions route</span>
            </span>
          </button>
        </div>

        {routeMethod === 'draw' ? (
          <>
            <RunRouteMap coordinates={coordinates} onChange={setCoordinates} center={mapCenter} />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold" disabled={!coordinates.length} onClick={() => setCoordinates((value) => value.slice(0, -1))}>Undo point</button>
              <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold" disabled={!coordinates.length} onClick={() => setCoordinates([])}>Clear route</button>
              <span className="text-xs text-navy/50">{coordinates.length} points · {distanceKm(coordinates).toFixed(2)} km preview</span>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-navy/10 bg-navy/[0.02] p-4">
            <label className="block text-xs font-medium text-navy/65">
              Google Maps directions link
              <input
                className="input mt-1.5"
                type="url"
                inputMode="url"
                value={googleMapsUrl}
                onChange={(event) => {
                  setGoogleMapsUrl(event.target.value);
                  if (coordinates.length) setCoordinates([]);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void importGoogleRoute();
                  }
                }}
                placeholder="https://maps.app.goo.gl/…"
                disabled={importingRoute}
              />
            </label>
            <p className="mt-2 text-xs leading-relaxed text-navy/50">
              In Google Maps, create a directions route, choose Share, then paste its link here.
              Place and pin links cannot be imported.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void importGoogleRoute()}
                disabled={importingRoute || !googleMapsUrl.trim()}
                className="rounded-full bg-cyan px-4 py-2 text-xs font-semibold text-white transition hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {importingRoute ? 'Importing route…' : 'Import route'}
              </button>
              {coordinates.length >= 2 ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
                  <Check size={14} />
                  Route imported · {coordinates.length} points ·{' '}
                  {distanceKm(coordinates).toFixed(2)} km
                </span>
              ) : null}
            </div>
            {coordinates.length >= 2 ? (
              <div className="mt-4">
                <RunRouteMap
                  coordinates={coordinates}
                  onChange={setCoordinates}
                  center={mapCenter}
                  readOnly
                />
                <button
                  type="button"
                  onClick={() => {
                    setCoordinates([]);
                    setGoogleMapsUrl('');
                  }}
                  className="mt-2 rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy/70"
                >
                  Remove imported route
                </button>
              </div>
            ) : null}
          </div>
        )}
      </fieldset>
      <PrimaryButton
        type="submit"
        disabled={
          saving ||
          uploading ||
          importingRoute ||
          !selectedHubId ||
          missingHub ||
          !selectedSensors.length ||
          unavailableSelectedSensors.length > 0
        }
      >
        {saving ? 'Saving…' : uploading ? 'Uploading image…' : submitLabel}
      </PrimaryButton>
    </form>
  );
}

/** Modal shell for RunForm. The form is tall, so the panel scrolls itself
    instead of pushing the list it was opened from off-screen. */
function RunFormDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="run-form-title"
    >
      <Card className="max-h-[90vh] w-full max-w-3xl overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <h2 id="run-form-title" className="text-lg font-semibold text-navy">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy"
          >
            Close
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </Card>
    </div>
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
  // A run is past from 00:00 UTC on its own date, so today is inside the window.
  const to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const from = new Date(to);
  from.setUTCFullYear(from.getUTCFullYear() - years);
  from.setUTCDate(from.getUTCDate() + 1);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function PullDataDialog({run, onClose}: {run: RunOut; onClose: () => void}) {
  const [sensors, setSensors] = useState<AssignableSensorOut[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(run.sensor_package_names));
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    void apiFetch<AssignableSensorOut[]>(RUNS.sensors, {signal: abort.signal})
      .then((rows) => setSensors(rows))
      .catch((loadError) => {
        if (!abort.signal.aborted) setError(messageFrom(loadError));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, []);

  function toggle(name: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const result = await apiFetch<{devices: number}>(RUNS.aircastSync(run.id), {
        body: {sensor_package_names: [...selected]},
      });
      setDone(
        `Pull started for ${result.devices} sensor${result.devices === 1 ? '' : 's'} on ${run.date}. It will finish in the background.`,
      );
    } catch (submitError) {
      setError(messageFrom(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" role="dialog" aria-modal="true" aria-labelledby="pull-data-title">
      <Card className="max-h-[85vh] w-full max-w-lg overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pull-data-title" className="text-lg font-semibold text-navy">
              Pull data · {run.run_name || 'Untitled run'}
            </h2>
            <p className="mt-1 text-xs text-navy/50">
              Starts a background sync of the selected AirBeams for {run.date || 'this run'} under run {run.id}.
            </p>
          </div>
          <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy" onClick={onClose}>
            Close
          </button>
        </div>
        {loading ? <p role="status" className="mt-5 text-sm text-navy/50">Loading sensors…</p> : null}
        {error ? <p role="alert" className="mt-5 text-sm text-red-700">{error}</p> : null}
        {done ? <p role="status" className="mt-5 text-sm text-green-700">{done}</p> : null}
        {!loading && !sensors.length && !error ? (
          <p className="mt-5 text-sm text-navy/55">No working AirBeam sensors are available.</p>
        ) : null}
        {!loading && sensors.length ? (
          <ul className="mt-5 space-y-2">
            {sensors.map((sensor) => {
              const label = [sensor.hub_name, sensor.city].filter(Boolean).join(' · ');
              return (
                <li key={sensor.sensor_package_name}>
                  <label className="flex items-start gap-3 rounded-xl border border-navy/10 px-3 py-2 text-sm text-navy">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selected.has(sensor.sensor_package_name)}
                      onChange={() => toggle(sensor.sensor_package_name)}
                      disabled={submitting || Boolean(done)}
                    />
                    <span>
                      <span className="font-medium">{sensor.sensor_package_name}</span>
                      {label ? <span className="mt-0.5 block text-xs text-navy/50">{label}</span> : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            disabled={submitting || loading || Boolean(done) || selected.size === 0 || !run.date}
            onClick={() => void submit()}
            className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {submitting ? 'Starting…' : `Pull data (${selected.size})`}
          </button>
        </div>
      </Card>
    </div>
  );
}

function PastRunsView({user}: {user: SessionUser}) {
  const [runs, setRuns] = useState<RunOut[]>([]);
  const [years, setYears] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<RunOut | null>(null);
  const [pulling, setPulling] = useState<RunOut | null>(null);
  const [heatRun, setHeatRun] = useState<RunOut | null>(null);
  const [storyRun, setStoryRun] = useState<RunOut | null>(null);
  const canDelete = can(user, 'delete-run');
  const canPullData = user.staffRoles.includes('admin');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const dates = archiveDates(years);
      const params = new URLSearchParams({
        upcoming: 'false',
        from_date: dates.from,
        to_date: dates.to,
      });
      if (!canDelete) params.set('personal', 'true');
      setRuns(await apiFetch<RunOut[]>(`${RUNS.list}?${params.toString()}`));
    } catch (loadError) {
      setError(messageFrom(loadError));
    } finally {
      setLoading(false);
    }
  }, [years, canDelete]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-7">
      <PageHeader
        title="Past runs"
        body={
          canDelete
            ? 'Published runs from the selected period. Admins and hub supervisors can delete a run from here.'
            : 'Runs you attended, plus runs from your hub if you manage one.'
        }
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
            <div className="mt-5 flex flex-wrap gap-2">
              {canViewRunParticipants(user, run) ? (
                <button
                  type="button"
                  onClick={() => setViewing(run)}
                  className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
                >
                  View participants
                </button>
              ) : null}
              {canPullData ? (
                <button
                  type="button"
                  onClick={() => setPulling(run)}
                  className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
                >
                  Pull data
                </button>
              ) : null}
              {canPullData ? (
                <button
                  type="button"
                  onClick={() => setHeatRun(run)}
                  className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
                >
                  Heat data
                </button>
              ) : null}
              {canManageStoryPhotos(user, run) ? (
                <button
                  type="button"
                  onClick={() => setStoryRun(run)}
                  className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
                >
                  Story photos
                </button>
              ) : null}
              {canDelete ? (
                <DeleteRunButton
                  run={run}
                  onDeleted={() => {
                    setError('');
                    if (viewing?.id === run.id) setViewing(null);
                    if (pulling?.id === run.id) setPulling(null);
                    if (heatRun?.id === run.id) setHeatRun(null);
                    if (storyRun?.id === run.id) setStoryRun(null);
                    void load();
                  }}
                  onError={setError}
                />
              ) : null}
            </div>
          </Card>
        ))}
      </div>
      {viewing ? <ParticipantList run={viewing} onClose={() => setViewing(null)} /> : null}
      {pulling ? <PullDataDialog run={pulling} onClose={() => setPulling(null)} /> : null}
      {heatRun ? <HeatDataUpload run={heatRun} onClose={() => setHeatRun(null)} /> : null}
      {storyRun ? <StoryPhotosDialog run={storyRun} onClose={() => setStoryRun(null)} /> : null}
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
  const [viewing, setViewing] = useState<RunOut | null>(null);
  const [editing, setEditing] = useState<RunOut | null>(null);
  const {toast, notify, dismiss} = useToast();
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
      <Toast toast={toast} onDismiss={dismiss} />
      <PageHeader title="Create a run" body="Plan a route and publish or submit it according to your role." />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_.75fr]">
        <Card>
          <RunForm
            user={user}
            submitLabel={autoPublishes ? 'Create and publish run' : 'Submit run'}
            onNotify={notify}
            onSaved={() => {
              notify(
                autoPublishes
                  ? 'Run published. The share link is at the top of the form.'
                  : 'Run submitted for approval.',
              );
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
                {isPublicRun(run) ? <RunShareLink slug={run.public_slug} /> : null}
                {canViewRunParticipants(user, run) ? (
                  <button
                    type="button"
                    onClick={() => setViewing(run)}
                    className="mt-3 rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy"
                  >
                    View participants
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setEditing(run)}
                  className="ml-2 mt-3 rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy"
                >
                  Edit run
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>
      {editing ? (
        <RunFormDialog
          title={`Edit ${editing.run_name || 'run'}`}
          onClose={() => setEditing(null)}
        >
          <RunForm
            user={user}
            initial={editing}
            submitLabel="Save run"
            onNotify={notify}
            onSaved={() => {
              setEditing(null);
              notify('Run updated.');
              void load();
            }}
          />
        </RunFormDialog>
      ) : null}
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
                  <th className="pb-3 pr-3 font-semibold">WhatsApp</th>
                  <th className="pb-3 font-semibold">Consent</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((person) => (
                  <tr key={person.id} className="border-b border-navy/10 last:border-0">
                    <td className="py-3 pr-3 font-semibold text-navy">{participantName(person)}</td>
                    <td className="py-3 pr-3 break-all text-navy/70">{person.email_address || '—'}</td>
                    <td className="py-3 pr-3 text-navy/70">{person.runner_shirt_size || '—'}</td>
                    <td className="py-3 pr-3 text-navy/70">{person.whatsapp_number || '—'}</td>
                    <td className="py-3 text-navy/70" title={person.consent_version ? `Terms version ${person.consent_version}` : undefined}>
                      {person.consent_given_at ? `Agreed ${person.consent_given_at.slice(0, 10)}` : 'Not recorded'}
                    </td>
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
  const [consented, setConsented] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [groupLink, setGroupLink] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!consented) return;
    setSaving(true);
    setError('');
    try {
      const result = await apiFetch<JoinRunOut>(RUNS.join(run.id), {
        method: 'POST',
        body: {
          shirt_size: isBangkokRun(run) ? null : shirtSize,
          whatsapp_number: whatsapp,
          ...runConsentBody(),
        },
      });
      setGroupLink(result.whatsapp_group_chat_link);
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
        {groupLink ? (
          <div className="mt-5">
            <p className="text-sm text-navy/65">
              You’re registered. We also emailed you the WhatsApp group link.
            </p>
            <a
              href={groupLink}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Join WhatsApp group
            </a>
            <button
              type="button"
              className="ml-2 rounded-full border border-navy/15 px-4 py-2.5 text-sm font-semibold"
              onClick={onDone}
            >
              Done
            </button>
          </div>
        ) : (
        <form className="mt-5 space-y-4" onSubmit={submit}>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
          {!isBangkokRun(run) ? (
            <Field label="Shirt size">
              <select className="input" required value={shirtSize} onChange={(event) => setShirtSize(event.target.value)}>
                <option value="">Select size</option>
                {SHIRT_SIZES.map((size) => <option key={size}>{size}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="WhatsApp number">
            <input className="input" type="tel" required value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="+234…" />
          </Field>
          <RunConsent checked={consented} onChange={setConsented} />
          <div className="flex gap-2">
            <PrimaryButton type="submit" disabled={saving || !consented}>{saving ? 'Joining…' : 'Confirm join'}</PrimaryButton>
            <button type="button" className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold" onClick={onCancel}>Cancel</button>
          </div>
        </form>
        )}
      </Card>
    </div>
  );
}

export function SharedRunJoin({slug}: {slug: string}) {
  const tg = useTranslations('Guides');
  const [run, setRun] = useState<RunOut | null>(null);
  const [joining, setJoining] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRun(await apiFetch<RunOut>(RUNS.bySlug(slug)));
    } catch (loadError) {
      setError(messageFrom(loadError));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <p className="text-sm text-navy/55">Loading run…</p>;
  if (error || !run) {
    return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error || 'Run not found.'}</p>;
  }

  const route = routeCoordinates(run.route);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <StatusBadge status={runStatus(run)} />
            <h1 className="mt-3 text-2xl font-semibold text-navy">{run.run_name}</h1>
            <p className="mt-1 text-sm text-navy/55">
              {run.date} at {run.starting_time?.slice(0, 5)}
            </p>
          </div>
          {/* Kept beside the title so nobody has to scroll past the route to join. */}
          {run.is_joined && run.whatsapp_group_chat_link ? (
            <a
              href={run.whatsapp_group_chat_link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 rounded-full bg-[#25D366] px-5 py-3 text-sm font-semibold text-white"
            >
              Join WhatsApp group
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setJoining(true)}
              className="shrink-0 rounded-full bg-orange px-5 py-3 text-sm font-semibold text-white"
            >
              Join this run
            </button>
          )}
        </div>
        <div className="mt-5 grid gap-2 text-sm text-navy/60 sm:grid-cols-2">
          <p className="flex items-center gap-2">
            <MapPin size={15} /> {run.starting_address || run.city || run.country}
          </p>
          <p className="flex items-center gap-2">
            <Users size={15} /> {run.participant_count ?? 0} participants
            {run.run_distance != null ? ` · ${Number(run.run_distance).toFixed(2)} km` : ''}
          </p>
        </div>
        {!run.is_joined ? (
          <p className="mt-4 text-xs">
            <Link href={guideHref('join-a-run')} className="font-semibold text-orange-800 hover:underline">
              {tg('links.runPage')} →
            </Link>
          </p>
        ) : null}
      </Card>

      <Card>
        {run.run_image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={run.run_image} alt="" className="mb-5 aspect-[16/8] w-full rounded-xl object-cover" />
        ) : null}
        <h2 className="font-semibold text-navy">About this run</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-navy/65">
          {run.run_description || 'The organiser has not added a description yet.'}
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold text-navy">Run route</h2>
        {route.length > 1 ? (
          <div className="mt-4">
            <RunRouteMap coordinates={route} onChange={() => {}} readOnly />
          </div>
        ) : (
          <p className="mt-2 text-sm text-navy/55">No route has been mapped for this run yet.</p>
        )}
      </Card>
      {joining ? (
        <JoinForm
          run={run}
          onCancel={() => setJoining(false)}
          onDone={() => {
            setJoining(false);
            void load();
          }}
        />
      ) : null}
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
                <div className={`mt-3 grid gap-2 ${!isBangkokRun(run) ? 'sm:grid-cols-2' : ''}`}>
                  {!isBangkokRun(run) ? (
                    <select
                      aria-label={`Shirt size override for ${person.first_name}`}
                      className="input"
                      value={entry.shirt_size ?? ''}
                      onChange={(event) => setSelected((current) => ({...current, [person.id]: {...entry, shirt_size: event.target.value || undefined}}))}
                    >
                      <option value="">Shirt size (use profile)</option>
                      {SHIRT_SIZES.map((size) => <option key={size}>{size}</option>)}
                    </select>
                  ) : null}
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
  const canDelete = can(user, 'delete-run');
  const [runs, setRuns] = useState<RunOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState<RunOut | null>(null);
  const [managing, setManaging] = useState<RunOut | null>(null);
  const [viewing, setViewing] = useState<RunOut | null>(null);
  const [editing, setEditing] = useState<RunOut | null>(null);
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

  function canEditRun(run: RunOut) {
    return Number(user.id) === run.organiser_id || canManage;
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
            <h2 className="mt-4 text-lg font-semibold text-navy">
              <Link href={`/run/${run.public_slug}`} className="hover:text-orange hover:underline">
                {run.run_name || 'Untitled run'}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-navy/60">{run.run_description}</p>
            <p className="mt-3 flex items-center gap-2 text-sm text-navy/55"><MapPin size={14} /> {run.starting_address || run.city || run.country}</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-navy/55"><Users size={14} /> {run.participant_count ?? 0} participants {run.run_distance != null ? `· ${Number(run.run_distance).toFixed(2)} km` : ''}</p>
            <RunShareLink slug={run.public_slug} />
            <div className="mt-5 flex flex-wrap gap-2">
              {run.is_joined ? (
                <>
                  {run.whatsapp_group_chat_link ? (
                    <a
                      href={run.whatsapp_group_chat_link}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white"
                    >
                      WhatsApp group
                    </a>
                  ) : null}
                  <button type="button" disabled={busyId === run.id} onClick={() => void leave(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy disabled:opacity-40">{busyId === run.id ? 'Leaving…' : 'Leave run'}</button>
                </>
              ) : (
                <button type="button" onClick={() => setJoining(run)} className="rounded-full bg-orange px-4 py-2 text-sm font-semibold text-white">Join run</button>
              )}
              {canViewRunParticipants(user, run) ? (
                <button type="button" onClick={() => setViewing(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy">View participants</button>
              ) : null}
              {canManage ? <button type="button" onClick={() => setManaging(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy">Manage participants</button> : null}
              {canEditRun(run) ? (
                <button type="button" onClick={() => setEditing(run)} className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy">Edit run</button>
              ) : null}
              {canDelete ? (
                <DeleteRunButton
                  run={run}
                  disabled={busyId === run.id}
                  onDeleted={() => {
                    setError('');
                    if (joining?.id === run.id) setJoining(null);
                    if (viewing?.id === run.id) setViewing(null);
                    if (managing?.id === run.id) setManaging(null);
                    void load();
                  }}
                  onError={setError}
                />
              ) : null}
            </div>
          </Card>
        ))}
      </div>
      {editing ? (
        <RunFormDialog
          title={`Edit ${editing.run_name || 'run'}`}
          onClose={() => setEditing(null)}
        >
          <RunForm
            user={user}
            initial={editing}
            submitLabel="Save run"
            onSaved={(saved) => {
              setEditing(null);
              setRuns((current) => current.map((run) => run.id === saved.id ? saved : run));
              void load();
            }}
          />
        </RunFormDialog>
      ) : null}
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
  const {toast, notify, dismiss} = useToast();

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
      notify(kind === 'approve' ? 'Run approved and published.' : 'Run rejected.');
      await load();
    } catch (actionError) {
      setError(messageFrom(actionError));
      notify(messageFrom(actionError), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <Toast toast={toast} onDismiss={dismiss} />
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
                  onClick={() => setEditingId(run.id)}
                  className="rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy"
                >
                  Edit run
                </button>
                {editingId === run.id ? (
                  <RunFormDialog
                    title={`Edit ${run.run_name || 'pending run'}`}
                    onClose={() => setEditingId(null)}
                  >
                    <RunForm
                      user={user}
                      initial={run}
                      submitLabel="Save pending run"
                      onNotify={notify}
                      onSaved={() => {
                        setEditingId(null);
                        window.dispatchEvent(new Event('cityzens:approvals-changed'));
                        notify('Run updated.');
                        void load();
                      }}
                    />
                  </RunFormDialog>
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
