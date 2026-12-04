import { motion } from 'motion/react';
import { Music } from 'lucide-react';

interface MusicButtonProps {
  isPlaying: boolean;
  hasError?: boolean;
  onToggle: () => void;
}

export function MusicButton({ isPlaying, hasError = false, onToggle }: MusicButtonProps) {
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      aria-label={
        isPlaying
          ? 'Pause wedding music'
          : hasError
            ? 'Retry wedding music'
            : 'Play wedding music'
      }
      aria-pressed={isPlaying}
      title={hasError ? 'Unable to load audio. Click to retry.' : undefined}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 440, damping: 26 }}
      className="fixed top-4 right-4 z-50 w-10 h-10 rounded-full liquid-glass-base liquid-glass-ivory text-[#0D3B2E] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E]/40 cursor-pointer"
    >
      {isPlaying ? (
        <span className="relative z-10 flex items-center justify-center w-full h-full">
          <motion.span
            aria-hidden="true"
            animate={{ scale: [1, 1.35, 1], opacity: [0.45, 0, 0.45] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full border border-[#A98743]/60"
          />
          <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
            <motion.span
              animate={{ height: ['35%', '100%', '45%'] }}
              transition={{ duration: 0.75, repeat: Infinity, ease: 'easeInOut' }}
              className="w-[2px] bg-[#0D3B2E] rounded-full"
            />
            <motion.span
              animate={{ height: ['85%', '35%', '95%'] }}
              transition={{ duration: 0.65, repeat: Infinity, ease: 'easeInOut', delay: 0.12 }}
              className="w-[2px] bg-[#A98743] rounded-full"
            />
            <motion.span
              animate={{ height: ['40%', '90%', '30%'] }}
              transition={{ duration: 0.85, repeat: Infinity, ease: 'easeInOut', delay: 0.24 }}
              className="w-[2px] bg-[#0D3B2E] rounded-full"
            />
          </span>
        </span>
      ) : (
        <Music className="relative z-10 w-4 h-4 text-[#0D3B2E]" strokeWidth={1.6} aria-hidden="true" />
      )}
    </motion.button>
  );
}
