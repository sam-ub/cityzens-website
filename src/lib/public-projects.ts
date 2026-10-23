/**
 * Public projects for the marketing site.
 *
 * The homepage and `/projects` used to read a hardcoded catalogue. Projects
 * people create in the dashboard live on `GET /projects`, which is public.
 * This maps that response onto the shape the existing project pages render,
 * so a card and the page it opens are the same saved project.
 */
import {apiFetch, PROJECTS} from '@/lib/api';
import type {Project as ApiProject, ProjectStage as ApiStage} from '@/lib/api';
import type {Activation, Project, ProjectMedia, ProjectStage, ProjectStageStatus, ProjectStatus} from '@/data/types';
import type {PublicRun} from '@/lib/public-runs';

const FALLBACK_IMAGE = '/hero/01-run.jpg';
const PUBLIC_STATUSES = new Set<ProjectStatus>(['live', 'upcoming', 'completed']);
const STATUS_ORDER: Record<ProjectStatus, number> = {live: 0, upcoming: 1, completed: 2};

function paragraphs(text: string): string[] {
  const parts = text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [text.trim()];
}

function formatDate(value: string | null): string {
  if (!value) return '';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
}

function stageStatus(status: ApiStage['status']): ProjectStageStatus {
  if (status === 'completed') return 'done';
  if (status === 'live') return 'live';
  return 'upcoming';
}

function hubKey(city: string | null, name: string | null): string {
  return (city || name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
}

function picturesOf(stage: ApiStage): ProjectMedia[] {
  return stage.pictures.map((picture) => ({
    id: String(picture.id),
    type: 'image' as const,
    src: picture.url,
    alt: picture.alt_text || stage.name,
    caption: picture.caption ?? undefined,
  }));
}

function toStage(stage: ApiStage): ProjectStage {
  const start = formatDate(stage.start_date);
  const end = formatDate(stage.end_date);
  const dateLabel = start && end && start !== end ? `${start} – ${end}` : start || end || 'Date to be confirmed';
  return {
    id: String(stage.id),
    order: stage.position,
    kind: 'start',
    title: stage.name,
    dateLabel,
    status: stageStatus(stage.status),
    summary: stage.description?.trim() || '',
    body: stage.description?.trim() || '',
    media: picturesOf(stage),
    startDate: stage.start_date?.slice(0, 10) || undefined,
    endDate: stage.end_date?.slice(0, 10) || undefined,
    reports: stage.report_url
      ? [
          {
            href: stage.report_url,
            filename: stage.report_filename ?? undefined,
            detail: /\.([a-z0-9]{2,5})$/i.exec(stage.report_filename ?? stage.report_url)?.[1]?.toUpperCase(),
          },
        ]
      : undefined,
    finding:
      stage.participant_count == null
        ? undefined
        : {value: stage.participant_count.toLocaleString('en-GB'), label: 'Participants'},
  };
}

export function toPublicProject(project: ApiProject): Project | null {
  if (!PUBLIC_STATUSES.has(project.status as ProjectStatus)) return null;
  const stages = [...project.stages].sort((a, b) => a.position - b.position).map(toStage);
  if (!stages.length) return null;
  const gallery = stages.flatMap((stage) => stage.media);
  const hero = gallery[0]?.src || FALLBACK_IMAGE;
  const location =
    project.hubs
      .map((hub) => hub.city || hub.name)
      .filter((value): value is string => Boolean(value))
      .join(', ') || 'Cityzens network';
  return {
    id: String(project.id),
    slug: String(project.id),
    title: project.name,
    subtitle: location,
    summary: paragraphs(project.description)[0] ?? project.name,
    body: paragraphs(project.description),
    status: project.status as ProjectStatus,
    startDate: project.start_date,
    endDate: project.end_date,
    location,
    hubIds: project.hubs
      .map((hub) => hubKey(hub.city, hub.name))
      .filter(Boolean),
    hashtags: [],
    heroImage: hero,
    introImage: gallery[1]?.src || hero,
    sponsors: project.partners.map((partner) => ({
      name: partner.name,
      role: partner.website_url ?? '',
      logo: partner.logo_url ?? undefined,
    })),
    stats: [],
    objectives: project.objectives.map((text) => ({title: text})),
    stages,
    gallery,
    downloads: project.stages
      .filter((stage) => stage.report_url)
      .map((stage) => ({
        label: stage.report_filename || `${stage.name} report`,
        href: stage.report_url ?? undefined,
        detail: stage.name,
      })),
  };
}

function byStatusThenDate(a: Project, b: Project): number {
  return (
    STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
    b.startDate.localeCompare(a.startDate)
  );
}

async function loadProjects(): Promise<Project[]> {
  try {
    const projects = await apiFetch<ApiProject[]>(PROJECTS.list, {next: {revalidate: 60}});
    return projects
      .map(toPublicProject)
      .filter((project): project is Project => project !== null)
      .sort(byStatusThenDate);
  } catch (error) {
    console.error('[public-projects] failed to load projects', error);
    return [];
  }
}

export async function getPublicProjects(limit?: number): Promise<Project[]> {
  const projects = await loadProjects();
  return limit == null ? projects : projects.slice(0, limit);
}

export async function getPublicProject(slug: string): Promise<Project | undefined> {
  if (!/^\d+$/.test(slug)) return undefined;
  try {
    const project = await apiFetch<ApiProject>(PROJECTS.byId(Number(slug)), {
      next: {revalidate: 60},
    });
    return toPublicProject(project) ?? undefined;
  } catch (error) {
    console.error('[public-projects] failed to load project', slug, error);
    return undefined;
  }
}

/**
 * Runs linked to a project (the "Project" field on a run) as the activations
 * its page shows: each one becomes an "Activation evidence" card, placed in
 * the stage whose dates it falls in, or in a list after the journey.
 */
export function projectActivations(project: Project, runs: PublicRun[]): Activation[] {
  const id = Number(project.id);
  return runs
    .filter((run) => run.projectId != null && run.projectId === id)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.id - b.id)
    .map((run) => ({
      id: `run-${run.id}`,
      projectSlug: project.slug,
      name: run.name,
      date: run.date ?? '',
      location: run.location,
      hubId: '',
      image: run.image ?? '',
      summary: run.summary,
      participants: run.participantCount || undefined,
      distanceKm: run.distanceKm != null ? Math.round(run.distanceKm * 10) / 10 : undefined,
      portalRunId: run.upcoming ? undefined : String(run.id),
      runSlug: run.slug || undefined,
      upcoming: run.upcoming,
    }));
}
