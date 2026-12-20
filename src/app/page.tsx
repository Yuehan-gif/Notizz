'use client';

import NoteGrid from '@/components/notes/NoteGrid';
import { useStore } from '@/store/useStore';
import { useEffect } from 'react';

export default function Home() {
  const defaultFolder = useStore((s) => s.defaultFolder);
  const setActiveView = useStore((s) => s.setActiveView);

  // Set active view to default folder on mount
  useEffect(() => {
    if (defaultFolder) {
      setActiveView(defaultFolder);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <NoteGrid />;
}
