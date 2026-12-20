'use client';

import { createContext, useContext } from 'react';

interface NavigationContextValue {
  openSidebar: () => void;
  openSettings: () => void;
}

const NavigationContext = createContext<NavigationContextValue>({
  openSidebar: () => {},
  openSettings: () => {},
});

export const NavigationProvider = NavigationContext.Provider;

export function useNavigation() {
  return useContext(NavigationContext);
}
