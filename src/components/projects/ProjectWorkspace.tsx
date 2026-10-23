'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import Image from 'next/image';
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
  Pencil,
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
  HUBS,
  MEDIA,
  PARTNERS,
  PROJECTS,
  type CreateProjectRequest,
  type HubOut,
  type PartnerOut,
  type PresignProjectImageRequest,
  type PresignProjectImageResponse,
  type PresignProjectReportRequest,
  type Project,
  type ProjectActivationStatus,
  type ProjectHubReference,
  type ProjectStageStatus,
  type ProjectStatus,
} from '@/lib/api';
import {cn} from '@/lib/utils';
import {canOptimize} from '@/components/runs/RunCard';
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
  /** Blank until someone types a headcount. Sent as null. */
  participantCount: string;
  pictures: DraftPicture[];
  reportFile: File | null;
  reportName: string;
  reportUrl: string | null;
};

type ProjectDraft = {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  hubs: Array<{key: number; value: string}>;
  stages: DraftStage[];
  partnerIds: number[];
  objectives: Array<{key: number; text: string}>;
};

class ProjectImageUploadError extends Error {
  constructor(options?: ErrorOptions) {
    super('Project image upload failed', options);
    this.name = 'ProjectImageUploadError';
  }
}

// Mirrors the backend's resize_project_image so photos stored via the direct
// S3 upload look the same as the old relayed ones.
const PROJECT_IMAGE_MAX_EDGE = 1600;
const PROJECT_IMAGE_QUALITY = 0.82;

/**
 * Shrink a photo to a JPEG whose longest side is at most 1600px. Falls back
 * to the original file if the browser can't decode it (e.g. AVIF on older
 * Safari) — S3's policy still caps that at 10 MB.
 */
async function resizeProjectImage(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, PROJECT_IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', PROJECT_IMAGE_QUALITY),
    );
    return blob ? new File([blob], 'stage.jpg', {type: 'image/jpeg'}) : file;
  } finally {
    bitmap.close();
  }
}

/**
 * Upload straight from the browser to S3 with a presigned POST. Sending the
 * file through the /api proxy instead hits Vercel's 4.5 MB function body
 * limit (413) for ordinary phone photos.
 */
async function uploadProjectImageToS3(
  file: File,
  target: Pick<PresignProjectImageRequest, 'project_name' | 'stage_name' | 'stage_position'>,
): Promise<string> {
  const image = await resizeProjectImage(file);
  const presigned = await apiFetch<PresignProjectImageResponse>(MEDIA.presignUpload, {
    method: 'POST',
    body: {
      ...target,
      file_name: image.name,
      content_type: image.type as PresignProjectImageRequest['content_type'],
      size_bytes: image.size,
    },
  });

  await postToS3(presigned, image);
  return presigned.file_url;
}

/** Same direct-to-S3 flow for stage report PDFs (up to 15 MB). */
async function uploadProjectReportToS3(
  file: File,
  target: Pick<PresignProjectReportRequest, 'project_name' | 'stage_name' | 'stage_position'>,
): Promise<string> {
  const presigned = await apiFetch<PresignProjectImageResponse>(MEDIA.presignReportUpload, {
    method: 'POST',
    body: {...target, file_name: file.name, size_bytes: file.size},
  });
  // The policy pins Content-Type to application/pdf, so send it as one even
  // if the browser left the file's type blank.
  await postToS3(presigned, new Blob([file], {type: 'application/pdf'}));
  return presigned.file_url;
}

async function postToS3(presigned: PresignProjectImageResponse, file: Blob): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(presigned.upload_fields)) form.append(name, value);
  // S3 ignores every field after `file`, so it must be appended last.
  form.append('file', file);
  const response = await fetch(presigned.upload_url, {method: 'POST', body: form});
  if (!response.ok) {
    throw new Error(`S3 upload failed with ${response.status}: ${await response.text()}`);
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
        participantCount: '',
        pictures: [],
        reportFile: null,
        reportName: '',
        reportUrl: null,
      },
    ],
    partnerIds: [],
    objectives: [],
  };
}

function draftFromProject(project: Project): ProjectDraft {
  let next = 1;
  const key = () => next++;
  return {
    name: project.name,
    description: project.description,
    startDate: project.start_date,
    endDate: project.end_date,
    hubs: project.hubs.length
      ? project.hubs.map((hub) => ({key: key(), value: String(hub.id)}))
      : [{key: key(), value: ''}],
    stages: project.stages.map((stage) => ({
      key: key(),
      name: stage.name,
      description: stage.description ?? '',
      startDate: stage.start_date ?? '',
      endDate: stage.end_date ?? '',
      participantCount: stage.participant_count == null ? '' : String(stage.participant_count),
      pictures: stage.pictures.map((picture) => ({
        key: key(),
        file: null,
        uploadedUrl: picture.url,
        altText: picture.alt_text ?? '',
        caption: picture.caption ?? '',
      })),
      reportFile: null,
      reportName: stage.report_filename ?? (stage.report_url ? 'Report' : ''),
      reportUrl: stage.report_url,
    })),
    partnerIds: project.partners.map((partner) => partner.id),
    objectives: (project.objectives ?? []).map((text) => ({key: key(), text})),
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
  existingUrl,
  label,
  hint,
  onChange,
}: {
  file: File | null;
  existingUrl: string | null;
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
        {previewUrl || existingUrl ? (
          <span
            className="w-32 shrink-0 bg-cover bg-center"
            style={{backgroundImage: 'url("' + (previewUrl || existingUrl) + '")'}}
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
        required={!existingUrl}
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
  onEdit,
}: {
  project: Project;
  knownHubs: Map<number, ProjectHubReference>;
  onEdit?: () => void;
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
        {onEdit ? (
          <div className="mb-6 flex justify-end">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-navy/15 px-4 text-xs font-semibold text-navy transition hover:border-orange hover:text-orange"
            >
              <Pencil size={14} aria-hidden />
              {t('editProject')}
            </button>
          </div>
        ) : null}
        <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
          <section>
            {(project.objectives ?? []).length ? (
              <div className="mb-8">
                <SectionHeading title={t('projectObjectives')} />
                <ol className="mt-4 space-y-2">
                  {(project.objectives ?? []).map((objective, index) => (
                    <li key={`${index}-${objective}`} className="flex gap-3 text-sm text-navy">
                      <span className="font-semibold text-orange">{index + 1}</span>
                      <span>{objective}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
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
                      {stage.report_url ? (
                        <a href={stage.report_url} className="font-semibold text-cyan-600 hover:text-navy">
                          {stage.report_filename || t('form.stageReport')}
                        </a>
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
                      className="inline-flex items-center gap-2 rounded-full border border-navy/10 bg-white px-3 py-2 text-xs text-navy/65"
                    >
                      {partner.logo_url ? (
                        canOptimize(partner.logo_url) ? (
                          <Image src={partner.logo_url} alt="" width={56} height={24} className="h-6 w-auto object-contain" />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={partner.logo_url} alt="" className="h-6 w-auto object-contain" />
                        )
                      ) : null}
                      <strong className="font-semibold text-navy">{partner.name}</strong>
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
  project,
  onCancel,
  onSaved,
}: {
  project: Project | null;
  onCancel: () => void;
  onSaved: (project: Project) => void;
}) {
  const t = useTranslations('Dashboard.projects');
  const [draft, setDraft] = useState<ProjectDraft>(() => project ? draftFromProject(project) : initialDraft());
  const [hubOptions, setHubOptions] = useState<HubOut[]>([]);
  const [hubsError, setHubsError] = useState(false);
  const [partnerOptions, setPartnerOptions] = useState<PartnerOut[]>([]);
  const [partnersError, setPartnersError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{completed: number; total: number} | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    void apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal})
      .then((hubs) => setHubOptions(hubs))
      .catch((error) => {
        if (abort.signal.aborted) return;
        console.error('[projects] failed to load hubs', error);
        setHubsError(true);
      });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    void apiFetch<PartnerOut[]>(PARTNERS.list, {signal: abort.signal})
      .then((partners) => setPartnerOptions(partners))
      .catch((error) => {
        if (abort.signal.aborted) return;
        console.error('[projects] failed to load partners', error);
        setPartnersError(true);
      });
    return () => abort.abort();
  }, []);

  const derivedProjectStatus = statusFromPeriod(draft.startDate, draft.endDate);

  function hubOptionId(hub: HubOut): number | null {
    const id = hub.id ?? hub._id;
    return typeof id === 'number' ? id : null;
  }

  function hubOptionLabel(hub: HubOut): string {
    return hub.hub_name || hub.name || hub.hub_city || hub.city || t('form.hubLabel', {number: hubOptionId(hub) ?? 0});
  }

  function patchStage(key: number, patch: Partial<DraftStage>) {
    setDraft((current) => ({
      ...current,
      stages: current.stages.map((stage) => stage.key === key ? {...stage, ...patch} : stage),
    }));
  }

  function togglePartner(partnerId: number) {
    setDraft((current) => ({
      ...current,
      partnerIds: current.partnerIds.includes(partnerId)
        ? current.partnerIds.filter((id) => id !== partnerId)
        : [...current.partnerIds, partnerId],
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
      if (stage.participantCount.trim()) {
        const count = Number(stage.participantCount);
        if (!Number.isInteger(count) || count < 0) return t('errors.participantCount');
      }
      if (stage.pictures.some((picture) => !picture.file && !picture.uploadedUrl)) return t('errors.pictureRequired');
      if (
        stage.reportFile &&
        stage.reportFile.type !== 'application/pdf' &&
        !stage.reportFile.name.toLowerCase().endsWith('.pdf')
      ) return t('errors.reportType');
      if (stage.reportFile && stage.reportFile.size > 15 * 1024 * 1024) return t('errors.reportSize');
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

        const fileUrl = await uploadProjectImageToS3(picture.file, {
          project_name: draft.name.trim(),
          stage_name: stage.name.trim(),
          stage_position: stageIndex + 1,
        });

        uploaded.set(picture.key, fileUrl);
        patchPicture(stage.key, picture.key, {uploadedUrl: fileUrl});
        setUploadProgress({completed: index + 1, total: pictures.length});
      }
      return uploaded;
    } catch (error) {
      if (error instanceof ProjectImageUploadError) throw error;
      throw new ProjectImageUploadError({cause: error});
    }
  }

  async function uploadReports(): Promise<Map<number, {url: string; filename: string}>> {
    const uploaded = new Map<number, {url: string; filename: string}>();
    for (const [stageIndex, stage] of draft.stages.entries()) {
      if (stage.reportUrl) {
        uploaded.set(stage.key, {url: stage.reportUrl, filename: stage.reportName});
        continue;
      }
      if (!stage.reportFile) continue;
      const fileUrl = await uploadProjectReportToS3(stage.reportFile, {
        project_name: draft.name.trim(),
        stage_name: stage.name.trim(),
        stage_position: stageIndex + 1,
      });
      uploaded.set(stage.key, {url: fileUrl, filename: stage.reportFile.name});
      patchStage(stage.key, {reportUrl: fileUrl, reportName: stage.reportFile.name});
    }
    return uploaded;
  }

  function requestPayload(
    uploadedPictures: Map<number, string>,
    uploadedReports: Map<number, {url: string; filename: string}>,
  ): CreateProjectRequest {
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
        participant_count: stage.participantCount.trim() ? Number(stage.participantCount) : null,
        pictures: stage.pictures.map((picture) => ({
          url: uploadedPictures.get(picture.key) ?? picture.uploadedUrl ?? '',
          alt_text: optional(picture.altText),
          caption: optional(picture.caption),
        })),
        report_url: uploadedReports.get(stage.key)?.url,
        report_filename: uploadedReports.get(stage.key)?.filename,
      })),
      partner_ids: draft.partnerIds,
      objectives: draft.objectives.map((objective) => objective.text.trim()).filter(Boolean),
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
      const uploadedReports = await uploadReports();
      setUploadProgress(null);
      const saved = await apiFetch<Project>(project ? PROJECTS.byId(project.id) : PROJECTS.list, {
        method: project ? 'PUT' : 'POST',
        body: requestPayload(uploadedPictures, uploadedReports),
      });
      onSaved(saved);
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
        else setFormError(t(project ? 'errors.updateFailed' : 'errors.createFailed'));
      } else {
        setFormError(t(project ? 'errors.updateFailed' : 'errors.createFailed'));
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
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">{project ? t('form.editTitle') : t('form.title')}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">{project ? t('form.editBody') : t('form.body')}</p>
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
            title={t('form.objectivesTitle')}
            body={t('form.objectivesBody')}
            action={<AddButton onClick={() => setDraft({
              ...draft,
              objectives: [...draft.objectives, {key: nextKey(), text: ''}],
            })}>{t('form.addObjective')}</AddButton>}
          >
            {draft.objectives.length ? (
              <div className="space-y-3">
                {draft.objectives.map((objective, index) => (
                  <div key={objective.key} className="flex items-end gap-3 rounded-xl bg-navy/[0.025] p-3">
                    <div className="min-w-0 flex-1">
                      <Field label={t('form.objectiveNumber', {number: index + 1})} required>
                        <input
                          required
                          maxLength={500}
                          className="input"
                          value={objective.text}
                          placeholder={t('form.objectivePlaceholder')}
                          onChange={(event) => setDraft({
                            ...draft,
                            objectives: draft.objectives.map((item) =>
                              item.key === objective.key ? {...item, text: event.target.value} : item,
                            ),
                          })}
                        />
                      </Field>
                    </div>
                    <IconButton
                      label={t('form.removeObjective')}
                      onClick={() => setDraft({
                        ...draft,
                        objectives: draft.objectives.filter((item) => item.key !== objective.key),
                      })}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-navy/15 px-5 py-8 text-center">
                <p className="text-sm font-semibold text-navy">{t('form.noObjectives')}</p>
                <p className="mt-1 text-xs text-navy/45">{t('form.noObjectivesBody')}</p>
              </div>
            )}
          </FormSection>

          <FormSection
            eyebrow={t('form.step', {number: 3})}
            title={t('form.hubsTitle')}
            body={t('form.hubsBody')}
            action={<AddButton onClick={() => setDraft({...draft, hubs: [...draft.hubs, {key: nextKey(), value: ''}]})}>{t('form.addHub')}</AddButton>}
          >
            {hubsError ? <p className="text-sm text-red-700">{t('form.hubsUnavailable')}</p> : null}
            <div className="space-y-3">
              {draft.hubs.map((hub, index) => (
                <div key={hub.key} className="flex items-end gap-3 rounded-xl bg-navy/[0.025] p-3">
                  <div className="min-w-0 flex-1">
                    <Field
                      label={t('form.hubLabel', {number: index + 1})}
                      required
                      hint={t('form.hubKnownHint')}
                    >
                      <select
                        required
                        className="input"
                        value={hub.value}
                        onChange={(event) => setDraft({
                          ...draft,
                          hubs: draft.hubs.map((item) =>
                            item.key === hub.key ? {...item, value: event.target.value} : item,
                          ),
                        })}
                      >
                        <option value="">{t('form.hubIdPlaceholder')}</option>
                        {hubOptions.map((option) => {
                          const id = hubOptionId(option);
                          if (id === null) return null;
                          const taken = draft.hubs.some((item) => item.key !== hub.key && item.value === String(id));
                          return (
                            <option key={id} value={id} disabled={taken}>
                              {hubOptionLabel(option)}
                            </option>
                          );
                        })}
                      </select>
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
            eyebrow={t('form.step', {number: 4})}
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
                participantCount: '',
                pictures: [],
                reportFile: null,
                reportName: '',
                reportUrl: null,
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
                    <Field label={t('form.participantCount')}>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        className="input"
                        value={stage.participantCount}
                        onChange={(event) => patchStage(stage.key, {participantCount: event.target.value})}
                        placeholder={t('form.participantCountPlaceholder')}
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
                                existingUrl={picture.uploadedUrl}
                                label={t('form.pictureFile', {number: pictureIndex + 1})}
                                hint={picture.uploadedUrl ? t('form.pictureKeepHint') : t('form.pictureFileHint')}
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

                  <div className="mt-5 border-t border-navy/10 pt-4">
                    <h5 className="text-xs font-semibold text-navy">{t('form.stageReport')}</h5>
                    <p className="mt-0.5 text-[11px] text-navy/45">{t('form.stageReportHint')}</p>
                    {stage.reportName ? (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-sm text-navy">
                        <span className="truncate">{stage.reportName}</span>
                        <button
                          type="button"
                          className="text-xs font-semibold text-red-700"
                          onClick={() => patchStage(stage.key, {reportFile: null, reportName: '', reportUrl: null})}
                        >
                          {t('form.removeReport')}
                        </button>
                      </div>
                    ) : (
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="mt-3 block w-full text-sm text-navy"
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null;
                          if (file && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
                            setFormError(t('errors.reportType'));
                            return;
                          }
                          if (file && file.size > 15 * 1024 * 1024) {
                            setFormError(t('errors.reportSize'));
                            return;
                          }
                          setFormError(null);
                          patchStage(stage.key, {
                            reportFile: file,
                            reportName: file?.name ?? '',
                            reportUrl: null,
                          });
                        }}
                      />
                    )}
                  </div>
                </article>
              ))}
            </div>
          </FormSection>

          <FormSection
            eyebrow={t('form.step', {number: 5})}
            title={t('form.partnersTitle')}
            body={t('form.partnersBody')}
          >
            {partnersError ? <p className="text-sm text-red-700">{t('form.partnersUnavailable')}</p> : null}
            {partnerOptions.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {partnerOptions.map((partner) => {
                  const selected = draft.partnerIds.includes(partner.id);
                  return (
                    <label
                      key={partner.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-xl border p-3',
                        selected ? 'border-orange bg-orange-50' : 'border-navy/10 bg-white',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-orange"
                        checked={selected}
                        onChange={() => togglePartner(partner.id)}
                      />
                      {partner.logo_url ? (
                        canOptimize(partner.logo_url) ? (
                          <Image src={partner.logo_url} alt="" width={64} height={28} className="h-7 w-16 object-contain" />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={partner.logo_url} alt="" className="h-7 w-16 object-contain" />
                        )
                      ) : null}
                      <span className="min-w-0 truncate text-sm font-semibold text-navy">{partner.name}</span>
                    </label>
                  );
                })}
              </div>
            ) : partnersError ? null : (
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
          <h3 className="mt-4 text-lg font-semibold text-navy">{project ? t('form.editTitle') : t('form.summaryTitle')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-navy/50">{t('form.summaryBody')}</p>

          <dl className="mt-5 divide-y divide-navy/10 border-y border-navy/10">
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('hubs')}</dt>
              <dd className="font-semibold text-navy">{draft.hubs.length}</dd>
            </div>
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('objectives')}</dt>
              <dd className="font-semibold text-navy">{draft.objectives.filter((objective) => objective.text.trim()).length}</dd>
            </div>
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('stages')}</dt>
              <dd className="font-semibold text-navy">{draft.stages.length}</dd>
            </div>
            <div className="flex items-center justify-between py-3 text-xs">
              <dt className="text-navy/50">{t('partners')}</dt>
              <dd className="font-semibold text-navy">{draft.partnerIds.length}</dd>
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
                ? (project ? t('form.saving') : t('form.creating'))
                : (project ? t('form.save') : t('form.create'))}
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
  const [editing, setEditing] = useState<Project | null>(null);
  const [notice, setNotice] = useState<{name: string; mode: 'created' | 'updated'} | null>(null);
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

  function handleSaved(saved: Project) {
    setProjects((current) => editing
      ? current.map((item) => item.id === saved.id ? saved : item)
      : [saved, ...current.filter((item) => item.id !== saved.id)]);
    setNotice({name: saved.name, mode: editing ? 'updated' : 'created'});
    setFormOpen(false);
    setEditing(null);
    setStatus('all');
    setQuery('');
  }

  if ((formOpen || editing) && canCreate) {
    return (
      <ProjectForm
        project={editing}
        onCancel={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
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
              setNotice(null);
              setEditing(null);
              setFormOpen(true);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            <Plus size={16} aria-hidden />
            {t('newProject')}
          </button>
        ) : undefined}
      />

      {notice ? (
        <div role="status" className="flex items-start justify-between gap-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-green-800">
          <div className="flex gap-3">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold">{notice.mode === 'updated' ? t('updatedTitle') : t('createdTitle')}</p>
              <p className="mt-0.5 text-xs text-green-700">{notice.mode === 'updated' ? t('updatedBody', {name: notice.name}) : t('createdBody', {name: notice.name})}</p>
            </div>
          </div>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('dismiss')}>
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
                <ProjectRecord
                  key={project.id}
                  project={project}
                  knownHubs={knownHubs}
                  onEdit={canCreate ? () => {
                    setNotice(null);
                    setFormOpen(false);
                    setEditing(project);
                  } : undefined}
                />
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
