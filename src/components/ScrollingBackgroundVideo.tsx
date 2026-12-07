import { memo, useEffect, useRef, useState } from 'react';

const BACKGROUND_VIDEO_SRC = '/assets/aistudio/bg_sunset_loop.mp4';
const BACKGROUND_POSTER_SRC = '/assets/aistudio/bg_sunset_poster.jpg';

export const ScrollingBackgroundVideo = memo(function ScrollingBackgroundVideo() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [hasVideoError, setHasVideoError] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionPreferenceChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    mediaQuery.addEventListener('change', handleMotionPreferenceChange);
    return () => {
      mediaQuery.removeEventListener('change', handleMotionPreferenceChange);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || prefersReducedMotion || hasVideoError) return;

    video.defaultMuted = true;
    video.muted = true;

    const attemptPlayback = () => {
      if (!video.paused) return;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Handled gracefully by still-image fallback or first gesture unlock below
        });
      }
    };

    attemptPlayback();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        attemptPlayback();
      }
    };

    const handleFirstInteractionFallback = () => {
      if (video.paused) {
        attemptPlayback();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('touchstart', handleFirstInteractionFallback, {
      passive: true,
      once: true,
    });
    window.addEventListener('pointerdown', handleFirstInteractionFallback, {
      passive: true,
      once: true,
    });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('touchstart', handleFirstInteractionFallback);
      window.removeEventListener('pointerdown', handleFirstInteractionFallback);
    };
  }, [prefersReducedMotion, hasVideoError]);

  return (
    <div
      aria-hidden="true"
      data-testid="scrolling-background-layer"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden bg-[#FBF8F2]"
    >
      {/* Matching still-image fallback shown immediately while loading or under reduced-motion */}
      <picture className="absolute inset-0 block w-full h-full">
        <source srcSet="/assets/aistudio/bg_sunset_poster.webp" type="image/webp" />
        <img
          src={BACKGROUND_POSTER_SRC}
          alt=""
          decoding="async"
          className="w-full h-full object-cover object-[54%_50%] md:object-center"
        />
      </picture>

      {!prefersReducedMotion && !hasVideoError && (
        <video
          ref={videoRef}
          data-testid="scrolling-background-video"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          poster={BACKGROUND_POSTER_SRC}
          onError={() => setHasVideoError(true)}
          className="absolute inset-0 w-full h-full object-cover object-[54%_50%] md:object-center"
        >
          <source src={BACKGROUND_VIDEO_SRC} type="video/mp4" />
        </video>
      )}

      {/* Light warm ivory readability veil preserving natural background colours & details */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#FBF8F2]/8 via-[#FBF8F2]/10 to-[#FBF8F2]/18" />
    </div>
  );
});
