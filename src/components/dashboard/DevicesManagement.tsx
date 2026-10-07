'use client';

import {FormEvent, useCallback, useEffect, useMemo, useState} from 'react';
import {Camera, Check, Plus, Radio, Wrench, X} from 'lucide-react';

import type {SessionUser} from '@/data/types';
import {
  apiFetch,
  DEVICES,
  HUBS,
  MEDIA,
  type DeviceCondition,
  type DeviceReportOut,
  type DeviceReportStatus,
  type HubOut,
  type ManagedDeviceOut,
} from '@/lib/api';
import {isApiError} from '@/lib/api/errors';
import {Card, PageHeader, StatusBadge} from './DashboardUI';

const CONDITIONS: DeviceCondition[] = ['working', 'faulty', 'retired'];
const REPORT_STATUSES: DeviceReportStatus[] = ['open', 'in_progress', 'resolved'];

function errorMessage(error: unknown): string {
  return isApiError(error) ? error.message : 'Something went wrong. Please try again.';
}

const SENSOR_ID_PATTERN = /^Airbeam[^:]+:[A-Za-z0-9]{10,12}$/i;
const SENSOR_ID_EXAMPLE = 'AirbeamMini:XXXXXXXXXX';
const SENSOR_ID_HINT = 'Airbeam3:XXXXXXXXXX or AirbeamMini:XXXXXXXXXXXX. No spaces.';

/** Devices with no hub are filterable too, so they need a key of their own. */
const UNASSIGNED_HUB = 'unassigned';

function hubId(hub: HubOut): number | null {
  return hub.id ?? hub._id ?? null;
}

function hubName(hub: HubOut): string {
  return hub.hub_name ?? hub.name ?? hub.hub_city ?? hub.city ?? `Hub ${hubId(hub)}`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(value));
}

export function DevicesManagement({user}: {user: SessionUser}) {
  const isNetworkManager = user.staffRoles.some((role) => role === 'supervisor' || role === 'admin');
  const [tab, setTab] = useState<'devices' | 'reports'>('devices');
  const [devices, setDevices] = useState<ManagedDeviceOut[]>([]);
  const [reports, setReports] = useState<DeviceReportOut[]>([]);
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [reporting, setReporting] = useState<ManagedDeviceOut | null>(null);
  const [search, setSearch] = useState('');
  const [condition, setCondition] = useState('');
  const [hubFilter, setHubFilter] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [sortBy, setSortBy] = useState('reported_at');
  const [descending, setDescending] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, {hub_id: number | null; device_condition: DeviceCondition}>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = useCallback(async (options?: {quiet?: boolean}) => {
    if (!options?.quiet) setLoading(true);
    setError('');
    try {
      const deviceParams = new URLSearchParams();
      if (search.trim()) deviceParams.set('search', search.trim());
      if (condition) deviceParams.set('condition', condition);
      const reportParams = new URLSearchParams({
        sort_by: sortBy,
        descending: String(descending),
      });
      if (reportStatus) reportParams.set('status', reportStatus);
      const [nextDevices, nextReports, nextHubs] = await Promise.all([
        apiFetch<ManagedDeviceOut[]>(`${DEVICES.list}${deviceParams.size ? `?${deviceParams}` : ''}`),
        apiFetch<DeviceReportOut[]>(`${DEVICES.reports}?${reportParams}`),
        apiFetch<HubOut[]>(HUBS.list),
      ]);
      setDevices(nextDevices);
      setReports(nextReports);
      setHubs(nextHubs);
      setDrafts({});
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [condition, descending, reportStatus, search, sortBy]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const usableHubs = useMemo(
    () => hubs.filter((hub) => hubId(hub) !== null),
    [hubs],
  );

  const hubNamesById = useMemo(
    () => new Map(usableHubs.map((hub) => [hubId(hub) as number, hubName(hub)])),
    [usableHubs],
  );

  /**
   * Built from the devices on hand rather than the full hub list, so every
   * option has something behind it — picking one can never empty the table.
   */
  const hubOptions = useMemo(() => {
    const labels = new Map<string, string>();
    for (const device of devices) {
      if (device.hub_id == null) {
        labels.set(UNASSIGNED_HUB, 'Unassigned');
        continue;
      }
      const key = String(device.hub_id);
      if (labels.has(key)) continue;
      labels.set(
        key,
        device.hub_name?.trim() || hubNamesById.get(device.hub_id) || `Hub ${device.hub_id}`,
      );
    }
    return [...labels.entries()]
      .map(([id, label]) => ({id, label}))
      .sort((a, b) => {
        if (a.id === UNASSIGNED_HUB) return 1;
        if (b.id === UNASSIGNED_HUB) return -1;
        return a.label.localeCompare(b.label);
      });
  }, [devices, hubNamesById]);

  // Reassigning a device's hub refetches the list, which can retire the hub
  // being filtered on. Falling back to every device beats showing none.
  const hubFilterApplies = Boolean(hubFilter) && hubOptions.some((option) => option.id === hubFilter);

  const visibleDevices = useMemo(() => {
    if (!hubFilterApplies) return devices;
    return devices.filter((device) =>
      hubFilter === UNASSIGNED_HUB
        ? device.hub_id == null
        : String(device.hub_id) === hubFilter,
    );
  }, [devices, hubFilter, hubFilterApplies]);

  function deviceDraft(device: ManagedDeviceOut) {
    return drafts[device.sensor_package_name] ?? {
      hub_id: device.hub_id,
      device_condition: device.device_condition,
    };
  }

  function setDeviceDraft(
    device: ManagedDeviceOut,
    patch: Partial<{hub_id: number | null; device_condition: DeviceCondition}>,
  ) {
    setDrafts((current) => ({
      ...current,
      [device.sensor_package_name]: {
        ...deviceDraft(device),
        ...patch,
      },
    }));
  }

  function isDeviceDirty(device: ManagedDeviceOut) {
    const draft = deviceDraft(device);
    return draft.hub_id !== device.hub_id || draft.device_condition !== device.device_condition;
  }

  function cancelDeviceDraft(device: ManagedDeviceOut) {
    setDrafts((current) => {
      const next = {...current};
      delete next[device.sensor_package_name];
      return next;
    });
  }

  async function saveDevice(device: ManagedDeviceOut) {
    const draft = deviceDraft(device);
    if (!isDeviceDirty(device)) return;
    setSavingKey(device.sensor_package_name);
    setError('');
    try {
      await apiFetch(DEVICES.bySensorPackage(device.sensor_package_name), {
        method: 'PATCH',
        body: {
          hub_id: draft.hub_id,
          device_condition: draft.device_condition,
        },
      });
      await load({quiet: true});
    } catch (updateError) {
      setError(errorMessage(updateError));
    } finally {
      setSavingKey(null);
    }
  }

  async function updateReportStatus(report: DeviceReportOut, status: DeviceReportStatus) {
    const resolutionNotes = status === 'resolved'
      ? window.prompt('Add resolution notes (optional):', report.resolution_notes ?? '')
      : report.resolution_notes;
    if (resolutionNotes === null) return;
    setError('');
    try {
      await apiFetch(DEVICES.report(report.id), {
        method: 'PATCH',
        body: {status, resolution_notes: resolutionNotes || null},
      });
      await load();
    } catch (updateError) {
      setError(errorMessage(updateError));
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        eyebrow="Equipment"
        title="Airbeam devices"
        body={isNetworkManager
          ? 'Manage Airbeam inventory across every hub and resolve reported faults.'
          : 'Manage the Airbeam devices assigned to your hub and track faults you have reported.'}
        action={
          <button type="button" onClick={() => setShowAdd(true)} className="inline-flex items-center gap-2 rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white">
            <Plus size={16} /> Add device
          </button>
        }
      />

      <div className="flex gap-2 border-b border-navy/10">
        {(['devices', 'reports'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-3 text-sm font-semibold capitalize ${tab === key ? 'border-orange text-orange' : 'border-transparent text-navy/50'}`}
          >
            {key} {key === 'devices' ? `(${visibleDevices.length})` : `(${reports.length})`}
          </button>
        ))}
      </div>

      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <p role="status" className="text-sm text-navy/50">Loading Airbeam inventory…</p> : null}

      {tab === 'devices' ? (
        <>
          <Card className="flex flex-col gap-3 sm:flex-row">
            <input className="input flex-1" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sensor package or city" />
            <select className="input sm:w-48" value={condition} onChange={(event) => setCondition(event.target.value)}>
              <option value="">All conditions</option>
              {CONDITIONS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {hubOptions.length > 1 ? (
              <select
                aria-label="Filter devices by hub"
                className="input sm:w-52"
                value={hubFilterApplies ? hubFilter : ''}
                onChange={(event) => setHubFilter(event.target.value)}
              >
                <option value="">All hubs</option>
                {hubOptions.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            ) : null}
          </Card>
          {!loading && !visibleDevices.length ? <Card><p className="text-sm text-navy/55">No Airbeam devices found.</p></Card> : null}
          {visibleDevices.length ? (
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.08em] text-navy/45">
                    <th scope="col" className="px-5 py-3 font-semibold">Device</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Hub</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Condition</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Report</th>
                    {isNetworkManager ? <th scope="col" className="px-5 py-3"><span className="sr-only">Confirm changes</span></th> : null}
                  </tr>
                </thead>
                <tbody>
                  {visibleDevices.map((device) => {
                    const draft = deviceDraft(device);
                    const dirty = isDeviceDirty(device);
                    const saving = savingKey === device.sensor_package_name;
                    return (
                    <tr key={device.sensor_package_name} className="border-b border-navy/5 last:border-0 hover:bg-orange-50/40">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700"><Radio size={16} aria-hidden /></span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-navy">{device.sensor_package_name}</p>
                            <p className="text-xs text-navy/45">Aircast ID {device.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        {isNetworkManager ? (
                          <select
                            aria-label={`Assigned hub for ${device.sensor_package_name}`}
                            className="input w-44"
                            value={draft.hub_id ?? ''}
                            onChange={(event) => setDeviceDraft(device, {hub_id: event.target.value ? Number(event.target.value) : null})}
                          >
                            <option value="">Unassigned</option>
                            {usableHubs.map((hub) => <option key={hubId(hub)} value={hubId(hub) ?? ''}>{hubName(hub)}</option>)}
                          </select>
                        ) : (
                          <span className="text-navy/60">{device.hub_name || 'Unassigned'}</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {isNetworkManager ? (
                          <select
                            aria-label={`Condition for ${device.sensor_package_name}`}
                            className="input w-36"
                            value={draft.device_condition}
                            onChange={(event) => setDeviceDraft(device, {device_condition: event.target.value as DeviceCondition})}
                          >
                            {CONDITIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                          </select>
                        ) : (
                          <StatusBadge status={device.device_condition} />
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setReporting(device)}
                          className="inline-flex items-center gap-2 rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Wrench size={14} aria-hidden /> Report fault
                        </button>
                      </td>
                      {isNetworkManager ? (
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!dirty || saving}
                              onClick={() => void saveDevice(device)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-green-700 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-30"
                              aria-label={`Save changes for ${device.sensor_package_name}`}
                              title="Save changes"
                            >
                              <Check size={18} strokeWidth={2.5} aria-hidden />
                            </button>
                            <button
                              type="button"
                              disabled={!dirty || saving}
                              onClick={() => cancelDeviceDraft(device)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                              aria-label={`Cancel changes for ${device.sensor_package_name}`}
                              title="Cancel changes"
                            >
                              <X size={18} strokeWidth={2.5} aria-hidden />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          ) : null}
        </>
      ) : (
        <>
          <Card className="flex flex-col gap-3 sm:flex-row">
            <select className="input sm:w-52" value={reportStatus} onChange={(event) => setReportStatus(event.target.value)}>
              <option value="">All report statuses</option>
              {REPORT_STATUSES.map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
            </select>
            <select className="input sm:w-52" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="reported_at">Report date</option>
              <option value="updated_at">Last updated</option>
              <option value="status">Status</option>
              <option value="device">Device</option>
            </select>
            <button type="button" className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy" onClick={() => setDescending((value) => !value)}>
              {descending ? 'Newest / descending' : 'Oldest / ascending'}
            </button>
          </Card>
          {!loading && !reports.length ? <Card><p className="text-sm text-navy/55">No device reports found.</p></Card> : null}
          <div className="space-y-4">
            {reports.map((report) => (
              <Card key={report.id}>
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-navy">{report.device_sensor_package_name}</h2>
                      <StatusBadge status={report.status} />
                    </div>
                    <p className="mt-1 text-xs text-navy/45">{report.hub_name || 'Unassigned'} · Reported by {report.reporter_name || `user ${report.reporter_id}`} · {formatDate(report.reported_at)}</p>
                  </div>
                  {isNetworkManager ? (
                    <select className="input sm:w-44" value={report.status} onChange={(event) => void updateReportStatus(report, event.target.value as DeviceReportStatus)}>
                      {REPORT_STATUSES.map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
                    </select>
                  ) : null}
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-navy/70">{report.issue_details}</p>
                {report.picture_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={report.picture_url} target="_blank" rel="noreferrer"><img src={report.picture_url} alt="Reported device fault" className="mt-4 max-h-72 rounded-xl object-cover" /></a>
                ) : null}
                {report.resolution_notes ? <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-green-800">{report.resolution_notes}</p> : null}
              </Card>
            ))}
          </div>
        </>
      )}

      {showAdd ? <AddDeviceForm hubs={usableHubs} isNetworkManager={isNetworkManager} onClose={() => setShowAdd(false)} onCreated={load} /> : null}
      {reporting ? <ReportFaultForm device={reporting} onClose={() => setReporting(null)} onCreated={load} /> : null}
    </div>
  );
}

function AddDeviceForm({hubs, isNetworkManager, onClose, onCreated}: {
  hubs: HubOut[];
  isNetworkManager: boolean;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const sensorId = String(form.get('sensor_package_name') ?? '').trim();
    if (!SENSOR_ID_PATTERN.test(sensorId)) {
      setError(`Sensor ID must match ${SENSOR_ID_HINT}`);
      setBusy(false);
      return;
    }
    try {
      await apiFetch(DEVICES.list, {
        method: 'POST',
        body: {
          sensor_package_name: sensorId,
          hub_id: isNetworkManager ? Number(form.get('hub_id')) : null,
          device_condition: String(form.get('device_condition')),
        },
      });
      await onCreated();
      onClose();
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-navy/45 p-4" onMouseDown={onClose}>
      <Card className="w-full max-w-lg" >
        <form onSubmit={submit} onMouseDown={(event) => event.stopPropagation()}>
          <h2 className="text-xl font-semibold text-navy">Add Airbeam device</h2>
          <p className="mt-1 text-sm text-navy/50">{isNetworkManager ? 'Add the device to any hub.' : 'The device will be assigned to your hub.'}</p>
          {error ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          <div className="mt-5 grid gap-4">
            <label className="text-sm font-medium text-navy">
              Sensor ID
              <input
                name="sensor_package_name"
                required
                maxLength={255}
                pattern="[Aa]ir[Bb]eam[^:]+:[A-Za-z0-9]{10,12}"
                title={`Use the format ${SENSOR_ID_HINT}`}
                placeholder={SENSOR_ID_EXAMPLE}
                className="input mt-1 w-full"
              />
              <span className="mt-1 block text-xs font-normal text-navy/45">Format: {SENSOR_ID_HINT}</span>
            </label>
            <label className="text-sm font-medium text-navy">Condition<select name="device_condition" defaultValue="working" className="input mt-1 w-full">{CONDITIONS.map((value) => <option key={value}>{value}</option>)}</select></label>
            {isNetworkManager ? <label className="text-sm font-medium text-navy">Hub<select name="hub_id" required className="input mt-1 w-full"><option value="">Choose a hub</option>{hubs.map((hub) => <option key={hubId(hub)} value={hubId(hub) ?? ''}>{hubName(hub)}</option>)}</select></label> : null}
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-full border border-navy/15 px-5 py-2.5 text-sm font-semibold text-navy">Cancel</button>
            <button disabled={busy} className="rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{busy ? 'Adding…' : 'Add device'}</button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function ReportFaultForm({device, onClose, onCreated}: {
  device: ManagedDeviceOut;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const file = form.get('picture');
    try {
      let pictureUrl: string | null = null;
      if (file instanceof File && file.size > 0) {
        const upload = new FormData();
        upload.set('file', file);
        upload.set('sensor_package_name', device.sensor_package_name);
        const stored = await apiFetch<{file_url: string}>(MEDIA.deviceReportImages, {
          method: 'POST',
          body: upload,
        });
        pictureUrl = stored.file_url;
      }
      await apiFetch(DEVICES.createReport(device.sensor_package_name), {
        method: 'POST',
        body: {
          issue_details: String(form.get('issue_details')),
          picture_url: pictureUrl,
        },
      });
      await onCreated();
      onClose();
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-navy/45 p-4" onMouseDown={onClose}>
      <Card className="w-full max-w-lg">
        <form onSubmit={submit} onMouseDown={(event) => event.stopPropagation()}>
          <h2 className="text-xl font-semibold text-navy">Report a faulty device</h2>
          <p className="mt-1 text-sm text-navy/50">{device.sensor_package_name} will be marked as faulty.</p>
          {error ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          <label className="mt-5 block text-sm font-medium text-navy">Issue details<textarea name="issue_details" required minLength={3} maxLength={10000} rows={6} className="input mt-1 w-full resize-y" placeholder="Describe the fault, when it started, and any troubleshooting already attempted." /></label>
          <label className="mt-4 block text-sm font-medium text-navy">
            <span className="flex items-center gap-2"><Camera size={16} /> Picture (optional)</span>
            <input name="picture" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="mt-2 block w-full text-sm text-navy/60" />
          </label>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-full border border-navy/15 px-5 py-2.5 text-sm font-semibold text-navy">Cancel</button>
            <button disabled={busy} className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{busy ? 'Submitting…' : 'Submit report'}</button>
          </div>
        </form>
      </Card>
    </div>
  );
}
