'use server';

import {
  apiFetch,
  isApiError,
  USERS,
  type UserOut,
} from '@/lib/api';
import {getAccessToken, updateSessionUser} from '@/lib/auth';

export type ProfileUpdateInput = {
  first_name: string;
  last_name: string;
  whatsapp_number: string;
  sex: string;
  user_location_country: string;
  hub_id: number;
  short_bio: string | null;
  profile_photo_url: string | null;
};

export async function saveProfileAction(
  input: ProfileUpdateInput,
): Promise<{user: UserOut | null; error: string | null}> {
  try {
    const token = await getAccessToken();
    if (!token) return {user: null, error: 'Your session has expired. Please log in again.'};
    const user = await apiFetch<UserOut>(USERS.me, {
      method: 'PATCH',
      token,
      body: input,
    });
    await updateSessionUser(user);
    return {user, error: null};
  } catch (error) {
    return {
      user: null,
      error: isApiError(error) ? error.message : 'Your profile could not be saved.',
    };
  }
}
