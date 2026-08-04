/** Client-side profile stub until a real auth backend exists. */

export const PROFILE_STORAGE_KEY = 'cityzens.profile';

export type Gender = 'woman' | 'man' | 'nonBinary' | 'preferNot';

export type UserProfile = {
  phone: string;
  gender: Gender;
  country: string;
  hubId: string;
  completedAt: string;
};

export function readProfile(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function isProfileComplete(): boolean {
  const profile = readProfile();
  return Boolean(
    profile?.phone &&
      profile?.gender &&
      profile?.country &&
      profile?.hubId,
  );
}

export function saveProfile(
  input: Omit<UserProfile, 'completedAt'>,
): UserProfile {
  const profile: UserProfile = {
    ...input,
    completedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  return profile;
}
