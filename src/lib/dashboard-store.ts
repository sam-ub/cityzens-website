'use client';

import {useEffect, useSyncExternalStore} from 'react';

export type QuizAttempt = {
  score: number;
  total: number;
  passed: boolean;
  completedAt: string;
};

export type InviteRecord = {
  id: string;
  email: string;
  createdAt: string;
};

export type RegisteredParticipant = {
  id: string;
  runId: string;
  name: string;
  email: string;
  createdAt: string;
};

type PrototypeState = {
  /** Legacy prototype ids kept so existing local sessions do not break. */
  completedModules: string[];
  completedTrainingItems: string[];
  trainingNotes: Record<string, string>;
  quizAttempts: Record<string, QuizAttempt>;
  joinedRuns: string[];
  readNotifications: string[];
  invites: InviteRecord[];
  registeredParticipants: RegisteredParticipant[];
  blogsCreated: number;
  runsCreated: number;
};

const KEY = 'cityzens.dashboard.prototype';
const DEFAULT_STATE: PrototypeState = {
  completedModules: [],
  completedTrainingItems: [],
  trainingNotes: {},
  quizAttempts: {},
  joinedRuns: [],
  readNotifications: [],
  invites: [],
  registeredParticipants: [],
  blogsCreated: 0,
  runsCreated: 0,
};

let state = DEFAULT_STATE;
let hydrated = false;
const listeners = new Set<() => void>();

function normalize(value: Partial<PrototypeState> | null): PrototypeState {
  return {
    completedModules: Array.isArray(value?.completedModules) ? value.completedModules : [],
    completedTrainingItems: Array.isArray(value?.completedTrainingItems) ? value.completedTrainingItems : [],
    trainingNotes: value?.trainingNotes && typeof value.trainingNotes === 'object' ? value.trainingNotes : {},
    quizAttempts: value?.quizAttempts && typeof value.quizAttempts === 'object' ? value.quizAttempts : {},
    joinedRuns: Array.isArray(value?.joinedRuns) ? value.joinedRuns : [],
    readNotifications: Array.isArray(value?.readNotifications) ? value.readNotifications : [],
    invites: Array.isArray(value?.invites) ? value.invites : [],
    registeredParticipants: Array.isArray(value?.registeredParticipants) ? value.registeredParticipants : [],
    blogsCreated: typeof value?.blogsCreated === 'number' ? value.blogsCreated : 0,
    runsCreated: typeof value?.runsCreated === 'number' ? value.runsCreated : 0,
  };
}

function emit() {
  listeners.forEach((listener) => listener());
}

function hydrate() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const saved = window.localStorage.getItem(KEY);
    state = normalize(saved ? JSON.parse(saved) as Partial<PrototypeState> : null);
  } catch {
    state = DEFAULT_STATE;
  }
  emit();
}

function update(next: PrototypeState) {
  state = next;
  emit();
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // The in-memory experience still works when storage is unavailable.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return DEFAULT_STATE;
}

export function useDashboardStore() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    hydrate();
  }, []);

  return {
    state: current,
    toggleModule(id: string) {
      const exists = state.completedModules.includes(id);
      update({...state, completedModules: exists ? state.completedModules.filter((item) => item !== id) : [...state.completedModules, id]});
    },
    completeTrainingItem(id: string) {
      if (!state.completedTrainingItems.includes(id)) {
        update({...state, completedTrainingItems: [...state.completedTrainingItems, id]});
      }
    },
    saveTrainingNote(id: string, note: string) {
      update({...state, trainingNotes: {...state.trainingNotes, [id]: note}});
    },
    recordQuizAttempt(id: string, attempt: Omit<QuizAttempt, 'completedAt'>) {
      const completedTrainingItems = attempt.passed && !state.completedTrainingItems.includes(id)
        ? [...state.completedTrainingItems, id]
        : state.completedTrainingItems;
      update({
        ...state,
        completedTrainingItems,
        quizAttempts: {
          ...state.quizAttempts,
          [id]: {...attempt, completedAt: new Date().toISOString()},
        },
      });
    },
    toggleRun(id: string) {
      const exists = state.joinedRuns.includes(id);
      update({...state, joinedRuns: exists ? state.joinedRuns.filter((item) => item !== id) : [...state.joinedRuns, id]});
    },
    markRead(id: string) {
      if (!state.readNotifications.includes(id)) {
        update({...state, readNotifications: [...state.readNotifications, id]});
      }
    },
    addInvite(email: string) {
      const invite: InviteRecord = {
        id: `invite-${Date.now()}`,
        email: email.trim().toLowerCase(),
        createdAt: new Date().toISOString(),
      };
      update({...state, invites: [invite, ...state.invites]});
    },
    registerParticipant(input: {runId: string; name: string; email: string}) {
      const record: RegisteredParticipant = {
        id: `reg-${Date.now()}`,
        runId: input.runId,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        createdAt: new Date().toISOString(),
      };
      update({
        ...state,
        registeredParticipants: [record, ...state.registeredParticipants],
      });
    },
    incrementBlogs() {
      update({...state, blogsCreated: state.blogsCreated + 1});
    },
    incrementRunsCreated() {
      update({...state, runsCreated: state.runsCreated + 1});
    },
  };
}
