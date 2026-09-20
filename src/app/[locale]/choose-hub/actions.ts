'use server';

import {cookies} from 'next/headers';
import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {ACCESS_TOKEN_COOKIE, apiFetch, isApiError, USERS} from '@/lib/api';
import type {UserOut} from '@/lib/api';
import {updateSessionUser} from '@/lib/auth';
import {safeRedirectPath} from '@/lib/safe-redirect';

export type ChooseHubState = {
  error: string | null;
};

export async function chooseHubAction(
  locale: Locale,
  _prevState: ChooseHubState,
  formData: FormData,
): Promise<ChooseHubState> {
  const hubId = Number(String(formData.get('hubId') ?? '').trim());
  const next = safeRedirectPath(String(formData.get('next') ?? ''));

  if (!Number.isInteger(hubId) || hubId < 1) {
    return {error: 'Choose a hub to continue.'};
  }

  try {
    const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
    if (!token) {
      return {error: 'Your session has expired. Please log in again.'};
    }
    const user = await apiFetch<UserOut>(USERS.me, {
      method: 'PATCH',
      token,
      body: {hub_id: hubId},
    });
    await updateSessionUser(user);
  } catch (error) {
    if (isApiError(error)) {
      return {error: error.message};
    }
    return {error: 'Something went wrong. Please try again.'};
  }

  redirect({href: next.startsWith('/choose-hub') ? '/dashboard' : next, locale});
  return {error: null};
}
