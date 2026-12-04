export const WEDDING_DATE_DISPLAY = 'SATURDAY · DECEMBER 19, 2026';
export const WEDDING_TARGET_ISO_IST = '2026-12-19T00:00:00+05:30';
export const WEDDING_TIMEZONE = 'Asia/Kolkata';
export const WEDDING_COMPLETE_MESSAGE = 'THE WEDDING DAY IS HERE!';

export interface CountdownBreakdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isComplete: boolean;
  totalRemainingMs: number;
}

export function getWeddingTargetTimestampMs(): number {
  return Date.parse(WEDDING_TARGET_ISO_IST);
}

export function calculateCountdown(
  nowMs: number,
  targetMs: number = getWeddingTargetTimestampMs()
): CountdownBreakdown {
  const diffMs = targetMs - nowMs;

  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isComplete: true,
      totalRemainingMs: 0,
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  if (totalSeconds <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isComplete: true,
      totalRemainingMs: 0,
    };
  }

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days,
    hours,
    minutes,
    seconds,
    isComplete: false,
    totalRemainingMs: diffMs,
  };
}

export function formatCountdownUnit(value: number): string {
  const safe = Math.max(0, Math.floor(value));
  return safe < 10 ? `0${safe}` : String(safe);
}

export const NASHEED_START_SECONDS = 9;

export function resolveAudioStartPosition(
  requestedSeconds: number = NASHEED_START_SECONDS,
  mediaDuration?: number
): number {
  const safeStart = Math.max(0, Number.isFinite(requestedSeconds) ? requestedSeconds : 0);
  if (
    typeof mediaDuration === 'number' &&
    Number.isFinite(mediaDuration) &&
    mediaDuration > 0 &&
    safeStart >= mediaDuration
  ) {
    return 0;
  }
  return safeStart;
}

export function isDirectAudioSourceUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'youtu.be' ||
      host.endsWith('.youtu.be') ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
