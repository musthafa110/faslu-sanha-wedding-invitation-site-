import { memo, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { sanitizeExternalUrl } from '../utils/attendanceLogic';
import {
  calculateCountdown,
  formatCountdownUnit,
  WEDDING_COMPLETE_MESSAGE,
  WEDDING_DATE_DISPLAY,
  WEDDING_TIMEZONE,
  type CountdownBreakdown,
} from '../utils/countdownLogic';

const VENUE_MAPS_URL = sanitizeExternalUrl('https://share.google/X5IXu0PsMEnIGFZuF');

const CountdownDisplay = memo(function CountdownDisplay() {
  const [countdown, setCountdown] = useState<CountdownBreakdown>(() =>
    calculateCountdown(Date.now())
  );

  useEffect(() => {
    const update = () => {
      setCountdown(calculateCountdown(Date.now()));
    };

    update();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        update();
      }
    }, 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        update();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  if (countdown.isComplete) {
    return (
      <div
        data-testid="countdown-complete-message"
        role="status"
        aria-live="polite"
        className="mt-9 sm:mt-11 px-6 py-7 relative overflow-hidden rounded-[18px] crystal-glass-tile max-w-lg w-full"
      >
        <p className="relative z-10 font-serif text-2xl sm:text-3xl tracking-[0.14em] text-[#87662A]">
          {WEDDING_COMPLETE_MESSAGE}
        </p>
      </div>
    );
  }

  const units = [
    { key: 'days', label: 'DAYS', value: formatCountdownUnit(countdown.days) },
    { key: 'hours', label: 'HOURS', value: formatCountdownUnit(countdown.hours) },
    { key: 'minutes', label: 'MINUTES', value: formatCountdownUnit(countdown.minutes) },
    { key: 'seconds', label: 'SECONDS', value: formatCountdownUnit(countdown.seconds) },
  ];

  return (
    <div
      aria-label={`Countdown to December 19, 2026 (${WEDDING_TIMEZONE})`}
      data-testid="wedding-countdown-grid"
      className="mt-9 sm:mt-11 w-full max-w-[740px] grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5"
    >
      {units.map((unit) => (
        <div
          key={unit.key}
          data-testid={`countdown-${unit.key}`}
          className="relative overflow-hidden rounded-[18px] crystal-glass-tile py-6 sm:py-7 px-3 flex flex-col items-center justify-center"
        >
          <span className="relative z-10 font-serif text-[2.6rem] sm:text-[3.25rem] font-normal leading-none text-[#87662A] tabular-nums tracking-[0.04em] select-none">
            {unit.value}
          </span>
          <span className="relative z-10 mt-2.5 text-[10px] sm:text-[11px] tracking-[0.26em] uppercase text-[#1D2B26] font-medium">
            {unit.label}
          </span>
        </div>
      ))}
    </div>
  );
});

export function VenueSection() {
  return (
    <section
      id="venue"
      aria-label="Save the Date Countdown and Wedding Venue"
      className="py-12 sm:py-18 px-4 sm:px-6"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        data-testid="save-the-date-crystal-card"
        className="max-w-[920px] mx-auto relative overflow-hidden rounded-[28px] crystal-glass-panel"
      >
        {/* Card Content */}
        <div className="relative z-10 px-5 py-11 sm:px-12 sm:py-14 md:py-16 text-center flex flex-col items-center">
          {/* 1. Save the Date Heading & Date */}
          <h2 className="font-serif italic text-[2.25rem] sm:text-[2.75rem] font-normal text-[#87662A] leading-tight">
            Save the Date
          </h2>
          <p className="mt-2.5 text-[11px] sm:text-xs tracking-[0.28em] uppercase text-[#1D2B26] font-medium">
            {WEDDING_DATE_DISPLAY}
          </p>

          {/* 2. Live Real-Time IST Countdown */}
          <CountdownDisplay />

          {/* Subtle Thin Decorative Gold Accent */}
          <div
            aria-hidden="true"
            className="w-24 h-px bg-[#A98743]/55 mx-auto my-8 sm:my-9"
          />

          {/* 3. Location & Venue (No invented time) */}
          <div className="space-y-1.5">
            <h3 className="text-sm sm:text-base tracking-[0.26em] uppercase text-[#1D2B26] font-medium">
              QATAR AUDITORIUM
            </h3>
            <p className="text-[11px] sm:text-xs tracking-[0.24em] uppercase text-[#2D3B36]">
              MALAPPURAM, KERALA
            </p>
          </div>

          <div className="mt-7 flex flex-col items-center">
            <motion.a
              href={VENUE_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.025, y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="relative inline-flex items-center justify-center px-9 py-3.5 rounded-full liquid-glass-base liquid-glass-ivory text-[#1D2B26] text-[11px] tracking-[0.26em] uppercase font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF8F2] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="relative z-10">VIEW LOCATION</span>
            </motion.a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
