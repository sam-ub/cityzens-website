'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  FolderKanban,
  ImagePlus,
  Layers3,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {
  apiFetch,
  isApiError,
  MEDIA,
  PROJECTS,
  type CreateProjectRequest,
  type Project,
  type ProjectActivationStatus,
  type ProjectHubReference,
  type ProjectImageUploadResponse,
  type ProjectStageStatus,
  type ProjectStatus,
} from '@/lib/api';
import {cn} from '@/lib/utils';
import {
  Card,
  PageHeader,
  SectionHeading,
  StatCard,
} from '@/components/dashboard/DashboardUI';

type DraftPicture = {
  key: number;
  file: File | null;
  uploadedUrl: string | null;
  altText: string;
  caption: string;
};

type DraftStage = {
  key: number;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  pictures: DraftPicture[];
};

type DraftActivation = {
  key: number;
  name: string;
  hubId: string;
  description: string;
  date: string;
  location: string;
};

type DraftPartner = {
  key: number;
  name: string;
  role: string;
  websiteUrl: string;
  logoUrl: string;
};

type ProjectDraft = {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  hubs: Array<{key: number; value: string}>;
  stages: DraftStage[];
  activations: DraftActivation[];
  partners: DraftPartner[];
};

class ProjectImageUploadError extends Error {
  constructor(options?: ErrorOptions) {
    super('Project image upload failed', options);
    this.name = 'ProjectImageUploadError';
  }
}

const PROJECT_STATUSES: ProjectStatus[] = [
  'upcoming',
  'live',
  'completed',
];

function initialDraft(): ProjectDraft {
  return {
    name: '',
    description: '',
    startDate: '',
    endDate: '',
    hubs: [{key: 1, value: ''}],
    stages: [
      {
        key: 2,
        name: '',
        description: '',
        startDate: '',
        endDate: '',
        pictures: [],
      },
    ],
    activations: [
      {
        key: 3,
        name: '',
        hubId: '',
        description: '',
        date: '',
        location: '',
      },
    ],
    partners: [],
  };
}

function nextKey() {
  return Date.now() + Math.floor(Math.random() * 100_000);
}

function optional(value: string) {
  const trimmed = value.trim();
  return trimmed || undefined;
}

function localIsoDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function statusFromPeriod(startDate: string, endDate: string): ProjectStageStatus {
  const today = localIsoDate();
  if (!startDate || today < startDate) return 'upcoming';
  if (endDate && today > endDate) return 'completed';
  return 'live';
}

function projectStatus(project: Project): ProjectStageStatus {
  return statusFromPeriod(project.start_date, project.end_date);
}

function stageStatus(stage: Project['stages'][number]): ProjectStageStatus {
  if (!stage.start_date || !stage.end_date) return stage.status;
  return statusFromPeriod(stage.start_date, stage.end_date);
}

function statusTone(status: ProjectStatus | ProjectStageStatus | ProjectActivationStatus) {
  if (status === 'live' || status === 'approved' || status === 'published' || status === 'publish') {
    return 'border-green-200 bg-green-50 text-green-700';
  }
  if (status === 'upcoming' || status === 'pending') {
    return 'border-cyan/20 bg-cyan-50 text-cyan-600';
  }
  if (status === 'completed') {
    return 'border-navy/15 bg-navy text-white';
  }
  if (status === 'cancelled' || status === 'changes') {
    return 'border-red-200 bg-red-50 text-red-700';
  }
  return 'border-amber-200 bg-amber-50 text-amber-700';
}

function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value + 'T12:00:00'));
}

function ProjectStatusBadge({
  status,
}: {
  status: ProjectStatus | ProjectStageStatus | ProjectActivationStatus;
}) {
  const t = useTranslations('Dashboard.projects');
  const Icon = status === 'live' || status === 'approved' || status === 'published' || status === 'publish'
    ? Activity
    : status === 'upcoming' || status === 'pending'
      ? CalendarDays
      : status === 'completed'
        ? CheckCircle2
        : status === 'draft'
          ? CircleDashed
          : AlertCircle;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold shadow-[0_1px_2px_rgba(1,19,67,0.05)]',
        statusTone(status),
      )}
    >
      <Icon size={13} strokeWidth={2.25} aria-hidden />
      {t('status.' + status)}
    </span>
  );
}

function PeriodStatusPanel({status}: {status: ProjectStageStatus}) {
  const t = useTranslations('Dashboard.projects');
  const presentation = {
    upcoming: {
      icon: CalendarDays,
      shell: 'border-cyan/20 bg-gradient-to-r from-cyan-50 to-white',
      iconClass: 'bg-cyan text-white',
      label: 'text-cyan-600',
    },
    live: {
      icon: Activity,
      shell: 'border-orange/25 bg-gradient-to-r from-orange-50 to-white',
      iconClass: 'bg-orange text-white',
      label: 'text-orange-600',
    },
    completed: {
      icon: CheckCircle2,
      shell: 'border-navy/15 bg-gradient-to-r from-navy/[0.07] to-white',
      iconClass: 'bg-navy text-white',
      label: 'text-navy/55',
    },
  }[status];
  const Icon = presentation.icon;

  return (
    <div className={cn('flex min-h-16 items-center gap-3 rounded-xl border p-3', presentation.shell)}>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm', presentation.iconClass)}>
        <Icon size={18} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className={cn('block text-[9px] font-bold uppercase tracking-eyebrow', presentation.label)}>
          {t('form.automaticStatus')}
        </span>
        <span className="mt-0.5 block text-base font-semibold text-navy">{t('status.' + status)}</span>
      </span>
    </div>
  );
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 flex items-center gap-1 text-xs font-semibold text-navy">
        {label}
        {required ? <span className="text-orange">*</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1.5 block text-[11px] leading-relaxed text-navy/45">{hint}</span> : null}
    </label>
  );
}

function FormSection({
  eyebrow,
  title,
  body,
  action,
  children,
}: {
  eyebrow: string;
  title: string;
  body: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgba(1,19,67,0.03)] md:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{eyebrow}</p>
          <h3 className="mt-1 text-lg font-semibold text-navy">{title}</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-navy/50">{body}</p>
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-navy/10 text-navy/45 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
      aria-label={label}
      title={label}
    >
      <Trash2 size={15} aria-hidden />
    </button>
  );
}

function AddButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-navy/15 px-4 py-2 text-xs font-semibold text-navy transition hover:border-orange hover:bg-orange-50 hover:text-orange"
    >
      <Plus size={14} aria-hidden />
      {children}
    </button>
  );
}

function PicturePicker({
  file,
  label,
  hint,
  onChange,
}: {
  file: File | null;
  label: string;
  hint: string;
  onChange: (file: File | null) => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <label className="group block cursor-pointer">
      <span className="mb-2 block text-xs font-semibold text-navy">
        {label} <span className="text-orange">*</span>
      </span>
      <span className="flex min-h-32 overflow-hidden rounded-xl border border-dashed border-navy/20 bg-navy/[0.02] transition group-hover:border-orange/50 group-hover:bg-orange-50/50">
        {previewUrl ? (
          <span
            className="w-32 shrink-0 bg-cover bg-center"
            style={{backgroundImage: 'url("' + previewUrl + '")'}}
            aria-hidden
          />
        ) : (
          <span className="flex w-24 shrink-0 items-center justify-center bg-navy/5 text-navy/25">
            <ImagePlus size={25} aria-hidden />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
          <span className="truncate text-xs font-semibold text-navy">
            {file ? file.name : label}
          </span>
          <span className="mt-1 text-[11px] leading-relaxed text-navy/45">{hint}</span>
          {file ? (
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-600">
              {(file.size / 1024 / 1024).toFixed(1)} MB
            </span>
          ) : null}
        </span>
      </span>
      <input
        required
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
    </label>
  );
}

function projectHubName(hubId: number | null, hubs: Map<number, ProjectHubReference>, fallback: string) {
  if (hubId === null) return fallback;
  const hub = hubs.get(hubId);
  return hub?.name || hub?.city || '#' + hubId;
}

function ProjectRecord({
  project,
  knownHubs,
}: {
  project: Project;
  knownHubs: Map<number, ProjectHubReference>;
}) {
  const t = useTranslations('Dashboard.projects');
  const locale = useLocale();
  const resolvedProjectStatus = projectStatus(project);
  const completedStages = project.stages.filter((stage) => stageStatus(stage) === 'completed').length;
  const progress = project.stages.length
    ? Math.round((completedStages / project.stages.length) * 100)
    : 0;

  return (
    <details className="group overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-[0_1px_2px_rgba(1,19,67,0.04)] open:shadow-[0_16px_40px_-26px_rgba(1,19,67,0.45)]">
      <summary className="cursor-pointer list-none p-5 transition hover:bg-navy/[0.015] [&::-webkit-details-marker]:hidden md:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <ProjectStatusBadge status={resolvedProjectStatus} />
              <span className="text-[10px] font-semibold uppercase tracking-wide text-navy/35">
                {t('projectNumber', {id: project.id})}
              </span>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-tight text-navy">{project.name}</h3>
            <p className="mt-2 line-clamp-2 max-w-3xl text-sm leading-relaxed text-navy/55">
              {project.description}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-navy/50">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} className="text-orange" aria-hidden />
                {formatDate(project.start_date, locale)} – {formatDate(project.end_date, locale)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Building2 size={14} className="text-cyan" aria-hidden />
                {project.hubs.map((hub) => hub.name || hub.city || '#' + hub.id).join(' · ')}
              </span>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2 sm:min-w-[330px]">
            <div className="rounded-xl bg-orange-50 px-3 py-3">
              <p className="text-lg font-semibold text-navy">{project.stages.length}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-navy/45">{t('stages')}</p>
            </div>
            <div className="rounded-xl bg-cyan-50 px-3 py-3">
              <p className="text-lg font-semibold text-navy">{project.activations.length}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-navy/45">{t('activations')}</p>
            </div>
            <div className="rounded-xl bg-navy/5 px-3 py-3">
              <p className="text-lg font-semibold text-navy">{project.partners.length}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-navy/45">{t('partners')}</p>
            </div>
          </div>

          <ChevronDown
            size={20}
            className="hidden shrink-0 text-navy/40 transition-transform group-open:rotate-180 xl:block"
            aria-hidden
          />
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-navy/40">
            <span>{t('stageProgress')}</span>
            <span>{completedStages}/{project.stages.length}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-navy/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange to-cyan transition-all"
              style={{width: progress + '%'}}
            />
          </div>
        </div>
      </summary>

      <div className="border-t border-navy/10 bg-[#fbfcfe] px-5 py-6 md:px-6">
        <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
          <section>
            <SectionHeading title={t('projectJourney')} />
            <div className="relative mt-5 space-y-3 before:absolute before:bottom-5 before:left-[17px] before:top-5 before:w-px before:bg-navy/10">
              {project.stages.map((stage, index) => (
                <article key={stage.id} className="relative flex gap-4">
                  <span
                    className={cn(
                      'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-4 border-[#fbfcfe] text-xs font-semibold',
                      stageStatus(stage) === 'completed'
                        ? 'bg-navy text-white'
                        : stageStatus(stage) === 'live'
                          ? 'bg-orange text-white'
                          : 'bg-white text-navy/45 ring-1 ring-navy/10',
                    )}
                  >
                    {stageStatus(stage) === 'completed' ? <CheckCircle2 size={15} aria-hidden /> : index + 1}
                  </span>
                  <div className="min-w-0 flex-1 rounded-xl border border-navy/10 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-semibold text-navy">{stage.name}</h4>
                      <ProjectStatusBadge status={stageStatus(stage)} />
                    </div>
                    {stage.description ? (
                      <p className="mt-2 text-xs leading-relaxed text-navy/55">{stage.description}</p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-navy/40">
                      {stage.start_date ? (
                        <span>{formatDate(stage.start_date, locale)}</span>
                      ) : null}
                      {stage.end_date ? (
                        <span>→ {formatDate(stage.end_date, locale)}</span>
                      ) : null}
                      {stage.pictures.length ? (
                        <span className="inline-flex items-center gap-1">
                          <ImagePlus size={12} aria-hidden />
                          {t('pictureCount', {count: stage.pictures.length})}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <div className="space-y-7">
            <section>
              <SectionHeading title={t('projectActivations')} />
              <div className="mt-4 space-y-3">
                {project.activations.map((activation) => (
                  <article key={activation.id} className="rounded-xl border border-navy/10 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-semibold text-navy">{activation.name}</h4>
                      <ProjectStatusBadge status={activation.status} />
                    </div>
                    {activation.description ? (
                      <p className="mt-2 text-xs leading-relaxed text-navy/50">{activation.description}</p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-navy/45">
                      <span className="inline-flex items-center gap-1">
                        <Building2 size={12} aria-hidden />
                        {projectHubName(activation.hub_id, knownHubs, t('hubUnassigned'))}
                      </span>
                      {activation.date ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={12} aria-hidden />
                          {formatDate(activation.date, locale)}
                        </span>
                      ) : null}
                      {activation.location ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} aria-hidden />
                          {activation.location}
                        </span>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {project.partners.length ? (
              <section>
                <SectionHeading title={t('projectPartners')} />
                <div className="mt-4 flex flex-wrap gap-2">
                  {project.partners.map((partner) => (
                    <span
                      key={partner.id}
                      className="rounded-full border border-navy/10 bg-white px-3 py-2 text-xs text-navy/65"
                    >
                      <strong className="font-semibold text-navy">{partner.name}</strong>
                      {partner.role ? ' · ' + partner.role : ''}
                    </span>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </details>
  );
}

function ProjectForm({
  knownHubs,
  onCancel,
  onCreated,
}: {
  knownHubs: Map<number, ProjectHubReference>;
  onCancel: () => void;
  onCreated: (project: Project) => void;
}) {
  const t = useTranslations('Dashboard.projects');
  const [draft, setDraft] = useState<ProjectDraft>(initialDraft);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{completed: number; total: number} | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedHubIds = draft.hubs
    .map((hub) => Number(hub.value))
    .filter((id) => Number.isInteger(id) && id > 0);
  const derivedProjectStatus = statusFromPeriod(draft.startDate, draft.endDate);

  function patchStage(key: number, patch: Partial<DraftStage>) {
    setDraft((current) => ({
      ...current,
      stages: current.stages.map((stage) => stage.key === key ? {...stage, ...patch} : stage),
    }));
  }

  function patchActivation(key: number, patch: Partial<DraftActivation>) {
    setDraft((current) => ({
      ...current,
      activations: current.activations.map((activation) =>
        activation.key === key ? {...activation, ...patch} : activation,
      ),
    }));
  }

  function patchPartner(key: number, patch: Partial<DraftPartner>) {
    setDraft((current) => ({
      ...current,
      partners: current.partners.map((partner) =>
        partner.key === key ? {...partner, ...patch} : partner,
      ),
    }));
  }

  function addPicture(stageKey: number) {
    const stage = draft.stages.find((item) => item.key === stageKey);
    if (!stage) return;
    patchStage(stageKey, {
      pictures: [
        ...stage.pictures,
        {key: nextKey(), file: null, uploadedUrl: null, altText: '', caption: ''},
      ],
    });
  }

  function patchPicture(stageKey: number, pictureKey: number, patch: Partial<DraftPicture>) {
    const stage = draft.stages.find((item) => item.key === stageKey);
    if (!stage) return;
    patchStage(stageKey, {
      pictures: stage.pictures.map((picture) =>
        picture.key === pictureKey ? {...picture, ...patch} : picture,
      ),
    });
  }

  function removePicture(stageKey: number, pictureKey: number) {
    const stage = draft.stages.find((item) => item.key === stageKey);
    if (!stage) return;
    patchStage(stageKey, {
      pictures: stage.pictures.filter((picture) => picture.key !== pictureKey),
    });
  }

  function selectPictureFile(stageKey: number, pictureKey: number, file: File | null) {
    if (file && !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      setFormError(t('errors.pictureType'));
      return;
    }
    if (file && file.size > 10 * 1024 * 1024) {
      setFormError(t('errors.pictureSize'));
      return;
    }
    setFormError(null);
    patchPicture(stageKey, pictureKey, {file, uploadedUrl: null});
  }

  function validate() {
    const hubIds = draft.hubs.map((hub) => Number(hub.value));
    if (hubIds.some((id) => !Number.isInteger(id) || id < 1)) return t('errors.hubRequired');
    if (new Set(hubIds).size !== hubIds.length) return t('errors.duplicateHub');
    if (draft.endDate < draft.startDate) return t('errors.projectPeriod');

    for (const stage of draft.stages) {
      if (!stage.startDate || !stage.endDate) return t('errors.stageDatesRequired');
      if (stage.startDate < draft.startDate) return t('errors.stageOutsideProject');
      if (stage.endDate > draft.endDate) return t('errors.stageOutsideProject');
      if (stage.endDate < stage.startDate) {
        return t('errors.stagePeriod');
      }
      if (stage.pictures.some((picture) => !picture.file)) return t('errors.pictureRequired');
    }

    const activationNames = draft.activations.map((item) => item.name.trim().toLocaleLowerCase());
    if (new Set(activationNames).size !== activationNames.length) return t('errors.duplicateActivation');

    for (const activation of draft.activations) {
      if (hubIds.length > 1 && !activation.hubId) return t('errors.activationHubRequired');
      if (activation.hubId && !hubIds.includes(Number(activation.hubId))) {
        return t('errors.activationHubInvalid');
      }
      if (activation.date && (activation.date < draft.startDate || activation.date > draft.endDate)) {
        return t('errors.activationOutsideProject');
      }
    }

    return null;
  }

  async function uploadPictures(): Promise<Map<number, string>> {
    const pictures = draft.stages.flatMap((stage, stageIndex) =>
      stage.pictures.map((picture) => ({stage, stageIndex, picture})),
    );
    const uploaded = new Map<number, string>();
    if (!pictures.length) return uploaded;
    setUploadProgress({completed: 0, total: pictures.length});

    try {
      for (const [index, item] of pictures.entries()) {
        const {stage, stageIndex, picture} = item;
        if (picture.uploadedUrl) {
          uploaded.set(picture.key, picture.uploadedUrl);
          setUploadProgress({completed: index + 1, total: pictures.length});
          continue;
        }
        if (!picture.file) throw new ProjectImageUploadError();

        const uploadBody = new FormData();
        uploadBody.append('file', picture.file);
        uploadBody.append('project_name', draft.name.trim());
        uploadBody.append('stage_name', stage.name.trim());
        uploadBody.append('stage_position', String(stageIndex + 1));
        const uploadedImage = await apiFetch<ProjectImageUploadResponse>(MEDIA.uploadProjectImage, {
          method: 'POST',
          body: uploadBody,
          timeoutMs: 90_000,
        });

        uploaded.set(picture.key, uploadedImage.file_url);
        patchPicture(stage.key, picture.key, {uploadedUrl: uploadedImage.file_url});
        setUploadProgress({completed: index + 1, total: pictures.length});
      }
      return uploaded;
    } catch (error) {
      if (error instanceof ProjectImageUploadError) throw error;
      throw new ProjectImageUploadError({cause: error});
    }
  }

  function requestPayload(uploadedPictures: Map<number, string>): CreateProjectRequest {
    return {
      name: draft.name.trim(),
      description: draft.description.trim(),
      start_date: draft.startDate,
      end_date: draft.endDate,
      status: statusFromPeriod(draft.startDate, draft.endDate),
      hub_ids: draft.hubs.map((hub) => Number(hub.value)),
      stages: draft.stages.map((stage) => ({
        name: stage.name.trim(),
        description: optional(stage.description),
        status: statusFromPeriod(stage.startDate, stage.endDate),
        start_date: stage.startDate,
        end_date: stage.endDate,
        pictures: stage.pictures.map((picture) => ({
          url: uploadedPictures.get(picture.key) ?? picture.uploadedUrl ?? '',
          alt_text: optional(picture.altText),
          caption: optional(picture.caption),
        })),
      })),
      activations: draft.activations.map((activation) => ({
        name: activation.name.trim(),
        hub_id: activation.hubId ? Number(activation.hubId) : undefined,
        description: optional(activation.description),
        date: optional(activation.date),
        location: optional(activation.location),
      })),
      partners: draft.partners.map((partner) => ({
        name: partner.name.trim(),
        role: optional(partner.role),
        website_url: optional(partner.websiteUrl),
        logo_url: optional(partner.logoUrl),
      })),
    };
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const uploadedPictures = await uploadPictures();
      setUploadProgress(null);
      const project = await apiFetch<Project>(PROJECTS.list, {
        method: 'POST',
        body: requestPayload(uploadedPictures),
      });
      onCreated(project);
    } catch (error) {
      console.error('[projects] create failed', error);
      if (error instanceof ProjectImageUploadError) {
        setFormError(t('errors.uploadFailed'));
      } else if (isApiError(error)) {
        if (error.status === 401) setFormError(t('errors.sessionExpired'));
        else if (error.status === 403) setFormError(t('errors.forbidden'));
        else if (error.status === 404) setFormError(t('errors.hubNotFound'));
        else if (error.status === 422) setFormError(t('errors.invalid'));
        else if (error.status === 0 || error.status >= 500) setFormError(t('errors.unavailable'));
        else setFormError(t('errors.createFailed'));
      } else {
        setFormError(t('errors.createFailed'));
      }
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-3xl border border-navy/10 bg-[#f7f8fb] shadow-[0_20px_60px_-35px_rgba(1,19,67,0.45)]">
      <div className="relative overflow-hidden rounded-t-3xl bg-navy px-5 py-7 md:px-8">
        <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-orange/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-cyan/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('form.eyebrow')}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">{t('form.title')}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">{t('form.body')}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-white transition hover:bg-white/10"
            aria-label={t('closeForm')}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>

      <div className="grid gap-6 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <div className="space-y-5">
          <FormSection
            eyebrow={t('form.step', {number: 1})}
            title={t('form.basicsTitle')}
            body={t('form.basicsBody')}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <Field label={t('form.name')} required>
                  <input
                    required
                    maxLength={255}
                    className="input"
                    value={draft.name}
                    onChange={(event) => setDraft({...draft, name: event.target.value})}
                    placeholder={t('form.namePlaceholder')}
                  />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label={t('form.description')} required>
                  <textarea
                    required
                    maxLength={50_000}
                    rows={5}
                    className="input resize-y"
                    value={draft.description}
                    onChange={(event) => setDraft({...draft, description: event.target.value})}
                    placeholder={t('form.descriptionPlaceholder')}
                  />
                </Field>
              </div>
              <Field label={t('form.startDate')} required>
                <input
                  required
                  type="date"
                  className="input"
                  value={draft.startDate}
                  onChange={(event) => setDraft({...draft, startDate: event.target.value})}
                />
              </Field>
              <Field label={t('form.endDate')} required>
                <input
                  required
                  type="date"
                  min={draft.startDate || undefined}
                  className="input"
                  value={draft.endDate}
                  onChange={(event) => setDraft({...draft, endDate: event.target.value})}
                />
              </Field>
              <Field label={t('form.projectStatus')} hint={t('form.projectStatusHint')}>
                <PeriodStatusPanel status={derivedProjectStatus} />
              </Field>
            </div>
          </FormSection>

          <FormSection
            eyebrow={t('form.step', {number: 2})}
            title={t('form.hubsTitle')}
            body={t('form.hubsBody')}
            action={<AddButton onClick={() => setDraft({...draft, hubs: [...draft.hubs, {key: nextKey(), value: ''}]})}>{t('form.addHub')}</AddButton>}
          >
            <datalist id="known-project-hubs">
              {Array.from(knownHubs.values()).map((hub) => (
                <option key={hub.id} value={hub.id}>
                  {hub.name || hub.city || '#' + hub.id}
                </option>
              ))}
            </datalist>
            <div className="space-y-3">
              {draft.hubs.map((hub, index) => (
                <div key={hub.key} className="flex items-end gap-3 rounded-xl bg-navy/[0.025] p-3">
                  <div className="min-w-0 flex-1">
                    <Field
                      label={t('form.hubLabel', {number: index + 1})}
                      required
                      hint={knownHubs.size ? t('form.hubKnownHint') : t('form.hubIdHint')}
                    >
                      <input
                        required
                        type="number"
                        min={1}
                        step={1}
                        list="known-project-hubs"
                        className="input"
                        value={hub.value}
                        onChange={(event) => setDraft({
                          ...draft,
                          hubs: draft.hubs.map((item) =>
                            item.key === hub.key ? {...item, value: event.target.value} : item,
                          ),
                        })}
                        placeholder={t('form.hubIdPlaceholder')}
                      />
                    </Field>
                  </div>
                  <IconButton
                    label={t('form.removeHub')}
                    disabled={draft.hubs.length === 1}
                    onClick={() => setDraft({...draft, hubs: draft.hubs.filter((item) => item.key !== hub.key)})}
                  />
                </div>
              ))}
            </div>
          </FormSection>

          <FormSection
            eyebrow={t('form.step', {number: 3})}
            title={t('form.stagesTitle')}
            body={t('form.stagesBody')}
            action={<AddButton onClick={() => setDraft({
              ...draft,
              stages: [...draft.stages, {
                key: nextKey(),
                name: '',
                description: '',
                startDate: '',
                endDate: '',
                pictures: [],
              }],
            })}>{t('form.addStage')}</AddButton>}
          >
            <div className="space-y-4">
              {draft.stages.map((stage, stageIndex) => (
                <article key={stage.key} className="rounded-2xl border border-navy/10 bg-[#fbfcfe] p-4 md:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange text-xs font-semibold text-white">
                        {stageIndex + 1}
                      </span>
                      <h4 className="font-semibold text-navy">{t('form.stageNumber', {number: stageIndex + 1})}</h4>
                    </div>
                    <IconButton
                      label={t('form.removeStage')}
                      disabled={draft.stages.length === 1}
                      onClick={() => setDraft({...draft, stages: draft.stages.filter((item) => item.key !== stage.key)})}
                    />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="md:col-span-2">
                      <Field label={t('form.stageName')} required>
                        <input
                          required
                          maxLength={255}
                          className="input"
                          value={stage.name}
                          onChange={(event) => patchStage(stage.key, {name: event.target.value})}
                          placeholder={t('form.stageNamePlaceholder')}
                        />
                      </Field>
                    </div>
                    <div className="md:col-span-2">
                      <Field label={t('form.stageDescription')}>
                        <textarea
                          rows={3}
                          maxLength={10_000}
                          className="input resize-y"
                          value={stage.description}
                          onChange={(event) => patchStage(stage.key, {description: event.target.value})}
                        />
                      </Field>
                    </div>
                    <Field label={t('form.stageStart')} required>
                      <input
                        required
                        type="date"
                        min={draft.startDate || undefined}
                        max={draft.endDate || undefined}
                        className="input"
                        value={stage.startDate}
                        onChange={(event) => patchStage(stage.key, {startDate: event.target.value})}
                      />
                    </Field>
                    <Field label={t('form.stageEnd')} required>
                      <input
                        required
                        type="date"
                        min={stage.startDate || draft.startDate || undefined}
                        max={draft.endDate || undefined}
                        className="input"
                        value={stage.endDate}
                        onChange={(event) => patchStage(stage.key, {endDate: event.target.value})}
                      />
                    </Field>
                  </div>

                  <div className="mt-5 border-t border-navy/10 pt-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h5 className="text-xs font-semibold text-navy">{t('form.stagePictures')}</h5>
                        <p className="mt-0.5 text-[11px] text-navy/45">{t('form.stagePicturesHint')}</p>
                      </div>
                      <AddButton onClick={() => addPicture(stage.key)}>{t('form.addPicture')}</AddButton>
                    </div>
                    {stage.pictures.length ? (
                      <div className="mt-4 space-y-3">
                        {stage.pictures.map((picture, pictureIndex) => (
                          <div key={picture.key} className="grid gap-3 rounded-xl border border-navy/10 bg-white p-3 md:grid-cols-[minmax(240px,0.9fr)_1fr_auto] md:items-start">
                            <div className="md:row-span-2">
                              <PicturePicker
                                file={picture.file}
                                label={t('form.pictureFile', {number: pictureIndex + 1})}
                                hint={t('form.pictureFileHint')}
                                onChange={(file) => selectPictureFile(stage.key, picture.key, file)}
                              />
                            </div>
                            <Field label={t('form.pictureAlt')}>
                              <input
                                maxLength={255}
                                className="input"
                                value={picture.altText}
                                onChange={(event) => patchPicture(stage.key, picture.key, {altText: event.target.value})}
                              />
                            </Field>
                            <IconButton
                              label={t('form.removePicture')}
                              onClick={() => removePicture(stage.key, picture.key)}
                            />
                            <div className="md:col-start-2">
                              <Field label={t('form.pictureCaption')}>
                                <input
                                  maxLength={2000}
                                  className="input"
                                  value={picture.caption}
                                  onChange={(event) => patchPicture(stage.key, picture.key, {caption: event.target.value})}
                                />
                              </Field>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </FormSection>

          <FormSection
            eyebrow={t('form.step', {number: 4})}
            title={t('form.activationsTitle')}
            body={t('form.activationsBody')}
            action={<AddButton onClick={() => setDraft({
              ...draft,
              activations: [...draft.activations, {
                key: nextKey(),
                name: '',
                hubId: '',
                description: '',
                date: '',
                location: '',
              }],
            })}>{t('form.addActivation')}</AddButton>}
          >
            <div className="space-y-4">
              {draft.activations.map((activation, index) => (
                <article key={activation.key} className="rounded-2xl border border-navy/10 bg-[#fbfcfe] p-4 md:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-navy">{t('form.activationNumber', {number: index + 1})}</h4>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
                        <CircleDashed size={12} aria-hidden />
                        {t('form.createdAsDraft')}
                      </p>
                    </div>
                    <IconButton
                      label={t('form.removeActivation')}
                      disabled={draft.activations.length === 1}
                      onClick={() => setDraft({
                        ...draft,
                        activations: draft.activations.filter((item) => item.key !== activation.key),
                      })}
                    />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label={t('form.activationName')} required>
                      <input
                        required
                        maxLength={255}
                        className="input"
                        value={activation.name}
                        onChange={(event) => patchActivation(activation.key, {name: event.target.value})}
                        placeholder={t('form.activationNamePlaceholder')}
                      />
                    </Field>
                    <Field
                      label={t('form.activationHub')}
                      required={parsedHubIds.length > 1}
                      hint={parsedHubIds.length === 1 ? t('form.singleHubHint') : undefined}
                    >
                      <select
                        required={parsedHubIds.length > 1}
                        className="input"
                        value={activation.hubId}
                        onChange={(event) => patchActivation(activation.key, {hubId: event.target.value})}
                      >
                        <option value="">
                          {parsedHubIds.length === 1 ? t('form.useProjectHub') : t('form.selectHub')}
                        </option>
                        {parsedHubIds.map((hubId) => (
                          <option key={hubId} value={hubId}>
                            {projectHubName(hubId, knownHubs, '#' + hubId)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={t('form.activationDate')}>
                      <input
                        type="date"
                        min={draft.startDate || undefined}
                        max={draft.endDate || undefined}
                        className="input"
                        value={activation.date}
                        onChange={(event) => patchActivation(activation.key, {date: event.target.value})}
                      />
                    </Field>
                    <Field label={t('form.activationLocation')}>
                      <input
                        maxLength={500}
                        className="input"
                        value={activation.location}
                        onChange={(event) => patchActivation(activation.key, {location: event.target.value})}
                        placeholder={t('form.activationLocationPlaceholder')}
                      />
                    </Field>
                    <div className="md:col-span-2">
                      <Field label={t('form.activationDescription')}>
                        <textarea
                          rows={3}
                          maxLength={10_000}
                          className="input resize-y"
                          value={activation.description}
                          onChange={(event) => patchActivation(activation.key, {description: event.target.value})}
                        />
                      </Field>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </FormSection>

          <FormSection
            eyebrow={t('form.step', {number: 5})}
            title={t('form.partnersTitle')}
            body={t('form.partnersBody')}
            action={<AddButton onClick={() => setDraft({
              ...draft,
              partners: [...draft.partners, {
                key: nextKey(),
                name: '',
                role: '',
                websiteUrl: '',
                logoUrl: '',
              }],
            })}>{t('form.addPartner')}</AddButton>}
          >
            {draft.partners.length ? (
              <div className="space-y-4">
                {draft.partners.map((partner, index) => (
                  <article key={partner.key} className="rounded-2xl border border-navy/10 bg-[#fbfcfe] p-4 md:p-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h4 className="font-semibold text-navy">{t('form.partnerNumber', {number: index + 1})}</h4>
                      <IconButton
                        label={t('form.removePartner')}
                        onClick={() => setDraft({
                          ...draft,
                          partners: draft.partners.filter((item) => item.key !== partner.key),
                        })}
                      />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label={t('form.partnerName')} required>
                        <input
                          required
                          maxLength={255}
                          className="input"
                          value={partner.name}
                          onChange={(event) => patchPartner(partner.key, {name: event.target.value})}
                        />
                      </Field>
                      <Field label={t('form.partnerRole')}>
                        <input
                          maxLength={255}
                          className="input"
                          value={partner.role}
                          onChange={(event) => patchPartner(partner.key, {role: event.target.value})}
                        />
                      </Field>
                      <Field label={t('form.partnerWebsite')}>
                        <input
                          type="url"
                          maxLength={2048}
                          className="input"
                          value={partner.websiteUrl}
                          onChange={(event) => patchPartner(partner.key, {websiteUrl: event.target.value})}
                          placeholder="https://"
                        />
                      </Field>
                      <Field label={t('form.partnerLogo')}>
                        <input
                          type="url"
                          maxLength={2048}
                          className="input"
                          value={partner.logoUrl}
                          onChange={(event) => patchPartner(partner.key, {logoUrl: event.target.value})}
                          placeholder="https://"
                        />
                      </Field>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-navy/15 px-5 py-8 text-center">
                <Building2 size={24} className="mx-auto text-navy/25" aria-hidden />
                <p className="mt-2 text-sm font-semibold text-navy">{t('form.noPartners')}</p>
                <p className="mt-1 text-xs text-navy/45">{t('form.noPartnersBody')}</p>
              </div>
            )}
          </FormSection>
        </div>

        <aside className="rounded-2xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgba(1,19,67,0.04)] xl:sticky xl:top-24 xl:self-start">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-orange">
            <Sparkles size={20} aria-hidden />
          </div>
          <h3 className="mt-4 text-lg font-semibold text-navy">{t('form.summaryTitle')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-navy/50">{t('form.summaryBody')}</p>

          <dl className="mt-5 divide-y divide-navy/10 border-y border-navy/10">
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('hubs')}</dt>
              <dd className="font-semibold text-navy">{draft.hubs.length}</dd>
            </div>
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('stages')}</dt>
              <dd className="font-semibold text-navy">{draft.stages.length}</dd>
            </div>
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('activations')}</dt>
              <dd className="font-semibold text-navy">{draft.activations.length}</dd>
            </div>
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('partners')}</dt>
              <dd className="font-semibold text-navy">{draft.partners.length}</dd>
            </div>
          </dl>

          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="flex items-start gap-2 text-xs font-semibold leading-relaxed text-amber-800">
              <CircleDashed size={15} className="mt-0.5 shrink-0" aria-hidden />
              {t('form.draftRunNotice')}
            </p>
          </div>

          {formError ? (
            <div role="alert" className="mt-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>{formError}</span>
            </div>
          ) : null}

          {uploadProgress ? (
            <div className="mt-4" aria-live="polite">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-navy/55">
                <span>{t('form.uploadingPictures', uploadProgress)}</span>
                <span>{Math.round((uploadProgress.completed / uploadProgress.total) * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-navy/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange to-cyan transition-[width] duration-300"
                  style={{width: `${(uploadProgress.completed / uploadProgress.total) * 100}%`}}
                />
              </div>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? (
              <LoaderCircle size={17} className="animate-spin" aria-hidden />
            ) : (
              <FolderKanban size={17} aria-hidden />
            )}
            {uploadProgress
              ? t('form.uploadingPictures', uploadProgress)
              : submitting
                ? t('form.creating')
                : t('form.create')}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="mt-2 min-h-10 w-full rounded-full text-xs font-semibold text-navy/55 transition hover:bg-navy/5 hover:text-navy"
          >
            {t('form.cancel')}
          </button>
        </aside>
      </div>
    </form>
  );
}

export function ProjectWorkspace({canCreate}: {canCreate: boolean}) {
  const t = useTranslations('Dashboard.projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [createdName, setCreatedName] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | ProjectStatus>('all');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const result = await apiFetch<Project[]>(PROJECTS.list);
      setProjects(result);
    } catch (error) {
      console.error('[projects] load failed', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const knownHubs = useMemo(() => {
    const map = new Map<number, ProjectHubReference>();
    projects.forEach((project) => project.hubs.forEach((hub) => map.set(hub.id, hub)));
    return map;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return projects.filter((project) => {
      const matchesStatus = status === 'all' || projectStatus(project) === status;
      const matchesQuery = !normalized || [
        project.name,
        project.description,
        ...project.hubs.flatMap((hub) => [hub.name || '', hub.city || '', hub.country || '']),
      ].some((value) => value.toLocaleLowerCase().includes(normalized));
      return matchesStatus && matchesQuery;
    });
  }, [projects, query, status]);

  function handleCreated(project: Project) {
    setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
    setCreatedName(project.name);
    setFormOpen(false);
    setStatus('all');
    setQuery('');
  }

  if (formOpen && canCreate) {
    return (
      <ProjectForm
        knownHubs={knownHubs}
        onCancel={() => setFormOpen(false)}
        onCreated={handleCreated}
      />
    );
  }

  const activationCount = projects.reduce((total, project) => total + project.activations.length, 0);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        body={t('body')}
        action={canCreate ? (
          <button
            type="button"
            onClick={() => {
              setCreatedName(null);
              setFormOpen(true);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            <Plus size={16} aria-hidden />
            {t('newProject')}
          </button>
        ) : undefined}
      />

      {createdName ? (
        <div role="status" className="flex items-start justify-between gap-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-green-800">
          <div className="flex gap-3">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold">{t('createdTitle')}</p>
              <p className="mt-0.5 text-xs text-green-700">{t('createdBody', {name: createdName})}</p>
            </div>
          </div>
          <button type="button" onClick={() => setCreatedName(null)} aria-label={t('dismiss')}>
            <X size={17} aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={FolderKanban} label={t('stats.total')} value={String(projects.length)} tone="navy" />
        <StatCard icon={Activity} label={t('stats.live')} value={String(projects.filter((item) => projectStatus(item) === 'live').length)} tone="orange" />
        <StatCard icon={CircleDashed} label={t('stats.upcoming')} value={String(projects.filter((item) => projectStatus(item) === 'upcoming').length)} tone="cyan" />
        <StatCard icon={MapPin} label={t('stats.activations')} value={String(activationCount)} tone="navy" />
      </div>

      <Card className="p-0">
        <div className="flex flex-col gap-4 border-b border-navy/10 p-5 md:flex-row md:items-center md:justify-between">
          <SectionHeading title={t('portfolio')} />
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="relative block min-w-0 sm:w-72">
              <span className="sr-only">{t('search')}</span>
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy/35" aria-hidden />
              <input
                type="search"
                className="input min-h-10 py-2.5 pl-10"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('searchPlaceholder')}
              />
            </label>
            <label>
              <span className="sr-only">{t('filterStatus')}</span>
              <select
                className="input min-h-10 py-2.5 sm:w-40"
                value={status}
                onChange={(event) => setStatus(event.target.value as 'all' | ProjectStatus)}
              >
                <option value="all">{t('allStatuses')}</option>
                {PROJECT_STATUSES.map((item) => (
                  <option key={item} value={item}>{t('status.' + item)}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="p-4 md:p-5">
          {loading ? (
            <div className="space-y-3" aria-label={t('loading')}>
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-40 animate-pulse rounded-2xl bg-navy/5" />
              ))}
            </div>
          ) : loadError ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-navy/15 px-6 text-center">
              <AlertCircle size={30} className="text-orange" aria-hidden />
              <h3 className="mt-4 font-semibold text-navy">{t('loadErrorTitle')}</h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-navy/50">{t('loadErrorBody')}</p>
              <button
                type="button"
                onClick={() => void loadProjects()}
                className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full border border-navy/15 px-5 text-xs font-semibold text-navy transition hover:border-orange hover:text-orange"
              >
                <RefreshCw size={14} aria-hidden />
                {t('retry')}
              </button>
            </div>
          ) : filteredProjects.length ? (
            <div className="space-y-4">
              {filteredProjects.map((project) => (
                <ProjectRecord key={project.id} project={project} knownHubs={knownHubs} />
              ))}
            </div>
          ) : projects.length ? (
            <div className="flex min-h-56 flex-col items-center justify-center text-center">
              <Search size={28} className="text-navy/25" aria-hidden />
              <h3 className="mt-3 font-semibold text-navy">{t('noMatchesTitle')}</h3>
              <p className="mt-1 text-sm text-navy/50">{t('noMatchesBody')}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatus('all');
                }}
                className="mt-4 text-xs font-semibold text-orange hover:text-orange-600"
              >
                {t('clearFilters')}
              </button>
            </div>
          ) : (
            <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-orange-50 to-cyan-50 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-orange shadow-sm">
                <Layers3 size={25} aria-hidden />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-navy">{t('emptyTitle')}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-navy/55">
                {canCreate ? t('emptyCreatorBody') : t('emptyViewerBody')}
              </p>
              {canCreate ? (
                <button
                  type="button"
                  onClick={() => setFormOpen(true)}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white transition hover:bg-orange-600"
                >
                  {t('createFirst')}
                  <ArrowRight size={15} aria-hidden />
                </button>
              ) : null}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
