import type {EarnedLevel, SessionUser, StaffRole} from './types';

export const PERSONA_COOKIE = 'cityzens-persona';

export const DEMO_PERSONAS: SessionUser[] = [
  {id: 'runner', name: 'Amara', email: 'amara@cityzens.demo', initials: 'AM', earnedLevel: 'runner', staffRoles: [], hubId: 'lagos'},
  {id: 'tracker', name: 'Kwame', email: 'kwame@cityzens.demo', initials: 'KW', earnedLevel: 'run-tracker', staffRoles: [], hubId: 'accra'},
  {id: 'leader', name: 'Zuri', email: 'zuri@cityzens.demo', initials: 'ZU', earnedLevel: 'run-leader', staffRoles: [], hubId: 'nairobi'},
  {id: 'coordinator', name: 'Dammy', email: 'dammy@cityzens.demo', initials: 'DA', earnedLevel: 'run-leader', staffRoles: ['hub-coordinator'], hubId: 'lagos'},
  {id: 'supervisor', name: 'Naledi', email: 'naledi@cityzens.demo', initials: 'NA', earnedLevel: 'run-leader', staffRoles: ['supervisor'], hubId: null},
  {id: 'comms', name: 'Sofia', email: 'sofia@cityzens.demo', initials: 'SO', earnedLevel: 'run-tracker', staffRoles: ['comms'], hubId: null},
  {id: 'admin', name: 'Admin', email: 'admin@cityzens.demo', initials: 'AD', earnedLevel: 'run-leader', staffRoles: ['admin'], hubId: null},
];

export type RunStatus = 'draft' | 'pending' | 'approved' | 'changes';

export type DashboardRun = {
  id: string;
  title: string;
  date: string;
  hubId: string;
  leader: string;
  status: RunStatus;
  participants: number;
  distanceKm: number;
  observationPoints: number;
};

export const DASHBOARD_RUNS: DashboardRun[] = [
  {id: 'run-1', title: 'Lagos Air Quality Run', date: '2026-08-09', hubId: 'lagos', leader: 'Tomi Adeyemi', status: 'pending', participants: 24, distanceKm: 6.4, observationPoints: 38},
  {id: 'run-2', title: 'Accra Coastal Sunrise Run', date: '2026-08-12', hubId: 'accra', leader: 'Kwame Mensah', status: 'approved', participants: 31, distanceKm: 8.1, observationPoints: 52},
  {id: 'run-3', title: 'Nairobi Green Corridors', date: '2026-08-16', hubId: 'nairobi', leader: 'Zuri Kamau', status: 'draft', participants: 18, distanceKm: 5.7, observationPoints: 31},
  {id: 'run-4', title: 'Lekki Streets Data Run', date: '2026-08-20', hubId: 'lagos', leader: 'Amina Bello', status: 'changes', participants: 12, distanceKm: 4.9, observationPoints: 27},
];

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  href: string;
  audience: Array<EarnedLevel | StaffRole | 'all'>;
  createdAt: string;
};

export const NOTIFICATIONS: NotificationItem[] = [
  {id: 'n1', title: 'Run starts this weekend', body: 'Your Lagos Air Quality Run briefing is ready.', href: '/dashboard/runs', audience: ['all'], createdAt: '2h'},
  {id: 'n2', title: 'Training unlocked', body: 'Your next Run Tracker module is available.', href: '/dashboard/training', audience: ['runner'], createdAt: '1d'},
  {id: 'n3', title: 'Run awaiting approval', body: 'Tomi submitted Lagos Air Quality Run.', href: '/dashboard/approvals', audience: ['hub-coordinator', 'supervisor', 'admin'], createdAt: '3h'},
  {id: 'n4', title: 'Media needed', body: 'Accra Coastal Sunrise Run needs a cover image.', href: '/dashboard/media', audience: ['comms', 'admin'], createdAt: '5h'},
  {id: 'n5', title: 'Coordinator needed', body: 'The Addis Ababa hub has no coordinator assigned.', href: '/dashboard/people', audience: ['supervisor', 'admin'], createdAt: '1d'},
];

export const MEDIA_TASKS = [
  {id: 'm1', event: 'Accra Coastal Sunrise Run', hub: 'Accra Hub', need: 'Cover image', due: 'Aug 7'},
  {id: 'm2', event: 'Hotsteppers Lagos', hub: 'Lagos Hub', need: 'Photo gallery', due: 'Aug 10'},
  {id: 'm3', event: 'Nairobi Green Corridors', hub: 'Nairobi Hub', need: 'Social copy', due: 'Aug 12'},
];

export type HubPerson = {
  id: string;
  name: string;
  email: string;
  earnedLevel: EarnedLevel;
  staffRoles: StaffRole[];
  hubId: string;
  hubName: string;
  points: number;
  badge: string;
};

export const PEOPLE: HubPerson[] = [
  {id: 'p1', name: 'Tomi Adeyemi', email: 'tomi@cityzens.demo', earnedLevel: 'run-leader', staffRoles: [], hubId: 'lagos', hubName: 'Lagos Hub', points: 420, badge: 'Advocate'},
  {id: 'p2', name: 'Zuri Kamau', email: 'zuri@cityzens.demo', earnedLevel: 'run-leader', staffRoles: ['hub-coordinator'], hubId: 'nairobi', hubName: 'Nairobi Hub', points: 610, badge: 'Champion'},
  {id: 'p3', name: 'Kwame Mensah', email: 'kwame@cityzens.demo', earnedLevel: 'run-tracker', staffRoles: [], hubId: 'accra', hubName: 'Accra Hub', points: 280, badge: 'Explorer'},
  {id: 'p4', name: 'Amina Bello', email: 'amina@cityzens.demo', earnedLevel: 'runner', staffRoles: ['comms'], hubId: 'lagos', hubName: 'Lagos Hub', points: 190, badge: 'Starter'},
  {id: 'p5', name: 'Amara Okonkwo', email: 'amara@cityzens.demo', earnedLevel: 'runner', staffRoles: [], hubId: 'lagos', hubName: 'Lagos Hub', points: 120, badge: 'Starter'},
  {id: 'p6', name: 'Dammy Ade', email: 'dammy@cityzens.demo', earnedLevel: 'run-leader', staffRoles: ['hub-coordinator'], hubId: 'lagos', hubName: 'Lagos Hub', points: 540, badge: 'Champion'},
  {id: 'p7', name: 'Lindiwe Moyo', email: 'lindiwe@cityzens.demo', earnedLevel: 'run-tracker', staffRoles: [], hubId: 'johannesburg', hubName: 'Johannesburg Hub', points: 310, badge: 'Explorer'},
  {id: 'p8', name: 'Carlos Ruiz', email: 'carlos@cityzens.demo', earnedLevel: 'run-leader', staffRoles: [], hubId: 'bogota', hubName: 'Bogotá Hub', points: 390, badge: 'Advocate'},
];

export const RESOURCES = [
  {id: 'r1', title: 'Run safety briefing template', category: 'Safety', format: 'PDF'},
  {id: 'r2', title: 'Sensor kit checklist', category: 'Fieldwork', format: 'Checklist'},
  {id: 'r3', title: 'Hub media kit', category: 'Comms', format: 'ZIP'},
  {id: 'r4', title: 'Evidence-to-advocacy guide', category: 'Advocacy', format: 'PDF'},
  {id: 'r5', title: 'Participant consent form', category: 'Legal', format: 'DOC'},
];

/** Points awarded per activity type for the prototype badge score. */
export const POINT_WEIGHTS = {
  tutorial: 10,
  runAttended: 25,
  blog: 40,
  invite: 15,
  runCreated: 50,
} as const;

export type BadgeTier = {
  id: string;
  minPoints: number;
};

export const BADGE_TIERS: BadgeTier[] = [
  {id: 'starter', minPoints: 0},
  {id: 'explorer', minPoints: 150},
  {id: 'advocate', minPoints: 350},
  {id: 'champion', minPoints: 550},
  {id: 'legend', minPoints: 800},
];

export function badgeForPoints(points: number): string {
  let current = BADGE_TIERS[0].id;
  for (const tier of BADGE_TIERS) {
    if (points >= tier.minPoints) current = tier.id;
  }
  return current;
}

export function scorePoints(counts: {
  tutorials: number;
  runsAttended: number;
  blogs: number;
  invites: number;
  runsCreated: number;
}) {
  return (
    counts.tutorials * POINT_WEIGHTS.tutorial +
    counts.runsAttended * POINT_WEIGHTS.runAttended +
    counts.blogs * POINT_WEIGHTS.blog +
    counts.invites * POINT_WEIGHTS.invite +
    counts.runsCreated * POINT_WEIGHTS.runCreated
  );
}
