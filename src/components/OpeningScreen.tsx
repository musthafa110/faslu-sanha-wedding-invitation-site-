import { motion } from 'motion/react';

interface OpeningScreenProps {
  onOpen: () => void;
  onPrefetchInvitation?: () => void;
}

export function OpeningScreen({ onOpen, onPrefetchInvitation }: OpeningScreenProps) {
  return (
    <motion.div
      key="opening-screen"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-40 bg-[#FBF8F2] flex flex-col items-center justify-between pt-12 pb-10 sm:pt-14 sm:pb-12 px-6 text-center overflow-hidden"
    >
      <div
        aria-hidden="true"
        data-testid="opening-screen-bg"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <picture className="block w-full h-full">
          <source
            srcSet="/assets/aistudio/openingpagesbgroundimg_7e154bef.webp"
            type="image/webp"
          />
          <img
            src="/assets/aistudio/openingpagesbgroundimg_7e154bef.png"
            alt=""
            width={942}
            height={1670}
            fetchPriority="high"
            decoding="async"
            draggable={false}
            className="w-full h-full object-cover object-center select-none"
          />
        </picture>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[#FBF8F2]/20"
      />

      {/* 1. Bismillah at Top Centre */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-xl"
      >
        <p
          lang="ar"
          dir="rtl"
          className="font-arabic text-2xl sm:text-3xl text-[#0B2B18] leading-relaxed"
        >
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </p>
      </motion.div>

      {/* 2–4. Centre Calligraphy Artwork, English Meaning & Crystal Glass OPEN INVITATION Button */}
      <div className="relative z-10 max-w-xl w-full my-auto flex flex-col items-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="w-[44%] max-w-[150px] sm:max-w-[164px] mx-auto"
        >
          <picture>
            <source
              srcSet="/assets/aistudio/wa_khalaqnakum_azwaja_dark_green_transparent_d3db8109.webp"
              type="image/webp"
            />
            <img
              src="/assets/aistudio/wa_khalaqnakum_azwaja_dark_green_transparent_d3db8109.png"
              alt="وَخَلَقْنَاكُمْ أَزْوَاجًا — And We created you in pairs (78:8)"
              width={1134}
              height={1172}
              fetchPriority="high"
              decoding="async"
              draggable={false}
              className="block w-full h-auto object-contain select-none"
            />
          </picture>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4 sm:mt-5 font-serif italic text-base sm:text-lg font-medium text-[#0B2B18] tracking-[0.02em] [text-shadow:0_1px_12px_rgba(251,248,242,0.98),0_0_6px_rgba(251,248,242,0.92)]"
        >
          And We created you in pairs (78:8)
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 sm:mt-10"
        >
          <motion.button
            type="button"
            onClick={onOpen}
            onMouseEnter={onPrefetchInvitation}
            onFocus={onPrefetchInvitation}
            onTouchStart={onPrefetchInvitation}
            whileHover={{ scale: 1.03, y: -1.5 }}
            whileTap={{ scale: 0.965 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="relative px-9 py-4 rounded-full liquid-glass-base crystal-glass-button text-xs tracking-[0.26em] uppercase font-medium text-[#0B2B18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2B18] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF8F2] cursor-pointer whitespace-nowrap"
          >
            <span className="relative z-10">OPEN INVITATION</span>
          </motion.button>
        </motion.div>
      </div>

      {/* Subtle bottom balancer to keep main calligraphy visually centered */}
      <div aria-hidden="true" className="relative z-10 h-6 sm:h-8" />
    </motion.div>
  );
}
