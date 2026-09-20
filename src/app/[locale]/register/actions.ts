'use server';

import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {apiFetch, AUTH, isApiError} from '@/lib/api';
import type {LoginRequest, LoginResponse, RegisterRequest} from '@/lib/api';
import {setSession, needsHub, chooseHubPath} from '@/lib/auth';
import {safeRedirectPath} from '@/lib/safe-redirect';

export type RegisterActionState = {
  error: string | null;
};

/**
 * Bound with the current locale from the client component, same pattern as
 * login/actions.ts.
 *
 * The backend's /auth/register returns only the created UserOut — no
 * tokens. To land the new user straight in the dashboard (matching what the
 * old placeholder form did), this immediately calls /auth/login with the
 * same credentials right after a successful register, rather than making
 * the user log in a second time by hand.
 */
export async function registerAction(
  locale: Locale,
  _prevState: RegisterActionState,
  formData: FormData,
): Promise<RegisterActionState> {
  const firstName = String(formData.get('firstName') ?? '').trim();
  const lastName = String(formData.get('lastName') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const rawHubId = String(formData.get('hubId') ?? '').trim();
  const hubId = rawHubId ? Number(rawHubId) : null;
  const next = safeRedirectPath(String(formData.get('next') ?? ''));

  if (!firstName || !lastName || !email || !password) {
    return {error: 'Fill in every field to create an account.'};
  }
  if (hubId == null || !Number.isInteger(hubId) || hubId < 1) {
    return {error: 'Choose your hub to continue.'};
  }

  try {
    await apiFetch<unknown>(AUTH.register, {
      body: {
        first_name: firstName,
        last_name: lastName,
        email,
        password,
        hub_id: hubId,
      } satisfies RegisterRequest,
    });
  } catch (error) {
    if (isApiError(error)) {
      return {error: error.message};
    }
    return {error: 'Something went wrong. Please try again.'};
  }

  let response: LoginResponse;
  try {
    response = await apiFetch<LoginResponse>(AUTH.login, {
      body: {email, password} satisfies LoginRequest,
    });
  } catch {
    // Account was created but the follow-up login failed for some reason —
    // send them to log in by hand rather than surfacing a confusing error
    // on the registration form for a step that actually succeeded.
    redirect({href: '/login', locale});
    return {error: null};
  }

  await setSession(response, response.user);
  redirect({
    href: needsHub(response.user) ? chooseHubPath(next) : next,
    locale,
  });
  return {error: null}; // unreachable — redirect() always throws
}
