'use client';

/* The "Hub page" editor: coordinators write their hub's public page
   (/hubs/<city>_hub). Counts, runs, people and blog posts are added by the
   platform, so only the hub's own story is edited here. */

import {useEffect, useState} from 'react';
import {ArrowDown, ArrowUp, ExternalLink, ImagePlus, Plus, Trash2} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {SessionUser} from '@/data/types';
import {Link} from '@/i18n/navigation';
import {apiFetch, HUBS, isApiError, MEDIA, type HubOut} from '@/lib/api';
import {
  EMPTY_HUB_PAGE_CONTENT,
  type HubPageContent,
  type HubPageEdit,
} from '@/lib/hub-page';
import {can} from '@/lib/permissions';
import {cn} from '@/lib/utils';
import {Card, PageHeader, PrimaryButton} from './DashboardUI';
import {Toast, useToast} from './Toast';

type T = ReturnType<typeof useTranslations>;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const IMAGE_LIMIT = 10 * 1024 * 1024;

/* ───────────── small form pieces ───────────── */

function Field({label, hint, children}: {label: string; hint?: string; children: React.ReactNode}) {
  return (
    <label className="block text-xs font-medium text-navy/65">
      {label}
      <div className="mt-1.5">{children}</div>
      {hint ? <p className="mt-1 text-[11px] font-normal text-navy/45">{hint}</p> : null}
    </label>
  );
}

function TextInput({value, onChange, max, placeholder}: {value: string; onChange: (value: string) => void; max: number; placeholder?: string}) {
  return <input className="input" value={value} maxLength={max} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />;
}

function TextArea({value, onChange, max, rows = 4}: {value: string; onChange: (value: string) => void; max: number; rows?: number}) {
  return (
    <div>
      <textarea className="input" rows={rows} value={value} maxLength={max} onChange={(event) => onChange(event.target.value)} />
      <p className="mt-1 text-right text-[11px] text-navy/40">{value.length}/{max}</p>
    </div>
  );
}

function SectionCard({title, body, children}: {title: string; body?: string; children: React.ReactNode}) {
  return (
    <Card>
      <h3 className="text-base font-semibold text-navy">{title}</h3>
      {body ? <p className="mt-1 text-sm text-navy/55">{body}</p> : null}
      <div className="mt-5 space-y-4">{children}</div>
    </Card>
  );
}

/** A list of items with add / remove / move. */
function ListEditor<Item>({
  items,
  onChange,
  max,
  blank,
  addLabel,
  t,
  render,
}: {
  items: Item[];
  onChange: (items: Item[]) => void;
  max: number;
  blank: () => Item;
  addLabel: string;
  t: T;
  render: (item: Item, update: (patch: Partial<Item>) => void, index: number) => React.ReactNode;
}) {
  const move = (from: number, to: number) => {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={index} className="rounded-xl border border-navy/10 bg-cyan-50/40 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-navy/50">#{index + 1}</span>
            <div className="flex gap-1">
              <button type="button" className="rounded p-1.5 text-navy/50 hover:bg-white disabled:opacity-30" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={t('moveUp')}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className="rounded p-1.5 text-navy/50 hover:bg-white disabled:opacity-30" disabled={index === items.length - 1} onClick={() => move(index, index + 1)} aria-label={t('moveDown')}>
                <ArrowDown size={14} />
              </button>
              <button type="button" className="rounded p-1.5 text-red-600 hover:bg-white" onClick={() => onChange(items.filter((_, i) => i !== index))} aria-label={t('remove')}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {render(item, (patch) => onChange(items.map((current, i) => (i === index ? {...current, ...patch} : current))), index)}
          </div>
        </div>
      ))}
      {items.length < max ? (
        <button type="button" onClick={() => onChange([...items, blank()])} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-navy/25 px-4 py-2 text-sm font-medium text-navy hover:bg-navy/5">
          <Plus size={14} /> {addLabel}
        </button>
      ) : (
        <p className="text-xs text-navy/45">{t('maxReached', {max})}</p>
      )}
    </div>
  );
}

/** An image: preview, upload, or paste a link. */
function ImageField({
  label,
  value,
  onChange,
  hubId,
  kind = 'photo',
  t,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  hubId: number;
  kind?: 'photo' | 'logo';
  t: T;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(file: File) {
    setError('');
    if ((file.type && !IMAGE_TYPES.includes(file.type)) || file.size > IMAGE_LIMIT) {
      setError(t('imageRules'));
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('hub_id', String(hubId));
      body.append('kind', kind);
      const stored = await apiFetch<{file_url: string}>(MEDIA.uploadHubImage, {method: 'POST', body, timeoutMs: 90_000});
      onChange(stored.file_url);
    } catch {
      setError(t('uploadFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-xs font-medium text-navy/65">
      {label}
      <div className="mt-1.5 flex items-start gap-3">
        <div className={cn('relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-navy/10 bg-white', kind === 'logo' && 'p-1')}>
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className={cn('h-full w-full', kind === 'logo' ? 'object-contain' : 'object-cover')} />
          ) : (
            <ImagePlus className="absolute inset-0 m-auto text-navy/25" size={20} aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input className="input" value={value ?? ''} placeholder="https://…" onChange={(event) => onChange(event.target.value || null)} />
          <div className="flex items-center gap-3">
            <label className={cn('cursor-pointer rounded-full bg-navy/5 px-3 py-1.5 text-xs font-semibold text-navy hover:bg-navy/10', busy && 'pointer-events-none opacity-50')}>
              {busy ? t('uploading') : t('upload')}
              <input
                type="file"
                accept={IMAGE_TYPES.join(',')}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void upload(file);
                }}
              />
            </label>
            {value ? (
              <button type="button" className="text-xs font-semibold text-red-600" onClick={() => onChange(null)}>
                {t('remove')}
              </button>
            ) : null}
          </div>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

/** One line per entry, for simple lists of short text. */
function LinesField({label, hint, value, onChange, max, maxLength}: {label: string; hint: string; value: string[]; onChange: (value: string[]) => void; max: number; maxLength: number}) {
  const [text, setText] = useState(value.join('\n'));
  useEffect(() => setText(value.join('\n')), [value]);
  return (
    <Field label={label} hint={hint}>
      <textarea
        className="input"
        rows={Math.min(Math.max(value.length + 1, 3), max + 1)}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() =>
          onChange(
            text
              .split('\n')
              .map((line) => line.trim().slice(0, maxLength))
              .filter(Boolean)
              .slice(0, max),
          )
        }
      />
    </Field>
  );
}

/* ───────────── the editor ───────────── */

function publicHref(slug: string) {
  return `/hubs/${slug.replace(/-/g, '_')}_hub`;
}

function problemList(error: unknown): string[] {
  if (!isApiError(error) || !error.issues?.length) return [];
  return error.issues.map((issue) => {
    const where = issue.loc.filter((part) => part !== 'body' && part !== 'content').map((part) => (typeof part === 'number' ? `#${part + 1}` : part)).join(' › ');
    return where ? `${where}: ${issue.msg.replace(/^Value error, /, '')}` : issue.msg;
  });
}

export function HubPageEditor({user}: {user: SessionUser}) {
  const t = useTranslations('HubPageEditor');
  const {toast, notify, dismiss} = useToast();
  const networkEditor = can(user, 'manage-hubs');
  const [hubs, setHubs] = useState<HubOut[]>([]);
  const [hubId, setHubId] = useState<number | null>(user.hubId ? Number(user.hubId) : null);
  const [page, setPage] = useState<HubPageEdit | null>(null);
  const [content, setContent] = useState<HubPageContent>(EMPTY_HUB_PAGE_CONTENT);
  const [slug, setSlug] = useState('');
  const [published, setPublished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  useEffect(() => {
    if (!networkEditor) return;
    void apiFetch<HubOut[]>(HUBS.list).then(setHubs).catch(() => setHubs([]));
  }, [networkEditor]);

  useEffect(() => {
    if (!hubId) return;
    const abort = new AbortController();
    setLoading(true);
    setError('');
    setProblems([]);
    apiFetch<HubPageEdit>(HUBS.page(hubId), {signal: abort.signal})
      .then((loaded) => {
        setPage(loaded);
        setContent({...EMPTY_HUB_PAGE_CONTENT, ...loaded.content});
        setSlug(loaded.slug);
        setPublished(loaded.is_published);
      })
      .catch((caught) => {
        if (abort.signal.aborted) return;
        setPage(null);
        setError(isApiError(caught) && caught.status === 403 ? t('notYourHub') : t('loadFailed'));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [hubId, t]);

  const set = <K extends keyof HubPageContent>(key: K) => (value: HubPageContent[K]) => setContent((current) => ({...current, [key]: value}));

  async function save() {
    if (!hubId) return;
    setSaving(true);
    setError('');
    setProblems([]);
    try {
      const saved = await apiFetch<HubPageEdit>(HUBS.page(hubId), {
        method: 'PUT',
        body: {slug: page?.can_change_slug ? slug : null, is_published: published, content},
      });
      setPage(saved);
      setContent({...EMPTY_HUB_PAGE_CONTENT, ...saved.content});
      setSlug(saved.slug);
      setPublished(saved.is_published);
      notify(saved.is_published ? t('savedPublished') : t('savedDraft'));
    } catch (caught) {
      const list = problemList(caught);
      setProblems(list);
      setError(isApiError(caught) && caught.status === 409 ? t('slugTaken') : list.length ? t('fixProblems') : t('saveFailed'));
      notify(t('saveFailed'), 'error');
    } finally {
      setSaving(false);
    }
  }

  const hubLabel = (hub: HubOut) => hub.hub_name ?? hub.name ?? hub.hub_city ?? `#${hub.id ?? hub._id}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-24">
      <PageHeader
        eyebrow={page?.hub.name ?? undefined}
        title={t('title')}
        body={t('body')}
        action={
          page?.exists && page.is_published ? (
            <Link href={publicHref(page.slug)} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-700 hover:underline">
              {t('viewPage')} <ExternalLink size={14} />
            </Link>
          ) : null
        }
      />

      {networkEditor ? (
        <Card>
          <Field label={t('chooseHub')}>
            <select className="input" value={hubId ?? ''} onChange={(event) => setHubId(event.target.value ? Number(event.target.value) : null)}>
              <option value="">—</option>
              {hubs.map((hub) => {
                const id = hub.id ?? hub._id;
                return id ? <option key={id} value={id}>{hubLabel(hub)}</option> : null;
              })}
            </select>
          </Field>
        </Card>
      ) : null}

      {!hubId ? <p className="rounded-xl bg-cyan-50 p-4 text-sm text-navy/70">{networkEditor ? t('pickHub') : t('noHub')}</p> : null}
      {error ? (
        <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          <p>{error}</p>
          {problems.length ? (
            <ul className="mt-2 list-disc pl-5">
              {problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
      {loading ? <p className="text-sm text-navy/55">{t('loading')}</p> : null}

      {page && hubId && !loading ? (
        <>
          <SectionCard title={t('statusTitle')} body={t('statusBody')}>
            <label className="flex items-center gap-3 text-sm font-medium text-navy">
              <input type="checkbox" className="h-4 w-4 accent-orange" checked={published} onChange={(event) => setPublished(event.target.checked)} />
              {t('published')}
            </label>
            {page.can_change_slug ? (
              <Field label={t('slug')} hint={t('slugHint', {path: publicHref(slug || 'city')})}>
                <TextInput value={slug} onChange={(value) => setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} max={80} />
              </Field>
            ) : (
              <p className="text-xs text-navy/55">{t('address', {path: publicHref(page.slug)})}</p>
            )}
          </SectionCard>

          <SectionCard title={t('heroTitle')} body={t('heroBody')}>
            <Field label={t('tagline')} hint={t('taglineHint')}>
              <TextInput value={content.tagline} onChange={set('tagline')} max={160} />
            </Field>
            <Field label={t('intro')}>
              <TextArea value={content.intro} onChange={set('intro')} max={600} rows={3} />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1].map((index) => (
                <ImageField
                  key={index}
                  label={t('heroImage', {number: index + 1})}
                  value={content.hero_images[index] ?? null}
                  hubId={hubId}
                  t={t}
                  onChange={(value) => {
                    const next = [...content.hero_images];
                    if (value) next[index] = value;
                    else next.splice(index, 1);
                    set('hero_images')(next.filter(Boolean));
                  }}
                />
              ))}
            </div>
            <Field label={t('video')} hint={t('videoHint')}>
              <TextInput value={content.video_url ?? ''} onChange={(value) => set('video_url')(value || null)} max={2048} placeholder="https://www.youtube.com/watch?v=…" />
            </Field>
          </SectionCard>

          <SectionCard title={t('statsTitle')} body={t('statsBody')}>
            <ListEditor
              items={content.stats}
              onChange={set('stats')}
              max={6}
              blank={() => ({value: '', label: ''})}
              addLabel={t('addStat')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('statValue')}><TextInput value={item.value} onChange={(value) => update({value})} max={20} placeholder="460+" /></Field>
                  <Field label={t('statLabel')}><TextInput value={item.label} onChange={(label) => update({label})} max={80} /></Field>
                </>
              )}
            />
          </SectionCard>

          <SectionCard title={t('aboutTitle')}>
            <Field label={t('mission')}><TextArea value={content.mission} onChange={set('mission')} max={1500} /></Field>
            <Field label={t('whatWeDo')}><TextArea value={content.what_we_do} onChange={set('what_we_do')} max={1500} /></Field>
            <LinesField label={t('scope')} hint={t('onePerLine', {max: 12})} value={content.scope} onChange={set('scope')} max={12} maxLength={80} />
            <p className="text-xs font-medium text-navy/65">{t('themes')}</p>
            <ListEditor
              items={content.themes}
              onChange={set('themes')}
              max={6}
              blank={() => ({title: '', body: null})}
              addLabel={t('addTheme')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('itemTitle')}><TextInput value={item.title} onChange={(title) => update({title})} max={80} placeholder={t('themePlaceholder')} /></Field>
                  <Field label={t('itemBody')}><TextInput value={item.body ?? ''} onChange={(body) => update({body: body || null})} max={400} /></Field>
                </>
              )}
            />
            <fieldset>
              <legend className="text-xs font-medium text-navy/65">{t('sdgs')}</legend>
              <div className="mt-2 grid grid-cols-6 gap-2 sm:grid-cols-9">
                {Array.from({length: 17}, (_, i) => i + 1).map((goal) => {
                  const checked = content.sdgs.includes(goal);
                  return (
                    <label key={goal} className={cn('flex cursor-pointer items-center justify-center rounded-lg border py-2 text-sm font-semibold', checked ? 'border-navy bg-navy text-white' : 'border-navy/15 text-navy hover:bg-navy/5')}>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() => set('sdgs')(checked ? content.sdgs.filter((g) => g !== goal) : [...content.sdgs, goal].sort((a, b) => a - b))}
                      />
                      {goal}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </SectionCard>

          <SectionCard title={t('activitiesTitle')} body={t('activitiesBody')}>
            <ListEditor
              items={content.activities}
              onChange={set('activities')}
              max={8}
              blank={() => ({title: '', body: ''})}
              addLabel={t('addActivity')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('itemTitle')}><TextInput value={item.title} onChange={(title) => update({title})} max={120} /></Field>
                  <Field label={t('itemBody')}><TextArea value={item.body} onChange={(body) => update({body})} max={600} rows={3} /></Field>
                </>
              )}
            />
          </SectionCard>

          <SectionCard title={t('highlightsTitle')} body={t('highlightsBody')}>
            <ListEditor
              items={content.highlights}
              onChange={set('highlights')}
              max={8}
              blank={() => ({title: '', body: '', image_url: null, link_url: null})}
              addLabel={t('addHighlight')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('itemTitle')}><TextInput value={item.title} onChange={(title) => update({title})} max={120} /></Field>
                  <Field label={t('itemBody')}><TextArea value={item.body} onChange={(body) => update({body})} max={400} rows={3} /></Field>
                  <ImageField label={t('image')} value={item.image_url} onChange={(image_url) => update({image_url})} hubId={hubId} t={t} />
                  <Field label={t('link')} hint={t('optional')}><TextInput value={item.link_url ?? ''} onChange={(value) => update({link_url: value || null})} max={2048} placeholder="https://…" /></Field>
                </>
              )}
            />
          </SectionCard>

          <SectionCard title={t('peopleTitle')} body={t('peopleBody')}>
            <Field label={t('peopleIntro')}><TextArea value={content.people_intro} onChange={set('people_intro')} max={600} rows={3} /></Field>
            <p className="text-xs font-medium text-navy/65">{t('fallbackTitle')}</p>
            <p className="-mt-2 text-[11px] text-navy/45">{t('fallbackHint')}</p>
            <ListEditor
              items={content.coordinators_fallback}
              onChange={set('coordinators_fallback')}
              max={6}
              blank={() => ({name: '', role: '', bio: '', photo_url: null})}
              addLabel={t('addPerson')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('name')}><TextInput value={item.name} onChange={(name) => update({name})} max={120} /></Field>
                  <Field label={t('role')}><TextInput value={item.role} onChange={(role) => update({role})} max={120} /></Field>
                  <Field label={t('bio')}><TextArea value={item.bio} onChange={(bio) => update({bio})} max={600} rows={3} /></Field>
                  <ImageField label={t('photo')} value={item.photo_url} onChange={(photo_url) => update({photo_url})} hubId={hubId} t={t} />
                </>
              )}
            />
          </SectionCard>

          <SectionCard title={t('partnersTitle')} body={t('partnersBody')}>
            <ListEditor
              items={content.partners}
              onChange={set('partners')}
              max={24}
              blank={() => ({name: '', kind: 'partner' as const, logo_url: null, url: null})}
              addLabel={t('addPartner')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('name')}><TextInput value={item.name} onChange={(name) => update({name})} max={120} /></Field>
                  <Field label={t('kind')}>
                    <select className="input" value={item.kind} onChange={(event) => update({kind: event.target.value as 'partner' | 'donor'})}>
                      <option value="partner">{t('kindPartner')}</option>
                      <option value="donor">{t('kindDonor')}</option>
                    </select>
                  </Field>
                  <ImageField label={t('logo')} value={item.logo_url} onChange={(logo_url) => update({logo_url})} hubId={hubId} kind="logo" t={t} />
                  <Field label={t('website')} hint={t('optional')}><TextInput value={item.url ?? ''} onChange={(value) => update({url: value || null})} max={2048} placeholder="https://…" /></Field>
                </>
              )}
            />
          </SectionCard>

          <SectionCard title={t('findTitle')}>
            <LinesField label={t('addressLines')} hint={t('onePerLine', {max: 4})} value={content.address_lines} onChange={set('address_lines')} max={4} maxLength={160} />
            <Field label={t('mapLink')} hint={t('optional')}>
              <TextInput value={content.map_url ?? ''} onChange={(value) => set('map_url')(value || null)} max={2048} placeholder="https://maps.google.com/…" />
            </Field>
            <ImageField label={t('locationImage')} value={content.location_image} onChange={set('location_image')} hubId={hubId} t={t} />
            <p className="text-xs font-medium text-navy/65">{t('socials')}</p>
            <ListEditor
              items={content.socials}
              onChange={set('socials')}
              max={10}
              blank={() => ({label: '', url: ''})}
              addLabel={t('addSocial')}
              t={t}
              render={(item, update) => (
                <>
                  <Field label={t('socialLabel')}><TextInput value={item.label} onChange={(label) => update({label})} max={60} placeholder="Instagram @…" /></Field>
                  <Field label={t('link')}><TextInput value={item.url} onChange={(url) => update({url})} max={2048} placeholder="https://…" /></Field>
                </>
              )}
            />
            <Field label={t('radioNote')} hint={t('optional')}><TextInput value={content.radio_note} onChange={set('radio_note')} max={200} /></Field>
            <ImageField label={t('ctaImage')} value={content.cta_image} onChange={set('cta_image')} hubId={hubId} t={t} />
          </SectionCard>

          <div className="sticky bottom-4 z-10 flex items-center justify-between gap-4 rounded-2xl border border-navy/10 bg-white/95 p-4 shadow-lg backdrop-blur">
            <p className="text-xs text-navy/55">
              {page.updated_at ? t('lastSaved', {date: new Date(page.updated_at).toLocaleString()}) : t('notSaved')}
            </p>
            <PrimaryButton onClick={() => void save()} disabled={saving}>
              {saving ? t('saving') : published ? t('saveAndPublish') : t('saveDraft')}
            </PrimaryButton>
          </div>
        </>
      ) : null}
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
