'use server';

import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {apiFetch, AUTH, isApiError} from '@/lib/api';
import type {ResetPasswordRequest} from '@/lib/api';

export type ResetPasswordActionState = {
  error: string | null;
};

/**
 * Bound with (locale, token) from the client component — useActionState's
 * own (prevState, formData) arguments come after the bound ones.
 */
export async function resetPasswordAction(
  locale: Locale,
  token: string,
  _prevState: ResetPasswordActionState,
  formData: FormData,
): Promise<ResetPasswordActionState> {
  const newPassword = String(formData.get('newPassword') ?? '');
  const confirmPassword = String(formData.get('confirmPassword') ?? '');

  if (!newPassword) {
    return {error: 'Enter a new password.'};
  }
  if (newPassword !== confirmPassword) {
    return {error: "Passwords don't match."};
  }

  try {
    // 204 No Content on success — apiFetch<void> handles the empty body.
    await apiFetch<void>(AUTH.resetPassword, {
      body: {token, new_password: newPassword} satisfies ResetPasswordRequest,
    });
  } catch (error) {
    if (isApiError(error)) {
      return {error: error.message};
    }
    return {error: 'Something went wrong. Please try again.'};
  }

  redirect({href: {pathname: '/login', query: {reset: 'success'}}, locale});
  return {error: null}; // unreachable — redirect() always throws
}
