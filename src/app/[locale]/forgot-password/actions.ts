'use server';

import {apiFetch, AUTH, isApiError} from '@/lib/api';
import type {DetailResponse, ForgotPasswordRequest} from '@/lib/api';

export type ForgotPasswordActionState = {
  status: 'idle' | 'sent' | 'error';
  error: string | null;
};

/**
 * The backend always responds 202 with the same generic message whether or
 * not the email is registered (it never confirms account existence), so
 * this action only ever moves to 'sent' or 'error' — never a per-field
 * validation error about the email being unknown.
 */
export async function forgotPasswordAction(
  _prevState: ForgotPasswordActionState,
  formData: FormData,
): Promise<ForgotPasswordActionState> {
  const email = String(formData.get('email') ?? '').trim();

  if (!email) {
    return {status: 'error', error: 'Enter your email address.'};
  }

  try {
    await apiFetch<DetailResponse>(AUTH.forgotPassword, {
      body: {email} satisfies ForgotPasswordRequest,
    });
  } catch (error) {
    if (isApiError(error)) {
      return {status: 'error', error: error.message};
    }
    return {status: 'error', error: 'Something went wrong. Please try again.'};
  }

  return {status: 'sent', error: null};
}
