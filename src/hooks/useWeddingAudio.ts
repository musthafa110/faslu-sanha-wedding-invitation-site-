import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  buildYouTubeEmbedUrl,
  buildYouTubePlayerVars,
  mapYouTubeStateToIsPlaying,
  shouldSeekInitialStart,
  WEDDING_YOUTUBE_START_SECONDS,
  WEDDING_YOUTUBE_VIDEO_ID,
  YT_STATE,
} from '../utils/youtubeAudioLogic';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  unMute?: () => void;
  setVolume?: (volume: number) => void;
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: number | string;
      height?: number | string;
      videoId?: string;
      playerVars?: ReturnType<typeof buildYouTubePlayerVars>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
        onError?: (event: { target: YTPlayerInstance; data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: typeof YT_STATE;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface WeddingAudioController {
  playerContainerRef: RefObject<HTMLDivElement | null>;
  isPlaying: boolean;
  isPlayerReady: boolean;
  hasError: boolean;
  errorCode: number | null;
  startFromOpenInvitation: () => void;
  togglePlayback: () => void;
}

const YOUTUBE_IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';

export function useWeddingAudio(): WeddingAudioController {
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [errorCode, setErrorCode] = useState<number | null>(null);

  const isReadyRef = useRef(false);
  const isPlayingRef = useRef(false);
  const hasAttemptedOpeningStartRef = useRef(false);
  const hasStartedPlaybackRef = useRef(false);
  const verifiedInitialSeekRef = useRef(false);
  const pendingPlayFromStartRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const createIframeElement = useCallback((): HTMLIFrameElement => {
    const iframe = document.createElement('iframe');
    iframe.width = '200';
    iframe.height = '200';
    iframe.src = buildYouTubeEmbedUrl(
      typeof window !== 'undefined' ? window.location.origin : undefined
    );
    iframe.title = 'Wedding background music player';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.tabIndex = -1;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.border = '0';
    return iframe;
  }, []);

  const initPlayer = useCallback(() => {
    if (!isMountedRef.current) return;
    if (playerRef.current) return;
    const container = playerContainerRef.current;
    if (!container) return;
    if (!window.YT || typeof window.YT.Player !== 'function') return;

    const iframe = createIframeElement();
    container.innerHTML = '';
    container.appendChild(iframe);

    playerRef.current = new window.YT.Player(iframe, {
      events: {
        onReady: (event) => {
          if (!isMountedRef.current) return;
          isReadyRef.current = true;
          setIsPlayerReady(true);

          if (pendingPlayFromStartRef.current) {
            pendingPlayFromStartRef.current = false;
            try {
              event.target.unMute?.();
              event.target.setVolume?.(100);
              event.target.seekTo(WEDDING_YOUTUBE_START_SECONDS, true);
              event.target.playVideo();
              hasStartedPlaybackRef.current = true;
            } catch {
              setHasError(true);
              setIsPlaying(false);
            }
          }
        },
        onStateChange: (event) => {
          if (!isMountedRef.current) return;

          if (event.data === YT_STATE.PLAYING) {
            const currentPos = event.target.getCurrentTime?.() ?? 0;
            if (shouldSeekInitialStart(verifiedInitialSeekRef.current, currentPos)) {
              try {
                event.target.seekTo(WEDDING_YOUTUBE_START_SECONDS, true);
              } catch {
                // Keep playing if seek fails
              }
            }
            verifiedInitialSeekRef.current = true;
            hasStartedPlaybackRef.current = true;
            setHasError(false);
            setErrorCode(null);
            setIsPlaying(true);
            return;
          }

          if (event.data === YT_STATE.ENDED) {
            try {
              event.target.seekTo(WEDDING_YOUTUBE_START_SECONDS, true);
              event.target.playVideo();
            } catch {
              setIsPlaying(false);
            }
            return;
          }

          setIsPlaying((prev) => mapYouTubeStateToIsPlaying(event.data, prev));
        },
        onError: (event) => {
          if (!isMountedRef.current) return;
          pendingPlayFromStartRef.current = false;
          setIsPlaying(false);
          setHasError(true);
          setErrorCode(typeof event.data === 'number' ? event.data : -1);
        },
      },
    });
  }, [createIframeElement]);

  const ensureYouTubeApiLoaded = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    if (window.YT && typeof window.YT.Player === 'function') {
      initPlayer();
      return;
    }

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') {
        try {
          previousReady();
        } catch {
          // Ignore prior callback errors
        }
      }
      initPlayer();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUTUBE_IFRAME_API_SRC}"]`
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = YOUTUBE_IFRAME_API_SRC;
      script.async = true;
      script.onerror = () => {
        if (isMountedRef.current) {
          setHasError(true);
          setIsPlaying(false);
        }
      };
      document.head.appendChild(script);
    }
  }, [initPlayer]);

  useEffect(() => {
    isMountedRef.current = true;
    ensureYouTubeApiLoaded();

    return () => {
      isMountedRef.current = false;
      isReadyRef.current = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors
        }
        playerRef.current = null;
      }
    };
  }, [ensureYouTubeApiLoaded]);

  const startFromOpenInvitation = useCallback(() => {
    if (hasAttemptedOpeningStartRef.current) return;
    hasAttemptedOpeningStartRef.current = true;
    setHasError(false);
    setErrorCode(null);

    if (isPlayingRef.current) return;

    if (isReadyRef.current && playerRef.current) {
      try {
        playerRef.current.unMute?.();
        playerRef.current.setVolume?.(100);
        playerRef.current.seekTo(WEDDING_YOUTUBE_START_SECONDS, true);
        playerRef.current.playVideo();
        hasStartedPlaybackRef.current = true;
      } catch {
        setHasError(true);
        setIsPlaying(false);
      }
      return;
    }

    pendingPlayFromStartRef.current = true;
    ensureYouTubeApiLoaded();
  }, [ensureYouTubeApiLoaded]);

  const togglePlayback = useCallback(() => {
    setHasError(false);
    setErrorCode(null);

    if (!isReadyRef.current || !playerRef.current) {
      pendingPlayFromStartRef.current = !pendingPlayFromStartRef.current;
      ensureYouTubeApiLoaded();
      return;
    }

    // If embed previously errored (e.g., transient network), rebuild player cleanly on retry
    if (hasError) {
      try {
        playerRef.current.destroy();
      } catch {
        // Ignore destroy errors
      }
      playerRef.current = null;
      isReadyRef.current = false;
      hasStartedPlaybackRef.current = false;
      verifiedInitialSeekRef.current = false;
      pendingPlayFromStartRef.current = true;
      ensureYouTubeApiLoaded();
      return;
    }

    if (isPlayingRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        setIsPlaying(false);
      }
      return;
    }

    try {
      playerRef.current.unMute?.();
      playerRef.current.setVolume?.(100);
      if (!hasStartedPlaybackRef.current) {
        playerRef.current.seekTo(WEDDING_YOUTUBE_START_SECONDS, true);
        hasStartedPlaybackRef.current = true;
      }
      playerRef.current.playVideo();
    } catch {
      setHasError(true);
      setIsPlaying(false);
    }
  }, [ensureYouTubeApiLoaded, hasError]);

  return {
    playerContainerRef,
    isPlaying,
    isPlayerReady,
    hasError,
    errorCode,
    startFromOpenInvitation,
    togglePlayback,
  };
}

// Keep unused exported reference check happy if needed
export { WEDDING_YOUTUBE_VIDEO_ID };
