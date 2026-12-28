import { useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';

export type HydrationState = { status: 'loading' | 'ready' } | { status: 'error'; error: Error };

let loading: Promise<void> | null = null;

/** Load the stored notes once. Rejects if they cannot be read. */
function loadStore(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const stop = useStore.persist.onFinishHydration(() => {
      stop();
      resolve();
    });
    // Zustand swallows load errors and only reports them here
    useStore.persist.setOptions({
      onRehydrateStorage: () => (_state, error) => {
        if (error) reject(error instanceof Error ? error : new Error(String(error)));
      },
    });
    void useStore.persist.rehydrate();
  });
  return loading;
}

/** Nothing that shows or changes notes may render before this is 'ready'. */
export function useHydration(): HydrationState {
  const [state, setState] = useState<HydrationState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    loadStore().then(
      () => active && setState({ status: 'ready' }),
      (error: Error) => active && setState({ status: 'error', error }),
    );
    return () => {
      active = false;
    };
  }, []);

  return state;
}
