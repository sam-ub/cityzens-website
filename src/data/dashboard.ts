import type {EarnedLevel, SessionUser, StaffRole} from './types';

export const DEMO_PERSONAS: SessionUser[] = [
  {id: 'cityzen', name: 'Amara', initials: 'AM', earnedLevel: 'cityzen', staffRoles: [], hubId: 'lagos'},
  {id: 'tracker', name: 'Kwame', initials: 'KW', earnedLevel: 'run-tracker', staffRoles: [], hubId: 'accra'},
  {id: 'leader', name: 'Zuri', initials: 'ZU', earnedLevel: 'run-leader', staffRoles: [], hubId: 'nairobi'},
  {id: 'coordinator', name: 'Dammy', initials: 'DA', earnedLevel: 'run-leader', staffRoles: ['hub-coordinator'], hubId: 'lagos'},
  {id: 'supervisor', name: 'Naledi', initials: 'NA', earnedLevel: 'run-leader', staffRoles: ['supervisor'], hubId: null},
  {id: 'comms', name: 'Sofia', initials: 'SO', earnedLevel: 'run-tracker', staffRoles: ['comms'], hubId: null},
  {id: 'admin', name: 'Admin', initials: 'AD', earnedLevel: 'run-leader', staffRoles: ['admin'], hubId: null},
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
};

export const DASHBOARD_RUNS: DashboardRun[] = [
  {id: 'run-1', title: 'Lagos Air Quality Run', date: '2026-08-09', hubId: 'lagos', leader: 'Tomi Adeyemi', status: 'pending', participants: 24},
  {id: 'run-2', title: 'Accra Coastal Sunrise Run', date: '2026-08-12', hubId: 'accra', leader: 'Kwame Mensah', status: 'approved', participants: 31},
  {id: 'run-3', title: 'Nairobi Green Corridors', date: '2026-08-16', hubId: 'nairobi', leader: 'Zuri Kamau', status: 'draft', participants: 18},
  {id: 'run-4', title: 'Lekki Streets Data Run', date: '2026-08-20', hubId: 'lagos', leader: 'Amina Bello', status: 'changes', participants: 12},
];

export type TrainingModule = {
  id: string;
  title: string;
  summary: string;
  duration: string;
  path: 'tracker' | 'leader';
};

export const TRAINING_MODULES: TrainingModule[] = [
  {id: 'tracker-1', title: 'Citizen science essentials', summary: 'Learn what to observe and why street-level evidence matters.', duration: '20 min', path: 'tracker'},
  {id: 'tracker-2', title: 'Run tracker toolkit', summary: 'Use sensors, record observations and protect participant data.', duration: '35 min', path: 'tracker'},
  {id: 'tracker-3', title: 'Safe data collection', summary: 'Practice the field safety and quality checklist.', duration: '25 min', path: 'tracker'},
  {id: 'leader-1', title: 'Planning an inclusive run', summary: 'Choose a route, assess risks and welcome every pace.', duration: '30 min', path: 'leader'},
  {id: 'leader-2', title: 'Leading people safely', summary: 'Brief volunteers, manage incidents and close the loop.', duration: '40 min', path: 'leader'},
  {id: 'leader-3', title: 'From evidence to action', summary: 'Turn a completed run into a useful advocacy story.', duration: '30 min', path: 'leader'},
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
  {id: 'n2', title: 'Training unlocked', body: 'Your next Run Tracker module is available.', href: '/dashboard/training', audience: ['cityzen'], createdAt: '1d'},
  {id: 'n3', title: 'Run awaiting approval', body: 'Tomi submitted Lagos Air Quality Run.', href: '/dashboard/approvals', audience: ['hub-coordinator', 'supervisor', 'admin'], createdAt: '3h'},
  {id: 'n4', title: 'Media needed', body: 'Accra Coastal Sunrise Run needs a cover image.', href: '/dashboard/media', audience: ['comms', 'admin'], createdAt: '5h'},
  {id: 'n5', title: 'Coordinator needed', body: 'The Addis Ababa hub has no coordinator assigned.', href: '/dashboard/people', audience: ['supervisor', 'admin'], createdAt: '1d'},
];

export const MEDIA_TASKS = [
  {id: 'm1', event: 'Accra Coastal Sunrise Run', hub: 'Accra Hub', need: 'Cover image', due: 'Aug 7'},
  {id: 'm2', event: 'Hotsteppers Lagos', hub: 'Lagos Hub', need: 'Photo gallery', due: 'Aug 10'},
  {id: 'm3', event: 'Nairobi Green Corridors', hub: 'Nairobi Hub', need: 'Social copy', due: 'Aug 12'},
];

export const PEOPLE = [
  {id: 'p1', name: 'Tomi Adeyemi', level: 'Run Leader', staff: '—', hub: 'Lagos Hub'},
  {id: 'p2', name: 'Zuri Kamau', level: 'Run Leader', staff: 'Hub Coordinator', hub: 'Nairobi Hub'},
  {id: 'p3', name: 'Kwame Mensah', level: 'Run Tracker', staff: '—', hub: 'Accra Hub'},
  {id: 'p4', name: 'Amina Bello', level: 'Cityzen', staff: 'Comms', hub: 'Lagos Hub'},
];
