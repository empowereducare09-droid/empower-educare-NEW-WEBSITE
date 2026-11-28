import {
  AlertCircle,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  KeyRound,
  LifeBuoy,
  Receipt,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  LmsDrmDeviceSummaryDto,
  StudentAccountSummaryDto,
} from '../../admin/types';
import { formatDateTime } from '../../admin/utils/formatDateTime';
import {
  StudentPortalApiError,
  studentPortalService,
} from '../../services/studentPortalService';

export interface StudentAccountPanelProps {
  readonly drmDeviceSummary: LmsDrmDeviceSummaryDto | null;
  readonly onOpenFeesTab: () => void;
  readonly onOpenCourse: (courseId: string) => void;
  readonly onTicketCreated?: () => void;
}

type AccountSubTab =
  | 'profile'
  | 'validity'
  | 'history'
  | 'support'
  | 'security';

function formatDateOnly(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function StudentAccountPanel({
  drmDeviceSummary,
  onOpenFeesTab,
  onOpenCourse,
  onTicketCreated,
}: StudentAccountPanelProps) {
  const [account, setAccount] = useState<StudentAccountSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<AccountSubTab>('profile');

  // Profile edit form state
  const [emailInput, setEmailInput] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [qualificationInput, setQualificationInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Support ticket form state
  const [ticketCategory, setTicketCategory] = useState<
    'ACADEMIC' | 'FEES' | 'LMS_ACCESS' | 'CERTIFICATE' | 'GENERAL'
  >('ACADEMIC');
  const [ticketPriority, setTicketPriority] = useState<
    'LOW' | 'MEDIUM' | 'HIGH'
  >('MEDIUM');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await studentPortalService.getAccountSummary();
      setAccount(res.account);
      setEmailInput(res.account.student.email ?? '');
      setCityInput(res.account.student.cityOrArea ?? '');
      setQualificationInput(res.account.student.qualification ?? '');
      setAddressInput(res.account.student.address ?? '');
    } catch (err) {
      setError(
        err instanceof StudentPortalApiError
          ? err.message
          : 'Unable to load your student account details right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const res = await studentPortalService.updateAccountProfile({
        email: emailInput.trim() || null,
        cityOrArea: cityInput.trim() || null,
        qualification: qualificationInput.trim() || null,
        address: addressInput.trim() || null,
      });
      setAccount(res.account);
      setNotice('Student profile details saved successfully.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save student profile changes.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingTicket(true);
    setError(null);
    setNotice(null);
    try {
      const { ticketId } = await studentPortalService.createSupportTicket({
        category: ticketCategory,
        priority: ticketPriority,
        subject: ticketSubject,
        message: ticketMessage,
      });
      setTicketSubject('');
      setTicketMessage('');
      await loadAccount();
      onTicketCreated?.();
      setNotice(
        `Support ticket ${ticketId} submitted to the Empower Educare Academic & Student Support Desk.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit support ticket.'
      );
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setChangingPassword(true);
    setError(null);
    setNotice(null);
    try {
      const res = await studentPortalService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await loadAccount();
      setNotice(res.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0B1F3A]">
            Student Account, Access Validity &amp; Support Desk
          </h2>
          <p className="text-xs text-[#64748B]">
            Manage your learner profile, verify digital course access dates,
            inspect learning history, raise support tickets, and maintain
            password security.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Fee Details &amp; Official Receipts</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAccount()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div
        role="tablist"
        aria-label="Student account sections"
        className="flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] pb-3"
      >
        {(
          [
            { id: 'profile' as const, label: 'Profile & Identity', icon: UserCheck },
            { id: 'validity' as const, label: 'Access Validity', icon: CalendarClock },
            {
              id: 'history' as const,
              label: `Learning History (${account?.learningHistory.length ?? 0})`,
              icon: Clock,
            },
            {
              id: 'support' as const,
              label: `Support Tickets (${account?.supportTickets.length ?? 0})`,
              icon: LifeBuoy,
            },
            { id: 'security' as const, label: 'Password & Security', icon: KeyRound },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(tab.id);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0B1F3A] text-white'
                  : 'border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !account ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading your student account summary…
        </div>
      ) : account ? (
        <>
          {/* SUBTAB 1: PROFILE & IDENTITY */}
          {subTab === 'profile' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="border-b border-[#F1F5F9] pb-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                    Permanent Institutional Identity
                  </p>
                  <h3 className="mt-1 text-base font-bold text-[#0B1F3A]">
                    {account.student.fullName}
                  </h3>
                  <p className="font-mono text-xs font-semibold text-[#475569]">
                    {account.student.studentCode}
                  </p>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">Registered Mobile</dt>
                    <dd className="font-mono font-semibold text-[#0B1F3A]">
                      {account.student.mobile}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">Email Address</dt>
                    <dd className="font-semibold text-[#0B1F3A]">
                      {account.student.email ?? 'Not provided'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">Guardian Name</dt>
                    <dd className="font-semibold text-[#0B1F3A]">
                      {account.student.guardianName ?? '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">City / Area</dt>
                    <dd className="font-semibold text-[#0B1F3A]">
                      {account.student.cityOrArea ?? 'Varanasi'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">Qualification</dt>
                    <dd className="font-semibold text-[#0B1F3A]">
                      {account.student.qualification ?? '—'}
                    </dd>
                  </div>
                </dl>

                <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#475569] leading-relaxed">
                  Your Permanent Student ID and registered mobile are verified
                  by the Admissions Desk. Contact Support to request a legal
                  name or mobile correction.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSaveProfile(e)}
                className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
              >
                <div className="border-b border-[#F1F5F9] pb-3">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Update Contact &amp; Academic Profile
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Keep your email and city up to date for exam schedules and
                    official fee receipts.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="stu-acc-email"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Email Address
                    </label>
                    <input
                      id="stu-acc-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="student@example.com"
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stu-acc-city"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      City / Area
                    </label>
                    <input
                      id="stu-acc-city"
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      placeholder="e.g., Sigra, Varanasi"
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stu-acc-qual"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Highest Qualification
                    </label>
                    <input
                      id="stu-acc-qual"
                      type="text"
                      value={qualificationInput}
                      onChange={(e) => setQualificationInput(e.target.value)}
                      placeholder="e.g., B.Com / 12th Commerce"
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stu-acc-address"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Correspondence Address
                    </label>
                    <input
                      id="stu-acc-address"
                      type="text"
                      value={addressInput}
                      onChange={(e) => setAddressInput(e.target.value)}
                      placeholder="House / Street / Locality"
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{savingProfile ? 'Saving…' : 'Save Profile'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SUBTAB 2: ACCESS VALIDITY */}
          {subTab === 'validity' && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Course Enrolments &amp; Digital Access Validity
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Video lessons and view-only study materials validate active
                    enrolment status and access expiry automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenFeesTab}
                  className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                >
                  Open Fee Ledger &amp; Receipts →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Course</th>
                      <th className="px-4 py-2.5 font-semibold">Enrolment</th>
                      <th className="px-4 py-2.5 font-semibold">Mode &amp; Batch</th>
                      <th className="px-4 py-2.5 font-semibold">Enrolled On</th>
                      <th className="px-4 py-2.5 font-semibold">Access Valid Till</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {account.enrollments.map((enr) => {
                      const isExpired =
                        enr.digitalAccessStatus === 'EXPIRED' ||
                        (enr.daysRemaining !== null && enr.daysRemaining < 0);
                      const isActive =
                        enr.digitalAccessStatus === 'ACTIVE' && !isExpired;
                      return (
                        <tr key={enr.enrollmentId} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 font-semibold text-[#0B1F3A]">
                            {enr.courseTitle}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#475569]">
                            {enr.enrollmentCode}
                          </td>
                          <td className="px-4 py-3 text-[#475569]">
                            {enr.learningMode}
                            {enr.batchCode ? ` · ${enr.batchCode}` : ''}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-[#475569]">
                            {formatDateOnly(enr.enrolledAt)}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-[#0B1F3A]">
                            {formatDateOnly(enr.accessValidUntil)}
                            {enr.daysRemaining !== null && (
                              <span
                                className={`ml-1.5 text-[11px] font-semibold ${
                                  enr.daysRemaining < 0
                                    ? 'text-rose-700'
                                    : enr.daysRemaining <= 30
                                      ? 'text-amber-700'
                                      : 'text-emerald-700'
                                }`}
                              >
                                (
                                {enr.daysRemaining < 0
                                  ? 'Expired'
                                  : `${enr.daysRemaining}d left`}
                                )
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border border-rose-200'
                              }`}
                            >
                              {isExpired ? 'EXPIRED' : enr.digitalAccessStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isActive ? (
                              <button
                                type="button"
                                onClick={() => onOpenCourse(enr.courseId)}
                                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                              >
                                Open LMS
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSubTab('support')}
                                className="text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
                              >
                                Request Renewal
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBTAB 3: LEARNING HISTORY */}
          {subTab === 'history' && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Unified Learning &amp; Evaluation History
                </h3>
                <p className="text-xs text-[#64748B]">
                  Chronological record of your completed lessons, assignment
                  submissions, online MCQ attempts, and issued credentials.
                </p>
              </div>
              {account.learningHistory.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#64748B]">
                  Your completed lessons, submissions, and exam results will
                  appear here as you progress.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {account.learningHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 text-[#174A85]">
                          {item.kind === 'CERTIFICATE' ? (
                            <Award className="h-3.5 w-3.5" />
                          ) : item.kind === 'ASSESSMENT' ||
                            item.kind === 'ASSIGNMENT' ? (
                            <ClipboardCheck className="h-3.5 w-3.5" />
                          ) : (
                            <BookOpen className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#0B1F3A]">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {item.courseTitle} · {item.detail}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] sm:text-right shrink-0">
                        <span className="font-semibold text-[#174A85]">
                          {item.statusLabel}
                        </span>
                        <span className="font-mono text-[#64748B] tabular-nums">
                          {formatDateTime(item.occurredAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB 4: SUPPORT TICKETS */}
          {subTab === 'support' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <form
                onSubmit={(e) => void handleSubmitTicket(e)}
                className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3.5"
              >
                <div className="border-b border-[#F1F5F9] pb-2.5">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Raise a Student Support Ticket
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Requests sync directly to Empower Educare’s Academic &amp;
                    Student Support Desk.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="stu-ticket-category"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Category
                    </label>
                    <select
                      id="stu-ticket-category"
                      value={ticketCategory}
                      onChange={(e) =>
                        setTicketCategory(
                          e.target.value as
                            | 'ACADEMIC'
                            | 'FEES'
                            | 'LMS_ACCESS'
                            | 'CERTIFICATE'
                            | 'GENERAL'
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
                    >
                      <option value="ACADEMIC">Academic / Doubt</option>
                      <option value="LMS_ACCESS">LMS / Video / Access</option>
                      <option value="FEES">Fees &amp; Receipts</option>
                      <option value="CERTIFICATE">Exam &amp; Certificate</option>
                      <option value="GENERAL">General Support</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="stu-ticket-priority"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Priority
                    </label>
                    <select
                      id="stu-ticket-priority"
                      value={ticketPriority}
                      onChange={(e) =>
                        setTicketPriority(
                          e.target.value as 'LOW' | 'MEDIUM' | 'HIGH'
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="stu-ticket-subject"
                    className="block text-xs font-semibold text-[#0B1F3A]"
                  >
                    Subject
                  </label>
                  <input
                    id="stu-ticket-subject"
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="e.g., Clarification on Module 2 GSTR-2B assignment"
                    className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stu-ticket-message"
                    className="block text-xs font-semibold text-[#0B1F3A]"
                  >
                    Describe Your Request
                  </label>
                  <textarea
                    id="stu-ticket-message"
                    rows={3}
                    required
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder="Share your course/module name or receipt reference (never enter sensitive government ID numbers)."
                    className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {submittingTicket ? 'Submitting…' : 'Submit Support Ticket'}
                  </span>
                </button>
              </form>

              <div className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    My Support Tickets ({account.supportTickets.length})
                  </h3>
                </div>
                {account.supportTickets.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#64748B]">
                    No support tickets logged yet. Use the form on the left if
                    you need academic, fee, or access assistance.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {account.supportTickets.map((ticket) => (
                      <div key={ticket.id} className="p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-mono font-bold text-[#174A85]">
                              {ticket.id}
                            </span>
                            <span className="text-[#64748B]">
                              {ticket.category.replace('_', ' ')} ·{' '}
                              {ticket.priority}
                            </span>
                          </div>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              ticket.status === 'RESOLVED'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : ticket.status === 'IN_PROGRESS'
                                  ? 'bg-blue-50 text-[#174A85] border border-blue-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {ticket.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          {ticket.subject}
                        </p>
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {ticket.message}
                        </p>
                        {ticket.resolutionNote && (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900">
                            <span className="font-bold">Resolution Note: </span>
                            {ticket.resolutionNote}
                          </div>
                        )}
                        <p className="text-[11px] text-[#64748B]">
                          Logged {formatDateTime(ticket.createdAt)} · Assigned
                          to {ticket.assignedTo}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUBTAB 5: PASSWORD & ACCOUNT SECURITY */}
          {subTab === 'security' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <form
                onSubmit={(e) => void handleChangePassword(e)}
                className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
              >
                <div className="border-b border-[#F1F5F9] pb-3">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    Change Student Portal Password
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Policy: {account.security.passwordPolicySummary}
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="stu-sec-current"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Current Password
                    </label>
                    <input
                      id="stu-sec-current"
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stu-sec-new"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      New Password
                    </label>
                    <input
                      id="stu-sec-new"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stu-sec-confirm"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Confirm New Password
                    </label>
                    <input
                      id="stu-sec-confirm"
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-[11px] text-[#64748B]">
                    {account.security.lastPasswordChangedAt
                      ? `Last updated: ${formatDateTime(account.security.lastPasswordChangedAt)}`
                      : 'Password not rotated yet in this session'}
                  </span>
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-60 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {changingPassword ? 'Updating…' : 'Update Password'}
                    </span>
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="border-b border-[#F1F5F9] pb-3">
                  <h3 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5">
                    <Smartphone className="h-4 w-4 text-[#174A85]" />
                    <span>Bound Learning Devices</span>
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Study material access is bound to verified devices to
                    prevent unauthorized account sharing.
                  </p>
                </div>
                {drmDeviceSummary ? (
                  <div className="space-y-2.5 text-xs">
                    <p className="font-mono font-semibold text-[#174A85]">
                      Active Slots: {drmDeviceSummary.activeDeviceCount} /{' '}
                      {drmDeviceSummary.maxDevices}
                    </p>
                    {drmDeviceSummary.devices.map((dev) => (
                      <div
                        key={dev.id}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-0.5"
                      >
                        <p className="font-semibold text-[#0B1F3A]">
                          {dev.deviceLabel}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          ID: {dev.deviceIdMasked} · Last seen{' '}
                          {formatDateTime(dev.lastSeenAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Current browser device is active for this learning session.
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
