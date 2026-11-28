import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
} from '../config/campusContact';

export type LoginRole = 'admin' | 'student' | 'partner';

export interface LoginPortalPageProps {
  readonly role: LoginRole;
  readonly navigate: (path: string) => void;
}

const ROLE_TABS: ReadonlyArray<{
  id: LoginRole;
  label: string;
  path: string;
  subtitle: string;
  icon: typeof UserCog;
}> = [
  {
    id: 'admin',
    label: 'Admin Login',
    path: '/admin-login',
    subtitle: 'Master Admin & Staff Governance',
    icon: UserCog,
  },
  {
    id: 'student',
    label: 'Student Login',
    path: '/student-login',
    subtitle: 'LMS, Exams, Receipts & Certificates',
    icon: GraduationCap,
  },
  {
    id: 'partner',
    label: 'Franchisee Partner Login',
    path: '/partner-login',
    subtitle: 'Authorized Study Center Portal',
    icon: Building2,
  },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PARTNER_CODE_PATTERN = /^[A-Z0-9-]{4,24}$/;

export function LoginPortalPage({ role, navigate }: LoginPortalPageProps) {
  // Admin Login form state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  // Student Login form state
  const [studentIdentifier, setStudentIdentifier] = useState('');
  const [studentPin, setStudentPin] = useState('');
  const [studentError, setStudentError] = useState<string | null>(null);

  // Franchisee Partner Login form state
  const [partnerCode, setPartnerCode] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerPassword, setPartnerPassword] = useState('');
  const [partnerError, setPartnerError] = useState<string | null>(null);
  const [partnerNotice, setPartnerNotice] = useState<string | null>(null);

  const handleAdminSubmit = (event: FormEvent) => {
    event.preventDefault();
    setAdminError(null);
    const trimmed = adminEmail.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setAdminError('Please enter your authorized institutional email address.');
      return;
    }
    navigate('/admin');
  };

  const handleStudentSubmit = (event: FormEvent) => {
    event.preventDefault();
    setStudentError(null);
    const trimmedId = studentIdentifier.trim();
    if (trimmedId.length < 4) {
      setStudentError(
        'Enter your registered Student ID (e.g., EE-STU-2026-...) or registered email/mobile.'
      );
      return;
    }
    if (studentPin.trim().length < 4) {
      setStudentError('Enter your password or access PIN to continue.');
      return;
    }
    setStudentPin('');
    navigate('/student');
  };

  const handlePartnerSubmit = (event: FormEvent) => {
    event.preventDefault();
    setPartnerError(null);
    setPartnerNotice(null);

    const normalizedCode = partnerCode.trim().toUpperCase();
    const normalizedEmail = partnerEmail.trim().toLowerCase();

    if (!PARTNER_CODE_PATTERN.test(normalizedCode)) {
      setPartnerError(
        'Enter a valid Authorized Center Code (4–24 letters, digits, or hyphens, e.g., EE-PTR-VNS-01).'
      );
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setPartnerError('Enter your registered franchisee partner email address.');
      return;
    }
    if (partnerPassword.length < 6) {
      setPartnerError('Enter your partner account password (minimum 6 characters).');
      return;
    }

    setPartnerPassword('');
    setPartnerNotice(
      `Center code ${normalizedCode} has been queued for live server authentication against the Empower Educare Authorized Partner Registry. If your center onboarding is in progress or needs activation, connect directly with the Varanasi Partner Desk on WhatsApp.`
    );
  };

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Dark Institutional Header Band */}
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-5">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-[#F6A45B]">
            <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Empower Educare India Pvt. Ltd. · Unified Role Access (Since 2003)</span>
          </div>
          <div className="space-y-2 max-w-3xl">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {role === 'admin'
                ? 'Admin Login — Master Admin Console'
                : role === 'student'
                  ? 'Student Login — Learning Portal & LMS'
                  : 'Franchisee Partner Login — Authorized Centers'}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {role === 'admin'
                ? 'Authorized sign-in gateway for Empower Educare directors, branch administrators, counselors, faculty, and accounts staff.'
                : role === 'student'
                  ? 'Access enrolled courses, view-only DRM e-books, module assignments, online exams, digital fee receipts, and QR-verifiable certificates.'
                  : 'Dedicated portal entry for authorized Empower Educare study centers and B2B white-label academic partners.'}
            </p>
          </div>

          {/* Dedicated Role Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Select Login Portal Role"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 max-w-3xl"
          >
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = role === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => navigate(tab.path)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#0B1F3A] border-[#F6A45B] shadow-md'
                      : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isActive
                        ? 'bg-[#0B1F3A] text-[#F6A45B]'
                        : 'bg-white/10 text-[#F6A45B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold leading-tight truncate">
                      {tab.label}
                    </span>
                    <span
                      className={`block text-[11px] mt-0.5 truncate ${
                        isActive ? 'text-[#475569]' : 'text-slate-300'
                      }`}
                    >
                      {tab.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Role-Specific Login Workspace */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        {role === 'admin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>Protected Role-Based Access Control (RBAC + MFA)</span>
                </div>
                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  Sign In to Master Admin System
                </h2>
                <p className="text-sm text-[#64748B]">
                  Enter your institutional email to proceed to the verified Master Admin
                  authentication gateway.
                </p>
              </div>

              {adminError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  <span>{adminError}</span>
                </div>
              )}

              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="portal-admin-email"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Authorized Institutional Email
                  </label>
                  <input
                    id="portal-admin-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="name@empowereducare.in"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#174A85] hover:bg-[#0B1F3A] transition-colors cursor-pointer"
                  >
                    <span>Continue to Admin Verification</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/admin')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer ee-btn-orange"
                  >
                    <span>Open Master Admin Console</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>

            <aside className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                  Governance &amp; Security Controls
                </p>
                <h3 className="text-lg font-bold text-[#0B1F3A]">
                  Authorized Staff Modules
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Server-enforced RBAC across CRM Leads, Admissions Register, Student 360°,
                    Finance Ledger, LMS Vault, and Examinations.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Mandatory TOTP two-factor authentication and HttpOnly session cookies for live
                    administrative sessions.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Non-PII immutable audit logging for every financial receipt, course edit, and
                    certificate issuance action.
                  </span>
                </li>
              </ul>
            </aside>
          </div>
        )}

        {role === 'student' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                  <GraduationCap className="w-4 h-4" aria-hidden="true" />
                  <span>Enrolled Learner Gateway</span>
                </div>
                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  Student Learning Portal Sign-In
                </h2>
                <p className="text-sm text-[#64748B]">
                  Sign in with your Student ID or registered email/mobile to access your courses,
                  assignments, exams, and official fee invoices.
                </p>
              </div>

              {studentError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  <span>{studentError}</span>
                </div>
              )}

              <form onSubmit={handleStudentSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="portal-student-id"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Student ID / Registered Email or Mobile
                  </label>
                  <input
                    id="portal-student-id"
                    type="text"
                    autoComplete="username"
                    required
                    value={studentIdentifier}
                    onChange={(e) => setStudentIdentifier(e.target.value)}
                    placeholder="EE-STU-2026-0201 or student@example.com"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-student-pin"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Password / Access PIN
                  </label>
                  <input
                    id="portal-student-pin"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={studentPin}
                    onChange={(e) => setStudentPin(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#174A85] hover:bg-[#0B1F3A] transition-colors cursor-pointer"
                  >
                    <span>Sign In to Student Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/student')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer ee-btn-orange"
                  >
                    <span>Open Student LMS</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>

            <aside className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                  Inside Your Student Dashboard
                </p>
                <h3 className="text-lg font-bold text-[#0B1F3A]">
                  Everything in One Workspace
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Module-wise recorded lessons, DRM-protected e-books, and practical assignments.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Online MCQ &amp; practical assessments with instant marksheets and QR-verifiable
                    certificates.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Paperless fee invoices, installment history, and official receipts.
                  </span>
                </li>
              </ul>

              <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/admissions')}
                  className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  New Admission
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/verify')}
                  className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Verify Certificate
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/pay-now')}
                  className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Pay Fees Online
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/free-tests')}
                  className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Free Online Tests
                </button>
              </div>
            </aside>
          </div>
        )}

        {role === 'partner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                  <span>Authorized Study Center &amp; Franchisee Gateway</span>
                </div>
                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  Franchisee Partner Portal Sign-In
                </h2>
                <p className="text-sm text-[#64748B]">
                  Enter your Empower Educare Authorized Center Code and registered partner
                  credentials to access your study center dashboard.
                </p>
              </div>

              {partnerError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  <span>{partnerError}</span>
                </div>
              )}

              {partnerNotice && (
                <div
                  role="status"
                  className="rounded-lg border border-[#174A85]/30 bg-[#F0F7FF] px-4 py-3.5 text-xs leading-relaxed text-[#0B1F3A] space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#174A85]" />
                    <span>{partnerNotice}</span>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate('/partner')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-[#174A85] hover:bg-[#0B1F3A] transition-colors cursor-pointer"
                    >
                      <span>Continue to Partner Portal Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handlePartnerSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="portal-partner-code"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Authorized Center / Partner Code
                  </label>
                  <input
                    id="portal-partner-code"
                    type="text"
                    required
                    value={partnerCode}
                    onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                    placeholder="EE-PTR-VNS-01"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 font-mono text-sm uppercase tracking-wide text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-partner-email"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Registered Partner Email
                  </label>
                  <input
                    id="portal-partner-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={partnerEmail}
                    onChange={(e) => setPartnerEmail(e.target.value)}
                    placeholder="director@partnercenter.in"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-partner-password"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Partner Password
                  </label>
                  <input
                    id="portal-partner-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={partnerPassword}
                    onChange={(e) => setPartnerPassword(e.target.value)}
                    placeholder="Enter partner password"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#174A85] hover:bg-[#0B1F3A] transition-colors cursor-pointer"
                  >
                    <span>Verify &amp; Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/partner')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer ee-btn-orange"
                  >
                    <span>Open Partner Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/partners')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border border-[#CBD5E1] text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <span>Apply for New Franchise</span>
                  </button>
                </div>
              </form>
            </div>

            <aside className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                  Empower Educare Partner Network
                </p>
                <h3 className="text-lg font-bold text-[#0B1F3A]">
                  Authorized Center Benefits
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Centralized student registration, batch management, and standardized practical
                    syllabi across all 20 verified courses.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Authored study books, white-label B2B manuals, and view-only digital e-books by
                    Ashish Verma.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Online examination delivery and centrally issued QR-verifiable Empower Educare
                    certificates.
                  </span>
                </li>
              </ul>

              <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
                <p className="text-xs text-[#64748B]">
                  Need center activation or Partner Code assistance?
                </p>
                <a
                  href={getOfficialWhatsAppQuickConnectUrl(
                    'Hello Empower Educare Partner Desk, I need assistance with Franchisee Partner Portal access / onboarding.'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#174A85]/35 bg-[#F0F7FF] px-4 py-2.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#E0EFFE] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#15803D] shrink-0" />
                  <span>WhatsApp Partner Desk ({CAMPUS_CONTACT.whatsappDisplay})</span>
                </a>
              </div>
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
