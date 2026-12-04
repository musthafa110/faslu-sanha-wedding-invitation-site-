export const WEDDING_YOUTUBE_VIDEO_ID = 'ivrumxRUz_Y';
export const WEDDING_YOUTUBE_START_SECONDS = 9;
export const WEDDING_YOUTUBE_URL = 'https://www.youtube.com/watch?v=ivrumxRUz_Y';

export const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

export interface YouTubePlayerVars {
  autoplay: 0 | 1;
  controls: 0 | 1;
  disablekb: 0 | 1;
  enablejsapi: 0 | 1;
  fs: 0 | 1;
  iv_load_policy: 1 | 3;
  modestbranding: 0 | 1;
  playsinline: 0 | 1;
  rel: 0 | 1;
  start: number;
  origin?: string;
}

export function buildYouTubePlayerVars(origin?: string): YouTubePlayerVars {
  const vars: YouTubePlayerVars = {
    autoplay: 0,
    controls: 0,
    disablekb: 1,
    enablejsapi: 1,
    fs: 0,
    iv_load_policy: 3,
    modestbranding: 1,
    playsinline: 1,
    rel: 0,
    start: WEDDING_YOUTUBE_START_SECONDS,
  };

  if (origin && /^https?:\/\//i.test(origin)) {
    vars.origin = origin;
  }

  return vars;
}

export function buildYouTubeEmbedUrl(origin?: string): string {
  const vars = buildYouTubePlayerVars(origin);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(vars)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  return `https://www.youtube.com/embed/${WEDDING_YOUTUBE_VIDEO_ID}?${params.toString()}`;
}

export function shouldSeekInitialStart(
  hasVerifiedInitialSeek: boolean,
  currentTimeSeconds: number
): boolean {
  if (!hasVerifiedInitialSeek) {
    return !Number.isFinite(currentTimeSeconds) || currentTimeSeconds < WEDDING_YOUTUBE_START_SECONDS - 0.5;
  }
  return false;
}

export function mapYouTubeStateToIsPlaying(
  playerState: number,
  previousIsPlaying: boolean
): boolean {
  switch (playerState) {
    case YT_STATE.PLAYING:
      return true;
    case YT_STATE.PAUSED:
    case YT_STATE.ENDED:
    case YT_STATE.UNSTARTED:
    case YT_STATE.CUED:
      return false;
    case YT_STATE.BUFFERING:
      return previousIsPlaying;
    default:
      return previousIsPlaying;
  }
}
