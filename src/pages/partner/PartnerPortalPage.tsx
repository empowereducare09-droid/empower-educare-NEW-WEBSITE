import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FileText,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BrandMark } from '../../components/BrandMark';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
} from '../../config/campusContact';
import {
  PARTNER_ALLOWED_ACCENT_HEXES,
  PARTNER_STATUS_META,
  type PartnerAccountStatus,
  type PartnerAuthorizedResource,
  type PartnerOrderItemType,
  type PartnerOrderStatus,
  type PartnerSupportCategory,
} from '../../data/partnerPortalData';
import { formatDuration, formatInr } from '../../services/courseService';
import {
  PartnerPortalError,
  partnerPortalService,
  type PartnerWorkspaceSnapshot,
} from '../../services/partnerPortalService';
import type { CourseMasterRecord } from '../../types/courseMaster';
import { exportStructuredDocumentPdf } from '../../utils/pdfExport';

export interface PartnerPortalPageProps {
  readonly currentPath: string;
  readonly navigate: (path: string) => void;
}

type PartnerSection =
  | 'overview'
  | 'resources'
  | 'catalogue'
  | 'orders'
  | 'branding'
  | 'support';

type GateMode = 'signin' | 'status' | 'register';

const SIDEBAR_ITEMS: ReadonlyArray<{
  readonly id: PartnerSection;
  readonly label: string;
  readonly icon: typeof Building2;
}> = [
  { id: 'overview', label: 'Overview & Agreement', icon: Building2 },
  { id: 'resources', label: 'Authorized Resources', icon: FileCheck2 },
  { id: 'catalogue', label: 'Courses & Study Kits', icon: BookOpen },
  { id: 'orders', label: 'Orders & History', icon: Package },
  { id: 'branding', label: 'White-Label & Branding', icon: Palette },
  { id: 'support', label: 'Support & Requests', icon: HelpCircle },
];

const SUPPORT_CATEGORY_LABELS: Record<PartnerSupportCategory, string> = {
  AGREEMENT_RENEWAL: 'Agreement & Renewal',
  STUDY_MATERIALS_DISPATCH: 'Study Materials & Dispatch',
  WHITELABEL_BRANDING: 'White-Label & Branding',
  BATCH_EXAM_COORDINATION: 'Batch & Exam Coordination',
  TECHNICAL_PORTAL: 'Portal Access & Technical',
  REACTIVATION_REQUEST: 'Account Reactivation Request',
};

const ORDER_ITEM_TYPE_LABELS: Record<PartnerOrderItemType, string> = {
  PRINTED_BOOKS: 'Printed Books Set',
  COURSE_MATERIAL_BUNDLE: 'Course Material Bundle',
  WHITELABEL_DIGITAL_KIT: 'White-Label Digital Kit',
};

const ORDER_STATUS_LABELS: Record<PartnerOrderStatus, { label: string; toneClass: string }> = {
  SUBMITTED: { label: 'Submitted', toneClass: 'text-[#174A85]' },
  PROCESSING: { label: 'Processing', toneClass: 'text-amber-800' },
  DISPATCHED: { label: 'Dispatched', toneClass: 'text-indigo-800' },
  COMPLETED: { label: 'Completed', toneClass: 'text-emerald-800' },
  CANCELLED: { label: 'Cancelled', toneClass: 'text-red-800' },
};

function formatDateIst(isoOrDate: string | null): string {
  if (!isoOrDate) return 'Pending';
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function resolveSectionFromPath(currentPath: string): PartnerSection {
  const normalized = currentPath.replace(/^\/partner\/?/, '').toLowerCase();
  if (normalized.startsWith('resources')) return 'resources';
  if (normalized.startsWith('catalogue') || normalized.startsWith('courses')) return 'catalogue';
  if (normalized.startsWith('orders')) return 'orders';
  if (normalized.startsWith('branding')) return 'branding';
  if (normalized.startsWith('support')) return 'support';
  return 'overview';
}

export function PartnerPortalPage({ currentPath, navigate }: PartnerPortalPageProps) {
  const isPreviewMode = partnerPortalService.isPreviewModeEnabled();
  const [section, setSection] = useState<PartnerSection>(() =>
    resolveSectionFromPath(currentPath)
  );
  const [workspace, setWorkspace] = useState<PartnerWorkspaceSnapshot | null>(() => {
    const existing = partnerPortalService.getActiveSession();
    if (!existing) return null;
    try {
      return partnerPortalService.loadWorkspace(existing.partnerId);
    } catch {
      return null;
    }
  });

  // Sign-In / Status Lookup / New Registration Gate State
  const [gateMode, setGateMode] = useState<GateMode>('signin');
  const [signInCode, setSignInCode] = useState('');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [statusLookupResult, setStatusLookupResult] = useState<{
    readonly partnerCode: string;
    readonly centerName: string;
    readonly city: string;
    readonly status: PartnerAccountStatus;
    readonly applicationSubmittedAt: string;
    readonly agreementNumber: string | null;
    readonly validUntil: string | null;
    readonly statusReason: string | null;
  } | null>(null);

  // Registration Form State
  const [regCenterName, setRegCenterName] = useState('');
  const [regDirectorName, setRegDirectorName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regState, setRegState] = useState('Uttar Pradesh');
  const [regAddress, setRegAddress] = useState('');
  const [regNote, setRegNote] = useState('');

  // Workspace Interactive Filters & Notices
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [courseFilterMode, setCourseFilterMode] = useState<'ALL' | 'AUTHORIZED'>('ALL');
  const [whiteLabelSampleCourse, setWhiteLabelSampleCourse] =
    useState<CourseMasterRecord | null>(null);
  const [activeResourcePreview, setActiveResourcePreview] =
    useState<PartnerAuthorizedResource | null>(null);

  // Order Filters & New Requisition Form
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | PartnerOrderStatus>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFormOpen, setOrderFormOpen] = useState(false);
  const [orderItemCode, setOrderItemCode] = useState('BOOK-TP-ULT');
  const [orderItemTitle, setOrderItemTitle] = useState(
    'TallyPrime Ultimate Vol 1 & 2 (Printed Study Set)'
  );
  const [orderItemType, setOrderItemType] = useState<PartnerOrderItemType>('PRINTED_BOOKS');
  const [orderQuantity, setOrderQuantity] = useState('10');
  const [orderNotes, setOrderNotes] = useState('');

  // Branding Form Draft State
  const [brandDisplayName, setBrandDisplayName] = useState('');
  const [brandTerritory, setBrandTerritory] = useState('');
  const [brandPhone, setBrandPhone] = useState('');
  const [brandWebsite, setBrandWebsite] = useState('');
  const [brandAccent, setBrandAccent] = useState('#174A85');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandFooterStamp, setBrandFooterStamp] = useState('');
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  // White-Label .docx Template Form State
  const [selectedBookIdForDocx, setSelectedBookIdForDocx] = useState('');
  const [docxFileNameDraft, setDocxFileNameDraft] = useState('');
  const [docxNotesDraft, setDocxNotesDraft] = useState('');

  // Support Request Form & Reply State
  const [supportCategory, setSupportCategory] =
    useState<PartnerSupportCategory>('STUDY_MATERIALS_DISPATCH');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setSection(resolveSectionFromPath(currentPath));
  }, [currentPath]);

  // Sync branding draft inputs whenever workspace account changes
  useEffect(() => {
    if (!workspace) return;
    const { branding, status } = workspace.account;
    setBrandDisplayName(branding.displayInstituteName);
    setBrandTerritory(branding.territoryLine);
    setBrandPhone(branding.centerSupportPhone);
    setBrandWebsite(branding.websiteOrContactLine);
    setBrandAccent(branding.accentHex);
    setBrandLogoUrl(branding.logoUrl ?? '');
    setBrandFooterStamp(branding.coBrandFooterStamp);
    setLogoLoadFailed(false);

    if (status === 'EXPIRED') {
      setSupportCategory('AGREEMENT_RENEWAL');
    } else if (status === 'SUSPENDED') {
      setSupportCategory('REACTIVATION_REQUEST');
    } else if (status === 'PENDING_APPROVAL' || status === 'APPROVED') {
      setSupportCategory('AGREEMENT_RENEWAL');
    }

    if (workspace.whiteLabelBooks.length > 0 && !selectedBookIdForDocx) {
      setSelectedBookIdForDocx(workspace.whiteLabelBooks[0]!.id);
    }
  }, [workspace, selectedBookIdForDocx]);

  const previewAccounts = useMemo(
    () => (isPreviewMode ? partnerPortalService.listPreviewPartnerAccounts() : []),
    [isPreviewMode, workspace]
  );

  const filteredCourses = useMemo(() => {
    if (!workspace) return [];
    const q = courseSearch.trim().toLowerCase();
    const authSet = new Set(workspace.account.authorizedCourseSlugs);
    return workspace.courses.filter((c) => {
      if (courseFilterMode === 'AUTHORIZED' && !authSet.has(c.slug)) {
        return false;
      }
      if (!q) return true;
      const codeStr = (c.code ?? c.slug).toLowerCase();
      const catStr = (c.category?.label ?? '').toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        codeStr.includes(q) ||
        catStr.includes(q)
      );
    });
  }, [workspace, courseSearch, courseFilterMode]);

  const filteredOrders = useMemo(() => {
    if (!workspace) return [];
    const q = orderSearch.trim().toLowerCase();
    return workspace.orders.filter((ord) => {
      if (orderStatusFilter !== 'ALL' && ord.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.items.some(
          (item) =>
            item.title.toLowerCase().includes(q) || item.itemCode.toLowerCase().includes(q)
        )
      );
    });
  }, [workspace, orderStatusFilter, orderSearch]);

  const handleSignInSubmit = (event: FormEvent) => {
    event.preventDefault();
    setGateError(null);
    try {
      const next = partnerPortalService.signInWithCredentials({
        partnerCode: signInCode,
        registeredEmail: signInEmail,
        password: signInPassword,
      });
      setSignInPassword('');
      setWorkspace(next);
      setActionBanner(null);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const handleStatusLookup = (event: FormEvent) => {
    event.preventDefault();
    setGateError(null);
    setStatusLookupResult(null);
    try {
      const result = partnerPortalService.lookupApplicationStatus(signInCode, signInEmail);
      setStatusLookupResult(result);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'No matching partner application found.');
    }
  };

  const handleRegisterSubmit = (event: FormEvent) => {
    event.preventDefault();
    setGateError(null);
    try {
      const next = partnerPortalService.registerNewPartnerApplication({
        centerName: regCenterName,
        directorName: regDirectorName,
        registeredEmail: regEmail,
        contactPhone: regPhone,
        city: regCity,
        state: regState,
        addressLine: regAddress,
        interestNote: regNote,
      });
      setWorkspace(next);
      setSection('overview');
      setActionBanner({
        type: 'success',
        message: `Partner application registered under code ${next.account.partnerCode}. You can monitor verification status and communicate with the Varanasi Partner Desk below.`,
      });
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to submit application.');
    }
  };

  const handlePreviewAccountSwitch = (partnerId: string) => {
    setGateError(null);
    setActionBanner(null);
    try {
      const next = partnerPortalService.switchPreviewPartnerAccount(partnerId);
      setWorkspace(next);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to switch preview partner.');
    }
  };

  const handleSignOut = () => {
    partnerPortalService.signOut();
    setWorkspace(null);
    setActionBanner(null);
    setGateError(null);
  };

  const handleSaveBranding = (event: FormEvent) => {
    event.preventDefault();
    if (!workspace) return;
    setActionBanner(null);
    try {
      const updated = partnerPortalService.updateBranding(workspace.account.id, {
        displayInstituteName: brandDisplayName,
        territoryLine: brandTerritory,
        centerSupportPhone: brandPhone,
        websiteOrContactLine: brandWebsite,
        accentHex: brandAccent,
        logoUrl: brandLogoUrl.trim() || null,
        coBrandFooterStamp: brandFooterStamp,
      });
      setWorkspace(updated);
      setActionBanner({
        type: 'success',
        message: 'Center co-branding details saved and synced to your partner workspace.',
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        message:
          err instanceof PartnerPortalError || err instanceof Error
            ? err.message
            : 'Unable to save branding changes.',
      });
    }
  };

  const handleAttachDocxTemplate = (event: FormEvent) => {
    event.preventDefault();
    if (!workspace || !selectedBookIdForDocx) return;
    setActionBanner(null);
    try {
      const updated = partnerPortalService.attachWhiteLabelDocx(
        workspace.account.id,
        selectedBookIdForDocx,
        {
          fileName: docxFileNameDraft,
          notes: docxNotesDraft,
        }
      );
      setWorkspace(updated);
      setDocxFileNameDraft('');
      setDocxNotesDraft('');
      setActionBanner({
        type: 'success',
        message:
          'Authorized partner white-label .docx template metadata attached and logged.',
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to attach .docx template.',
      });
    }
  };

  const handleSubmitMaterialOrder = (event: FormEvent) => {
    event.preventDefault();
    if (!workspace) return;
    setActionBanner(null);
    try {
      const { order, workspace: updated } = partnerPortalService.placeMaterialOrder(
        workspace.account.id,
        {
          itemCode: orderItemCode,
          title: orderItemTitle,
          itemType: orderItemType,
          quantity: Number(orderQuantity),
          partnerNotes: orderNotes,
        }
      );
      setWorkspace(updated);
      setOrderFormOpen(false);
      setOrderNotes('');
      setSection('orders');
      setActionBanner({
        type: 'success',
        message: `Material requisition ${order.orderNumber} submitted to the Varanasi Publications Desk.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit material requisition.',
      });
    }
  };

  const handleQuickOrderFromCourse = (course: CourseMasterRecord) => {
    const codeLabel = (course.code ?? course.slug).toUpperCase();
    setOrderItemCode(`KIT-${codeLabel}`);
    setOrderItemTitle(`${course.name} — Study Manual & Classroom Kit`);
    setOrderItemType('COURSE_MATERIAL_BUNDLE');
    setOrderQuantity('10');
    setOrderNotes(`Requested from Partner Portal catalogue for ${codeLabel}.`);
    setSection('orders');
    setOrderFormOpen(true);
  };

  const handleCreateSupportTicket = (event: FormEvent) => {
    event.preventDefault();
    if (!workspace) return;
    setActionBanner(null);
    try {
      const { ticket, workspace: updated } = partnerPortalService.createSupportRequest(
        workspace.account.id,
        {
          category: supportCategory,
          subject: supportSubject,
          message: supportMessage,
        }
      );
      setWorkspace(updated);
      setSupportSubject('');
      setSupportMessage('');
      setActionBanner({
        type: 'success',
        message: `Support request ${ticket.ticketNumber} submitted to the Empower Educare Partner Desk.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit support request.',
      });
    }
  };

  const handleSendTicketReply = (ticketId: string) => {
    if (!workspace) return;
    const draft = (replyDrafts[ticketId] ?? '').trim();
    if (!draft) return;
    setActionBanner(null);
    try {
      const updated = partnerPortalService.replyToSupportRequest(
        workspace.account.id,
        ticketId,
        draft
      );
      setWorkspace(updated);
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      setActionBanner({
        type: 'success',
        message: 'Follow-up message added to your support request.',
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to send reply.',
      });
    }
  };

  const handleExportResourcePdf = (resource: PartnerAuthorizedResource) => {
    if (!workspace) return;
    const { account } = workspace;
    void exportStructuredDocumentPdf({
      fileName: `EmpowerEducare_${resource.resourceCode}_${account.partnerCode}.pdf`,
      documentType: `Authorized Partner Resource · ${resource.version}`,
      title: resource.title,
      subtitle: `${account.branding.displayInstituteName} (${account.partnerCode}) · ${account.city}, ${account.state}`,
      sections: resource.documentSections.map((sec) => ({
        heading: sec.heading,
        lines: [...sec.lines],
      })),
      footerNote: `${account.branding.coBrandFooterStamp} · Empower Educare India Pvt. Ltd. (Since 2003 · ISO 9001:2015 · IAF · MCA · MSME)`,
    });
  };

  // =========================================================================
  // 1. UNAUTHENTICATED PARTNER GATEWAY (/partner)
  // =========================================================================
  if (!workspace) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#102A43] flex flex-col">
        {/* Clean Top Bar */}
        <header className="bg-white border-b border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
            >
              <BrandMark className="w-8 h-8 shrink-0" />
              <span className="text-base font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap">
                Empower Educare
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
              <button
                type="button"
                onClick={() => navigate('/partners')}
                className="hover:text-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
              >
                Franchise Overview
              </button>
              <button
                type="button"
                onClick={() => navigate('/courses')}
                className="hover:text-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
              >
                Official Courses
              </button>
              <button
                type="button"
                onClick={() => navigate('/verify')}
                className="hover:text-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
              >
                Verify Certificate
              </button>
              <button
                type="button"
                onClick={() => navigate('/policies')}
                className="hover:text-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
              >
                Policies
              </button>
            </nav>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Website
            </button>
          </div>
        </header>

        {/* Hero Band */}
        <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
              <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Empower Educare India Pvt. Ltd. · Authorized Study Center Workspace</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Franchisee &amp; Academic Partner Portal
            </h1>
            <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
              Dedicated partner-scoped workspace for agreement tracking, authorized study
              resources, book &amp; kit requisitions, white-label branding, and direct Partner Desk
              support.
            </p>
          </div>
        </section>

        {/* Main Gateway Workspace */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Sign-in / Status Lookup / Register Card */}
            <div className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-xl p-6 sm:p-8 space-y-6">
              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Partner Portal Entry Options"
                className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg"
              >
                {[
                  { id: 'signin' as const, label: 'Partner Sign-In' },
                  { id: 'status' as const, label: 'Check Application Status' },
                  { id: 'register' as const, label: 'Register New Center' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={gateMode === tab.id}
                    onClick={() => {
                      setGateMode(tab.id);
                      setGateError(null);
                      setStatusLookupResult(null);
                    }}
                    className={`flex-1 min-w-[140px] px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      gateMode === tab.id
                        ? 'bg-white text-[#0B1F3A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0B1F3A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {gateError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  <span>{gateError}</span>
                </div>
              )}

              {gateMode === 'signin' && (
                <form onSubmit={handleSignInSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-[#0B1F3A]">
                      Sign In to Your Partner Workspace
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Partner sessions are strictly isolated to your registered study center
                      records and agreement scope.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="partner-portal-code"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Authorized Center / Partner Code
                    </label>
                    <input
                      id="partner-portal-code"
                      type="text"
                      required
                      value={signInCode}
                      onChange={(e) => setSignInCode(e.target.value.toUpperCase())}
                      placeholder="EE-PTR-VNS-01"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 font-mono text-sm uppercase text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="partner-portal-email"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Registered Partner Email
                    </label>
                    <input
                      id="partner-portal-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={signInEmail}
                      onChange={(e) => setSignInEmail(e.target.value)}
                      placeholder="director@kashiskills.in"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="partner-portal-password"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Partner Account Password
                    </label>
                    <input
                      id="partner-portal-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      placeholder="Enter partner password"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#174A85] hover:bg-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <KeyRound className="w-4 h-4" />
                      Sign In to Partner Portal
                    </button>
                    <button
                      type="button"
                      onClick={() => setGateMode('register')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border border-[#CBD5E1] text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4" />
                      Apply as New Partner
                    </button>
                  </div>
                </form>
              )}

              {gateMode === 'status' && (
                <div className="space-y-5">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-[#0B1F3A]">
                      Check Partner Application &amp; Agreement Status
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Enter your Application / Partner Code and registered email to inspect current
                      verification or renewal status.
                    </p>
                  </div>

                  <form onSubmit={handleStatusLookup} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="status-partner-code"
                          className="block text-xs font-semibold text-[#334155] mb-1.5"
                        >
                          Application / Partner Code
                        </label>
                        <input
                          id="status-partner-code"
                          type="text"
                          required
                          value={signInCode}
                          onChange={(e) => setSignInCode(e.target.value.toUpperCase())}
                          placeholder="EE-PTR-APP-05"
                          className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 font-mono text-sm uppercase text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="status-partner-email"
                          className="block text-xs font-semibold text-[#334155] mb-1.5"
                        >
                          Registered Email
                        </label>
                        <input
                          id="status-partner-email"
                          type="email"
                          required
                          value={signInEmail}
                          onChange={(e) => setSignInEmail(e.target.value)}
                          placeholder="anurag@mirzapurdlc.in"
                          className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#174A85] hover:bg-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Search className="w-4 h-4" />
                      Check Status
                    </button>
                  </form>

                  {statusLookupResult && (
                    <div
                      className={`rounded-xl border p-5 space-y-2.5 ${PARTNER_STATUS_META[statusLookupResult.status].bannerBgClass} ${PARTNER_STATUS_META[statusLookupResult.status].bannerBorderClass}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0B1F3A]">
                          {statusLookupResult.partnerCode}
                        </span>
                        <span
                          className={`text-xs font-bold ${PARTNER_STATUS_META[statusLookupResult.status].toneClass}`}
                        >
                          {PARTNER_STATUS_META[statusLookupResult.status].label}
                        </span>
                      </div>
                      <p className="text-base font-bold text-[#0B1F3A]">
                        {statusLookupResult.centerName} · {statusLookupResult.city}
                      </p>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Submitted: {formatDateIst(statusLookupResult.applicationSubmittedAt)}
                        {statusLookupResult.agreementNumber
                          ? ` · Agreement: ${statusLookupResult.agreementNumber}`
                          : ''}
                        {statusLookupResult.validUntil
                          ? ` · Valid Until: ${formatDateIst(statusLookupResult.validUntil)}`
                          : ''}
                      </p>
                      {statusLookupResult.statusReason && (
                        <p className="text-xs text-[#334155] leading-relaxed pt-1 border-t border-black/10">
                          {statusLookupResult.statusReason}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {gateMode === 'register' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-[#0B1F3A]">
                      Register a New Study Center Application
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Submit your center profile to receive an application tracking code. Accounts
                      remain in Pending Approval status until reviewed by Empower Educare Varanasi.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="reg-center-name"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Center / Institute Name *
                      </label>
                      <input
                        id="reg-center-name"
                        type="text"
                        required
                        value={regCenterName}
                        onChange={(e) => setRegCenterName(e.target.value)}
                        placeholder="e.g., Sarnath Skill Academy"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-director-name"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Center Head / Director Name *
                      </label>
                      <input
                        id="reg-director-name"
                        type="text"
                        required
                        value={regDirectorName}
                        onChange={(e) => setRegDirectorName(e.target.value)}
                        placeholder="Full name"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-email"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Official Email *
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="center@example.in"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-phone"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Contact Mobile (10 digits) *
                      </label>
                      <input
                        id="reg-phone"
                        type="tel"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="98390 00000"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-city"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        City *
                      </label>
                      <input
                        id="reg-city"
                        type="text"
                        required
                        value={regCity}
                        onChange={(e) => setRegCity(e.target.value)}
                        placeholder="e.g., Jaunpur"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-state"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        State *
                      </label>
                      <input
                        id="reg-state"
                        type="text"
                        required
                        value={regState}
                        onChange={(e) => setRegState(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-address"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Center Street Address *
                    </label>
                    <input
                      id="reg-address"
                      type="text"
                      required
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="Building / Floor, Locality, PIN Code"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-note"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Lab Setup / Partnership Requirement (Optional)
                    </label>
                    <textarea
                      id="reg-note"
                      rows={2}
                      value={regNote}
                      onChange={(e) => setRegNote(e.target.value)}
                      placeholder="Share your existing computer lab capacity or interest in authorized courses / white-label study kits..."
                      className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold ee-btn-orange cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    Submit Partner Application
                  </button>
                </form>
              )}
            </div>

            {/* Right: Access Boundaries & Development Preview Partner Switcher */}
            <aside className="lg:col-span-5 space-y-6">
              {isPreviewMode && previewAccounts.length > 0 && (
                <div className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#EA580C]">
                      Development Preview Workspace Access
                    </p>
                    <h2 className="text-base font-bold text-[#0B1F3A]">
                      Open a Sample Partner Account by Lifecycle State
                    </h2>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      Inspect how permissions, resources, branding controls, and order gates adapt
                      across Active, Approved, Pending Approval, Suspended, and Expired states.
                    </p>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                    {previewAccounts.map((acct) => {
                      const meta = PARTNER_STATUS_META[acct.status];
                      return (
                        <div
                          key={acct.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0B1F3A] truncate">
                              {acct.centerName}
                            </p>
                            <p className="text-[11px] text-[#64748B] font-mono truncate">
                              {acct.partnerCode} · {acct.city} ·{' '}
                              <span className={`font-sans font-semibold ${meta.toneClass}`}>
                                {meta.shortLabel}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePreviewAccountSwitch(acct.id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] text-[#174A85] hover:bg-[#F0F7FF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Open Portal
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#174A85]">
                    Partner Access Governance
                  </p>
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Role-Isolated Study Center Boundaries
                  </h3>
                </div>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[#475569] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>
                      Each partner session accesses only its own agreement status, study material
                      orders, co-branding settings, and support requests.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>
                      Agreement activation, suspension, renewal dates, student ledger edits, and
                      administrative records remain strictly under Empower Educare administration.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>
                      Official certificates verify centrally at <span className="font-mono">/verify</span>{' '}
                      under ISO 9001:2015, IAF, MCA, and MSME institutional standards (Since 2003).
                    </span>
                  </li>
                </ul>

                <div className="pt-3 border-t border-[#E2E8F0]">
                  <a
                    href={getOfficialWhatsAppQuickConnectUrl(
                      'Hello Empower Educare Partner Desk, I need assistance with Partner Portal access.'
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#174A85]/30 bg-[#F0F7FF] px-4 py-2.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#E0EFFE] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[#15803D] shrink-0" />
                    <span>WhatsApp Partner Desk ({CAMPUS_CONTACT.whatsappDisplay})</span>
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // 2. AUTHENTICATED PARTNER WORKSPACE (/partner)
  // =========================================================================
  const { account, capabilities, authorizedResources, lockedResourcesCount } = workspace;
  const statusMeta = PARTNER_STATUS_META[account.status];
  const openTicketsCount = workspace.supportTickets.filter((t) => t.status !== 'RESOLVED').length;

  const lifecycleSteps: ReadonlyArray<{
    readonly step: string;
    readonly label: string;
    readonly done: boolean;
    readonly current: boolean;
  }> = [
    {
      step: '01',
      label: 'Application Submitted',
      done: true,
      current: account.status === 'PENDING_APPROVAL',
    },
    {
      step: '02',
      label: 'Verification & Review',
      done: account.status !== 'PENDING_APPROVAL',
      current: account.status === 'PENDING_APPROVAL',
    },
    {
      step: '03',
      label: 'Agreement Approved',
      done:
        account.status === 'APPROVED' ||
        account.status === 'ACTIVE' ||
        account.status === 'SUSPENDED' ||
        account.status === 'EXPIRED',
      current: account.status === 'APPROVED',
    },
    {
      step: '04',
      label:
        account.status === 'SUSPENDED'
          ? 'Operations Paused (Suspended)'
          : account.status === 'EXPIRED'
            ? 'Term Ended (Renewal Due)'
            : 'Active Center Operations',
      done: account.status === 'ACTIVE',
      current:
        account.status === 'ACTIVE' ||
        account.status === 'SUSPENDED' ||
        account.status === 'EXPIRED',
    },
  ];

  const activeSectionMeta = SIDEBAR_ITEMS.find((item) => item.id === section) ?? SIDEBAR_ITEMS[0]!;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#102A43] flex flex-col lg:flex-row">
      {/* Left Sidebar Navigation (256px desktop) */}
      <aside className="w-full lg:w-64 lg:shrink-0 bg-[#0B1F3A] text-white flex flex-col border-b lg:border-b-0 lg:border-r border-[#174A85]">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
          >
            <BrandMark className="w-7 h-7 shrink-0" inverted />
            <span className="text-sm font-bold tracking-tight text-white truncate">
              Partner Portal
            </span>
          </button>
          <span className="font-mono text-[11px] text-[#F6A45B] shrink-0">
            {account.partnerCode}
          </span>
        </div>

        {/* Center Identity Block */}
        <div className="px-5 py-4 border-b border-white/10 space-y-1">
          <p className="text-xs font-bold text-white truncate">{account.centerName}</p>
          <p className="text-[11px] text-slate-300 truncate">
            {account.city}, {account.state}
          </p>
          <p className="text-[11px] font-semibold text-[#F6A45B] pt-0.5">
            Status: {statusMeta.shortLabel}
          </p>
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Partner Workspace Navigation"
          className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible"
        >
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setActionBanner(null);
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white text-[#0B1F3A]'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Links (strictly partner-safe; zero admin links) */}
        <div className="hidden lg:block mt-auto p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => navigate('/verify')}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#F6A45B]" />
            Verify Student Certificate
          </button>
          <button
            type="button"
            onClick={() => navigate('/partners')}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-300" />
            Public Partners Page
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-red-200 hover:bg-red-500/20 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Workspace Header */}
        <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0">
            <span className="font-semibold text-[#174A85]">Partner Portal</span>
            <span aria-hidden="true">/</span>
            <span className="font-bold text-[#0B1F3A] truncate">{activeSectionMeta.label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isPreviewMode && previewAccounts.length > 0 && (
              <label className="inline-flex items-center gap-2 text-xs text-[#475569]">
                <span className="hidden sm:inline font-medium">Preview State:</span>
                <select
                  aria-label="Switch Preview Partner Account"
                  value={account.id}
                  onChange={(e) => handlePreviewAccountSwitch(e.target.value)}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                >
                  {previewAccounts.map((acct) => (
                    <option key={acct.id} value={acct.id}>
                      {acct.partnerCode} · {PARTNER_STATUS_META[acct.status].shortLabel} ({acct.city})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={() => setSection('support')}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
            >
              Partner Helpdesk
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {/* Operational Status & Restriction Banner */}
          {(account.status !== 'ACTIVE' || capabilities.restrictionSummary) && (
            <div
              role="status"
              className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${statusMeta.bannerBgClass} ${statusMeta.bannerBorderClass}`}
            >
              <div className="flex items-start gap-3">
                {account.status === 'ACTIVE' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className={`w-5 h-5 shrink-0 mt-0.5 ${statusMeta.toneClass}`} />
                )}
                <div className="space-y-1">
                  <p className={`text-sm font-bold ${statusMeta.toneClass}`}>
                    {statusMeta.label}
                  </p>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    {capabilities.restrictionSummary ?? statusMeta.description}
                  </p>
                </div>
              </div>

              {account.status !== 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => setSection('support')}
                  className="px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1F3A] text-white hover:bg-[#174A85] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {account.status === 'EXPIRED'
                    ? 'Request Agreement Renewal'
                    : account.status === 'SUSPENDED'
                      ? 'Submit Reactivation Request'
                      : 'Contact Partner Desk'}
                </button>
              )}
            </div>
          )}

          {/* Action Feedback Banner */}
          {actionBanner && (
            <div
              role={actionBanner.type === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium ${
                actionBanner.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {actionBanner.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{actionBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label="Dismiss notification"
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 1: OVERVIEW & AGREEMENT                                    */}
          {/* =============================================================== */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column Tabular Summary Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Authorized Courses',
                    value: String(account.authorizedCourseSlugs.length),
                    detail: `of ${workspace.courses.length} Official Courses`,
                  },
                  {
                    label: 'Unlocked Resources',
                    value: String(authorizedResources.length),
                    detail:
                      lockedResourcesCount > 0
                        ? `${lockedResourcesCount} gated by status`
                        : 'All partner kits unlocked',
                  },
                  {
                    label: 'Material Orders',
                    value: String(workspace.orders.length),
                    detail: capabilities.canPlaceMaterialOrders
                      ? 'Requisitions active'
                      : 'Read-only / locked',
                  },
                  {
                    label: 'Open Support Tickets',
                    value: String(openTicketsCount),
                    detail: `${workspace.supportTickets.length} total logged`,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white border border-[#CBD5E1] rounded-xl p-5 space-y-1"
                  >
                    <p className="text-xs font-medium text-[#64748B]">{stat.label}</p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">
                      {stat.value}
                    </p>
                    <p className="text-xs text-[#475569]">{stat.detail}</p>
                  </div>
                ))}
              </div>

              {/* Application & Agreement Lifecycle Tracker */}
              <div className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
                  <div>
                    <p className="text-xs font-semibold text-[#EA580C]">
                      Partner Onboarding &amp; Agreement Lifecycle
                    </p>
                    <h2 className="text-lg font-bold text-[#0B1F3A]">
                      Account &amp; Authorization Status Tracker
                    </h2>
                  </div>
                  <span className={`text-xs font-bold ${statusMeta.toneClass}`}>
                    {statusMeta.label}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {lifecycleSteps.map((st) => (
                    <div
                      key={st.step}
                      className={`rounded-lg border p-4 space-y-1.5 ${
                        st.current
                          ? 'border-[#174A85] bg-[#F0F7FF]'
                          : st.done
                            ? 'border-emerald-200 bg-emerald-50/50'
                            : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#EA580C]">
                          {st.step}
                        </span>
                        {st.done && !st.current && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        )}
                        {st.current && <Clock className="w-4 h-4 text-[#174A85]" />}
                      </div>
                      <p className="text-xs font-bold text-[#0B1F3A]">{st.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Profile & Agreement Details + Permission Boundary Matrix */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-5">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                    <h2 className="text-base font-bold text-[#0B1F3A]">
                      Center Profile &amp; Agreement Record
                    </h2>
                    <span className="font-mono text-xs font-bold text-[#174A85]">
                      {account.partnerCode}
                    </span>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
                    <div>
                      <dt className="text-[#64748B]">Authorized Center Name</dt>
                      <dd className="font-semibold text-[#0B1F3A] mt-0.5">{account.centerName}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Center Head / Director</dt>
                      <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                        {account.directorName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Registered Email</dt>
                      <dd className="font-mono text-[#0B1F3A] mt-0.5">
                        {account.registeredEmail}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Contact Phone</dt>
                      <dd className="font-mono text-[#0B1F3A] mt-0.5">{account.contactPhone}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[#64748B]">Registered Center Address</dt>
                      <dd className="font-medium text-[#0B1F3A] mt-0.5 flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                        <span>
                          {account.addressLine} ({account.city}, {account.state})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Agreement Number</dt>
                      <dd className="font-mono font-semibold text-[#0B1F3A] mt-0.5">
                        {account.agreement.agreementNumber ?? 'Pending Issuance'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Agreement Classification</dt>
                      <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                        {account.agreement.agreementType}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Agreement Term</dt>
                      <dd className="font-mono text-[#0B1F3A] mt-0.5">
                        {account.agreement.effectiveFrom
                          ? `${formatDateIst(account.agreement.effectiveFrom)} → ${formatDateIst(account.agreement.validUntil)}`
                          : 'Not yet activated'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">White-Label Study Kit Entitlement</dt>
                      <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                        {account.agreement.whiteLabelEntitled
                          ? 'Included in Agreement'
                          : 'Standard Study Center (No .docx White-Label)'}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-4 border-t border-[#E2E8F0] text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Affiliated under Empower Educare India Pvt. Ltd. (Since 2003 · ISO 9001:2015
                      · IAF · MCA · MSME)
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('/policies')}
                      className="font-semibold text-[#174A85] hover:underline cursor-pointer"
                    >
                      Governance Policies →
                    </button>
                  </div>
                </div>

                {/* Permission Boundaries Summary */}
                <div className="lg:col-span-5 bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4">
                  <div className="space-y-1 pb-3 border-b border-[#E2E8F0]">
                    <p className="text-xs font-semibold text-[#174A85]">
                      Access Scope &amp; Boundaries
                    </p>
                    <h2 className="text-base font-bold text-[#0B1F3A]">
                      Active Partner Permissions
                    </h2>
                  </div>

                  <ul className="space-y-2.5 text-xs text-[#334155]">
                    {[
                      {
                        label: 'Onboarding & Identity Handbooks',
                        allowed: capabilities.canAccessOnboardingResources,
                      },
                      {
                        label: 'Operational Exam & Proctoring Resources',
                        allowed: capabilities.canAccessOperationalResources,
                      },
                      {
                        label: 'Center Co-Branding Profile Customization',
                        allowed: capabilities.canEditBranding,
                      },
                      {
                        label: 'Editable White-Label .DOCX Book Templates',
                        allowed: capabilities.canAccessWhiteLabelDocx,
                      },
                      {
                        label: 'New Study Material & Book Requisitions',
                        allowed: capabilities.canPlaceMaterialOrders,
                      },
                      {
                        label: 'Partner Helpdesk & Renewal Requests',
                        allowed: capabilities.canCreateSupportRequests,
                      },
                      {
                        label: 'Admin ERP / Agreement Status Mutations',
                        allowed: capabilities.canPerformAdminMutations,
                      },
                    ].map((perm) => (
                      <li
                        key={perm.label}
                        className="flex items-center justify-between gap-3 py-1.5 border-b border-[#F1F5F9] last:border-b-0"
                      >
                        <span>{perm.label}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                            perm.allowed ? 'text-emerald-700' : 'text-[#64748B]'
                          }`}
                        >
                          {perm.allowed ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Enabled
                            </>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              Restricted
                            </>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 2: AUTHORIZED RESOURCES                                    */}
          {/* =============================================================== */}
          {section === 'resources' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#EA580C]">
                    Partner-Scoped Documentation &amp; SOPs
                  </p>
                  <h2 className="text-xl font-bold text-[#0B1F3A]">
                    Authorized Center Resources
                  </h2>
                  <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                    Resources shown below are filtered strictly by your center’s active agreement
                    status and entitlements.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-[#475569]">
                  {authorizedResources.length} unlocked · {lockedResourcesCount} restricted
                </span>
              </div>

              {authorizedResources.length === 0 ? (
                <div className="bg-white border border-[#CBD5E1] rounded-xl p-8 text-center space-y-3">
                  <Lock className="w-8 h-8 text-[#64748B] mx-auto" />
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Authorized Resources Locked ({statusMeta.shortLabel})
                  </h3>
                  <p className="text-xs sm:text-sm text-[#64748B] max-w-lg mx-auto leading-relaxed">
                    Operational handbooks, co-branding kits, and examination guides become
                    downloadable once your center agreement is approved and active.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('support')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer"
                  >
                    Contact Partner Desk
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {authorizedResources.map((res) => (
                    <div
                      key={res.id}
                      className="bg-white border border-[#CBD5E1] rounded-xl p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                          <span className="font-mono font-bold text-[#174A85]">
                            {res.resourceCode}
                          </span>
                          <span>
                            {res.version} · Updated {formatDateIst(res.updatedDate)}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#0B1F3A]">{res.title}</h3>
                        <p className="text-xs text-[#475569] leading-relaxed">{res.summary}</p>
                        <p className="text-[11px] font-medium text-[#64748B]">{res.formatLabel}</p>
                      </div>

                      <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveResourcePreview(res)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Read Handbook
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportResourcePdf(res)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Export Co-Branded PDF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeResourcePreview && (
                <div className="bg-white border border-[#174A85] rounded-xl p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#EA580C]">
                        {activeResourcePreview.resourceCode} · {activeResourcePreview.version}
                      </p>
                      <h3 className="text-lg font-bold text-[#0B1F3A]">
                        {activeResourcePreview.title}
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Authorized copy for {account.branding.displayInstituteName} (
                        {account.partnerCode})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveResourcePreview(null)}
                      aria-label="Close handbook preview"
                      className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:text-[#0B1F3A] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    {activeResourcePreview.documentSections.map((sec) => (
                      <div key={sec.heading} className="space-y-1.5">
                        <h4 className="text-sm font-bold text-[#0B1F3A]">{sec.heading}</h4>
                        <ul className="space-y-1.5 text-xs sm:text-sm text-[#475569] list-disc pl-5">
                          {sec.lines.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 3: COURSE & STUDY-MATERIAL CATALOGUE                       */}
          {/* =============================================================== */}
          {section === 'catalogue' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#EA580C]">
                    Central Course Master · 20 Verified Courses
                  </p>
                  <h2 className="text-xl font-bold text-[#0B1F3A]">
                    Course &amp; Study-Material Catalogue
                  </h2>
                  <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                    Standardized syllabi and study-material kits authored by Empower Educare.
                    Published online course fees reflect official public catalogue rates.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setCourseFilterMode('ALL')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        courseFilterMode === 'ALL'
                          ? 'bg-white text-[#0B1F3A] shadow-xs'
                          : 'text-[#475569]'
                      }`}
                    >
                      All Courses ({workspace.courses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCourseFilterMode('AUTHORIZED')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        courseFilterMode === 'AUTHORIZED'
                          ? 'bg-white text-[#0B1F3A] shadow-xs'
                          : 'text-[#475569]'
                      }`}
                    >
                      Center Authorized ({account.authorizedCourseSlugs.length})
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Search by course name, code (CAE, ADFA, CCC), or category..."
                  className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              {filteredCourses.length === 0 ? (
                <div className="bg-white border border-[#CBD5E1] rounded-xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#0B1F3A]">No matching courses found</p>
                  <p className="text-xs text-[#64748B]">
                    {courseFilterMode === 'AUTHORIZED' &&
                    account.authorizedCourseSlugs.length === 0
                      ? 'Course authorizations are assigned once your center agreement is approved.'
                      : 'Try clearing your search filter or switching to All Courses.'}
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#CBD5E1] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                          <th className="py-3 px-4 font-semibold">Course</th>
                          <th className="py-3 px-4 font-semibold">Duration</th>
                          <th className="py-3 px-4 font-semibold">Center Scope</th>
                          <th className="py-3 px-4 font-semibold text-right">
                            Public Online Fee
                          </th>
                          <th className="py-3 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredCourses.map((course) => {
                          const isCenterAuthorized = account.authorizedCourseSlugs.includes(
                            course.slug
                          );
                          const codeLabel = course.code ?? course.slug.toUpperCase();
                          const categoryLabel = course.category?.label ?? 'Career & Skill Course';
                          const moduleCount =
                            course.academic.modules.length || course.academic.moduleCount || 0;
                          const durationText =
                            course.academic.durationLabel ??
                            formatDuration(course.academic.durationMonths) ??
                            'Contact Desk';
                          const feeText =
                            course.commercial.onlineCourseFeeInr !== null
                              ? formatInr(course.commercial.onlineCourseFeeInr)
                              : 'On Request';
                          return (
                            <tr key={course.slug} className="hover:bg-[#F8FAFC]/80">
                              <td className="py-3.5 px-4">
                                <p className="font-bold text-[#0B1F3A]">{course.name}</p>
                                <p className="text-[11px] text-[#64748B] font-mono">
                                  {codeLabel} · {categoryLabel}
                                  {moduleCount > 0 ? ` · ${moduleCount} modules` : ''}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">
                                {durationText}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`font-semibold ${
                                    isCenterAuthorized ? 'text-emerald-700' : 'text-[#64748B]'
                                  }`}
                                >
                                  {isCenterAuthorized
                                    ? 'Authorized Center Course'
                                    : 'Catalogue Reference'}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B1F3A] whitespace-nowrap">
                                {feeText}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  {capabilities.canAccessOnboardingResources && (
                                    <button
                                      type="button"
                                      onClick={() => setWhiteLabelSampleCourse(course)}
                                      className="px-2.5 py-1.5 rounded-md border border-[#CBD5E1] text-[#174A85] font-semibold hover:bg-[#F0F7FF] cursor-pointer"
                                    >
                                      Sample Kit
                                    </button>
                                  )}
                                  {capabilities.canPlaceMaterialOrders ? (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickOrderFromCourse(course)}
                                      className="px-2.5 py-1.5 rounded-md bg-[#174A85] text-white font-semibold hover:bg-[#0B1F3A] cursor-pointer"
                                    >
                                      Request Kit
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-[#64748B]">
                                      Active required
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 4: ORDERS & PURCHASE HISTORY                               */}
          {/* =============================================================== */}
          {section === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#EA580C]">
                    Partner-Scoped Study Material &amp; Book Ledger
                  </p>
                  <h2 className="text-xl font-bold text-[#0B1F3A]">
                    Orders &amp; Purchase History
                  </h2>
                  <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                    Requisitions are billed strictly against official institutional invoices issued
                    by Empower Educare Varanasi.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!capabilities.canPlaceMaterialOrders}
                  onClick={() => setOrderFormOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg ee-btn-orange disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  New Material Requisition
                </button>
              </div>

              {/* New Requisition Form (Active Partners Only) */}
              {orderFormOpen && capabilities.canPlaceMaterialOrders && (
                <form
                  onSubmit={handleSubmitMaterialOrder}
                  className="bg-white border border-[#174A85] rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      Submit Study Material / Printed Book Requisition
                    </h3>
                    <button
                      type="button"
                      onClick={() => setOrderFormOpen(false)}
                      aria-label="Close requisition form"
                      className="p-1 rounded hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      <X className="w-4 h-4 text-[#64748B]" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="order-item-title"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Book / Course Study Kit Title
                      </label>
                      <input
                        id="order-item-title"
                        type="text"
                        required
                        value={orderItemTitle}
                        onChange={(e) => setOrderItemTitle(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="order-item-code"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Item / Course Code
                      </label>
                      <input
                        id="order-item-code"
                        type="text"
                        required
                        value={orderItemCode}
                        onChange={(e) => setOrderItemCode(e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-mono text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="order-quantity"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Quantity (1–500)
                      </label>
                      <input
                        id="order-quantity"
                        type="number"
                        min={1}
                        max={500}
                        required
                        value={orderQuantity}
                        onChange={(e) => setOrderQuantity(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-mono tabular-nums text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="order-item-type"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Material Format
                      </label>
                      <select
                        id="order-item-type"
                        value={orderItemType}
                        onChange={(e) =>
                          setOrderItemType(e.target.value as PartnerOrderItemType)
                        }
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      >
                        <option value="PRINTED_BOOKS">Printed Books Set</option>
                        <option value="COURSE_MATERIAL_BUNDLE">Course Material Bundle</option>
                        {capabilities.canAccessWhiteLabelDocx && (
                          <option value="WHITELABEL_DIGITAL_KIT">
                            White-Label Digital Kit (Entitled)
                          </option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="order-notes"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Batch / Dispatch Instructions (Optional)
                      </label>
                      <input
                        id="order-notes"
                        type="text"
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="e.g., Needed before June morning batch"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                    <p className="text-[11px] text-[#64748B]">
                      Dispatch destination: {account.addressLine}
                    </p>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Submit Requisition
                    </button>
                  </div>
                </form>
              )}

              {/* Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
                  {(
                    ['ALL', 'SUBMITTED', 'PROCESSING', 'DISPATCHED', 'COMPLETED'] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        orderStatusFilter === st
                          ? 'bg-white text-[#0B1F3A] shadow-xs'
                          : 'text-[#475569]'
                      }`}
                    >
                      {st === 'ALL' ? 'All Orders' : ORDER_STATUS_LABELS[st].label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Filter by order # or item..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#CBD5E1] rounded-xl p-8 text-center space-y-2.5">
                  <Package className="w-7 h-7 text-[#64748B] mx-auto" />
                  <h3 className="text-sm font-bold text-[#0B1F3A]">No partner orders recorded</h3>
                  <p className="text-xs text-[#64748B] max-w-md mx-auto">
                    {capabilities.canPlaceMaterialOrders
                      ? 'Submit your first printed book or course material requisition using the button above.'
                      : 'Historical orders appear here once requisitions are logged for an active center.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((ord) => {
                    const statusInfo = ORDER_STATUS_LABELS[ord.status];
                    return (
                      <article
                        key={ord.id}
                        className="bg-white border border-[#CBD5E1] rounded-xl p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[#0B1F3A]">
                              {ord.orderNumber}
                            </span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">
                              ·
                            </span>
                            <span className="text-[#64748B]">
                              Logged {formatDateIst(ord.createdAt)}
                            </span>
                            {ord.dispatchReference && (
                              <>
                                <span aria-hidden="true" className="text-[#CBD5E1]">
                                  ·
                                </span>
                                <span className="font-mono text-[#174A85]">
                                  Ref: {ord.dispatchReference}
                                </span>
                              </>
                            )}
                          </div>
                          <span className={`text-xs font-bold ${statusInfo.toneClass}`}>
                            {statusInfo.label}
                          </span>
                        </div>

                        <div className="divide-y divide-[#F1F5F9]">
                          {ord.items.map((item) => (
                            <div
                              key={`${ord.id}-${item.itemCode}`}
                              className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-[#0B1F3A]">{item.title}</p>
                                <p className="text-[11px] text-[#64748B] font-mono">
                                  {item.itemCode} · {ORDER_ITEM_TYPE_LABELS[item.itemType]}
                                </p>
                              </div>
                              <span className="font-mono tabular-nums font-bold text-[#0B1F3A]">
                                Qty: {item.quantity}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-[#F1F5F9] text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
                          <span>{ord.billingNote}</span>
                          {ord.partnerNotes && (
                            <span className="italic text-[#475569]">Note: {ord.partnerNotes}</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 5: WHITE-LABEL & BRANDING CONTROLS                         */}
          {/* =============================================================== */}
          {section === 'branding' && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#EA580C]">
                  Co-Branded Center Identity &amp; White-Label Controls
                </p>
                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  Branding &amp; White-Label Study Materials
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                  Configure how your authorized study center identity appears on co-branded
                  handbooks and study material covers.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: Branding Editor Form */}
                <form
                  onSubmit={handleSaveBranding}
                  className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      Center Branding Configuration
                    </h3>
                    <span className="text-[11px] text-[#64748B]">
                      Last updated {formatDateIst(account.branding.updatedAt)}
                    </span>
                  </div>

                  {!capabilities.canEditBranding && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Branding edits are locked in {statusMeta.shortLabel} state. Only Approved
                        and Active centers can save co-branding updates.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="brand-display-name"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Co-Branded Center Display Name
                      </label>
                      <input
                        id="brand-display-name"
                        type="text"
                        required
                        disabled={!capabilities.canEditBranding}
                        value={brandDisplayName}
                        onChange={(e) => setBrandDisplayName(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="brand-territory"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Territory / Affiliation Subtitle
                      </label>
                      <input
                        id="brand-territory"
                        type="text"
                        disabled={!capabilities.canEditBranding}
                        value={brandTerritory}
                        onChange={(e) => setBrandTerritory(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="brand-phone"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Center Support Phone
                      </label>
                      <input
                        id="brand-phone"
                        type="text"
                        disabled={!capabilities.canEditBranding}
                        value={brandPhone}
                        onChange={(e) => setBrandPhone(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 font-mono text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="brand-website"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Website / Desk Line
                      </label>
                      <input
                        id="brand-website"
                        type="text"
                        disabled={!capabilities.canEditBranding}
                        value={brandWebsite}
                        onChange={(e) => setBrandWebsite(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="brand-logo-url"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Center Logo URL (Optional — https:// only)
                      </label>
                      <input
                        id="brand-logo-url"
                        type="url"
                        disabled={!capabilities.canEditBranding}
                        value={brandLogoUrl}
                        onChange={(e) => {
                          setBrandLogoUrl(e.target.value);
                          setLogoLoadFailed(false);
                        }}
                        placeholder="https://yourcenter.in/logo.png (leave blank for monogram seal)"
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <span className="block text-xs font-semibold text-[#334155] mb-2">
                        Approved Cover Accent Color
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {PARTNER_ALLOWED_ACCENT_HEXES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            disabled={!capabilities.canEditBranding}
                            onClick={() => setBrandAccent(hex)}
                            aria-label={`Select accent color ${hex}`}
                            className={`w-8 h-8 rounded-lg border-2 transition-transform cursor-pointer disabled:opacity-50 ${
                              brandAccent === hex
                                ? 'border-[#0B1F3A] scale-105'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="brand-footer-stamp"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Co-Brand Document Footer Stamp
                      </label>
                      <input
                        id="brand-footer-stamp"
                        type="text"
                        disabled={!capabilities.canEditBranding}
                        value={brandFooterStamp}
                        onChange={(e) => setBrandFooterStamp(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-xs sm:text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:border-[#174A85] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={!capabilities.canEditBranding}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-lg ee-btn-blue disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      Save Branding Details
                    </button>
                  </div>
                </form>

                {/* Right: Live Co-Branded Study Cover Preview */}
                <div className="lg:col-span-5 bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#174A85]">Live Cover Preview</p>
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      Co-Branded Study Material Header
                    </h3>
                  </div>

                  <div className="rounded-xl border border-[#CBD5E1] overflow-hidden bg-white">
                    <div
                      className="px-5 py-4 text-white flex items-center gap-3.5"
                      style={{ backgroundColor: brandAccent }}
                    >
                      {brandLogoUrl.trim().startsWith('https://') && !logoLoadFailed ? (
                        <img
                          src={brandLogoUrl.trim()}
                          alt={`${brandDisplayName} logo`}
                          referrerPolicy="no-referrer"
                          onError={() => setLogoLoadFailed(true)}
                          className="w-11 h-11 rounded-lg object-contain bg-white p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center font-mono text-sm font-bold text-white shrink-0">
                          {getInitials(brandDisplayName || account.centerName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">
                          {brandDisplayName || account.centerName}
                        </p>
                        <p className="text-[11px] text-white/85 truncate">
                          {brandTerritory || account.branding.territoryLine}
                        </p>
                      </div>
                    </div>

                    <div className="p-5 space-y-3 text-xs text-[#475569]">
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#0B1F3A]">
                        <span>Partner Code: {account.partnerCode}</span>
                        <span>{brandPhone || account.contactPhone}</span>
                      </div>
                      <div className="py-4 border-y border-[#E2E8F0] space-y-1">
                        <p className="text-[11px] font-semibold text-[#EA580C]">
                          Academic Curriculum Manual
                        </p>
                        <p className="text-base font-bold text-[#0B1F3A]">
                          TallyPrime Ultimate &amp; Practical Accounting Workbook
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {brandWebsite || account.branding.websiteOrContactLine}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#64748B] leading-relaxed">
                        {brandFooterStamp || account.branding.coBrandFooterStamp}
                      </p>
                      <p className="text-[10px] font-medium text-[#475569] flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-[#174A85] shrink-0" />
                        <span>
                          Empower Educare India Pvt. Ltd. · Since 2003 · ISO 9001:2015 · IAF · MCA
                          · MSME
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* White-Label .DOCX Templates (Strictly Active + White-Label Entitled Partners) */}
              <div className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <div>
                    <p className="text-xs font-semibold text-[#EA580C]">
                      Restricted White-Label Publications Vault
                    </p>
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      Authorized White-Label .DOCX Book Templates
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#475569]">
                    {capabilities.canAccessWhiteLabelDocx
                      ? `${workspace.whiteLabelBooks.length} templates eligible`
                      : 'Entitlement Required'}
                  </span>
                </div>

                {!capabilities.canAccessWhiteLabelDocx ? (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Lock className="w-5 h-5 text-[#64748B] shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs text-[#475569]">
                        <p className="font-bold text-[#0B1F3A]">
                          Editable White-Label .DOCX Templates Are Restricted
                        </p>
                        <p className="leading-relaxed">
                          White-label .docx templates are accessible strictly to Active partners
                          whose agreement includes White-Label Study Material entitlement.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSupportCategory('WHITELABEL_BRANDING');
                        setSection('support');
                      }}
                      className="px-4 py-2 text-xs font-bold rounded-lg ee-btn-outline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Request Entitlement
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <form
                      onSubmit={handleAttachDocxTemplate}
                      className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4 items-end"
                    >
                      <div className="md:col-span-4">
                        <label
                          htmlFor="wl-book-select"
                          className="block text-xs font-semibold text-[#334155] mb-1"
                        >
                          Authored Publication
                        </label>
                        <select
                          id="wl-book-select"
                          value={selectedBookIdForDocx}
                          onChange={(e) => setSelectedBookIdForDocx(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        >
                          {workspace.whiteLabelBooks.map((book) => (
                            <option key={book.id} value={book.id}>
                              {book.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-3">
                        <label
                          htmlFor="wl-docx-filename"
                          className="block text-xs font-semibold text-[#334155] mb-1"
                        >
                          Co-Branded .docx Filename
                        </label>
                        <input
                          id="wl-docx-filename"
                          type="text"
                          required
                          value={docxFileNameDraft}
                          onChange={(e) => setDocxFileNameDraft(e.target.value)}
                          placeholder="kashi-tallyprime-2026.docx"
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label
                          htmlFor="wl-docx-notes"
                          className="block text-xs font-semibold text-[#334155] mb-1"
                        >
                          Cover / Edition Note
                        </label>
                        <input
                          id="wl-docx-notes"
                          type="text"
                          value={docxNotesDraft}
                          onChange={(e) => setDocxNotesDraft(e.target.value)}
                          placeholder="Sigra batch cover edition"
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <button
                          type="submit"
                          className="w-full px-3 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                        >
                          Attach .docx
                        </button>
                      </div>
                    </form>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                            <th className="py-2.5 px-3 font-semibold">Book Title</th>
                            <th className="py-2.5 px-3 font-semibold">Category</th>
                            <th className="py-2.5 px-3 font-semibold">Attached .DOCX Template</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {workspace.whiteLabelBooks.slice(0, 8).map((book) => (
                            <tr key={book.id}>
                              <td className="py-2.5 px-3 font-semibold text-[#0B1F3A]">
                                {book.title}
                              </td>
                              <td className="py-2.5 px-3 text-[#64748B]">{book.category}</td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-[#174A85]">
                                {book.partnerDocxTemplate
                                  ? `${book.partnerDocxTemplate.fileName} (${book.partnerDocxTemplate.updatedByPartnerCode})`
                                  : 'Standard master ready'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 6: SUPPORT & REQUESTS                                      */}
          {/* =============================================================== */}
          {section === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: New Request Form */}
              <div className="lg:col-span-5 space-y-5">
                <form
                  onSubmit={handleCreateSupportTicket}
                  className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#EA580C]">
                      Empower Educare Partner Desk
                    </p>
                    <h2 className="text-base font-bold text-[#0B1F3A]">
                      Submit a Partner Support / Renewal Request
                    </h2>
                  </div>

                  <div>
                    <label
                      htmlFor="support-category"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Request Category
                    </label>
                    <select
                      id="support-category"
                      value={supportCategory}
                      onChange={(e) =>
                        setSupportCategory(e.target.value as PartnerSupportCategory)
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    >
                      {(Object.keys(SUPPORT_CATEGORY_LABELS) as PartnerSupportCategory[]).map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {SUPPORT_CATEGORY_LABELS[cat]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="support-subject"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Subject
                    </label>
                    <input
                      id="support-subject"
                      type="text"
                      required
                      value={supportSubject}
                      onChange={(e) => setSupportSubject(e.target.value)}
                      placeholder="Short summary of your center request"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="support-message"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Details
                    </label>
                    <textarea
                      id="support-message"
                      rows={4}
                      required
                      value={supportMessage}
                      onChange={(e) => setSupportMessage(e.target.value)}
                      placeholder="Provide batch details, material requirements, or agreement renewal notes..."
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs sm:text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Submit Support Request
                  </button>
                </form>

                <div className="bg-white border border-[#CBD5E1] rounded-xl p-5 space-y-3">
                  <p className="text-xs font-bold text-[#0B1F3A]">
                    Direct Varanasi Partner Coordination Desk
                  </p>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    For urgent dispatch updates or center inspection scheduling, message our
                    official WhatsApp desk citing Partner Code{' '}
                    <span className="font-mono font-bold text-[#0B1F3A]">
                      {account.partnerCode}
                    </span>
                    .
                  </p>
                  <a
                    href={getOfficialWhatsAppQuickConnectUrl(
                      `Hello Empower Educare Partner Desk, this is ${account.centerName} (${account.partnerCode}). I need partner support.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#174A85]/30 bg-[#F0F7FF] px-4 py-2 text-xs font-bold text-[#0B1F3A] hover:bg-[#E0EFFE]"
                  >
                    <MessageCircle className="w-4 h-4 text-[#15803D]" />
                    WhatsApp Desk ({CAMPUS_CONTACT.whatsappDisplay})
                  </a>
                </div>
              </div>

              {/* Right: Partner-Scoped Request History */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#0B1F3A]">
                    Your Center Support Requests ({workspace.supportTickets.length})
                  </h2>
                </div>

                {workspace.supportTickets.length === 0 ? (
                  <div className="bg-white border border-[#CBD5E1] rounded-xl p-8 text-center space-y-2">
                    <HelpCircle className="w-7 h-7 text-[#64748B] mx-auto" />
                    <p className="text-sm font-bold text-[#0B1F3A]">No support requests yet</p>
                    <p className="text-xs text-[#64748B]">
                      Use the form on the left to reach the Empower Educare Partner Desk.
                    </p>
                  </div>
                ) : (
                  workspace.supportTickets.map((ticket) => (
                    <article
                      key={ticket.id}
                      className="bg-white border border-[#CBD5E1] rounded-xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                        <div>
                          <p className="text-[11px] font-mono text-[#64748B]">
                            {ticket.ticketNumber} · {SUPPORT_CATEGORY_LABELS[ticket.category]} ·
                            Updated {formatDateIst(ticket.updatedAt)}
                          </p>
                          <h3 className="text-sm font-bold text-[#0B1F3A] mt-0.5">
                            {ticket.subject}
                          </h3>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            ticket.status === 'RESOLVED'
                              ? 'text-emerald-700'
                              : ticket.status === 'IN_REVIEW'
                                ? 'text-[#174A85]'
                                : 'text-amber-800'
                          }`}
                        >
                          {ticket.status === 'IN_REVIEW'
                            ? 'In Review'
                            : ticket.status === 'RESOLVED'
                              ? 'Resolved'
                              : 'Open'}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {ticket.messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-lg p-3 text-xs space-y-1 ${
                              msg.senderRole === 'PARTNER_DESK'
                                ? 'bg-[#F0F7FF] border border-[#BFDBFE]'
                                : 'bg-[#F8FAFC] border border-[#E2E8F0]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-[#0B1F3A]">{msg.senderName}</span>
                              <span className="text-[#64748B] font-mono">
                                {formatDateIst(msg.createdAt)}
                              </span>
                            </div>
                            <p className="text-[#334155] leading-relaxed">{msg.message}</p>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
                        <input
                          type="text"
                          value={replyDrafts[ticket.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [ticket.id]: e.target.value,
                            }))
                          }
                          placeholder="Add a follow-up note to this request..."
                          className="flex-1 rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSendTicketReply(ticket.id)}
                          className="px-3.5 py-1.5 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                        >
                          Send Reply
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Co-Branded Course Syllabus & Study Kit Preview Modal */}
      {whiteLabelSampleCourse && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Co-Branded Course Study Kit Preview for ${whiteLabelSampleCourse.name}`}
        >
          <div className="bg-white w-full max-w-3xl rounded-xl border border-[#CBD5E1] overflow-hidden my-auto">
            <div
              className="px-6 py-4 text-white flex items-center justify-between gap-4"
              style={{ backgroundColor: account.branding.accentHex }}
            >
              <div className="min-w-0">
                <p className="text-[11px] text-white/85 truncate">
                  {account.branding.displayInstituteName} ({account.partnerCode}) · Co-Branded
                  Syllabus Sheet
                </p>
                <h3 className="text-base font-bold truncate">{whiteLabelSampleCourse.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setWhiteLabelSampleCourse(null)}
                aria-label="Close course study kit preview"
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 max-h-[68vh] overflow-y-auto space-y-4">
              {whiteLabelSampleCourse.shortDescription && (
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  {whiteLabelSampleCourse.shortDescription}
                </p>
              )}

              <div className="space-y-3">
                {whiteLabelSampleCourse.academic.modules.length > 0 ? (
                  whiteLabelSampleCourse.academic.modules.map((mod) => (
                    <div
                      key={mod.moduleNumber}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5"
                    >
                      <p className="text-xs font-bold text-[#0B1F3A]">
                        Module {mod.moduleNumber}: {mod.title}
                      </p>
                      {mod.topics.length > 0 && (
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {mod.topics.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Contact the Varanasi Academic Office for the complete printable module
                    breakdown for this course.
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-[#64748B]">
                  {account.branding.coBrandFooterStamp}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const codeLabel = (
                      whiteLabelSampleCourse.code ?? whiteLabelSampleCourse.slug
                    ).toUpperCase();
                    void exportStructuredDocumentPdf({
                      fileName: `EmpowerEducare_${codeLabel}_${account.partnerCode}_Syllabus.pdf`,
                      documentType: 'Authorized Partner Co-Branded Syllabus',
                      title: whiteLabelSampleCourse.name,
                      subtitle: `${account.branding.displayInstituteName} (${account.partnerCode})`,
                      sections: whiteLabelSampleCourse.academic.modules.map((mod) => ({
                        heading: `Module ${mod.moduleNumber}: ${mod.title}`,
                        lines: mod.topics.length > 0 ? [...mod.topics] : ['Practical module'],
                      })),
                      footerNote: `${account.branding.coBrandFooterStamp} · Empower Educare India Pvt. Ltd. (Since 2003 · ISO 9001:2015 · IAF · MCA · MSME)`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Co-Branded PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
