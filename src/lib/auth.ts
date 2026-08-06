import {cookies} from 'next/headers';
import {DEMO_PERSONAS, PERSONA_COOKIE} from '@/data/dashboard';
import type {SessionUser} from '@/data/types';
export {can, canAccess, hasLevel, navFor} from './permissions';
export type {Capability, NavKey} from './permissions';

/**
 * Auth stub. Replace with NextAuth, Clerk, or Supabase — the rest of the
 * app only depends on `getSession()` returning a SessionUser or null, and
 * on the nav permission table below.
 */

export async function getSession(): Promise<SessionUser | null> {
  const personaId = (await cookies()).get(PERSONA_COOKIE)?.value;
  return DEMO_PERSONAS.find((persona) => persona.id === personaId)
    ?? DEMO_PERSONAS[0];
}
