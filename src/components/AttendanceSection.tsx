import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Minus, Plus, Check, AlertCircle } from 'lucide-react';
import { fetchAttendanceById, saveGuestAttendance } from '../firebase';
import {
  ATTENDANCE_CONSTRAINTS,
  formatGuestDisplayName,
  isValidResponseId,
  parseJsonResponseSafely,
  resolveDeviceResponseId,
  validateAttendanceInput,
  type AttendanceFormErrors,
  type AttendanceRecord,
} from '../utils/attendanceLogic';

const STORAGE_KEY = 'wl_attendance_response_id';

interface AttendanceSectionProps {
  onFirstSubmitSuccess: () => void;
}

function safeReadStoredResponseId(): string | null {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return isValidResponseId(val) ? val : null;
  } catch {
    return null;
  }
}

function safeWriteStoredResponseId(responseId: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, responseId);
  } catch {
    // Fallback gracefully when storage is restricted
  }
}

async function syncConfirmedRecordToServer(record: AttendanceRecord): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch('/api/attendance/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        keepalive: true,
        body: JSON.stringify(record),
      });
      if (res.ok) return;
    } catch {
      // Retry once after brief delay
    }
    if (attempt === 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    }
  }
}

export function AttendanceSection({ onFirstSubmitSuccess }: AttendanceSectionProps) {
  const [familyMemberCount, setFamilyMemberCount] = useState<number>(1);
  const [guestName, setGuestName] = useState<string>('');

  const [existingRecord, setExistingRecord] = useState<AttendanceRecord | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<AttendanceFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const submittingRef = useRef(false);
  const deviceResponseIdRef = useRef<string | null>(safeReadStoredResponseId());

  useEffect(() => {
    let active = true;

    async function loadReturningVisitorResponse() {
      try {
        let cookieId: string | null = null;

        try {
          const res = await fetch('/api/attendance/session', { credentials: 'include' });
          if (res.ok) {
            const data = await parseJsonResponseSafely<{ responseId?: unknown }>(res);
            if (data && isValidResponseId(data.responseId)) {
              cookieId = data.responseId;
            }
          }
        } catch {
          // Fallback to localStorage below
        }

        const storedId = safeReadStoredResponseId();
        const candidateId = cookieId || storedId;

        if (candidateId) {
          deviceResponseIdRef.current = candidateId;
          safeWriteStoredResponseId(candidateId);
          const record = await fetchAttendanceById(candidateId);
          if (active && record) {
            deviceResponseIdRef.current = record.responseId;
            setExistingRecord(record);
            setFamilyMemberCount(record.familyMemberCount);
            setGuestName(record.guestName);
            void syncConfirmedRecordToServer(record);
          }
        }
      } catch (err) {
        console.error('Failed to retrieve existing attendance response:', err);
      } finally {
        if (active) setIsBootstrapping(false);
      }
    }

    void loadReturningVisitorResponse();
    return () => {
      active = false;
    };
  }, []);

  const handleDecrement = () => {
    if (isSubmitting) return;
    setFamilyMemberCount((prev) =>
      Math.max(ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS, prev - 1)
    );
  };

  const handleIncrement = () => {
    if (isSubmitting) return;
    setFamilyMemberCount((prev) =>
      Math.min(ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS, prev + 1)
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    setServerError(null);

    const validation = validateAttendanceInput({
      guestName,
      familyMemberCount,
    });

    if (!validation.valid || !validation.sanitized) {
      setErrors(validation.errors);
      return;
    }

    submittingRef.current = true;
    setErrors({});
    setIsSubmitting(true);

    try {
      const resolved = resolveDeviceResponseId({
        inMemoryId: existingRecord?.responseId ?? deviceResponseIdRef.current,
        storedId: safeReadStoredResponseId(),
      });
      let targetResponseId = resolved.responseId;
      let sanitizedPayload = validation.sanitized;

      try {
        const validateRes = await fetch('/api/attendance/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            ...validation.sanitized,
            existingResponseId: resolved.isExisting ? resolved.responseId : undefined,
          }),
        });

        const validateData = await parseJsonResponseSafely<{
          ok?: boolean;
          responseId?: string;
          sanitized?: typeof validation.sanitized;
          errors?: AttendanceFormErrors;
          error?: string;
        }>(validateRes);

        if (validateData !== null) {
          if (
            !validateRes.ok ||
            !validateData.ok ||
            !validateData.responseId ||
            !validateData.sanitized
          ) {
            if (validateData.errors) setErrors(validateData.errors);
            setServerError(validateData.error || 'Unable to save your response. Please try again.');
            return;
          }

          targetResponseId = validateData.responseId;
          sanitizedPayload = validateData.sanitized;
        }
      } catch {
        // Proceed with client-validated payload and token when API server is unavailable (e.g., static hosting)
      }

      deviceResponseIdRef.current = targetResponseId;
      safeWriteStoredResponseId(targetResponseId);

      const saved = await saveGuestAttendance(targetResponseId, sanitizedPayload);

      await syncConfirmedRecordToServer(saved);

      setExistingRecord(saved);
      setFamilyMemberCount(saved.familyMemberCount);
      setGuestName(saved.guestName);
      setIsEditing(false);

      onFirstSubmitSuccess();
    } catch (err) {
      console.error('Attendance submission error:', err);
      setServerError(
        'We could not save your response right now. Please check your connection and try again.'
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = () => {
    if (!existingRecord) return;
    setFamilyMemberCount(existingRecord.familyMemberCount);
    setGuestName(existingRecord.guestName);
    setErrors({});
    setServerError(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    if (!existingRecord || isSubmitting) return;
    setFamilyMemberCount(existingRecord.familyMemberCount);
    setGuestName(existingRecord.guestName);
    setErrors({});
    setServerError(null);
    setIsEditing(false);
  };

  const showSuccessView = existingRecord !== null && !isEditing;

  return (
    <section
      id="attendance"
      aria-label="Family Attendance Confirmation"
      className="py-14 sm:py-20 px-6"
    >
      <div className="max-w-[420px] mx-auto">
        {isBootstrapping ? (
          <div className="bg-[#F6F2EA] rounded-[22px] shadow-[0_6px_28px_rgba(29,43,38,0.04)] px-7 py-12 text-center space-y-3">
            <div className="w-5 h-5 mx-auto border-2 border-[#6B0018]/25 border-t-[#6B0018] rounded-full animate-spin" />
            <p className="text-xs text-[#183328]">Loading…</p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {showSuccessView && existingRecord ? (
              <motion.div
                key="attendance-success"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="relative overflow-hidden crystal-glass-panel rounded-[26px] px-7 py-10 sm:px-9 sm:py-11 text-center"
                data-testid="attendance-success-view"
              >
                <div className="relative z-10 space-y-6">
                  <div className="w-11 h-11 mx-auto rounded-full bg-[#166534]/12 text-[#166534] flex items-center justify-center">
                    <Check className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                  </div>

                  <div className="space-y-4">
                    <h2 className="font-serif text-3xl sm:text-[2.1rem] font-medium text-[#072016] leading-tight">
                      Thank You
                    </h2>

                    <p className="text-sm sm:text-[15px] text-[#0D281D] leading-relaxed text-balance">
                      Your presence and prayers mean so much to us. Please keep our families and our new beginning in your duas. We are truly grateful to celebrate this blessed occasion with you.
                    </p>

                    <p
                      lang="ar"
                      dir="rtl"
                      className="pt-1 font-arabic text-2xl sm:text-[1.7rem] font-bold text-[#0B3D22] leading-relaxed"
                    >
                      إِنْ شَاءَ اللَّهُ
                    </p>

                    <div className="pt-1 space-y-1 text-sm text-[#0F2C21]">
                      <p>With Best Compliments &amp; Prayers,</p>
                      <p className="font-semibold text-[#072016]">Family &amp; Loved Ones</p>
                    </div>
                  </div>

                  <div className="pt-2 space-y-1 text-sm text-[#0B2A1E]">
                    <p className="font-serif text-base text-[#092318]">
                      {formatGuestDisplayName(existingRecord.guestName)}
                    </p>
                    <p className="text-[11px] tracking-[0.18em] uppercase text-[#574118] tabular-nums">
                      {existingRecord.familyMemberCount}{' '}
                      {existingRecord.familyMemberCount === 1
                        ? 'Family Member Attending'
                        : 'Family Members Attending'}
                    </p>
                  </div>

                  <div className="pt-1">
                    <motion.button
                      type="button"
                      onClick={handleStartEdit}
                      whileHover={{ scale: 1.02, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="relative px-7 py-3 rounded-full liquid-glass-base liquid-glass-ivory text-[#4D0011] text-xs tracking-[0.22em] uppercase font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B0018] cursor-pointer whitespace-nowrap"
                    >
                      <span className="relative z-10">Edit Response</span>
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.form
                key="attendance-form"
                onSubmit={handleSubmit}
                noValidate
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5"
              >
                <div className="bg-[#F6F2EA] rounded-[22px] shadow-[0_6px_28px_rgba(29,43,38,0.04)] px-7 py-9 sm:px-9 sm:py-10 text-center">
                  <p className="font-serif italic text-[1.35rem] sm:text-2xl text-[#0B271B] leading-snug text-balance">
                    How many family members will attend?
                  </p>

                  <div className="mt-7 flex items-center justify-center gap-7 sm:gap-9">
                    <motion.button
                      type="button"
                      onClick={handleDecrement}
                      disabled={isSubmitting || familyMemberCount <= ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS}
                      aria-label="Decrease number of family members"
                      whileHover={
                        !isSubmitting && familyMemberCount > ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS
                          ? { scale: 1.06 }
                          : undefined
                      }
                      whileTap={
                        !isSubmitting && familyMemberCount > ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS
                          ? { scale: 0.92 }
                          : undefined
                      }
                      transition={{ type: 'spring', stiffness: 450, damping: 26 }}
                      className="relative w-12 h-12 rounded-full liquid-glass-base liquid-glass-ivory text-[#092318] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B0018]/40 cursor-pointer"
                    >
                      <Minus className="relative z-10 w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                    </motion.button>

                    <motion.span
                      key={familyMemberCount}
                      initial={{ opacity: 0.5, scale: 0.88 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      aria-live="polite"
                      data-testid="family-member-count"
                      className="font-serif text-5xl sm:text-[3.25rem] font-normal text-[#092318] tabular-nums min-w-[3.25rem] text-center select-none"
                    >
                      {familyMemberCount}
                    </motion.span>

                    <motion.button
                      type="button"
                      onClick={handleIncrement}
                      disabled={isSubmitting || familyMemberCount >= ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS}
                      aria-label="Increase number of family members"
                      whileHover={
                        !isSubmitting && familyMemberCount < ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS
                          ? { scale: 1.06 }
                          : undefined
                      }
                      whileTap={
                        !isSubmitting && familyMemberCount < ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS
                          ? { scale: 0.92 }
                          : undefined
                      }
                      transition={{ type: 'spring', stiffness: 450, damping: 26 }}
                      className="relative w-12 h-12 rounded-full liquid-glass-base liquid-glass-ivory text-[#092318] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B0018]/40 cursor-pointer"
                    >
                      <Plus className="relative z-10 w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                    </motion.button>
                  </div>

                  <p className="mt-6 text-[10px] sm:text-[11px] tracking-[0.26em] uppercase text-[#1D382D] font-medium">
                    INCLUDING YOURSELF
                  </p>

                  {errors.familyMemberCount && (
                    <p className="mt-3 text-xs text-red-800">{errors.familyMemberCount}</p>
                  )}
                </div>

                {serverError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl bg-red-50/90 text-xs text-red-900 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{serverError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="guest-name-input" className="sr-only">
                    Your name (optional)
                  </label>
                  <input
                    id="guest-name-input"
                    name="guestName"
                    type="text"
                    maxLength={ATTENDANCE_CONSTRAINTS.GUEST_NAME_MAX_LENGTH}
                    disabled={isSubmitting}
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value);
                      if (errors.guestName) setErrors((prev) => ({ ...prev, guestName: undefined }));
                    }}
                    placeholder="Your name (optional)"
                    aria-invalid={Boolean(errors.guestName)}
                    className="w-full px-6 py-3.5 rounded-full bg-[#F6F2EA] text-[#092318] placeholder:text-[#334F43] text-sm text-center focus:outline-none focus:ring-2 focus:ring-[#6B0018]/30 transition-shadow"
                  />
                  {errors.guestName && (
                    <p className="mt-1.5 text-center text-xs text-red-800">{errors.guestName}</p>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  <motion.button
                    type="submit"
                    disabled={isSubmitting}
                    whileHover={!isSubmitting ? { scale: 1.015, y: -1 } : undefined}
                    whileTap={!isSubmitting ? { scale: 0.975 } : undefined}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="relative w-full py-4 px-8 rounded-full liquid-glass-base liquid-glass-emerald text-xs tracking-[0.28em] uppercase font-medium disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D3B2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF8F2] cursor-pointer"
                  >
                    <span className="relative z-10">
                      {isSubmitting ? 'SAVING…' : 'SUBMIT'}
                    </span>
                  </motion.button>

                  {isEditing && (
                    <motion.button
                      type="button"
                      onClick={handleCancelEdit}
                      disabled={isSubmitting}
                      whileHover={!isSubmitting ? { scale: 1.01 } : undefined}
                      whileTap={!isSubmitting ? { scale: 0.98 } : undefined}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="relative w-full py-2.5 rounded-full liquid-glass-base liquid-glass-ivory text-xs tracking-[0.2em] uppercase text-[#0B2A1E] cursor-pointer"
                    >
                      <span className="relative z-10">Cancel</span>
                    </motion.button>
                  )}
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
