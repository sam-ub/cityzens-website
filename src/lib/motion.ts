'use client';

import { useEffect, useState } from 'react';

/**
 * Every scroll-driven section checks this. When true, all pinning and
 * scrubbing is skipped and sections render in a static, fully-visible state.
 */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/** Shared reveal used by every non-pinned section. */
export const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const },
};

export const revealStagger = (i: number) => ({
  ...reveal,
  transition: { ...reveal.transition, delay: i * 0.08 },
});
