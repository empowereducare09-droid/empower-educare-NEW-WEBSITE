import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { adminApi, AdminApiError } from '../admin/services/adminApi';
import type { PublicPlacementRequestResponse } from '../admin/types';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
} from '../config/campusContact';

export interface JobsPlacementPageProps {
  readonly navigate: (path: string) => void;
}

interface PlacementRoleCard {
  readonly id: string;
  readonly roleTitle: string;
  readonly category: 'ACCOUNTING' | 'BACK_OFFICE' | 'OPERATIONS';
  readonly location: string;
  readonly employerType: string;
  readonly salaryBand: string;
  readonly skills: readonly string[];
  readonly preferredCourses: string;
  readonly driveStatus: string;
}

const OPEN_PLACEMENT_ROLES: readonly PlacementRoleCard[] = [
  {
    id: 'role-accounts-executive',
    roleTitle: 'Accounts Executive',
    category: 'ACCOUNTING',
    location: 'Varanasi (Sigra, Maldahiya & Lanka)',
    employerType: 'Trading, Distribution & Manufacturing Firms',
    salaryBand: '₹14,000 – ₹22,000 / month',
    skills: [
      'TallyPrime Voucher & Ledger Finalization',
      'GST Billing & Bank Reconciliation (BRS)',
      'MS Excel Financial Reports',
    ],
    preferredCourses: 'CAE / ADFA / TallyPrime Ultimate',
    driveStatus: 'Active Varanasi Hiring Drive',
  },
  {
    id: 'role-tally-gst-operator',
    roleTitle: 'Tally / GST Operator',
    category: 'ACCOUNTING',
    location: 'Varanasi (Nichibagh, Chowk & Godowlia)',
    employerType: 'CA Offices, Tax Consultants & Wholesale Houses',
    salaryBand: '₹12,000 – ₹18,000 / month',
    skills: [
      'GSTR-1 & GSTR-3B Data Preparation',
      'GSTR-2B ITC Reconciliation',
      'E-Way Bill & E-Invoicing',
    ],
    preferredCourses: 'TallyPrime Ultimate / GST Practitioner / CAE',
    driveStatus: 'Weekly Interview Referrals',
  },
  {
    id: 'role-backoffice-mis',
    roleTitle: 'Back-Office / MIS Executive',
    category: 'BACK_OFFICE',
    location: 'Varanasi, Mirzapur & Prayagraj',
    employerType: 'Hospitals, Logistics & Corporate Branch Offices',
    salaryBand: '₹13,000 – ₹20,000 / month',
    skills: [
      'Advanced Excel (XLOOKUP, Pivot Tables, Dashboards)',
      'Daily Stock & Dispatch Reporting',
      'Professional Email & Document Formatting',
    ],
    preferredCourses: 'MS Office + AI / ADCA / DCA / CAE',
    driveStatus: 'Open Interviews — Campus Desk',
  },
  {
    id: 'role-computer-operator',
    roleTitle: 'Computer Operator',
    category: 'OPERATIONS',
    location: 'Varanasi District & Nearby Commercial Hubs',
    employerType: 'Schools, Diagnostic Centres & Retail Showrooms',
    salaryBand: '₹10,000 – ₹15,000 / month',
    skills: [
      'MS Word, Excel & PowerPoint Documentation',
      'Accurate English & Hindi Data Entry',
      'Invoice Printing & Digital Record Filing',
    ],
    preferredCourses: 'CCC / DCA / ADCA / Typing & Office Automation',
    driveStatus: 'Rolling Local Vacancies',
  },
];

const READINESS_CHECKLIST_ITEMS = [
  {
    id: 'chk-resume',
    label: 'ATS-friendly 1-page resume reviewed by Empower Educare faculty',
    detail:
      'Highlight practical tools (TallyPrime, GST, Excel MIS) and project deliverables clearly.',
  },
  {
    id: 'chk-assignments',
    label: 'Module-wise practical assignments submitted and graded',
    detail:
      'Employers verify hands-on voucher entries, BRS sheets, and GSTR-2B reconciliation work.',
  },
  {
    id: 'chk-exam',
    label: 'Module MCQ & Final Exam cleared (>= 33% passing threshold)',
    detail:
      'Stronger conceptual scores build confidence during technical rounds.',
  },
  {
    id: 'chk-mock',
    label: 'Mock technical & HR interview completed at Nichibagh Campus / Online',
    detail:
      'Practice live Tally voucher entry, Excel formula tasks, and salary discussion etiquette.',
  },
  {
    id: 'chk-cert',
    label: 'QR-verifiable Empower Educare Certificate & Marksheet ready',
    detail:
      'Share your public /verify certificate ID directly with hiring managers.',
  },
] as const;

export function JobsPlacementPage({ navigate }: JobsPlacementPageProps) {
  const [roleFilter, setRoleFilter] = useState<
    'ALL' | 'ACCOUNTING' | 'BACK_OFFICE' | 'OPERATIONS'
  >('ALL');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({
    'chk-resume': true,
    'chk-assignments': true,
  });

  // Placement Request Form State
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [cityOrArea, setCityOrArea] = useState('Varanasi');
  const [learningTrack, setLearningTrack] = useState<
    'CLASSROOM' | 'HYBRID' | 'ONLINE'
  >('CLASSROOM');
  const [preferredRole, setPreferredRole] = useState('Accounts Executive');
  const [studentOrAdmissionCode, setStudentOrAdmissionCode] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] =
    useState<PublicPlacementRequestResponse | null>(null);

  const visibleRoles = useMemo(() => {
    if (roleFilter === 'ALL') return OPEN_PLACEMENT_ROLES;
    return OPEN_PLACEMENT_ROLES.filter((r) => r.category === roleFilter);
  }, [roleFilter]);

  const completedChecklistCount = useMemo(
    () =>
      READINESS_CHECKLIST_ITEMS.filter((item) => Boolean(checkedItems[item.id]))
        .length,
    [checkedItems]
  );
  const readinessPercent = Math.round(
    (completedChecklistCount / READINESS_CHECKLIST_ITEMS.length) * 100
  );

  const toggleChecklistItem = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectRoleForReferral = (roleTitle: string) => {
    setPreferredRole(roleTitle);
    const el = document.getElementById('placement-assistance-form');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanedDigits = mobile.replace(/\D/g, '').slice(-10);
    if (fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanedDigits)) {
      setFormError('Please enter a valid 10-digit Indian mobile number (+91).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await adminApi.submitPublicPlacementRequest({
        fullName: fullName.trim(),
        mobile: `+91 ${cleanedDigits}`,
        email: email.trim() || null,
        cityOrArea: cityOrArea.trim() || 'Varanasi',
        learningTrack,
        preferredRole: preferredRole.trim() || 'Accounts Executive',
        studentOrAdmissionCode: studentOrAdmissionCode.trim() || null,
        notes: notes.trim() || null,
      });
      setConfirmation(response);
    } catch (err) {
      setFormError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to submit placement assistance request right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Hero Banner */}
      <section
        data-surface="dark"
        className="bg-[#0B1F3A] text-white border-b border-[#174A85]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <Briefcase className="w-4 h-4 shrink-0" />
            <span>
              Varanasi Offline &amp; Diploma Placement Cell · Empower Educare ·
              Since 2003
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Job Assistance &amp; Career Placement Support
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Dedicated career placement desk for Empower Educare’s Varanasi
            classroom &amp; diploma learners as well as certified online
            graduates. We connect job-ready students with local CA offices,
            trading houses, hospitals, and corporate back-office employers.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="#placement-assistance-form"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange"
            >
              <UserCheck className="w-4 h-4" />
              Request Placement Assistance
            </a>
            <button
              type="button"
              onClick={() => navigate('/courses')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer"
            >
              Explore Job-Ready Courses
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-10">
        {/* Transparent Placement Policy Note */}
        <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#174A85] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#0B1F3A]">
                Honest, Skill-First Placement Assistance Policy
              </p>
              <p className="text-xs text-[#1E3A8A] leading-relaxed">
                Empower Educare provides structured resume building, practical
                portfolio verification, mock interviews, and genuine local
                employer referrals in Varanasi and across Uttar Pradesh. Final
                hiring depends on practical skill performance and employer
                interviews—we never make misleading 100% job guarantee claims.
              </p>
            </div>
          </div>
          <span className="shrink-0 font-mono text-xs font-bold text-[#174A85]">
            Nichibagh Campus Desk
          </span>
        </div>

        {/* Open Job Roles & Hiring Drives */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                Local Employer Network · Varanasi &amp; Purvanchal
              </p>
              <h2 className="text-2xl font-bold text-[#0B1F3A]">
                Open Job Roles &amp; Hiring Drives
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'ALL', label: 'All Roles' },
                  { id: 'ACCOUNTING', label: 'Accounts & GST' },
                  { id: 'BACK_OFFICE', label: 'Back-Office / MIS' },
                  { id: 'OPERATIONS', label: 'Computer Operator' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    roleFilter === tab.id
                      ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                      : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#174A85]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {visibleRoles.map((role) => (
              <article
                key={role.id}
                className="bg-white border border-[#CBD5E1] rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-xs hover:border-[#174A85] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-[#FFF7ED] border border-[#FDBA74] px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C]">
                      {role.driveStatus}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-700">
                      {role.salaryBand}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#0B1F3A]">
                      {role.roleTitle}
                    </h3>
                    <p className="mt-1 text-xs text-[#475569] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#174A85] shrink-0" />
                      <span>{role.location}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      <span>{role.employerType}</span>
                    </p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-[#334155]">
                    {role.skills.map((skill) => (
                      <li key={skill} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{skill}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
                  <span className="text-[11px] text-[#64748B]">
                    <strong className="text-[#0B1F3A]">Preferred Track:</strong>{' '}
                    {role.preferredCourses}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectRoleForReferral(role.roleTitle)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                  >
                    Request Referral
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Checklist + Placement Assistance Request Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Interactive Interview & Resume Readiness Checklist */}
          <div className="lg:col-span-5 bg-white border border-[#CBD5E1] rounded-2xl p-6 space-y-5 shadow-xs">
            <div className="space-y-1 border-b border-[#E2E8F0] pb-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85] flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4" />
                Candidate Self-Audit
              </p>
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                Interview &amp; Resume Readiness Checklist
              </h2>
              <p className="text-xs text-[#64748B]">
                Tick each milestone you have completed before scheduling your
                campus placement interview.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#334155]">Readiness Score</span>
                <span
                  data-testid="placement-readiness-score"
                  className="font-mono font-bold text-[#174A85]"
                >
                  {completedChecklistCount}/{READINESS_CHECKLIST_ITEMS.length}{' '}
                  Ready ({readinessPercent}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#F97316] transition-all duration-300"
                  style={{ width: `${readinessPercent}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {READINESS_CHECKLIST_ITEMS.map((item) => {
                const checked = Boolean(checkedItems[item.id]);
                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                      checked
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleChecklistItem(item.id)}
                      className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#174A85]"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-xs font-bold text-[#0B1F3A]">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-[#64748B]">
                        {item.detail}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2 text-xs text-[#475569]">
              <p className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-[#EA580C]" />
                Varanasi Campus Placement Desk
              </p>
              <p>
                {CAMPUS_CONTACT.streetAddress ??
                  CAMPUS_CONTACT.cityRegionCountry}
              </p>
              <p>
                Coordinator Support:{' '}
                <strong className="font-mono text-[#0B1F3A]">
                  {CAMPUS_CONTACT.whatsappDisplay}
                </strong>
              </p>
            </div>
          </div>

          {/* Right: Placement Assistance Request Form */}
          <div id="placement-assistance-form" className="lg:col-span-7">
            {confirmation ? (
              <div
                data-testid="placement-request-confirmation"
                className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="h-11 w-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Placement Request Registered in CRM
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                      Reference ID: {confirmation.requestRef}
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Preferred Role: <strong>{preferredRole}</strong> · Track:{' '}
                      <strong>{learningTrack}</strong>
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#334155] space-y-1.5">
                  <p>
                    Your placement assistance request has been logged with
                    Empower Educare’s Varanasi Placement Cell as a High-Priority
                    referral task.
                  </p>
                  {confirmation.studentSynced && (
                    <p className="font-semibold text-emerald-700">
                      Linked automatically with your Student 360° Placement
                      Register.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2E8F0]">
                  <a
                    href={getOfficialWhatsAppQuickConnectUrl(
                      `Hello Empower Educare Placement Cell, I have submitted Placement Request ${confirmation.requestRef} for the ${preferredRole} role (${learningTrack} track).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Message Placement Coordinator
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmation(null);
                      setNotes('');
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Submit Another Request
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
              >
                <div className="border-b border-[#E2E8F0] pb-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Direct CRM &amp; Student 360° Placement Sync
                  </p>
                  <h2 className="text-xl font-bold text-[#0B1F3A]">
                    Placement Assistance Request Form
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Submit your target job role and student/admission code (if
                    enrolled) so our Placement Cell can schedule your resume
                    review and employer referral.
                  </p>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="job-full-name"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="job-full-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="job-mobile"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Mobile Number (+91) *
                    </label>
                    <input
                      id="job-mobile"
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit Indian mobile"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="job-email"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Email Address (Optional)
                    </label>
                    <input
                      id="job-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="job-city"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      City / Preferred Work Location
                    </label>
                    <input
                      id="job-city"
                      type="text"
                      value={cityOrArea}
                      onChange={(e) => setCityOrArea(e.target.value)}
                      placeholder="e.g. Varanasi, Sigra"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="job-track"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Learning Track *
                    </label>
                    <select
                      id="job-track"
                      value={learningTrack}
                      onChange={(e) =>
                        setLearningTrack(
                          e.target.value as 'CLASSROOM' | 'HYBRID' | 'ONLINE'
                        )
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    >
                      <option value="CLASSROOM">
                        Varanasi Classroom / Offline Diploma
                      </option>
                      <option value="HYBRID">
                        Hybrid (Online + Campus Lab)
                      </option>
                      <option value="ONLINE">
                        Online Graduate (Live / Recorded)
                      </option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="job-role"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Preferred Job Role *
                    </label>
                    <select
                      id="job-role"
                      value={preferredRole}
                      onChange={(e) => setPreferredRole(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    >
                      <option value="Accounts Executive">
                        Accounts Executive
                      </option>
                      <option value="Tally / GST Operator">
                        Tally / GST Operator
                      </option>
                      <option value="Back-Office / MIS Executive">
                        Back-Office / MIS Executive
                      </option>
                      <option value="Computer Operator">
                        Computer Operator
                      </option>
                      <option value="Digital Marketing / E-Commerce Executive">
                        Digital Marketing / E-Commerce Executive
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="job-student-code"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Student / Admission ID (Optional — syncs with Student 360°)
                  </label>
                  <input
                    id="job-student-code"
                    type="text"
                    value={studentOrAdmissionCode}
                    onChange={(e) => setStudentOrAdmissionCode(e.target.value)}
                    placeholder="e.g. EE-STU-2026-0201"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="job-notes"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Skills, Completed Course &amp; Interview Availability
                  </label>
                  <textarea
                    id="job-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Mention your completed course (e.g., CAE / ADFA / TallyPrime), practical strengths, and preferred interview timings."
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
                  <p className="text-[11px] text-[#64748B]">
                    Zero raw student records are published publicly.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    data-testid="submit-placement-request-btn"
                    className="inline-flex items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-bold ee-btn-orange disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {submitting
                      ? 'Submitting…'
                      : 'Submit Placement Assistance Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
