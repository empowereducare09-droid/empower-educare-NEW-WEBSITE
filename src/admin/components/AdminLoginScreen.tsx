import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import {
  FirebaseClientAuthError,
  isFirebaseWebConfigured,
} from '../services/firebaseAuthClient';
import type { MfaEnrollResponse } from '../types';

export interface AdminLoginScreenProps {
  readonly onAuthenticated: () => void;
}

export function AdminLoginScreen({ onAuthenticated }: AdminLoginScreenProps) {
  const {
    status,
    user,
    sessionExpiredNotice,
    backendUnavailableError,
    signInWithEmailPassword,
    completeMfaEnrollment,
    verifyMfa,
    logout,
    clearNotices,
  } = useAdminAuth();

  // Sign-in form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // MFA enrollment state
  const [enrollData, setEnrollData] = useState<MfaEnrollResponse | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [copiedKey, setCopiedKey] = useState<'secret' | 'codes' | null>(null);
  const [recoveryCodesOnce, setRecoveryCodesOnce] = useState<
    readonly string[] | null
  >(null);
  const [recoveryAcknowledged, setRecoveryAcknowledged] = useState(false);

  // MFA verification state
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');

  const firebaseConfigured = isFirebaseWebConfigured();

  // Automatically start TOTP enrollment when the server requires mandatory MFA enrollment.
  useEffect(() => {
    if (
      status !== 'mfa_enrollment_required' ||
      enrollData !== null ||
      recoveryCodesOnce !== null
    ) {
      return;
    }

    let cancelled = false;
    setEnrollLoading(true);
    setErrorMessage(null);
    adminApi
      .startMfaEnrollment()
      .then((data) => {
        if (!cancelled) {
          setEnrollData(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to initialize MFA enrollment.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setEnrollLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [status, enrollData, recoveryCodesOnce]);

  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    clearNotices();
    setSubmitting(true);
    try {
      const me = await signInWithEmailPassword(email, password);
      setPassword('');
      if (me.authenticated && me.sessionState === 'active') {
        onAuthenticated();
      }
    } catch (err) {
      if (
        err instanceof FirebaseClientAuthError ||
        err instanceof AdminApiError
      ) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          'Authentication failed. Verify your credentials and backend connectivity.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEnrollment = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const result = await completeMfaEnrollment(totpCode.trim());
      setTotpCode('');
      setEnrollData(null);
      setRecoveryCodesOnce(result.recoveryCodes);
      setRecoveryAcknowledged(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Verification failed. Enter a fresh 6-digit code from your authenticator app.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyMfa = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      if (useRecoveryMode) {
        await verifyMfa({ recoveryCode: recoveryCodeInput.trim() });
        setRecoveryCodeInput('');
      } else {
        await verifyMfa({ code: totpCode.trim() });
        setTotpCode('');
      }
      onAuthenticated();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Multi-factor verification failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (text: string, key: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const handleFinishRecoveryStep = () => {
    // Clear one-time plaintext recovery codes from component memory immediately.
    setRecoveryCodesOnce(null);
    setRecoveryAcknowledged(false);
    onAuthenticated();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <img
            src="/images/empower-educare-logo.png"
            alt="Empower Educare official logo"
            className="mx-auto mb-3 h-16 w-16 object-contain"
          />
          <div
            className="mx-auto mb-2.5 h-1 w-12 rounded-sm bg-[#F6A45B]"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold uppercase tracking-widest text-[#174A85]">
            Empower Educare India Pvt. Ltd.
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#102A43]">
            Master Admin System
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Authorized institutional governance console
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 sm:p-7">
          {sessionExpiredNotice && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{sessionExpiredNotice}</span>
            </div>
          )}

          {backendUnavailableError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{backendUnavailableError}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* One-Time Recovery Codes Acknowledgment Screen */}
          {recoveryCodesOnce ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                <h2 className="text-base font-semibold text-[#102A43]">
                  Save Your One-Time Recovery Codes
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#475569]">
                Multi-factor authentication is now enabled. Store these 10 single-use
                recovery codes in a secure password vault. They will never be displayed again.
              </p>

              <div className="grid grid-cols-2 gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs text-[#102A43] tabular-nums">
                {recoveryCodesOnce.map((code) => (
                  <div
                    key={code}
                    className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-center font-medium"
                  >
                    {code}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  void handleCopyText(recoveryCodesOnce.join('\n'), 'codes')
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
              >
                {copiedKey === 'codes' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Recovery Codes Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy All Recovery Codes
                  </>
                )}
              </button>

              <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recoveryAcknowledged}
                  onChange={(e) => setRecoveryAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded border-[#CBD5E1] text-[#174A85]"
                />
                <span>
                  I have securely stored these recovery codes and understand each code
                  can only be used once.
                </span>
              </label>

              <button
                type="button"
                disabled={!recoveryAcknowledged}
                onClick={handleFinishRecoveryStep}
                className="w-full rounded-md bg-[#174A85] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
              >
                Continue to Master Admin Dashboard
              </button>
            </div>
          ) : status === 'mfa_enrollment_required' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-[#174A85]" />
                <div>
                  <h2 className="text-base font-semibold text-[#102A43]">
                    Mandatory MFA Enrollment
                  </h2>
                  <p className="text-xs text-[#64748B]">{user?.email}</p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#475569]">
                Your role requires Time-Based One-Time Password (TOTP) multi-factor
                authentication. Add this setup key in Google Authenticator, Authy, or
                another TOTP app, then enter the 6-digit code to activate MFA.
              </p>

              {enrollLoading ? (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-[#64748B]">
                  Generating encrypted TOTP enrollment secret…
                </div>
              ) : enrollData ? (
                <div className="space-y-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Authenticator Setup Key (Base32)
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded border border-[#CBD5E1] bg-white px-3 py-2">
                      <code className="break-all font-mono text-xs font-semibold text-[#102A43]">
                        {enrollData.secretBase32}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(enrollData.secretBase32, 'secret')
                        }
                        aria-label="Copy setup key"
                        className="shrink-0 rounded p-1 text-[#174A85] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        {copiedKey === 'secret' ? (
                          <Check className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    Account: <span className="font-medium text-[#334155]">{enrollData.accountName}</span> · Issuer: {enrollData.issuer}
                  </p>
                </div>
              ) : null}

              <form onSubmit={(e) => void handleConfirmEnrollment(e)} className="space-y-3">
                <div>
                  <label
                    htmlFor="mfa-enroll-code"
                    className="block text-xs font-medium text-[#334155]"
                  >
                    6-Digit Authenticator Code
                  </label>
                  <input
                    id="mfa-enroll-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) =>
                      setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="000000"
                    className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-sm tracking-widest text-[#102A43] focus:border-[#174A85] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting || totpCode.length !== 6 || !enrollData}
                  className="w-full rounded-md bg-[#174A85] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Confirming…' : 'Confirm & Enable MFA'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#102A43] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Cancel and Sign Out
              </button>
            </div>
          ) : status === 'mfa_required' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#174A85]" />
                <div>
                  <h2 className="text-base font-semibold text-[#102A43]">
                    Two-Factor Verification
                  </h2>
                  <p className="text-xs text-[#64748B]">{user?.email}</p>
                </div>
              </div>

              <form onSubmit={(e) => void handleVerifyMfa(e)} className="space-y-4">
                {useRecoveryMode ? (
                  <div>
                    <label
                      htmlFor="mfa-recovery-input"
                      className="block text-xs font-medium text-[#334155]"
                    >
                      Single-Use Recovery Code
                    </label>
                    <input
                      id="mfa-recovery-input"
                      type="text"
                      required
                      value={recoveryCodeInput}
                      onChange={(e) =>
                        setRecoveryCodeInput(e.target.value.toUpperCase())
                      }
                      placeholder="XXXX-XXXX-XXXX"
                      className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-sm uppercase tracking-wider text-[#102A43] focus:border-[#174A85] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      Each recovery code can only be used once.
                    </p>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="mfa-totp-input"
                      className="block text-xs font-medium text-[#334155]"
                    >
                      Authenticator 6-Digit Code
                    </label>
                    <input
                      id="mfa-totp-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6)
                        )
                      }
                      placeholder="000000"
                      className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-sm tracking-widest text-[#102A43] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (useRecoveryMode
                      ? recoveryCodeInput.trim().length < 8
                      : totpCode.length !== 6)
                  }
                  className="w-full rounded-md bg-[#174A85] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Verifying…' : 'Verify & Continue'}
                </button>
              </form>

              <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setUseRecoveryMode((prev) => !prev);
                  }}
                  className="font-medium text-[#174A85] hover:underline cursor-pointer"
                >
                  {useRecoveryMode
                    ? 'Use authenticator app code'
                    : 'Use a recovery code'}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="font-medium text-[#64748B] hover:text-[#102A43] cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSignIn(e)} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#102A43]">
                <Lock className="h-4 w-4 text-[#174A85]" />
                <h2>Administrator Sign-In</h2>
              </div>

              {!firebaseConfigured && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                  Firebase Web API configuration (<code>VITE_FIREBASE_API_KEY</code>) is not
                  set in this environment. Sign-in requires live Firebase Authentication and
                  the Master Admin PostgreSQL backend.
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-[#334155]"
                >
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@empowereducare.in"
                  className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-[#334155]"
                >
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !email.trim() || !password}
                className="w-full rounded-md bg-[#174A85] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Verifying Credentials…' : 'Sign In'}
              </button>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-[#64748B]">
          Protected by server-managed HttpOnly sessions, RBAC, and immutable PostgreSQL audit logging.
        </p>
      </div>
    </div>
  );
}
