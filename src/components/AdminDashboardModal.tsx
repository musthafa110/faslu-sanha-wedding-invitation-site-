import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  RefreshCw,
  LogOut,
  Search,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  auth,
  checkIsAuthorizedAdmin,
  fetchAllAttendanceForAdmin,
  fetchRegisteredAttendanceRecords,
} from '../firebase';
import {
  computeAttendanceStats,
  filterAndSortAttendance,
  formatGuestDisplayName,
  mergeAttendanceRecords,
  parseJsonResponseSafely,
  type AttendanceRecord,
} from '../utils/attendanceLogic';

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AdminAuthMode = 'env' | 'claimed' | 'unclaimed';

function formatDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

export function AdminDashboardModal({ isOpen, onClose }: AdminDashboardModalProps) {
  // In-memory Bearer token only (never persisted to localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AdminAuthMode | null>(null);
  const [checkingMode, setCheckingMode] = useState(false);

  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const isFetchingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Check whether server admin passcode is set via env, claimed hash, or default
  useEffect(() => {
    if (!isOpen || adminToken) return;
    let active = true;
    setCheckingMode(true);
    setAuthError(null);

    fetch('/api/admin/auth-status')
      .then((res) => parseJsonResponseSafely<{ mode?: AdminAuthMode }>(res))
      .then((data) => {
        if (!active) return;
        setAuthMode(data?.mode || 'env');
      })
      .catch(() => {
        if (active) setAuthMode('env');
      })
      .finally(() => {
        if (active) setCheckingMode(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, adminToken]);

  const fetchAttendance = useCallback(async (token: string) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoadingData(true);
    setDataError(null);
    try {
      let serverRecords: AttendanceRecord[] = [];
      let serverCallSucceeded = false;

      try {
        const res = await fetch('/api/admin/attendance', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setAdminToken(null);
          setRecords([]);
          setAuthError('Session expired. Please enter the password again.');
          return;
        }
        const data = await parseJsonResponseSafely<{
          ok?: boolean;
          records?: AttendanceRecord[];
          error?: string;
        }>(res);
        if (res.ok && data?.ok && Array.isArray(data.records)) {
          serverRecords = data.records;
          serverCallSucceeded = true;
        }
      } catch {
        // Fallback to direct registered Firestore records below
      }

      let mergedRecords = serverRecords;

      // Always reconcile with direct live registered records from Firestore
      try {
        const directFirestoreRecords = await fetchRegisteredAttendanceRecords();
        if (directFirestoreRecords.length > 0) {
          mergedRecords = mergeAttendanceRecords(directFirestoreRecords, mergedRecords);
        }
      } catch {
        // Non-blocking fallback
      }

      // If an authorized Firebase admin session is also active, merge live Firestore list directly
      const currentUser = auth.currentUser;
      if (currentUser) {
        try {
          const isAllowed = await checkIsAuthorizedAdmin(
            currentUser.uid,
            currentUser.email,
            currentUser.emailVerified
          );
          if (isAllowed) {
            const firestoreRecords = await fetchAllAttendanceForAdmin();
            mergedRecords = mergeAttendanceRecords(firestoreRecords, mergedRecords);
          }
        } catch {
          // Non-blocking fallback to server-reconciled Firestore records
        }
      }

      if (!serverCallSucceeded && mergedRecords.length === 0) {
        setDataError('Unable to load attendance responses. Please check your connection.');
        return;
      }

      setRecords(mergedRecords);
    } catch {
      setDataError('Unable to reach the attendance service.');
    } finally {
      isFetchingRef.current = false;
      setLoadingData(false);
    }
  }, []);

  // Load & poll live updates every 5s while authenticated, open, and tab visible
  useEffect(() => {
    if (!isOpen || !adminToken) return;
    void fetchAttendance(adminToken);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAttendance(adminToken);
      }
    }, 5000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isOpen, adminToken, fetchAttendance]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const trimmed = passwordInput.trim();
    if (!trimmed) {
      setAuthError('Please enter a password.');
      return;
    }

    setIsSubmittingAuth(true);
    const endpoint = authMode === 'unclaimed' ? '/api/admin/claim' : '/api/admin/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });

      const data = await parseJsonResponseSafely<{
        ok?: boolean;
        token?: string;
        error?: string;
      }>(res);

      if (!res.ok || !data?.ok || !data.token) {
        setAuthError(data?.error || 'Authentication failed.');
        if (res.status === 409) {
          setAuthMode('claimed');
        }
        return;
      }

      setPasswordInput('');
      setAuthMode('claimed');
      setAdminToken(data.token);
    } catch {
      setAuthError('Unable to verify password. Please try again.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleLogout = async () => {
    const token = adminToken;
    setAdminToken(null);
    setRecords([]);
    setPasswordInput('');
    setAuthError(null);
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
  };

  const stats = useMemo(() => computeAttendanceStats(records), [records]);
  const visibleRecords = useMemo(
    () => filterAndSortAttendance(records, searchQuery),
    [records, searchQuery]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 bg-[#0D3B2E]/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#FBF8F2] border border-[#A98743]/30 rounded-2xl shadow-xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-[#A98743]/20 bg-[#F6F2EA]">
              <div>
                <h2
                  id="admin-modal-title"
                  className="font-serif text-xl sm:text-2xl font-medium tracking-[0.06em] text-[#0D3B2E]"
                >
                  ATTENDANCE OVERVIEW
                </h2>
                <p className="text-xs text-[#5C6662]">
                  Faslu &amp; Sanha · Read-only guest attendance monitor
                </p>
              </div>

              <div className="flex items-center gap-2">
                {adminToken && (
                  <>
                    <motion.button
                      type="button"
                      onClick={() => void fetchAttendance(adminToken)}
                      disabled={loadingData}
                      aria-label="Refresh attendance list"
                      whileHover={!loadingData ? { scale: 1.03 } : undefined}
                      whileTap={!loadingData ? { scale: 0.96 } : undefined}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full liquid-glass-base liquid-glass-ivory text-xs font-medium text-[#0D3B2E] cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`relative z-10 w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="relative z-10 hidden sm:inline">Refresh</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={() => void handleLogout()}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full liquid-glass-base liquid-glass-ivory text-xs font-medium text-[#2D4A3E] cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
                      <span className="relative z-10">Logout</span>
                    </motion.button>
                  </>
                )}

                <motion.button
                  type="button"
                  onClick={onClose}
                  aria-label="Close administration panel"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 26 }}
                  className="relative w-8 h-8 flex items-center justify-center rounded-full liquid-glass-base liquid-glass-ivory text-[#2D4A3E] cursor-pointer"
                >
                  <X className="relative z-10 w-4 h-4" />
                </motion.button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-8">
              {checkingMode ? (
                <div className="py-16 text-center space-y-3">
                  <div className="w-6 h-6 mx-auto border-2 border-[#0D3B2E]/25 border-t-[#0D3B2E] rounded-full animate-spin" />
                  <p className="text-sm text-[#4A5752]">Preparing access…</p>
                </div>
              ) : !adminToken ? (
                <form
                  onSubmit={handleAuthSubmit}
                  className="max-w-sm mx-auto py-8 text-center space-y-5"
                >
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#0D3B2E]/10 text-[#0D3B2E] flex items-center justify-center">
                    {authMode === 'unclaimed' ? (
                      <KeyRound className="w-5 h-5" strokeWidth={1.6} aria-hidden="true" />
                    ) : (
                      <Lock className="w-5 h-5" strokeWidth={1.6} aria-hidden="true" />
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-serif text-2xl text-[#0D3B2E]">
                      {authMode === 'unclaimed'
                        ? 'Set Administrator Password'
                        : 'Administrator Access'}
                    </h3>
                    <p className="text-sm text-[#4A5752] leading-relaxed">
                      {authMode === 'unclaimed'
                        ? 'First-run setup: choose an administrator password (at least 4 characters) to protect the read-only attendance panel.'
                        : 'Enter the administrator password to view guest attendance confirmations.'}
                    </p>
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl border border-red-800/25 bg-red-50/70 text-xs text-red-900 text-left"
                    >
                      {authError}
                    </div>
                  )}

                  <div className="relative">
                    <label htmlFor="admin-password-input" className="sr-only">
                      Administrator password
                    </label>
                    <input
                      id="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoFocus
                      required
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      placeholder={
                        authMode === 'unclaimed'
                          ? 'Choose administrator password'
                          : 'Enter password'
                      }
                      className="w-full px-5 py-3 pr-12 rounded-full bg-[#F6F2EA] text-sm text-[#1D2B26] placeholder:text-[#7A766E] text-center focus:outline-none focus:ring-2 focus:ring-[#0D3B2E]/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6662] hover:text-[#0D3B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E]/30 rounded-full p-1 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <motion.button
                    type="submit"
                    disabled={isSubmittingAuth}
                    whileHover={!isSubmittingAuth ? { scale: 1.015, y: -1 } : undefined}
                    whileTap={!isSubmittingAuth ? { scale: 0.975 } : undefined}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="relative w-full py-3.5 px-6 rounded-full liquid-glass-base liquid-glass-emerald text-xs tracking-[0.22em] uppercase font-medium disabled:opacity-60 cursor-pointer"
                  >
                    <span className="relative z-10">
                      {isSubmittingAuth
                        ? 'Verifying…'
                        : authMode === 'unclaimed'
                          ? 'Save Password & Open'
                          : 'Unlock Overview'}
                    </span>
                  </motion.button>
                </form>
              ) : (
                <div className="space-y-7">
                  {dataError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl border border-red-800/25 bg-red-50/70 text-sm text-red-900"
                    >
                      {dataError}
                    </div>
                  )}

                  {/* Strictly Two Main Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-5 sm:p-6 bg-[#F6F2EA] rounded-2xl">
                      <p className="text-[11px] tracking-[0.2em] uppercase text-[#7A6332]">
                        TOTAL RESPONSES
                      </p>
                      <p className="mt-2 font-serif text-4xl font-medium text-[#0D3B2E] tabular-nums">
                        {stats.totalResponses}
                      </p>
                    </div>

                    <div className="p-5 sm:p-6 bg-[#F6F2EA] rounded-2xl">
                      <p className="text-[11px] tracking-[0.2em] uppercase text-[#7A6332]">
                        TOTAL CONFIRMED GUESTS
                      </p>
                      <p className="mt-2 font-serif text-4xl font-medium text-[#0D3B2E] tabular-nums">
                        {stats.totalConfirmedGuests}
                      </p>
                    </div>
                  </div>

                  {/* Search */}
                  <div className="relative max-w-sm">
                    <Search
                      className="w-4 h-4 text-[#7A8480] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <label htmlFor="admin-search-guests" className="sr-only">
                      Search by guest name
                    </label>
                    <input
                      id="admin-search-guests"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by guest name…"
                      className="w-full pl-11 pr-4 py-2.5 rounded-full bg-[#F6F2EA] text-sm text-[#1D2B26] placeholder:text-[#7A8480] focus:outline-none focus:ring-2 focus:ring-[#0D3B2E]/25"
                    />
                  </div>

                  {/* Read-Only Attendance Table */}
                  <div className="bg-[#F6F2EA] rounded-2xl overflow-x-auto">
                    {loadingData && records.length === 0 ? (
                      <div className="py-14 text-center text-sm text-[#4A5752]">
                        Loading attendance responses…
                      </div>
                    ) : visibleRecords.length === 0 ? (
                      <div className="py-14 text-center text-sm text-[#4A5752]">
                        {records.length === 0
                          ? 'No attendance confirmations have been received yet.'
                          : 'No guest responses match your search.'}
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[#A98743]/20 text-[11px] tracking-[0.16em] uppercase text-[#7A6332]">
                            <th className="py-3.5 px-5 font-medium">Guest Name</th>
                            <th className="py-3.5 px-5 font-medium text-right">
                              Number of Family Members
                            </th>
                            <th className="py-3.5 px-5 font-medium">Submission Date</th>
                            <th className="py-3.5 px-5 font-medium">Last Updated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#A98743]/15">
                          {visibleRecords.map((item) => (
                            <tr
                              key={item.responseId}
                              className="hover:bg-white/40 transition-colors"
                            >
                              <td className="py-3.5 px-5 font-medium text-[#0D3B2E] whitespace-nowrap">
                                {formatGuestDisplayName(item.guestName)}
                              </td>
                              <td className="py-3.5 px-5 text-right tabular-nums text-[#1D2B26]">
                                {item.familyMemberCount}
                              </td>
                              <td className="py-3.5 px-5 text-xs text-[#5C6662] tabular-nums whitespace-nowrap">
                                {formatDateTime(item.createdAtMs)}
                              </td>
                              <td className="py-3.5 px-5 text-xs text-[#5C6662] tabular-nums whitespace-nowrap">
                                {formatDateTime(item.updatedAtMs)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
