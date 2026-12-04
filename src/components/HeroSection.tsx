import { motion } from 'motion/react';
import { ArchBackdropPattern, SubtleRosetteAccent } from './IslamicOrnaments';

export function HeroSection() {
  return (
    <section
      aria-label="Wedding Invitation Opening"
      className="relative flex flex-col items-center justify-center px-6 pt-20 pb-7 sm:pt-24 sm:pb-9 overflow-hidden"
    >
      <ArchBackdropPattern />

      <div className="relative z-10 w-full max-w-3xl text-center space-y-10">
        {/* Bismillah & Single Quranic Verse */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8 sm:space-y-9 mb-12 sm:mb-14"
        >
          <p
            lang="ar"
            dir="rtl"
            className="font-arabic text-[1.7rem] sm:text-[2.15rem] text-[#0D3B2E] leading-relaxed"
          >
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>

          <div className="space-y-1.5">
            <p
              lang="ar"
              dir="rtl"
              className="font-arabic text-lg sm:text-[1.4rem] text-[#2D4A3E]/95 leading-relaxed"
            >
              وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنْفُسِكُمْ أَزْوَاجًا
            </p>
            <p className="max-w-md mx-auto font-serif italic text-sm sm:text-base text-[#3A4742] leading-relaxed text-balance">
              &ldquo;And among His signs is that He created for you spouses from among yourselves.&rdquo;
            </p>
            <p className="text-[11px] sm:text-xs tracking-[0.22em] uppercase text-[#7A6332]">
              Surah Ar-Rum (30:21)
            </p>
          </div>
        </motion.div>

        {/* Invitation Heading */}
        <div className="space-y-5 mb-6 sm:mb-7">
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="text-xs sm:text-[13px] tracking-[0.34em] uppercase font-medium text-[#0D3B2E]"
          >
            WEDDING INVITATION
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-md mx-auto text-sm sm:text-base text-[#3A4742] leading-relaxed text-balance"
          >
            With the blessings of Allah and our families, we invite you to celebrate our special day.
          </motion.p>
        </div>

        <SubtleRosetteAccent />
      </div>
    </section>
  );
}
