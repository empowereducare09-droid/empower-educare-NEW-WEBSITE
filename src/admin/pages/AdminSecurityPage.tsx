import {
  AlertCircle,
  Check,
  Copy,
  History,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import { validatePasswordAgainstPolicy } from '../services/section4Governance';
import type { MfaEnrollResponse } from '../types';
import { formatDateTime, formatRoleLabel } from '../utils/formatters';

export function AdminSecurityPage() {
  const { user, mfaVerifiedAt, hasPermission, completeMfaEnrollment, logout } =
    useAdminAuth();
  const canManageSecurityPolicy =
    hasPermission('settings.manage') || hasPermission('admins.manage');

  const [enrollData, setEnrollData] = useState<MfaEnrollResponse | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<readonly string[] | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<'secret' | 'codes' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState(() =>
    devPreviewStore.getAiGuardrailStatus()
  );
  const [aiSavedNotice, setAiSavedNotice] = useState<string | null>(null);
  const [passwordPolicy, setPasswordPolicy] = useState(() =>
    devPreviewStore.getPasswordPolicy()
  );
  const [policyFeedback, setPolicyFeedback] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [testPassword, setTestPassword] = useState('');
  const [recentLogins, setRecentLogins] = useState(() =>
    devPreviewStore.listLoginHistory(6)
  );
  const passwordTestResult = testPassword
    ? validatePasswordAgainstPolicy(testPassword, passwordPolicy)
    : null;

  const handleStartEnroll = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await adminApi.startMfaEnrollment();
      setEnrollData(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to initialize MFA enrollment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEnroll = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await completeMfaEnrollment(totpCode.trim());
      setTotpCode('');
      setEnrollData(null);
      setRecoveryCodes(res.recoveryCodes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'MFA confirmation failed. Verify the 6-digit code and try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const copyValue = async (value: string, key: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-[#102A43]">
          Security Settings & Session Policy
        </h2>
        <p className="text-xs text-[#64748B]">
          Review your authentication posture, multi-factor enrollment status, and active session controls.
        </p>
      </div>

      {/* Account Security Summary */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              Authenticated Administrator Profile
            </h3>
          </div>
          <span
            className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
              user?.mfaEnrolled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {user?.mfaEnrolled ? 'TOTP MFA Active' : 'MFA Not Enrolled'}
          </span>
        </div>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <div>
            <dt className="text-[11px] text-[#64748B]">Email Address</dt>
            <dd className="mt-0.5 font-semibold text-[#102A43]">
              {user?.email}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#64748B]">Assigned Roles</dt>
            <dd className="mt-0.5 font-semibold text-[#174A85]">
              {user?.roles.map(formatRoleLabel).join(', ')}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#64748B]">Session Cookie Policy</dt>
            <dd className="mt-0.5 font-mono text-[#334155]">
              __Host-ee_admin_sid (HttpOnly · Secure · SameSite=Lax)
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[#64748B]">MFA Verified At</dt>
            <dd className="mt-0.5 text-[#334155] tabular-nums">
              {formatDateTime(mfaVerifiedAt)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Voluntary MFA Enrollment for Non-Mandatory Roles */}
      {user && !user.mfaEnrolled && (
        <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#174A85]" />
            <h3 className="text-sm font-semibold text-[#102A43]">
              Enable TOTP Multi-Factor Authentication
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#475569]">
            Protect your administrator account with a 6-digit authenticator app code.
            Mandatory MFA is automatically enforced for Owner, Super Admin, and Admin roles.
          </p>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!enrollData ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartEnroll()}
              className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Initializing…' : 'Set Up Authenticator App'}
            </button>
          ) : (
            <form
              onSubmit={(e) => void handleConfirmEnroll(e)}
              className="space-y-4 text-xs"
            >
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Setup Key (Base32)
                </p>
                <div className="flex items-center justify-between gap-2 rounded border border-[#CBD5E1] bg-white px-3 py-2">
                  <code className="break-all font-mono font-semibold text-[#102A43]">
                    {enrollData.secretBase32}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      void copyValue(enrollData.secretBase32, 'secret')
                    }
                    aria-label="Copy setup key"
                    className="rounded p-1 text-[#174A85] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    {copied === 'secret' ? (
                      <Check className="h-4 w-4 text-emerald-700" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="max-w-xs">
                <label
                  htmlFor="voluntary-mfa-code"
                  className="block font-medium text-[#334155]"
                >
                  Enter 6-Digit Verification Code
                </label>
                <input
                  id="voluntary-mfa-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) =>
                    setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="000000"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-sm tracking-widest text-[#102A43]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy || totpCode.length !== 6}
                  className="rounded-md bg-[#174A85] px-4 py-2 font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Confirming…' : 'Confirm & Enable MFA'}
                </button>
                <button
                  type="button"
                  onClick={() => setEnrollData(null)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* One-time Recovery Codes after voluntary enrollment */}
      {recoveryCodes && (
        <section className="rounded-lg border border-emerald-200 bg-white p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-emerald-900">
            MFA Enabled — Save Your One-Time Recovery Codes
          </h3>
          <p className="text-[#475569]">
            Save these 10 single-use recovery codes now. They will be cleared when you dismiss this panel.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-center text-[#102A43]">
            {recoveryCodes.map((c) => (
              <div key={c} className="rounded border border-[#E2E8F0] bg-white py-1.5">
                {c}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyValue(recoveryCodes.join('\n'), 'codes')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
            >
              {copied === 'codes' ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Codes
            </button>
            <button
              type="button"
              onClick={() => setRecoveryCodes(null)}
              className="rounded-md bg-[#174A85] px-3 py-1.5 font-semibold text-white hover:bg-[#102A43] cursor-pointer"
            >
              I Have Saved These Codes
            </button>
          </div>
        </section>
      )}

      {/* AI Feature Availability, Rate & Cost Guardrails */}
      <section
        aria-label="AI Feature Availability and Cost Guardrails"
        className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-[#102A43] flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#F97316]" />
              AI Career Guidance &amp; Study Assistant Guardrails
            </h3>
            <p className="text-xs text-[#64748B]">
              Control availability and prompt rate limits for Public AI Career Counselor and Student Portal AI Study Assistant. External paid LLM billing remains hard-locked off.
            </p>
          </div>
          <span className="font-mono text-[11px] font-semibold rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">
            External Paid AI APIs: Disabled (₹0 Spend)
          </span>
        </div>

        {aiSavedNotice && (
          <p
            role="status"
            className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2"
          >
            {aiSavedNotice}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#102A43]">
                Public AI Career Counselor
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = devPreviewStore.updateAiGuardrailConfig({
                    publicCareerCounselorEnabled:
                      !aiStatus.config.publicCareerCounselorEnabled,
                  });
                  setAiStatus(next);
                  setAiSavedNotice(
                    `Public AI Career Counselor ${
                      next.config.publicCareerCounselorEnabled
                        ? 'enabled'
                        : 'paused'
                    }.`
                  );
                }}
                className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                  aiStatus.config.publicCareerCounselorEnabled
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                }`}
              >
                {aiStatus.config.publicCareerCounselorEnabled
                  ? 'Active'
                  : 'Paused'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-public-cap"
                className="text-[#475569] font-medium"
              >
                Session Prompt Cap
              </label>
              <input
                id="ai-public-cap"
                type="number"
                min={1}
                max={100}
                value={aiStatus.config.maxPublicSessionTurns}
                onChange={(e) => {
                  const next = devPreviewStore.updateAiGuardrailConfig({
                    maxPublicSessionTurns: Number(e.target.value),
                  });
                  setAiStatus(next);
                  setAiSavedNotice('Updated public session prompt cap.');
                }}
                className="w-20 rounded border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-right text-[#102A43]"
              />
            </div>
            <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
              Used this session: {aiStatus.publicSessionTurnsUsed} · Consent Leads Captured:{' '}
              {aiStatus.careerLeadsCapturedCount}
            </p>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#102A43]">
                Student Portal AI Study Assistant
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = devPreviewStore.updateAiGuardrailConfig({
                    studentLearningAssistantEnabled:
                      !aiStatus.config.studentLearningAssistantEnabled,
                  });
                  setAiStatus(next);
                  setAiSavedNotice(
                    `Student AI Study Assistant ${
                      next.config.studentLearningAssistantEnabled
                        ? 'enabled'
                        : 'paused'
                    }.`
                  );
                }}
                className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                  aiStatus.config.studentLearningAssistantEnabled
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                }`}
              >
                {aiStatus.config.studentLearningAssistantEnabled
                  ? 'Active'
                  : 'Paused'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-student-cap"
                className="text-[#475569] font-medium"
              >
                Daily Prompts Cap (IST)
              </label>
              <input
                id="ai-student-cap"
                type="number"
                min={1}
                max={100}
                value={aiStatus.config.maxStudentDailyPrompts}
                onChange={(e) => {
                  const next = devPreviewStore.updateAiGuardrailConfig({
                    maxStudentDailyPrompts: Number(e.target.value),
                  });
                  setAiStatus(next);
                  setAiSavedNotice('Updated student daily prompt cap.');
                }}
                className="w-20 rounded border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-right text-[#102A43]"
              />
            </div>
            <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
              Used today ({aiStatus.lastUsageDateIst}):{' '}
              {aiStatus.studentDailyPromptsUsed} · Total Assists:{' '}
              {aiStatus.studentStudyAssistsCount}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#64748B]">
          <span>
            Strict read-only policy: AI tools cannot modify official exam grades, certificates, or financial ledgers.
          </span>
          <button
            type="button"
            onClick={() => {
              const next = devPreviewStore.resetAiSessionQuota();
              setAiStatus(next);
              setAiSavedNotice('Reset AI session and daily usage counters.');
            }}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Reset Counters
          </button>
        </div>
      </section>

      {/* Password & Lockout Policy Controls */}
      <section
        aria-label="Password Policy and Lockout Controls"
        className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#102A43] flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-[#174A85]" />
              Password Policy, Lockout &amp; Mandatory MFA Rules
            </h3>
            <p className="text-xs text-[#64748B]">
              Enforce strong credentials, lockout thresholds, and idle timeouts across all administrative accounts.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#475569] tabular-nums">
            Updated: {formatDateTime(passwordPolicy.updatedAt)}
          </span>
        </div>

        {policyFeedback && (
          <p
            role="status"
            className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2"
          >
            {policyFeedback}
          </p>
        )}
        {policyError && (
          <p
            role="alert"
            className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-md px-3 py-2"
          >
            {policyError}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="block space-y-1">
            <span className="text-[#475569] font-medium">Min Length</span>
            <input
              type="number"
              min={8}
              max={32}
              disabled={!canManageSecurityPolicy}
              value={passwordPolicy.minLength}
              onChange={(e) =>
                setPasswordPolicy((prev) => ({
                  ...prev,
                  minLength: Number(e.target.value) || 12,
                }))
              }
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[#102A43] disabled:bg-[#F8FAFC]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#475569] font-medium">Rotation (Days)</span>
            <input
              type="number"
              min={30}
              max={365}
              disabled={!canManageSecurityPolicy}
              value={passwordPolicy.rotationDays}
              onChange={(e) =>
                setPasswordPolicy((prev) => ({
                  ...prev,
                  rotationDays: Number(e.target.value) || 90,
                }))
              }
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[#102A43] disabled:bg-[#F8FAFC]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#475569] font-medium">Max Failed Logins</span>
            <input
              type="number"
              min={3}
              max={10}
              disabled={!canManageSecurityPolicy}
              value={passwordPolicy.maxFailedLoginAttempts}
              onChange={(e) =>
                setPasswordPolicy((prev) => ({
                  ...prev,
                  maxFailedLoginAttempts: Number(e.target.value) || 5,
                }))
              }
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[#102A43] disabled:bg-[#F8FAFC]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#475569] font-medium">Idle Timeout (Min)</span>
            <input
              type="number"
              min={10}
              max={240}
              disabled={!canManageSecurityPolicy}
              value={passwordPolicy.sessionIdleTimeoutMinutes}
              onChange={(e) =>
                setPasswordPolicy((prev) => ({
                  ...prev,
                  sessionIdleTimeoutMinutes: Number(e.target.value) || 30,
                }))
              }
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[#102A43] disabled:bg-[#F8FAFC]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#334155]">
          {(
            [
              ['requireUppercase', 'Require Uppercase (A–Z)'],
              ['requireLowercase', 'Require Lowercase (a–z)'],
              ['requireNumber', 'Require Digit (0–9)'],
              ['requireSpecialChar', 'Require Special Character'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                disabled={!canManageSecurityPolicy}
                checked={passwordPolicy[key]}
                onChange={(e) =>
                  setPasswordPolicy((prev) => ({
                    ...prev,
                    [key]: e.target.checked,
                  }))
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-xs">
          <span className="text-[#475569]">
            Mandatory MFA Roles:{' '}
            <strong className="font-mono text-[#102A43]">
              {passwordPolicy.mandatoryMfaRoles.join(', ')}
            </strong>
          </span>
          {canManageSecurityPolicy && (
            <button
              type="button"
              onClick={() => {
                setPolicyError(null);
                setPolicyFeedback(null);
                try {
                  const saved = devPreviewStore.updatePasswordPolicy(
                    passwordPolicy,
                    user?.permissions
                  );
                  setPasswordPolicy(saved);
                  setRecentLogins(devPreviewStore.listLoginHistory(6));
                  setPolicyFeedback(
                    'Password & lockout policy updated and logged to the security audit trail.'
                  );
                } catch (err) {
                  setPolicyError(
                    err instanceof Error
                      ? err.message
                      : 'Unable to save password policy.'
                  );
                }
              }}
              className="rounded-md bg-[#174A85] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
            >
              Save Password Policy
            </button>
          )}
        </div>

        {/* Live Password Policy Validator (client-only, never stored) */}
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2 text-xs">
          <label
            htmlFor="policy-strength-tester"
            className="block font-semibold text-[#102A43]"
          >
            Test Password Against Active Policy (Not Stored)
          </label>
          <input
            id="policy-strength-tester"
            type="password"
            value={testPassword}
            onChange={(e) => setTestPassword(e.target.value)}
            placeholder="Enter a sample password to test compliance..."
            className="w-full max-w-md rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#102A43]"
          />
          {passwordTestResult && (
            <div className="pt-1">
              {passwordTestResult.valid ? (
                <p className="font-medium text-emerald-700">
                  Passes all active Empower Educare password policy requirements.
                </p>
              ) : (
                <ul className="list-disc pl-4 space-y-0.5 text-red-700">
                  {passwordTestResult.failedRules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Recent Login & Security Events */}
      <section
        aria-label="Recent Login Security History"
        className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
          <h3 className="text-sm font-semibold text-[#102A43] flex items-center gap-1.5">
            <History className="h-4 w-4 text-[#174A85]" />
            Recent Login &amp; Security Events
          </h3>
          <span className="text-[11px] text-[#64748B]">
            Masked IP · Immutable Audit
          </span>
        </div>
        <div className="divide-y divide-[#E2E8F0] text-xs">
          {recentLogins.map((ev) => (
            <div
              key={ev.id}
              className="py-2 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <span className="font-semibold text-[#102A43]">{ev.displayName}</span>{' '}
                <span className="text-[#64748B]">({ev.email})</span>
                <p className="text-[11px] text-[#475569]">
                  {ev.eventType.replace(/_/g, ' ')} · {ev.deviceSummary} · {ev.ipLabel}
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    ev.outcome === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {ev.outcome}
                </span>
                <p className="mt-0.5 font-mono text-[11px] text-[#64748B] tabular-nums">
                  {formatDateTime(ev.occurredAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sign Out Card */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#102A43]">
            Current Administrative Session
          </h3>
          <p className="text-xs text-[#64748B]">
            Signing out immediately revokes your PostgreSQL session and clears your host-only cookie.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 self-start rounded-md border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 sm:self-center cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out Now
        </button>
      </section>
    </div>
  );
}
