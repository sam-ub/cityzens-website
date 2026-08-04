'use client';

import {useEffect, useState} from 'react';

type PrototypeState = {
  completedModules: string[];
  joinedRuns: string[];
  readNotifications: string[];
};

const KEY = 'cityzens.dashboard.prototype';
const DEFAULT_STATE: PrototypeState = {
  completedModules: [],
  joinedRuns: [],
  readNotifications: [],
};

export function useDashboardStore() {
  const [state, setState] = useState<PrototypeState>(DEFAULT_STATE);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved) setState(JSON.parse(saved) as PrototypeState);
    } catch {
      // Use seeded state when storage is unavailable.
    }
  }, []);

  function update(next: PrototypeState) {
    setState(next);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  }

  return {
    state,
    toggleModule(id: string) {
      const exists = state.completedModules.includes(id);
      update({...state, completedModules: exists ? state.completedModules.filter((item) => item !== id) : [...state.completedModules, id]});
    },
    toggleRun(id: string) {
      const exists = state.joinedRuns.includes(id);
      update({...state, joinedRuns: exists ? state.joinedRuns.filter((item) => item !== id) : [...state.joinedRuns, id]});
    },
    markRead(id: string) {
      if (!state.readNotifications.includes(id)) update({...state, readNotifications: [...state.readNotifications, id]});
    },
  };
}
