/**
 * Public partner catalog for the homepage sponsor strip.
 * Failures resolve to an empty list so the page still renders.
 */
import {apiFetch, PARTNERS, type PartnerOut} from '@/lib/api';

export type PublicPartner = {
  id: number;
  name: string;
  websiteUrl: string | null;
  logoUrl: string | null;
};

export async function getPublicPartners(): Promise<PublicPartner[]> {
  try {
    const partners = await apiFetch<PartnerOut[]>(PARTNERS.list, {
      next: {revalidate: 60},
    });
    return partners.map((partner) => ({
      id: partner.id,
      name: partner.name,
      websiteUrl: partner.website_url,
      logoUrl: partner.logo_url,
    }));
  } catch (error) {
    console.error('[public-partners] failed to load partners', error);
    return [];
  }
}
