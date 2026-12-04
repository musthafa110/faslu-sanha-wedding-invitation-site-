import { motion } from 'motion/react';

interface AdminAccessHeartProps {
  onOpen: () => void;
}

export function AdminAccessHeart({ onOpen }: AdminAccessHeartProps) {
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      aria-label="Private access"
      whileHover={{ scale: 1.18 }}
      whileTap={{ scale: 0.9 }}
      className="fixed bottom-4 right-4 z-50 w-7 h-7 flex items-center justify-center bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E]/40 rounded-full"
    >
      <span
        aria-hidden="true"
        className="text-[14px] leading-none select-none drop-shadow-[0_1px_2px_rgba(13,59,46,0.32)]"
      >
        🤍
      </span>
    </motion.button>
  );
}
