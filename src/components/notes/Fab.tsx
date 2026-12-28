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
      className="fixed bottom-[calc(1.5rem+var(--safe-bottom))] right-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-fg border border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.35),_0_2px_4px_rgba(0,0,0,0.2)] outline-none fab-entrance cursor-pointer"
      whileHover={{ scale: 1.08, y: -2 }}
      whileTap={{ scale: 0.96, y: 1 }}
      aria-label={t('New note')}
    >
      <Plus 
        size={28} 
        strokeWidth={2.5} 
      />
    </motion.button>
  );
}
