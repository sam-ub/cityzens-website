'use server';

import {revalidatePath} from 'next/cache';
import {cookies} from 'next/headers';
import {DEMO_PERSONAS, PERSONA_COOKIE} from '@/data/dashboard';

/** Prototype persona switching: swaps the demo session and re-renders the tree. */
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
