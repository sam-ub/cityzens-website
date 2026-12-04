'use client';

import {useState} from 'react';
import {AlertTriangle, Check, Link2, MapPin, Sparkles, X} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {pm25Band} from '@/lib/aqi';
import {OBSERVATION_COLORS} from '@/lib/observation-icons';
import {cn} from '@/lib/utils';
import {
  DECEMBER,
  fmt1,
  rampColor,
  signed1,
  rangeFor,
  type ColourScale,
  type FeatureCount,
  type Insight,
  type Layer,
  type LayerImages,
  type Overview,
  type Report,
  type SiteSummary,
  type TempLayer,
} from '@/lib/detty-december';
import {AreaAnimation} from './AreaAnimation';
import {MonthlyBars, YearChart, monthLabel} from './charts';

export type ReportLoad =
  | {status: 'idle'}
  | {status: 'loading'; name: string | null}
  | {status: 'error'; message: string}
  | {status: 'ready'; report: Report};

export type InsightLoad =
  | {status: 'idle'}
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'ready'; insight: Insight};

type YearControls = {
  images: LayerImages;
  layer: Layer;
  onLayer: (layer: Layer) => void;
  scale: ColourScale;
  yearIndex: number;
  playing: boolean;
  onTogglePlay: () => void;
  onPickYear: (index: number) => void;
};

const SECTION = 'border-t border-navy/10 px-5 py-5';
const H3 = 'text-[13px] font-bold uppercase tracking-[0.08em] text-navy/60';

// ---------------------------------------------------------------- figures

function Stat({label, value, sub, swatch}: {label: string; value: string; sub?: string; swatch?: string}) {
  return (
    <div className="rounded-xl bg-[#f4f7fb] p-3">
      <div className="text-[11px] font-semibold text-navy/60">{label}</div>
      <div className="mt-1 flex items-center gap-1.5 text-xl font-bold tabular-nums text-navy">
        {swatch ? <span aria-hidden className="h-3 w-3 rounded-full" style={{background: swatch}} /> : null}
        {value}
      </div>
      {sub ? <div className="mt-0.5 text-[11px] leading-snug text-navy/60">{sub}</div> : null}
    </div>
  );
}

function latest(layer: TempLayer) {
  for (let i = layer.years.length - 1; i >= 0; i--) {
    const year = layer.years[i];
    if (year) return year;
  }
  return null;
}

function KeyFigures({report, images, scale}: {report: Report; images: LayerImages; scale: ColourScale}) {
  const t = useTranslations('DettyDecember.report');
  const lst = latest(report.lst);
  const air = latest(report.air);
  const site = report.sites[0];
  return (
    <div className="grid grid-cols-2 gap-2">
      {lst ? (
        <Stat
          label={t('stat.lst', {year: lst.year})}
          value={`${fmt1(lst.mean)}°C`}
          swatch={rampColor(lst.mean, rangeFor(images, 'lst', images.years.indexOf(lst.year), scale), images.stops)}
          sub={t('stat.vsLagos', {diff: signed1(lst.vs_lagos)})}
        />
      ) : null}
      {air ? (
        <Stat
          label={t('stat.air', {year: air.year})}
          value={`${fmt1(air.mean)}°C`}
          swatch={rampColor(air.mean, rangeFor(images, 'air', images.years.indexOf(air.year), scale), images.stops)}
          sub={t('stat.vsLagos', {diff: signed1(air.vs_lagos)})}
        />
      ) : null}
      {lst ? (
        <Stat
          label={t('stat.hotterThan')}
          value={`${Math.round(lst.share_of_lagos_cooler * 100)}%`}
          sub={
            report.lst.rank_latest
              ? t('stat.rank', {rank: report.lst.rank_latest.rank, of: report.lst.rank_latest.of})
              : t('stat.ofLagos')
          }
        />
      ) : null}
      {site && site.pm25_mean != null ? (
        <Stat
          label={report.sites_scope === 'inside' ? t('stat.pmInside') : t('stat.pmNearby')}
          value={`${fmt1(site.pm25_mean)}`}
          swatch={pm25Band(site.pm25_mean).color}
          sub={`µg/m³ · ${site.name}`}
        />
      ) : (
        <Stat label={t('stat.pmNearby')} value="–" sub={t('stat.noMonitor')} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- AI explanation

function InsightBlock({load, onRetry}: {load: InsightLoad; onRetry: () => void}) {
  const t = useTranslations('DettyDecember.report');
  if (load.status === 'idle') return null;
  return (
    <section className="mx-5 mt-4 rounded-2xl border border-cyan/30 bg-cyan-50 p-4" aria-live="polite">
      <div className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-cyan-700">
        <Sparkles size={14} aria-hidden />
        {t('insight.title')}
      </div>
      {load.status === 'loading' ? (
        <div className="mt-3 space-y-2" aria-label={t('insight.loading')}>
          <div className="h-3.5 w-11/12 animate-pulse rounded bg-cyan-100" />
          <div className="h-3 w-full animate-pulse rounded bg-cyan-100" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-cyan-100" />
          <p className="pt-1 text-[11px] text-navy/55">{t('insight.loading')}</p>
        </div>
      ) : load.status === 'error' ? (
        <div className="mt-2 text-[13px] text-navy/75">
          {load.message}{' '}
          <button type="button" onClick={onRetry} className="font-semibold text-cyan-700 underline">
            {t('insight.retry')}
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-3 text-[13.5px] leading-relaxed text-navy/85">
          <p className="text-[15px] font-semibold leading-snug text-navy">{load.insight.headline}</p>
          {load.insight.sections.map((section) => (
            <div key={section.title}>
              <h4 className="text-[13px] font-bold text-navy">{section.title}</h4>
              <p className="mt-0.5">{section.body}</p>
            </div>
          ))}
          {load.insight.caveats.length ? (
            <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-navy/65">
              {load.insight.caveats.map((caveat) => (
                <li key={caveat}>{caveat}</li>
              ))}
            </ul>
          ) : null}
          <p className="text-[11px] text-navy/50">
            {load.insight.source === 'ai' ? t('insight.byAi') : t('insight.byTemplate')}
          </p>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- temperature

function TemperatureSection({report, controls}: {report: Report; controls: YearControls}) {
  const t = useTranslations('DettyDecember');
  const layer = report[controls.layer];
  const years = controls.images.years;
  const current = layer.years[controls.yearIndex];
  return (
    <section className={SECTION}>
      <div className="flex items-center justify-between gap-3">
        <h3 className={H3}>{t('report.temperature')}</h3>
        <div className="flex rounded-full bg-navy/5 p-0.5 text-[12px] font-semibold" role="group" aria-label={t('controls.layer')}>
          {(['lst', 'air'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={controls.layer === key}
              onClick={() => controls.onLayer(key)}
              className={cn('min-h-[32px] rounded-full px-3', controls.layer === key ? 'bg-white text-navy shadow-sm' : 'text-navy/60')}
            >
              {t(`layers.${key}.short`)}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3">
        <AreaAnimation
          area={report.area}
          images={controls.images}
          layer={controls.layer}
          scale={controls.scale}
          yearIndex={controls.yearIndex}
          playing={controls.playing}
          onTogglePlay={controls.onTogglePlay}
          onPickYear={controls.onPickYear}
        />
      </div>
      <p className="mt-3 text-[13px] leading-snug text-navy/80">
        {current
          ? t('report.yearLine', {
              year: current.year,
              mean: fmt1(current.mean),
              diff: signed1(current.vs_lagos),
              min: fmt1(current.min),
              max: fmt1(current.max),
            })
          : t('report.noCoverage')}
      </p>
      <div className="mt-3">
        <YearChart
          years={years}
          highlight={controls.yearIndex}
          onPickYear={controls.onPickYear}
          unit="°C"
          minSpan={controls.layer === 'lst' ? 2 : 0.4}
          ariaLabel={t('report.chartLabel', {name: report.area.name})}
          series={[
            {label: report.area.name, color: '#F3722E', values: layer.years.map((y) => y?.mean ?? null)},
            {label: t('report.lagosAverage'), color: '#011343', dashed: true, values: layer.years.map((y) => y?.lagos_mean ?? null)},
          ]}
        />
      </div>
      <p className="mt-2 text-[11px] leading-snug text-navy/55">
        {controls.layer === 'lst' ? t('layers.lst.note') : t('layers.air.note')}
        {layer.single_cell ? ` ${t('report.singleCell', {m: layer.cell_m})}` : ''}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------- air quality

function SiteCard({site, selected, onSelect}: {site: SiteSummary; selected: boolean; onSelect: () => void}) {
  const t = useTranslations('DettyDecember.report');
  const band = site.pm25_mean != null ? pm25Band(site.pm25_mean) : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'w-full rounded-xl border p-3 text-left transition',
        selected ? 'border-navy/40 bg-white shadow-sm' : 'border-navy/10 bg-[#f8fafc] hover:border-navy/25',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-navy">{site.name}</div>
          <div className="text-[11px] text-navy/55">
            {site.inside ? t('air.inside') : t('air.away', {km: fmt1(site.distance_km)})} · {t('air.days', {days: site.days})}
          </div>
        </div>
        {band ? (
          <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums" style={{background: band.tint, color: band.text}}>
            {fmt1(site.pm25_mean)}
          </span>
        ) : null}
      </div>
      {site.unusual ? (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-orange-800">
          <AlertTriangle size={12} aria-hidden /> {t('air.unusual')}
        </div>
      ) : null}
    </button>
  );
}

function AirSection({report}: {report: Report}) {
  const t = useTranslations('DettyDecember.report');
  const locale = useLocale();
  const [picked, setPicked] = useState(0);
  const site = report.sites[Math.min(picked, report.sites.length - 1)];
  return (
    <section className={SECTION}>
      <h3 className={H3}>{t('air.title')}</h3>
      {report.sites_scope === 'none' || !site ? (
        <p className="mt-2 text-[13px] text-navy/70">{t('air.none')}</p>
      ) : (
        <>
          <p className="mt-1 text-[12px] text-navy/60">{report.sites_scope === 'inside' ? t('air.scopeInside') : t('air.scopeNearby')}</p>
          <div className="mt-3 space-y-2">
            {report.sites.map((s, i) => (
              <SiteCard key={s.id} site={s} selected={s.id === site.id} onSelect={() => setPicked(i)} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-orange-50 p-2">
              <div className="text-[10.5px] font-semibold text-orange-900">{monthLabel(DECEMBER, locale, true)}</div>
              <div className="text-lg font-bold tabular-nums text-navy">{fmt1(site.december_pm25)}</div>
            </div>
            <div className="rounded-xl bg-[#f4f7fb] p-2">
              <div className="text-[10.5px] font-semibold text-navy/60">{t('air.otherMonths')}</div>
              <div className="text-lg font-bold tabular-nums text-navy">{fmt1(site.rest_pm25)}</div>
            </div>
            <div className="rounded-xl bg-[#f4f7fb] p-2">
              <div className="text-[10.5px] font-semibold text-navy/60">{t('air.daysOver')}</div>
              <div className="text-lg font-bold tabular-nums text-navy">
                {site.days_over_who_pm25}
                <span className="text-[11px] font-semibold text-navy/50">/{site.days}</span>
              </div>
            </div>
          </div>
          <div className="mt-3">
            <MonthlyBars
              months={site.monthly}
              who={report.who_pm25}
              locale={locale}
              ariaLabel={t('air.chartLabel', {name: site.name})}
              whoLabel={t('air.whoLine', {value: report.who_pm25})}
            />
          </div>
          <p className="mt-1 text-[11px] leading-snug text-navy/55">{t('air.note', {pm25: report.who_pm25, pm10: report.who_pm10})}</p>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- observations

function ObservationSection({report, onShow}: {report: Report; onShow: (positive: string[], negative: string[]) => void}) {
  const t = useTranslations('DettyDecember.report');
  const o = report.observations;
  if (!o) return null;
  const list = (items: FeatureCount[], color: string) =>
    items.length === 0 ? (
      <li className="text-[12.5px] text-navy/45">–</li>
    ) : items.slice(0, 6).map((f) => (
      <li key={f.key} className="flex items-center gap-2 text-[12.5px] text-navy/80">
        <span aria-hidden className="h-2 w-2 rounded-full" style={{background: color}} />
        <span className="flex-1">{f.label}</span>
        <span className="font-semibold tabular-nums text-navy/60">{f.count}</span>
      </li>
    ));
  return (
    <section className={SECTION}>
      <h3 className={H3}>{t('obs.title')}</h3>
      {o.total === 0 ? (
        <p className="mt-2 text-[13px] text-navy/70">{t('obs.none')}</p>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-navy/75">{t('obs.count', {count: o.total})}</p>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1 text-[11px] font-semibold text-navy/60">{t('obs.positive')}</div>
              <ul className="space-y-1">{list(o.positive, OBSERVATION_COLORS.positive)}</ul>
            </div>
            <div>
              <div className="mb-1 text-[11px] font-semibold text-navy/60">{t('obs.negative')}</div>
              <ul className="space-y-1">{list(o.negative, OBSERVATION_COLORS.negative)}</ul>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onShow(o.positive.map((f) => f.key), o.negative.map((f) => f.key))}
            className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-navy/15 px-3 text-[12.5px] font-semibold text-navy hover:bg-navy/5"
          >
            <MapPin size={14} aria-hidden /> {t('obs.show')}
          </button>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Lagos overview (nothing chosen yet)

function LagosOverview({overview, controls, onPickLga}: {overview: Overview; controls: YearControls; onPickLga: (id: string) => void}) {
  const t = useTranslations('DettyDecember');
  const latestRange = rangeFor(controls.images, 'lst', controls.images.years.length - 1, controls.scale);
  const ranked = overview.lgas.filter((l) => l.lst_latest != null).sort((a, b) => b.lst_latest! - a.lst_latest!);
  const latestYear = overview.years[overview.years.length - 1];
  const sites = overview.sites
    .filter((s) => s.pm25_mean != null && s.lat != null && !s.unusual)
    .sort((a, b) => b.pm25_mean! - a.pm25_mean!);
  const row = (l: Overview['lgas'][number]) => (
    <li key={l.id}>
      <button
        type="button"
        onClick={() => onPickLga(l.id)}
        className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] text-navy hover:bg-navy/5"
      >
        <span aria-hidden className="h-3 w-3 rounded-sm" style={{background: rampColor(l.lst_latest!, latestRange, controls.images.stops)}} />
        <span className="flex-1">{l.name}</span>
        <span className="font-semibold tabular-nums">{fmt1(l.lst_latest)}°C</span>
      </button>
    </li>
  );
  return (
    <div className="pb-6">
      <div className="px-5 pt-5">
        <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-orange">{t('overview.eyebrow')}</p>
        <h2 className="mt-1 text-xl font-bold leading-tight text-navy">{t('overview.title')}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-navy/75">{t('overview.intro')}</p>
      </div>
      <section className={cn(SECTION, 'mt-4')}>
        <h3 className={H3}>{t('overview.lagosTitle')}</h3>
        <div className="mt-3">
          <YearChart
            years={overview.years}
            highlight={controls.yearIndex}
            onPickYear={controls.onPickYear}
            unit="°C"
            minSpan={1}
            ariaLabel={t('overview.lagosTitle')}
            series={[
              {label: t('layers.lst.short'), color: '#F3722E', values: overview.lagos.map((y) => y.lst_mean)},
              {label: t('layers.air.short'), color: '#25A9E0', values: overview.lagos.map((y) => y.air_mean)},
            ]}
          />
        </div>
        <p className="mt-2 text-[11px] leading-snug text-navy/55">{t('overview.snapshotNote')}</p>
      </section>
      <section className={SECTION}>
        <h3 className={H3}>{t('overview.hottest', {year: latestYear})}</h3>
        <ol className="mt-2 space-y-0.5">{ranked.slice(0, 5).map(row)}</ol>
        <h3 className={cn(H3, 'mt-4')}>{t('overview.coolest', {year: latestYear})}</h3>
        <ol className="mt-2 space-y-0.5">{ranked.slice(-5).reverse().map(row)}</ol>
      </section>
      {sites.length ? (
        <section className={SECTION}>
          <h3 className={H3}>{t('overview.monitors')}</h3>
          <p className="mt-1 text-[12px] text-navy/60">{t('overview.monitorsNote', {count: overview.sites.length})}</p>
          <ul className="mt-2 space-y-1">
            {sites.slice(0, 5).map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-[13px] text-navy">
                <span aria-hidden className="h-3 w-3 rounded-full" style={{background: pm25Band(s.pm25_mean!).color}} />
                <span className="flex-1">{s.name}</span>
                <span className="font-semibold tabular-nums">{fmt1(s.pm25_mean)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="px-5 text-[12.5px] text-navy/60">{t('overview.cta')}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the panel

export function ReportPanel({
  load,
  insight,
  overview,
  controls,
  shareUrl,
  onClose,
  onRetry,
  onRetryInsight,
  onPickLga,
  onShowObservations,
}: {
  load: ReportLoad;
  insight: InsightLoad;
  overview: Overview | null;
  controls: YearControls | null;
  shareUrl: string | null;
  onClose: () => void;
  onRetry: () => void;
  onRetryInsight: () => void;
  onPickLga: (id: string) => void;
  onShowObservations: (positive: string[], negative: string[]) => void;
}) {
  const t = useTranslations('DettyDecember');
  const [copied, setCopied] = useState(false);

  if (load.status === 'idle') {
    return overview && controls ? <LagosOverview overview={overview} controls={controls} onPickLga={onPickLga} /> : <PanelSkeleton />;
  }
  if (load.status === 'loading') {
    return (
      <div className="p-5" aria-live="polite">
        <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-orange">{t('report.eyebrow')}</p>
        <h2 className="mt-1 text-xl font-bold text-navy">{load.name ?? t('report.loadingTitle')}</h2>
        <p className="mt-2 text-[13px] text-navy/60">{t('report.loading')}</p>
        <PanelSkeleton />
      </div>
    );
  }
  if (load.status === 'error') {
    return (
      <div className="p-5" role="alert">
        <h2 className="text-lg font-bold text-navy">{t('report.errorTitle')}</h2>
        <p className="mt-2 text-[13.5px] text-navy/75">{load.message}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onRetry} className="min-h-[40px] rounded-full bg-navy px-4 text-sm font-semibold text-white">
            {t('report.retry')}
          </button>
          <button type="button" onClick={onClose} className="min-h-[40px] rounded-full border border-navy/15 px-4 text-sm font-semibold text-navy">
            {t('report.close')}
          </button>
        </div>
      </div>
    );
  }

  const {report} = load;
  const area = report.area;
  const copy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t('report.copyPrompt'), shareUrl);
    }
  };

  return (
    <article className="pb-6" aria-labelledby="dd-report-title">
      <header className="flex items-start gap-3 px-5 pt-5">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-orange">{t(`kinds.${area.kind}`)}</p>
          <h2 id="dd-report-title" className="mt-1 text-xl font-bold leading-tight text-navy">
            {area.name}
          </h2>
          <p className="mt-1 text-[12px] text-navy/60">
            {t('report.size', {km2: area.area_km2 < 10 ? area.area_km2.toFixed(2) : area.area_km2.toFixed(0)})}
            {area.radius_m ? ` · ${t('report.radius', {m: area.radius_m})}` : ''}
            {area.share_in_lagos < 0.98 ? ` · ${t('report.partly', {pct: Math.round(area.share_in_lagos * 100)})}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {shareUrl ? (
            <button
              type="button"
              onClick={copy}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-navy/15 text-navy hover:bg-navy/5"
              aria-label={copied ? t('report.copied') : t('report.share')}
              title={copied ? t('report.copied') : t('report.share')}
            >
              {copied ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-navy/15 text-navy hover:bg-navy/5"
            aria-label={t('report.close')}
            title={t('report.close')}
          >
            <X size={16} aria-hidden />
          </button>
        </div>
      </header>
      {controls ? (
        <div className="mt-4 px-5">
          <KeyFigures report={report} images={controls.images} scale={controls.scale} />
        </div>
      ) : null}
      <InsightBlock load={insight} onRetry={onRetryInsight} />
      {controls ? <TemperatureSection report={report} controls={controls} /> : null}
      <AirSection key={area.id ?? area.name} report={report} />
      <ObservationSection report={report} onShow={onShowObservations} />
      <p className="px-5 pt-2 text-[11px] leading-snug text-navy/50">{t('report.sources')}</p>
    </article>
  );
}

function PanelSkeleton() {
  return (
    <div className="space-y-3 p-5" aria-hidden>
      <div className="grid grid-cols-2 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-navy/5" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-xl bg-navy/5" />
      <div className="h-24 animate-pulse rounded-xl bg-navy/5" />
    </div>
  );
}
