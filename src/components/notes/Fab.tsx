'use client';

import { Plus } from 'lucide-react';
import { motion } from 'framer-motion';
import { useT } from '@/lib/i18n';
import { vibrate } from '@/lib/utils';

interface FabProps {
  onClick: () => void;
}

export default function Fab({ onClick }: FabProps) {
  const t = useT();
  const handleClick = () => {
    vibrate(15);
    onClick();
  };

  return (
    <motion.button
      onClick={handleClick}
      className="fixed bottom-[calc(1rem+var(--safe-bottom))] right-4 md:bottom-6 md:right-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-fg shadow-[0_6px_20px_rgba(0,0,0,0.22)] outline-none fab-entrance cursor-pointer"
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 1.1 }}
      aria-label={t('New note')}
    >
      <Plus 
        size={28} 
        strokeWidth={2.25} 
      />
    </motion.button>
  );
}
