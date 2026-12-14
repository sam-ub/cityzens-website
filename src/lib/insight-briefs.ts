/**
 * Hub insight briefs: PDFs shown on a hub's page. Admins upload them in the
 * dashboard under "Insight briefs".
 */
import {apiFetch, CLIENT_API_BASE, INSIGHT_BRIEFS, type InsightBriefOut} from '@/lib/api';

/** A hub's briefs, oldest first. An empty list if there are none or the API is down. */
export async function getInsightBriefs(hubSlug: string): Promise<InsightBriefOut[]> {
  try {
    return await apiFetch<InsightBriefOut[]>(
      `${INSIGHT_BRIEFS.list}?hub=${encodeURIComponent(hubSlug)}`,
      {next: {revalidate: 120}},
    );
  } catch (error) {
    console.error('[insight-briefs] could not load briefs', hubSlug, error);
    return [];
  }
}

/** The browser link for a brief. The API redirects it to the PDF. */
export function insightBriefHref(briefId: number, download = false): string {
  return `${CLIENT_API_BASE}${INSIGHT_BRIEFS.file(briefId, download)}`;
}

export function formatFileSize(bytes: number, locale: string): string {
  // "2.5 MB" in English, "2,5 Mo" in French.
  const unit = (name: 'megabyte' | 'kilobyte') =>
    new Intl.NumberFormat(locale, {style: 'unit', unit: name, unitDisplay: 'short', maximumFractionDigits: 1});
  if (bytes >= 1024 * 1024) return unit('megabyte').format(bytes / (1024 * 1024));
  return unit('kilobyte').format(Math.max(1, Math.round(bytes / 1024)));
}
