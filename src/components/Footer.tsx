import { motion } from 'motion/react';
import { sanitizeExternalUrl } from '../utils/attendanceLogic';

const WISH_LABS_INSTAGRAM_URL = sanitizeExternalUrl(
  'https://www.instagram.com/wish_labs.in?dmpr=MXNvOTBrOWphamFrbQ%3D%3D&utm_source=qr',
);

export function Footer() {
  return (
    <footer className="relative pt-14 pb-24 px-6 text-center">
      <div className="max-w-xl mx-auto space-y-4">
        <p
          lang="ar"
          dir="rtl"
          className="font-arabic text-2xl sm:text-3xl text-[#0D3B2E] leading-relaxed"
        >
          بَارَكَ اللَّهُ لَكُمَا
        </p>

        <p className="text-sm sm:text-base text-[#3A4742] leading-relaxed text-balance">
          May Allah bless your union and fill your life with happiness and love.
        </p>

        <div className="pt-2">
          <a
            href={WISH_LABS_INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-[11px] font-medium tracking-[0.06em] text-[#2D4A3E]/80 hover:text-[#0D3B2E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E]/40 rounded"
          >
            Designed by
          </a>
        </div>
      </div>

      {/* Exact Bottom Centre: Small Wish Labs Instagram Icon */}
      <motion.a
        href={WISH_LABS_INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Wish Labs on Instagram"
        whileHover={{ scale: 1.14 }}
        whileTap={{ scale: 0.92 }}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 inline-flex items-center justify-center w-9 h-9 text-[#2D4A3E]/80 hover:text-[#0D3B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E]/40 rounded-full transition-colors"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-[17px] h-[17px]"
          aria-hidden="true"
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      </motion.a>
    </footer>
  );
}
