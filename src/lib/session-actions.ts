'use server';

import {revalidatePath} from 'next/cache';
import {cookies} from 'next/headers';
import {DEMO_PERSONAS, PERSONA_COOKIE} from '@/data/dashboard';
import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {clearSession} from '@/lib/auth';

/**
 * Prototype persona switching: swaps the demo session and re-renders the
 * tree. Dead since dashboard access now requires a real session
 * (getSession() no longer reads PERSONA_COOKIE) — left in place rather than
 * deleted in case a demo/dev toggle is wanted later, but nothing calls it
 * from the UI anymore.
 */
export async function switchPersona(personaId: string) {
  const persona = DEMO_PERSONAS.find((item) => item.id === personaId);
  if (!persona) return;

  (await cookies()).set(PERSONA_COOKIE, persona.id, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax'
  });

  revalidatePath('/', 'layout');
}

/** Bound with the current locale from DashboardShell: `logoutAction.bind(null, locale)`. */
export async function logoutAction(locale: Locale) {
  await clearSession();
  redirect({href: '/login', locale});
}
