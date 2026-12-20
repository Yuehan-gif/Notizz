'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';

/**
 * Returns true once the Zustand persisted store has rehydrated from
 * localStorage.  Gate all store-dependent rendering on this to avoid
 * SSR / hydration mismatches.
 *
 * Uses Zustand's persist middleware `onFinishHydration` callback instead of
 * an arbitrary `requestAnimationFrame` delay, guaranteeing that the store
 * data is actually available before rendering.
 */
export function useHydration() {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    // If already hydrated (e.g., synchronous localStorage), set immediately
    if (useStore.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }

    const unsub = useStore.persist.onFinishHydration(() => {
      setHydrated(true);
    });

    return unsub;
  }, []);

  return hydrated;
}
