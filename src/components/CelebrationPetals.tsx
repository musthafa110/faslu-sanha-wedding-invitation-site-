import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CELEBRATION_DURATION_MS,
  createParticles,
} from '../utils/celebrationPetalsLogic';

export type PetalCelebrationVariant = 'opening' | 'submission';

interface CelebrationPetalsProps {
  active: boolean;
  variant?: PetalCelebrationVariant;
  onComplete: () => void;
}

export function CelebrationPetals({
  active,
  variant = 'submission',
  onComplete,
}: CelebrationPetalsProps) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });
  }, [active]);

  const particles = useMemo(
    () =>
      createParticles(
        viewport.width < 640,
        viewport.height,
        viewport.width
      ),
    [viewport.height, viewport.width]
  );

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!active) return;
    if (prefersReducedMotion) {
      onCompleteRef.current();
      return;
    }
    // Complete & clean up particles smoothly after extended celebration duration
    const timer = window.setTimeout(() => {
      onCompleteRef.current();
    }, CELEBRATION_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [active, prefersReducedMotion]);

  if (!active || prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      data-testid={variant === 'opening' ? 'opening-floral-petals' : 'celebration-petals'}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      {particles.map((p) => (
        <motion.div
          key={`${variant}-${p.id}`}
          initial={{
            y: 0,
            x: 0,
            opacity: 0,
            rotate: p.rotateStart,
            scaleX: 1,
          }}
          animate={{
            y: p.fallDistancePx,
            x: p.driftPx,
            opacity: [0, 0.94, 0.92, 0.72, 0],
            rotate: p.rotateEnd,
            scaleX: [1, p.flutterScaleX, 1, p.flutterScaleX, 1],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: [0.22, 0.48, 0.42, 0.96],
          }}
          style={{
            position: 'absolute',
            top: `${p.topPercent}%`,
            left: `${p.leftPercent}%`,
            width: p.size,
            height:
              p.shape === 'rose-petal' ||
              p.shape === 'rose-petal-wide' ||
              p.shape === 'rose-petal-teardrop' ||
              p.shape === 'rose-petal-curled'
                ? p.size * 1.28
                : p.size,
            willChange: 'transform, opacity',
            pointerEvents: 'none',
          }}
        >
          {p.shape === 'heart' ? (
            <span
              className="block leading-none select-none drop-shadow-[0_1px_2px_rgba(122,18,40,0.2)]"
              style={{ fontSize: `${p.size}px` }}
            >
              ❤️
            </span>
          ) : p.shape === 'heart-petal' ? (
            <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
              <path
                d="M12 21.3 C12 21.3 3.4 15.2 2.5 9.2 C1.9 5.2 5 2.6 8.2 2.8 C10.1 2.9 11.4 4 12 5.3 C12.6 4 13.9 2.9 15.8 2.8 C19 2.6 22.1 5.2 21.5 9.2 C20.6 15.2 12 21.3 12 21.3 Z"
                fill={p.color}
                fillOpacity="0.93"
              />
            </svg>
          ) : p.shape === 'rose-petal' ? (
            <svg
              viewBox="0 0 24 30"
              fill="none"
              className="w-full h-full drop-shadow-[0_1px_2px_rgba(122,18,40,0.12)]"
            >
              <path
                d="M12 2 C18.5 6.5, 22 15.5, 14.5 26 C12.5 28.5, 9 28, 7 25.2 C2.5 18.5, 5 8, 12 2 Z"
                fill={p.color}
                fillOpacity="0.92"
              />
            </svg>
          ) : p.shape === 'rose-petal-wide' ? (
            <svg viewBox="0 0 26 30" fill="none" className="w-full h-full">
              <path
                d="M13 2.5 C21 4.5, 24.5 13, 20.5 22 C17.5 28, 8.5 28.5, 5 22.5 C1.5 16.5, 5.5 4.5, 13 2.5 Z"
                fill={p.color}
                fillOpacity="0.92"
              />
            </svg>
          ) : p.shape === 'rose-petal-teardrop' ? (
            <svg viewBox="0 0 24 30" fill="none" className="w-full h-full">
              <path
                d="M12.5 1.8 C15 8, 21.5 14, 18.5 22.5 C16.5 27.5, 8.5 28.2, 5.5 23 C2 16.5, 8.5 8.5, 12.5 1.8 Z"
                fill={p.color}
                fillOpacity="0.91"
              />
            </svg>
          ) : p.shape === 'rose-petal-curled' ? (
            <svg viewBox="0 0 24 30" fill="none" className="w-full h-full">
              <path
                d="M15 2 C21.5 7, 20 17, 13.5 25 C10 29, 4.5 26.5, 4 20.5 C3.5 13.5, 8.5 6.5, 15 2 Z"
                fill={p.color}
                fillOpacity="0.92"
              />
            </svg>
          ) : p.shape === 'blossom' ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-full h-full drop-shadow-[0_1px_1px_rgba(0,0,0,0.06)]"
            >
              <circle cx="12" cy="5.8" r="4" fill={p.color} fillOpacity="0.92" />
              <circle cx="18" cy="10.2" r="4" fill={p.color} fillOpacity="0.9" />
              <circle cx="15.8" cy="17.2" r="4" fill={p.color} fillOpacity="0.92" />
              <circle cx="8.2" cy="17.2" r="4" fill={p.color} fillOpacity="0.9" />
              <circle cx="6" cy="10.2" r="4" fill={p.color} fillOpacity="0.92" />
              <circle cx="12" cy="12" r="2.4" fill="#C4A462" fillOpacity="0.92" />
            </svg>
          ) : (
            <svg viewBox="0 0 12 12" fill="none" className="w-full h-full">
              <path
                d="M6 1 C9 3, 11 7, 6 11 C1 7, 3 3, 6 1 Z"
                fill={p.color}
                fillOpacity="0.88"
              />
            </svg>
          )}
        </motion.div>
      ))}
    </div>
  );
}
