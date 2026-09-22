/**
 * Single access point for all page content.
 *
 * Everything is async and returns the same shapes a real API would, so
 * moving off the local data files means rewriting only this file — the
 * components never change.
 *
 * When the CMS lands, replace each body with a fetch:
 *   const res = await fetch(`${process.env.API_URL}/hubs`, { next: { revalidate: 300 } });
 *   return res.json();
 */

import {hubs, hubStats} from '@/data/hubs';
import {activations, projects} from '@/data/projects';
import * as en from '@/data/content';
import * as es from '@/data/content.es';
import * as fr from '@/data/content.fr';
import {apiFetch, STORIES, type Story} from '@/lib/api';
import type {Locale} from '@/i18n/routing';
import type {
  Hub,
  HeroBeat,
  CycleStage,
  WhoWeAreSlide,
  ImpactStat,
  Testimonial,
  EventItem,
  Activation,
  Project,
  Person,
  Post,
} from '@/data/types';

type LocalizedContent = {
  heroBeats: HeroBeat[];
  cycleStages: CycleStage[];
  whoWeAreStatement: string;
  whoWeAreSlides: WhoWeAreSlide[];
  impactStats: ImpactStat[];
  testimonials: Testimonial[];
  events: EventItem[];
  people: Person[];
  posts: Post[];
};

const content: Record<Locale, LocalizedContent> = {en, es, fr};

const countryNames: Record<Locale, Record<string, string>> = {
  en: {},
  es: {
    'South Africa': 'Sudáfrica',
    Colombia: 'Colombia',
    Nigeria: 'Nigeria',
    Ghana: 'Ghana',
    Kenya: 'Kenia',
    Botswana: 'Botsuana',
    Madagascar: 'Madagascar',
    'Sierra Leone': 'Sierra Leona',
    Thailand: 'Tailandia',
    Uganda: 'Uganda',
    Ethiopia: 'Etiopía'
  },
  fr: {
    'South Africa': 'Afrique du Sud',
    Colombia: 'Colombie',
    Nigeria: 'Nigeria',
    Ghana: 'Ghana',
    Kenya: 'Kenya',
    Botswana: 'Botswana',
    Madagascar: 'Madagascar',
    'Sierra Leone': 'Sierra Leone',
    Thailand: 'Thaïlande',
    Uganda: 'Ouganda',
    Ethiopia: 'Éthiopie'
  }
};

const cityNames: Record<Locale, Record<string, string>> = {
  en: {},
  es: {
    Johannesburg: 'Johannesburgo',
    'Cape Town': 'Ciudad del Cabo',
    Bogota: 'Bogotá',
    'Addis Ababa': 'Addis Abeba'
  },
  fr: {
    'Cape Town': 'Le Cap',
    Bogota: 'Bogotá',
    'Addis Ababa': 'Addis-Abeba'
  }
};

export async function getHubs(locale: Locale = 'en'): Promise<Hub[]> {
  return hubs
    .map((hub) => {
      if (hub.status === 'coming') {
        return {
          ...hub,
          city:
            locale === 'es'
              ? 'Próximamente'
              : locale === 'fr'
                ? 'À venir'
                : hub.city,
          name:
            locale === 'es'
              ? `Centro ${hub.name.split(' ')[1]}`
              : locale === 'fr'
                ? `Pôle ${hub.name.split(' ')[1]}`
                : hub.name
        };
      }

      const city = cityNames[locale][hub.city] ?? hub.city;
      return {
        ...hub,
        city,
        name:
          locale === 'es'
            ? `Centro de ${city}`
            : locale === 'fr'
              ? `Pôle de ${city}`
              : hub.name,
        country: countryNames[locale][hub.country] ?? hub.country
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

export async function getHubStats() {
  return hubStats;
}

export async function getHeroBeats(locale: Locale = 'en'): Promise<HeroBeat[]> {
  return content[locale].heroBeats;
}

export async function getCycleStages(locale: Locale = 'en'): Promise<CycleStage[]> {
  return content[locale].cycleStages;
}

export async function getWhoWeAreStatement(locale: Locale = 'en'): Promise<string> {
  return content[locale].whoWeAreStatement;
}

export async function getWhoWeAreSlides(locale: Locale = 'en'): Promise<WhoWeAreSlide[]> {
  return content[locale].whoWeAreSlides;
}

export async function getImpactStats(locale: Locale = 'en'): Promise<ImpactStat[]> {
  return content[locale].impactStats;
}

export async function getTestimonials(locale: Locale = 'en'): Promise<Testimonial[]> {
  return content[locale].testimonials;
}

export async function getEvents(
  locale: Locale = 'en',
  limit?: number
): Promise<EventItem[]> {
  const sorted = [...content[locale].events].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  return limit == null ? sorted : sorted.slice(0, limit);
}

export async function getUpcomingEvents(
  locale: Locale = 'en',
  limit = 8
): Promise<EventItem[]> {
  return getEvents(locale, limit);
}

export async function getProjects(limit?: number): Promise<Project[]> {
  const sorted = [...projects].sort((a, b) => {
    const statusOrder = {live: 0, upcoming: 1, completed: 2};
    const statusDifference = statusOrder[a.status] - statusOrder[b.status];
    return statusDifference || b.startDate.localeCompare(a.startDate);
  });
  return limit == null ? sorted : sorted.slice(0, limit);
}

export async function getProject(slug: string): Promise<Project | undefined> {
  return projects.find((project) => project.slug === slug);
}

export async function getActivations(limit?: number): Promise<Activation[]> {
  const sorted = [...activations].sort((a, b) => a.date.localeCompare(b.date));
  return limit == null ? sorted : sorted.slice(0, limit);
}

export async function getPeople(locale: Locale = 'en'): Promise<Person[]> {
  return content[locale].people;
}

export async function getPosts(locale: Locale = 'en', limit = 3): Promise<Post[]> {
  void locale;
  try {
    const stories = await apiFetch<Story[]>(`${STORIES.list}?limit=${limit}`);
    return stories.map((story) => ({
      id: String(story.id),
      category: story.location || 'Lived experience',
      title: story.title,
      excerpt: story.body.length > 140 ? `${story.body.slice(0, 137)}…` : story.body,
      href: `/blog/${story.slug}`,
      image: story.photos[0]?.url || '',
    }));
  } catch {
    return [];
  }
}
