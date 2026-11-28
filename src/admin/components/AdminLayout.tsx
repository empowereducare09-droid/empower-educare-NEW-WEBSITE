import {
  Activity,
  Award,
  BookMarked,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChevronDown,
  Download,
  FileText,
  FolderTree,
  Globe,
  GraduationCap,
  History,
  Image as ImageIcon,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  MonitorPlay,
  PlusSquare,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { DEV_PREVIEW_BANNER_TEXT } from '../devPreview';
import { adminApi } from '../services/adminApi';
import { formatRoleLabel } from '../utils/formatters';

export interface AdminNavItem {
  readonly path: string;
  readonly label: string;
  readonly group:
    | 'core'
    | 'crm'
    | 'students_finance'
    | 'academics'
    | 'courses'
    | 'cms'
    | 'hr_marketing'
    | 'ai'
    | 'security';
  readonly requiredPermission?: string;
  readonly requiredAnyPermissions?: readonly string[];
  readonly icon: typeof LayoutDashboard;
}

const NAV_ITEMS: readonly AdminNavItem[] = [
  {
    path: '/admin',
    label: 'Dashboard',
    group: 'core',
    requiredPermission: 'dashboard.view',
    icon: LayoutDashboard,
  },
  // Phase 3.0 — CRM & Admissions
  {
    path: '/admin/crm',
    label: 'CRM Leads',
    group: 'crm',
    requiredPermission: 'crm.leads.view',
    icon: UserPlus,
  },
  {
    path: '/admin/admissions',
    label: 'Admissions',
    group: 'crm',
    requiredPermission: 'admissions.view',
    icon: GraduationCap,
  },
  // Phase 4.0 — Students, Fees & Finance
  {
    path: '/admin/students',
    label: 'Students',
    group: 'students_finance',
    requiredPermission: 'students.view',
    icon: UserCheck,
  },
  {
    path: '/admin/finance',
    label: 'Fees & Finance',
    group: 'students_finance',
    requiredAnyPermissions: [
      'finance.view',
      'fees.view',
      'expenses.manage',
      'expenses.approve',
    ],
    icon: Wallet,
  },
  // Phase 5.0 — Academic Operations, Batches, Attendance & Notices
  {
    path: '/admin/academics',
    label: 'Academics & Batches',
    group: 'academics',
    requiredAnyPermissions: [
      'academics.view',
      'batches.manage',
      'attendance.view',
      'attendance.mark',
      'notices.manage',
    ],
    icon: CalendarDays,
  },
  // Phase 6.0 — Student LMS Content & Grading Studio
  {
    path: '/admin/lms',
    label: 'LMS Studio & Grading',
    group: 'academics',
    requiredAnyPermissions: [
      'lms.view',
      'lms.content.manage',
      'lms.assignments.grade',
      'materials.manage',
    ],
    icon: MonitorPlay,
  },
  // Phase 7.0 — Examination, Online Assessments & QR-Verifiable Certificates
  {
    path: '/admin/exams',
    label: 'Exams & Certificates',
    group: 'academics',
    requiredAnyPermissions: [
      'assessments.view',
      'assessments.manage',
      'certificates.view',
      'certificates.manage',
    ],
    icon: Award,
  },
  // Phase 2 — Central Course Management
  {
    path: '/admin/courses',
    label: 'Course Overview',
    group: 'courses',
    requiredPermission: 'courses.view',
    icon: BookOpen,
  },
  {
    path: '/admin/courses/list',
    label: 'All Courses',
    group: 'courses',
    requiredPermission: 'courses.view',
    icon: ListChecks,
  },
  {
    path: '/admin/courses/new',
    label: 'Add New Course',
    group: 'courses',
    requiredPermission: 'courses.create',
    icon: PlusSquare,
  },
  {
    path: '/admin/courses/categories',
    label: 'Categories',
    group: 'courses',
    requiredPermission: 'courses.view',
    icon: FolderTree,
  },
  {
    path: '/admin/courses/pricing',
    label: 'Course Pricing',
    group: 'courses',
    requiredPermission: 'courses.pricing.view',
    icon: IndianRupee,
  },
  {
    path: '/admin/courses/syllabus',
    label: 'Syllabus Manager',
    group: 'courses',
    requiredPermission: 'courses.view',
    icon: FileText,
  },
  {
    path: '/admin/courses/media',
    label: 'Media Library',
    group: 'courses',
    requiredPermission: 'courses.view',
    icon: ImageIcon,
  },
  {
    path: '/admin/courses/history',
    label: 'Course History',
    group: 'courses',
    requiredPermission: 'courses.history.view',
    icon: History,
  },
  // Books & e-Books Storefront Manager
  {
    path: '/admin/books',
    label: 'Books & e-Books',
    group: 'courses',
    requiredAnyPermissions: ['courses.view', 'courses.update', 'materials.manage'],
    icon: BookMarked,
  },
  // Phase 2 — Website CMS
  {
    path: '/admin/cms',
    label: 'Website CMS',
    group: 'cms',
    requiredPermission: 'cms.view',
    icon: Globe,
  },
  // HR & Staff Management + Marketing & Growth
  {
    path: '/admin/hr',
    label: 'HR & Staff',
    group: 'hr_marketing',
    requiredAnyPermissions: ['admins.view', 'academics.view', 'settings.view'],
    icon: Briefcase,
  },
  {
    path: '/admin/marketing',
    label: 'Marketing & Growth',
    group: 'hr_marketing',
    requiredAnyPermissions: ['crm.leads.view', 'cms.view', 'courses.view'],
    icon: Megaphone,
  },
  // Section 6 — AI Studio, Advisory Automation & Cost Controls
  {
    path: '/admin/ai',
    label: 'AI Studio & Governance',
    group: 'ai',
    requiredAnyPermissions: [
      'settings.view',
      'cms.view',
      'courses.view',
      'crm.leads.view',
    ],
    icon: Sparkles,
  },
  // Governance & Security (Phase A1.5)
  {
    path: '/admin/users',
    label: 'Admin Users',
    group: 'security',
    requiredPermission: 'admins.view',
    icon: Users,
  },
  {
    path: '/admin/roles',
    label: 'Roles & Permissions',
    group: 'security',
    requiredPermission: 'roles.view',
    icon: Shield,
  },
  {
    path: '/admin/sessions',
    label: 'Active Sessions',
    group: 'security',
    requiredPermission: 'admins.view',
    icon: Activity,
  },
  {
    path: '/admin/audit-logs',
    label: 'Audit Logs',
    group: 'security',
    requiredAnyPermissions: ['admins.view', 'settings.view'],
    icon: FileText,
  },
  {
    path: '/admin/security',
    label: 'Security Settings',
    group: 'security',
    requiredPermission: 'dashboard.view',
    icon: KeyRound,
  },
];

const NAV_GROUPS: readonly {
  readonly key: AdminNavItem['group'];
  readonly heading: string;
}[] = [
  { key: 'core', heading: 'Overview' },
  { key: 'crm', heading: 'CRM & Admissions' },
  { key: 'students_finance', heading: 'Students & Finance' },
  { key: 'academics', heading: 'Academic Operations' },
  { key: 'courses', heading: 'Course Management' },
  { key: 'cms', heading: 'Website CMS' },
  { key: 'hr_marketing', heading: 'HR & Growth' },
  { key: 'ai', heading: 'AI Governance' },
  { key: 'security', heading: 'Governance & Security' },
];

export interface AdminLayoutProps {
  readonly currentPath: string;
  readonly pageTitle: string;
  readonly navigate: (path: string) => void;
  readonly onPreviewReset?: () => void;
  readonly children: ReactNode;
}

export function AdminLayout({
  currentPath,
  pageTitle,
  navigate,
  onPreviewReset,
  children,
}: AdminLayoutProps) {
  const { user, isDevPreview, logout, hasPermission, hasAnyPermission } =
    useAdminAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  const showTimedPreviewNotice = (message: string) => {
    setPreviewError(null);
    setPreviewNotice(message);
    window.setTimeout(() => {
      setPreviewNotice((current) => (current === message ? null : current));
    }, 4500);
  };

  const handleResetPreviewData = () => {
    adminApi.resetDevPreviewData();
    showTimedPreviewNotice('Preview data reset to defaults.');
    onPreviewReset?.();
  };

  const handleExportBackup = () => {
    try {
      const { fileName, json, summary } = adminApi.exportDevPreviewBackup();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showTimedPreviewNotice(
        `Backup exported (${fileName} · ${summary.studentsCount} students, ${summary.receiptsCount} receipts).`
      );
    } catch (err) {
      setPreviewNotice(null);
      setPreviewError(
        err instanceof Error
          ? err.message
          : 'Unable to export local preview backup.'
      );
    }
  };

  const handleImportBackupChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const rawText = await file.text();
      const summary = adminApi.importDevPreviewBackup(rawText);
      showTimedPreviewNotice(
        `Backup restored (${summary.studentsCount} students, ${summary.admissionsCount} admissions, ${summary.receiptsCount} receipts).`
      );
      onPreviewReset?.();
    } catch (err) {
      setPreviewNotice(null);
      setPreviewError(
        err instanceof Error
          ? err.message
          : 'Unable to import backup file. Check that it is a valid Empower Educare JSON export.'
      );
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.requiredPermission) {
      return hasPermission(item.requiredPermission);
    }
    if (item.requiredAnyPermissions) {
      return hasAnyPermission(item.requiredAnyPermissions);
    }
    return true;
  });

  const handleNavigate = (path: string) => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/admin/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const isRouteActive = (itemPath: string): boolean => {
    if (itemPath === '/admin' || itemPath === '/admin/courses') {
      return currentPath === itemPath;
    }
    if (itemPath === '/admin/courses/list') {
      return (
        currentPath === '/admin/courses/list' ||
        currentPath.startsWith('/admin/courses/edit/')
      );
    }
    return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
  };

  const primaryRole = user?.roles[0] ? formatRoleLabel(user.roles[0]) : 'Admin';
  const displayName = user?.displayName || user?.email || 'Administrator';

  const renderSidebarContent = () => (
    <div
      data-surface="dark"
      className="flex h-full flex-col bg-[#0B1F3A] text-white"
    >
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <img
            src="/images/empower-educare-logo.png"
            alt="Empower Educare official logo"
            className="h-11 w-11 rounded-full bg-white/95 p-0.5 object-contain shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <div
              className="h-1 w-8 rounded-full bg-[#F97316] mb-1.5"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F6A45B] truncate">
              Empower Educare
            </p>
            <p className="mt-0.5 text-base font-bold tracking-tight text-white leading-tight">
              Master Admin
            </p>
          </div>
        </div>
      </div>

      <nav
        aria-label="Master Admin Navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {NAV_GROUPS.map((group) => {
          const items = visibleNavItems.filter((i) => i.group === group.key);
          if (items.length === 0) return null;
          return (
            <div key={group.key} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.heading}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNavigate(item.path)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#174A85] text-white shadow-sm ring-1 ring-[#F97316]/60'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#F6A45B]' : 'text-slate-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3 space-y-1">
        <button
          type="button"
          onClick={() => handleNavigate('/')}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Public Website</span>
        </button>
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{loggingOut ? 'Signing out…' : 'Logout'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0B1F3A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 lg:left-0 z-30 border-r border-[#0B1F3A]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1F3A]/65"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-64 max-w-[82vw] flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-md p-1.5 text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {isDevPreview && (
          <div
            role="note"
            className="border-b border-[#F97316]/35 bg-[#FFF7ED] px-4 py-2 text-xs font-semibold text-[#9A3412] flex flex-wrap items-center justify-center gap-2.5"
          >
            <span className="text-center">{DEV_PREVIEW_BANNER_TEXT}</span>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                data-testid="export-backup-btn"
                className="inline-flex items-center gap-1 rounded border border-[#174A85]/40 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                Export Backup (.json)
              </button>
              <button
                type="button"
                onClick={() => backupFileInputRef.current?.click()}
                data-testid="import-backup-btn"
                className="inline-flex items-center gap-1 rounded border border-emerald-600/40 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                Import Backup (.json)
              </button>
              <input
                ref={backupFileInputRef}
                type="file"
                accept="application/json,.json"
                data-testid="import-backup-input"
                aria-label="Import JSON backup file"
                onChange={(e) => void handleImportBackupChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleResetPreviewData}
                data-testid="reset-preview-data-btn"
                className="inline-flex items-center gap-1 rounded border border-[#EA580C]/40 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#9A3412] hover:bg-[#FFEDD5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset Preview Data
              </button>
            </div>
            {previewNotice && (
              <span
                role="status"
                className="text-[11px] font-medium text-[#15803D]"
              >
                {previewNotice}
              </span>
            )}
            {previewError && (
              <span
                role="alert"
                className="text-[11px] font-medium text-rose-700"
              >
                {previewError}
              </span>
            )}
          </div>
        )}

        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8 shadow-2xs">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md border border-[#E2E8F0] p-2 text-[#0B1F3A] hover:bg-[#F1F5F9] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Master Admin System
              </p>
              <h1 className="truncate text-base sm:text-lg font-bold text-[#0B1F3A]">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                  user.mfaEnrolled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {user.mfaEnrolled ? 'MFA Active' : 'MFA Not Enrolled'}
              </span>
            )}

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-left hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="hidden sm:block text-right">
                  <p className="max-w-[160px] truncate text-xs font-semibold text-[#0B1F3A]">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-[#64748B]">{primaryRole}</p>
                </div>
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#174A85] text-xs font-bold text-white">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <ChevronDown className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-lg border border-[#E2E8F0] bg-white py-1.5 shadow-xl z-40"
                >
                  <div className="border-b border-[#E2E8F0] px-3.5 py-2.5">
                    <p className="truncate text-sm font-semibold text-[#0B1F3A]">
                      {displayName}
                    </p>
                    <p className="truncate text-xs text-[#64748B]">
                      {user?.email}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[#174A85]">
                      {user?.roles.map(formatRoleLabel).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate('/admin/security')}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4 text-[#64748B]" />
                    Security Settings
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    {loggingOut ? 'Signing out…' : 'Sign Out'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
