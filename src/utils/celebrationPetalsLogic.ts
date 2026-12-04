export type PetalShape =
  | 'rose-petal'
  | 'blossom'
  | 'heart'
  | 'fleck'
  | 'rose-petal-wide'
  | 'rose-petal-teardrop'
  | 'rose-petal-curled'
  | 'heart-petal';

export interface PetalSpec {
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
  shape: PetalShape;
  isAdditional?: boolean;
}

// Preserved baseline counts from the existing petal rain
export const BASE_MOBILE_PETAL_COUNT = 28;
export const BASE_DESKTOP_PETAL_COUNT = 50;

// Additional red flower petals & red heart petals added alongside the preserved rain
export const EXTRA_MOBILE_PETAL_COUNT = 24;
export const EXTRA_DESKTOP_PETAL_COUNT = 38;

// Extended slightly (~3.35s longer than previous 8850ms) so staggered petals finish naturally
export const CELEBRATION_DURATION_MS = 12200;

// Preserved palettes (used unchanged for existing particles)
const RED_ROSE_COLORS = ['#B81D33', '#9E1B32', '#7A1228', '#C82337', '#A4162A'];
const FLORAL_ACCENT_COLORS = ['#F4C2CC', '#FBF8F2', '#FFFFFF', '#C4A462', '#F3B6C2', '#E8A2B0'];
const BLOSSOM_COLORS = ['#C82337', '#F4C2CC', '#FBF8F2', '#FFFFFF', '#C4A462', '#F6D2BC'];

// Vivid romantic red tones for the additional red flower petals & red heart-shaped petals
export const ADDITIONAL_RED_PETAL_COLORS = [
  '#C82337',
  '#DC2626',
  '#B81D33',
  '#E11D48',
  '#9E1B32',
  '#A4162A',
];

const EXTRA_FLOWER_SHAPES: Array<
  'rose-petal-wide' | 'rose-petal-teardrop' | 'rose-petal-curled'
> = ['rose-petal-wide', 'rose-petal-teardrop', 'rose-petal-curled'];

export function createParticles(
  isMobile: boolean,
  viewportHeight: number,
  viewportWidth: number
): PetalSpec[] {
  const count = isMobile ? BASE_MOBILE_PETAL_COUNT : BASE_DESKTOP_PETAL_COUNT;
  const items: PetalSpec[] = [];
  const safeHeight = Math.max(600, viewportHeight);
  const safeWidth = Math.max(320, viewportWidth);

  // 1. Preserve the existing petal rain particles completely unchanged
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

  // 2. Add additional red flower petals (in varied natural petal shapes) & red heart-shaped petals
  const extraCount = isMobile ? EXTRA_MOBILE_PETAL_COUNT : EXTRA_DESKTOP_PETAL_COUNT;
  for (let j = 0; j < extraCount; j += 1) {
    const seed = (j * 53 + 29) % 100;
    const isSideDrift = j % 7 === 3;
    const isLeftSide = j % 2 === 1;

    const leftPercent = isSideDrift
      ? isLeftSide
        ? -2
        : 101
      : 3 + ((j * 29 + (seed % 13)) % 94);

    const topPercent = isSideDrift ? 5 + (seed % 24) : -6 - (seed % 8);

    const driftPx = isSideDrift
      ? isLeftSide
        ? Math.round(safeWidth * (0.18 + (seed % 24) / 100))
        : -Math.round(safeWidth * (0.18 + (seed % 24) / 100))
      : ((seed % 13) - 6) * (isMobile ? 16 : 26);

    const fallDistancePx = Math.round(safeHeight * (1.16 - topPercent / 100));

    // Mix ~45% red heart-shaped petals and ~55% varied natural red flower petals
    const isHeartPetal = j % 9 === 0 || j % 9 === 2 || j % 9 === 5 || j % 9 === 7;
    const shape: PetalShape = isHeartPetal
      ? 'heart-petal'
      : EXTRA_FLOWER_SHAPES[j % EXTRA_FLOWER_SHAPES.length];

    const color =
      ADDITIONAL_RED_PETAL_COLORS[(j + seed) % ADDITIONAL_RED_PETAL_COLORS.length];

    const size = isHeartPetal ? 14 + (seed % 7) : 14 + (seed % 8);

    // Blend seamlessly from early rain through the extended ~12s tail without abrupt ending
    const delay = Number((0.24 + (j % 16) * 0.25 + (seed % 4) * 0.08).toFixed(3)); // ~0.24s to ~4.23s
    const duration = Number((5.5 + (seed % 17) * 0.12).toFixed(3)); // ~5.5s to ~7.42s

    items.push({
      id: count + j,
      leftPercent,
      topPercent,
      driftPx,
      fallDistancePx,
      size,
      delay,
      duration,
      rotateStart: isHeartPetal ? -20 + (seed % 40) : (seed * 3.6) % 360,
      rotateEnd: isHeartPetal
        ? -18 + ((seed + 22) % 36)
        : ((seed * 3.6) % 360) + (j % 2 === 0 ? 250 : -250),
      flutterScaleX: isHeartPetal ? 0.86 : 0.62 + (seed % 4) * 0.09,
      color,
      shape,
      isAdditional: true,
    });
  }

  return items;
}
