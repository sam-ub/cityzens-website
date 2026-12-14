import type {EarnedLevel, SessionUser, StaffRole} from '@/data/types';

export type Capability =
  | 'create-run'
  | 'create-project'
  | 'view-projects'
  | 'manage-partners'
  | 'manage-insight-briefs'
  | 'approve-run'
  | 'delete-run'
  | 'manage-hubs'
  | 'edit-hub-page'
  | 'manage-media'
  | 'manage-people'
  | 'manage-devices'
  | 'view-hub-people'
  | 'view-data'
  | 'generate-report'
  | 'view-story-map'
  | 'manage-story-photos'
  | 'view-resources'
  | 'view-templates'
  | 'register-participants'
  | 'invite-people'
  | 'write-blog'
  | 'review-blog';

export type NavKey =
  | 'dashboard'
  | 'runs'
  | 'projects'
  | 'partners'
  | 'insightBriefs'
  | 'training'
  | 'blog'
  | 'approvals'
  | 'hubs'
  | 'hubPage'
  | 'devices'
  | 'media'
  | 'people'
  | 'report'
  | 'resources'
  | 'invite'
  | 'data'
  | 'feedback'
  | 'notifications'
  | 'profile'
  | 'settings';

const LEVEL_ORDER: EarnedLevel[] = ['runner', 'run-tracker', 'run-leader'];

function hasStaffRole(user: SessionUser, ...roles: StaffRole[]) {
  return user.staffRoles.some((role) => roles.includes(role));
}

export function hasLevel(user: SessionUser, level: EarnedLevel) {
  return LEVEL_ORDER.indexOf(user.earnedLevel) >= LEVEL_ORDER.indexOf(level);
}

export function can(user: SessionUser, capability: Capability): boolean {
  if (hasStaffRole(user, 'admin')) return true;
  switch (capability) {
    case 'create-run':
      return hasLevel(user, 'run-leader') || hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'create-project':
      return hasLevel(user, 'run-leader') || hasStaffRole(user, 'hub-coordinator', 'supervisor', 'comms');
    case 'view-projects':
      return hasLevel(user, 'run-tracker') || hasStaffRole(user, 'hub-coordinator', 'supervisor', 'comms');
    case 'manage-partners':
    case 'manage-insight-briefs':
      return false;
    case 'approve-run':
      return hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'delete-run':
      return hasStaffRole(user, 'supervisor');
    case 'manage-hubs':
      return hasStaffRole(user, 'supervisor');
    case 'edit-hub-page':
      // Coordinators edit their own hub's public page (the backend checks the hub); supervisors any hub's.
      return hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'manage-media':
      return hasStaffRole(user, 'comms');
    case 'manage-people':
      return hasStaffRole(user, 'supervisor');
    case 'manage-devices':
      return hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'view-hub-people':
      return hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'view-data':
      return true;
    case 'generate-report':
      return hasLevel(user, 'run-leader') || hasStaffRole(user, 'hub-coordinator', 'supervisor', 'comms');
    case 'view-story-map':
      // Same people as the report for now; kept separate so the two can be split later.
      return hasLevel(user, 'run-leader') || hasStaffRole(user, 'hub-coordinator', 'supervisor', 'comms');
    case 'manage-story-photos':
      // Hub coordinators upload a run's story photos (the backend also checks the run is in their hub).
      return hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'view-resources':
      // The roadmap and how-to guides are for every Cityzen.
      return true;
    case 'view-templates':
      return hasLevel(user, 'run-leader') || hasStaffRole(user, 'hub-coordinator', 'supervisor', 'comms');
    case 'register-participants':
      return hasLevel(user, 'run-leader') || hasStaffRole(user, 'hub-coordinator', 'supervisor');
    case 'invite-people':
      return true;
    case 'write-blog':
      // Every registered Cityzen can write; posts stay private until reviewed.
      return true;
    case 'review-blog':
      // Supervisors review posts from their hubs (admins pass the check above and see every hub).
      return hasStaffRole(user, 'supervisor');
  }
}

export function navFor(user: SessionUser): NavKey[] {
  const keys: NavKey[] = ['dashboard', 'runs'];
  if (can(user, 'view-projects')) keys.push('projects');
  if (can(user, 'manage-partners')) keys.push('partners');
  if (can(user, 'manage-insight-briefs')) keys.push('insightBriefs');
  keys.push('training', 'blog');
  if (can(user, 'approve-run')) keys.push('approvals');
  if (can(user, 'manage-hubs')) keys.push('hubs');
  if (can(user, 'edit-hub-page')) keys.push('hubPage');
  if (can(user, 'manage-devices')) keys.push('devices');
  if (can(user, 'manage-media')) keys.push('media');
  if (can(user, 'view-hub-people') || can(user, 'manage-people')) keys.push('people');
  if (can(user, 'generate-report')) keys.push('report');
  if (can(user, 'view-resources')) keys.push('resources');
  if (can(user, 'invite-people')) keys.push('invite');
  if (can(user, 'view-data')) keys.push('data');
  keys.push('feedback', 'notifications', 'profile', 'settings');
  return keys;
}

export function canAccess(user: SessionUser, key: NavKey): boolean {
  return navFor(user).includes(key);
}
