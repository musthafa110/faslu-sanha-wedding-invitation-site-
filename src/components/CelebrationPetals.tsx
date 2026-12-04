import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';

export type PetalCelebrationVariant = 'opening' | 'submission';

interface CelebrationPetalsProps {
  active: boolean;
  variant?: PetalCelebrationVariant;
  onComplete: () => void;
}

interface PetalSpec {
  id: number;
  leftPercent: number;
  topPercent: number;
  driftPx: number;
  fallDistancePx: number;
  size: number;
  delay: number;
  duration: number;
  rotateStart: number;
  rotateEnd: number;
  flutterScaleX: number;
  color: string;
  shape: 'rose-petal' | 'blossom' | 'heart' | 'fleck';
}

// Rich crimson & romantic red theme with blush pink, ivory, white, muted gold, and floral pastels
const RED_ROSE_COLORS = ['#B81D33', '#9E1B32', '#7A1228', '#C82337', '#A4162A'];
const FLORAL_ACCENT_COLORS = ['#F4C2CC', '#FBF8F2', '#FFFFFF', '#C4A462', '#F3B6C2', '#E8A2B0'];
const BLOSSOM_COLORS = ['#C82337', '#F4C2CC', '#FBF8F2', '#FFFFFF', '#C4A462', '#F6D2BC'];

function createParticles(
  isMobile: boolean,
  viewportHeight: number,
  viewportWidth: number
): PetalSpec[] {
  const count = isMobile ? 28 : 50;
  const items: PetalSpec[] = [];
  const safeHeight = Math.max(600, viewportHeight);
  const safeWidth = Math.max(320, viewportWidth);

  for (let i = 0; i < count; i += 1) {
    const seed = (i * 41 + 19) % 100;
    const isSideDrift = i % 8 === 2 || i % 8 === 6;
    const isLeftSide = i % 2 === 0;

    const leftPercent = isSideDrift
      ? isLeftSide
        ? -2
        : 101
      : 2 + ((i * 7.1 + (seed % 11)) % 96);

    const topPercent = isSideDrift ? 4 + (seed % 26) : -6 - (seed % 8);

    const driftPx = isSideDrift
      ? isLeftSide
        ? Math.round(safeWidth * (0.2 + (seed % 26) / 100))
        : -Math.round(safeWidth * (0.18 + (seed % 24) / 100))
      : ((seed % 11) - 5) * (isMobile ? 16 : 28);

    const fallDistancePx = Math.round(safeHeight * (1.16 - topPercent / 100));

    // Majority delicate red rose petals, mixed with blossom floral confetti, floating hearts, and tiny flecks
    let shape: PetalSpec['shape'] = 'rose-petal';
    if (i % 7 === 0) {
      shape = 'heart';
    } else if (i % 5 === 0) {
      shape = 'blossom';
    } else if (i % 9 === 4) {
      shape = 'fleck';
    }

    let color: string;
    if (shape === 'heart') {
      color = RED_ROSE_COLORS[i % RED_ROSE_COLORS.length];
    } else if (shape === 'blossom') {
      color = BLOSSOM_COLORS[(i + seed) % BLOSSOM_COLORS.length];
    } else if (shape === 'rose-petal' && i % 5 !== 3) {
      // Strong red overall rain (~80% of rose petals are rich crimson/burgundy red)
      color = RED_ROSE_COLORS[(i + seed) % RED_ROSE_COLORS.length];
    } else {
      color = FLORAL_ACCENT_COLORS[(i + seed) % FLORAL_ACCENT_COLORS.length];
    }

    const size =
      shape === 'fleck'
        ? 6 + (seed % 3)
        : shape === 'heart'
          ? 12 + (seed % 6)
          : shape === 'blossom'
            ? 11 + (seed % 5)
            : 12 + (seed % 8);

    // Total celebration spans 7–9 seconds with staggered gentle release and smooth fade-out
    const delay = (i % 12) * 0.16 + (seed % 5) * 0.05; // ~0.0s to ~1.96s
    const duration = 5.2 + (seed % 16) * 0.11; // ~5.2s to ~6.85s

    items.push({
      id: i,
      leftPercent,
      topPercent,
      driftPx,
      fallDistancePx,
      size,
      delay,
      duration,
      rotateStart: shape === 'heart' ? -16 + (seed % 32) : (seed * 3.6) % 360,
      rotateEnd:
        shape === 'heart'
          ? -14 + ((seed + 20) % 28)
          : ((seed * 3.6) % 360) + (i % 2 === 0 ? 280 : -280),
      flutterScaleX: shape === 'heart' ? 0.9 : 0.64 + (seed % 4) * 0.1,
      color,
      shape,
    });
  }

  return items;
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
    // Complete & clean up particles smoothly after 8.85 seconds (7–9s window)
    const timer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 8850);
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
            height: p.shape === 'rose-petal' ? p.size * 1.28 : p.size,
          }}
        >
          {p.shape === 'heart' ? (
            <span
              className="block leading-none select-none drop-shadow-[0_1px_2px_rgba(122,18,40,0.2)]"
              style={{ fontSize: `${p.size}px` }}
            >
              ❤️
            </span>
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
