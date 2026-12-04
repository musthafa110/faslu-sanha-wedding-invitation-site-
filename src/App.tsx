import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OpeningScreen } from './components/OpeningScreen';
import { MusicButton } from './components/MusicButton';
import { AdminAccessHeart } from './components/AdminAccessHeart';
import { useWeddingAudio } from './hooks/useWeddingAudio';

const loadInvitationMain = () => import('./components/InvitationMain');
const loadCelebrationPetals = () =>
  import('./components/CelebrationPetals').then((m) => ({ default: m.CelebrationPetals }));
const loadAdminDashboardModal = () =>
  import('./components/AdminDashboardModal').then((m) => ({ default: m.AdminDashboardModal }));

const InvitationMain = lazy(loadInvitationMain);
const CelebrationPetals = lazy(loadCelebrationPetals);
const AdminDashboardModal = lazy(loadAdminDashboardModal);

export default function App() {
  const [isOpened, setIsOpened] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [openingPetalsActive, setOpeningPetalsActive] = useState(false);
  const [submissionPetalsActive, setSubmissionPetalsActive] = useState(false);

  const hasPlayedOpeningPetalsRef = useRef(false);
  const userInteractedRef = useRef(false);
  const prefetchedRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const {
    playerContainerRef,
    isPlaying,
    hasError,
    startFromOpenInvitation,
    togglePlayback,
  } = useWeddingAudio();

  const prefetchInvitationChunks = useCallback(() => {
    if (prefetchedRef.current) return;
    prefetchedRef.current = true;
    void loadInvitationMain();
    void loadCelebrationPetals();
  }, []);

  useEffect(() => {
    if (isOpened) return;
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleApi.requestIdleCallback === 'function') {
      const id = idleApi.requestIdleCallback(prefetchInvitationChunks, { timeout: 1400 });
      return () => idleApi.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetchInvitationChunks, 700);
    return () => window.clearTimeout(timer);
  }, [isOpened, prefetchInvitationChunks]);

  const handleOpenInvitation = useCallback(() => {
    startFromOpenInvitation();
    if (!hasPlayedOpeningPetalsRef.current) {
      hasPlayedOpeningPetalsRef.current = true;
      setOpeningPetalsActive(true);
    }
    setIsOpened(true);
  }, [startFromOpenInvitation]);

  const handleFirstSubmitSuccess = useCallback(() => {
    setSubmissionPetalsActive((prev) => (prev ? prev : true));
  }, []);

  useEffect(() => {
    if (!isOpened) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || userInteractedRef.current) return;

    let stopped = false;
    let lastTime = 0;
    let fractionalScroll = 0;

    const stopAutoScrollPermanently = () => {
      if (stopped) return;
      stopped = true;
      userInteractedRef.current = true;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('wheel', stopAutoScrollPermanently);
      window.removeEventListener('touchstart', stopAutoScrollPermanently);
      window.removeEventListener('pointerdown', stopAutoScrollPermanently);
      window.removeEventListener('mousedown', stopAutoScrollPermanently);
      window.removeEventListener('keydown', stopAutoScrollPermanently);
    };

    const startTimer = window.setTimeout(() => {
      if (stopped || userInteractedRef.current) return;

      // Register passive listeners that never interfere with clicks, buttons, or inputs
      window.addEventListener('wheel', stopAutoScrollPermanently, { passive: true });
      window.addEventListener('touchstart', stopAutoScrollPermanently, { passive: true });
      window.addEventListener('pointerdown', stopAutoScrollPermanently, { passive: true });
      window.addEventListener('mousedown', stopAutoScrollPermanently, { passive: true });
      window.addEventListener('keydown', stopAutoScrollPermanently, { passive: true });

      const step = (now: number) => {
        if (stopped || userInteractedRef.current) return;
        if (lastTime === 0) {
          lastTime = now;
        }
        const dt = Math.min(now - lastTime, 64);
        lastTime = now;

        // Very slow, comfortable reading pace (~30px/sec)
        fractionalScroll += (30 * dt) / 1000;
        if (fractionalScroll >= 1) {
          const px = Math.floor(fractionalScroll);
          fractionalScroll -= px;
          window.scrollBy({ top: px, behavior: 'instant' as ScrollBehavior });
        }

        const reachedBottom =
          window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2;
        if (reachedBottom) {
          stopAutoScrollPermanently();
          return;
        }

        rafRef.current = window.requestAnimationFrame(step);
      };

      rafRef.current = window.requestAnimationFrame(step);
    }, 950);

    return () => {
      window.clearTimeout(startTimer);
      stopAutoScrollPermanently();
    };
  }, [isOpened]);

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#FBF8F2] text-[#1D2B26] relative overflow-x-clip">
          {/* Persistent, unobtrusive YouTube player host (complies with 200x200 YT IFrame requirements without appearing in layout) */}
          <div
            aria-hidden="true"
            data-testid="wedding-youtube-host"
            className="fixed bottom-0 right-0 w-[200px] h-[200px] opacity-[0.001] pointer-events-none overflow-hidden z-0"
          >
            <div ref={playerContainerRef} />
          </div>

          {/* Minimal Top-Right Music Icon Only */}
          <MusicButton
            isPlaying={isPlaying}
            hasError={hasError}
            onToggle={togglePlayback}
          />

          <AnimatePresence>
            {!isOpened && (
              <OpeningScreen
                onOpen={handleOpenInvitation}
                onPrefetchInvitation={prefetchInvitationChunks}
              />
            )}
          </AnimatePresence>

          {isOpened && (
            <Suspense fallback={<div className="min-h-screen bg-[#FBF8F2]" />}>
              <InvitationMain onFirstSubmitSuccess={handleFirstSubmitSuccess} />
            </Suspense>
          )}

          {(openingPetalsActive || submissionPetalsActive) && (
            <Suspense fallback={null}>
              <CelebrationPetals
                active={openingPetalsActive}
                variant="opening"
                onComplete={() => setOpeningPetalsActive(false)}
              />
              <CelebrationPetals
                active={submissionPetalsActive}
                variant="submission"
                onComplete={() => setSubmissionPetalsActive(false)}
              />
            </Suspense>
          )}

          <AdminAccessHeart onOpen={() => setAdminModalOpen(true)} />

          {adminModalOpen && (
            <Suspense fallback={null}>
              <AdminDashboardModal
                isOpen={adminModalOpen}
                onClose={() => setAdminModalOpen(false)}
              />
            </Suspense>
          )}
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
