'use server';

import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {apiFetch, AUTH, isApiError} from '@/lib/api';
import type {LoginRequest, LoginResponse} from '@/lib/api';
import {setSession, needsHub, chooseHubPath} from '@/lib/auth';
import {safeRedirectPath} from '@/lib/safe-redirect';

export type LoginActionState = {
  error: string | null;
};

/**
 * Bound with the current locale from the client component:
 * `loginAction.bind(null, locale)` — useActionState's own (prevState,
 * formData) arguments come after a bound argument.
 */
export async function loginAction(
  locale: Locale,
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = safeRedirectPath(String(formData.get('next') ?? ''));

  if (!email || !password) {
    return {error: 'Enter your email and password.'};
  }

  let response: LoginResponse;
  try {
    response = await apiFetch<LoginResponse>(AUTH.login, {
      body: {email, password} satisfies LoginRequest,
    });
  } catch (error) {
    if (isApiError(error)) {
      return {error: error.message};
    }
    return {error: 'Something went wrong. Please try again.'};
  }

  await setSession(response, response.user);
  redirect({
    href: needsHub(response.user) ? chooseHubPath(next) : next,
    locale,
  });
  return {error: null}; // unreachable — redirect() always throws
}
