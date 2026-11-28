import { ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminLayout } from './components/AdminLayout';
import { AdminLoginScreen } from './components/AdminLoginScreen';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import { AdminAcademicsPage } from './pages/AdminAcademicsPage';
import { AdminAdmissionsPage } from './pages/AdminAdmissionsPage';
import { AdminAiControlCenterPage } from './pages/AdminAiControlCenterPage';
import { AdminAuditLogsPage } from './pages/AdminAuditLogsPage';
import { AdminBooksStorePage } from './pages/AdminBooksStorePage';
import { AdminCmsPage } from './pages/AdminCmsPage';
import { AdminCourseCategoriesPage } from './pages/AdminCourseCategoriesPage';
import { AdminCourseEditorPage } from './pages/AdminCourseEditorPage';
import { AdminCourseHistoryPage } from './pages/AdminCourseHistoryPage';
import { AdminCourseOverviewPage } from './pages/AdminCourseOverviewPage';
import { AdminCoursePricingPage } from './pages/AdminCoursePricingPage';
import { AdminCourseSyllabusPage } from './pages/AdminCourseSyllabusPage';
import { AdminCoursesListPage } from './pages/AdminCoursesListPage';
import { AdminCrmDashboardPage } from './pages/AdminCrmDashboardPage';
import { AdminExamsCertificatesPage } from './pages/AdminExamsCertificatesPage';
import { AdminFinancePage } from './pages/AdminFinancePage';
import { AdminHrStaffPage } from './pages/AdminHrStaffPage';
import { AdminLmsPage } from './pages/AdminLmsPage';
import { AdminMarketingGrowthPage } from './pages/AdminMarketingGrowthPage';
import { AdminMediaLibraryPage } from './pages/AdminMediaLibraryPage';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminRolesPage } from './pages/AdminRolesPage';
import { AdminSecurityPage } from './pages/AdminSecurityPage';
import { AdminSessionsPage } from './pages/AdminSessionsPage';
import { AdminStudentsPage } from './pages/AdminStudentsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';

export interface AdminAppProps {
  readonly currentPath: string;
  readonly navigate: (path: string) => void;
}

function AccessDeniedPanel({
  navigate,
  requiredLabel,
}: {
  readonly navigate: (path: string) => void;
  readonly requiredLabel: string;
}) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-lg rounded-lg border border-red-200 bg-white p-7 text-center space-y-3"
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-700">
        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold text-[#102A43]">Access Denied</h2>
      <p className="text-sm text-[#475569]">
        Your assigned role does not include permission to access this module (
        <span className="font-mono text-xs">{requiredLabel}</span>). All
        authorization checks are enforced server-side.
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    </div>
  );
}

function AdminRouter({ currentPath, navigate }: AdminAppProps) {
  const { status, hasPermission, hasAnyPermission } = useAdminAuth();
  const [previewResetKey, setPreviewResetKey] = useState(0);

  const [rawRoutePath, rawRouteQuery = ''] = currentPath.split('?');
  const routePath =
    rawRoutePath.length > 1 && rawRoutePath.endsWith('/')
      ? rawRoutePath.slice(0, -1)
      : rawRoutePath || '/admin';
  const queryString =
    rawRouteQuery ||
    (typeof window !== 'undefined' ? window.location.search.replace(/^\?/, '') : '');
  const searchParams = new URLSearchParams(queryString);
  const initialCourseId = searchParams.get('courseId') ?? '';
  const rawFinanceTab = searchParams.get('tab');
  const initialFinanceTab =
    rawFinanceTab === 'fee_plans' ||
    rawFinanceTab === 'receipts_refunds' ||
    rawFinanceTab === 'payment_submissions' ||
    rawFinanceTab === 'payment_links' ||
    rawFinanceTab === 'expenses' ||
    rawFinanceTab === 'bank_deposits'
      ? rawFinanceTab
      : undefined;
  const initialFinanceSearch = searchParams.get('search') ?? undefined;

  // Redirect unauthenticated users requesting protected `/admin/*` routes to `/admin/login`.
  useEffect(() => {
    if (status === 'unauthenticated' && routePath !== '/admin/login') {
      navigate('/admin/login');
    } else if (status === 'authenticated' && routePath === '/admin/login') {
      navigate('/admin');
    }
  }, [status, routePath, navigate]);

  if (status === 'loading') {
    return (
      <div
        className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4"
        aria-busy="true"
      >
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-6 py-5 text-center space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
            Empower Educare Master Admin
          </p>
          <p className="text-sm text-[#475569]">
            Verifying administrative session…
          </p>
        </div>
      </div>
    );
  }

  if (
    status === 'unauthenticated' ||
    status === 'mfa_enrollment_required' ||
    status === 'mfa_required'
  ) {
    return (
      <AdminLoginScreen
        onAuthenticated={() => {
          if (routePath === '/admin/login') {
            navigate('/admin');
          }
        }}
      />
    );
  }

  // Authenticated session must have at least `dashboard.view` to access `/admin`.
  if (!hasPermission('dashboard.view')) {
    return (
      <AdminLayout
        currentPath={routePath}
        pageTitle="Access Denied"
        navigate={navigate}
        onPreviewReset={() => setPreviewResetKey((k) => k + 1)}
      >
        <AccessDeniedPanel navigate={navigate} requiredLabel="dashboard.view" />
      </AdminLayout>
    );
  }

  let pageTitle = 'Dashboard Overview';
  let content = <AdminOverviewPage navigate={navigate} />;

  const editCourseMatch = routePath.match(/^\/admin\/courses\/edit\/([^/]+)$/);

  if (routePath === '/admin' || routePath === '/admin/login') {
    pageTitle = 'Dashboard Overview';
    content = <AdminOverviewPage navigate={navigate} />;
  } else if (routePath === '/admin/crm') {
    pageTitle = 'CRM Leads & Counselor Workspace';
    content = hasPermission('crm.leads.view') ? (
      <AdminCrmDashboardPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="crm.leads.view" />
    );
  } else if (routePath === '/admin/admissions') {
    pageTitle = 'Admissions Register';
    content = hasPermission('admissions.view') ? (
      <AdminAdmissionsPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="admissions.view" />
    );
  } else if (routePath === '/admin/students') {
    pageTitle = 'Student Directory & 360° Profiles';
    content = hasPermission('students.view') ? (
      <AdminStudentsPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="students.view" />
    );
  } else if (routePath === '/admin/finance') {
    pageTitle = 'Fees, Receipts & Office Finance';
    content = hasAnyPermission([
      'finance.view',
      'fees.view',
      'expenses.manage',
      'expenses.approve',
    ]) ? (
      <AdminFinancePage
        initialTab={initialFinanceTab}
        initialSearch={initialFinanceSearch}
      />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="finance.view | fees.view | expenses.manage"
      />
    );
  } else if (routePath === '/admin/academics') {
    pageTitle = 'Academics, Batches & Attendance';
    content = hasAnyPermission([
      'academics.view',
      'batches.manage',
      'attendance.view',
      'attendance.mark',
      'notices.manage',
    ]) ? (
      <AdminAcademicsPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="academics.view | batches.manage | attendance.view"
      />
    );
  } else if (routePath === '/admin/lms') {
    pageTitle = 'LMS Content & Grading Studio';
    content = hasAnyPermission([
      'lms.view',
      'lms.content.manage',
      'lms.assignments.grade',
      'materials.manage',
    ]) ? (
      <AdminLmsPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="lms.view | lms.content.manage | lms.assignments.grade | materials.manage"
      />
    );
  } else if (routePath === '/admin/exams') {
    pageTitle = 'Exams & QR Certificates';
    content = hasAnyPermission([
      'assessments.view',
      'assessments.manage',
      'certificates.view',
      'certificates.manage',
    ]) ? (
      <AdminExamsCertificatesPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="assessments.view | assessments.manage | certificates.view | certificates.manage"
      />
    );
  } else if (routePath === '/admin/courses') {
    pageTitle = 'Course Overview';
    content = hasPermission('courses.view') ? (
      <AdminCourseOverviewPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.view" />
    );
  } else if (routePath === '/admin/courses/list') {
    pageTitle = 'All Courses';
    content = hasPermission('courses.view') ? (
      <AdminCoursesListPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.view" />
    );
  } else if (routePath === '/admin/courses/new') {
    pageTitle = 'Add New Course';
    content = hasPermission('courses.create') ? (
      <AdminCourseEditorPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.create" />
    );
  } else if (editCourseMatch) {
    pageTitle = 'Edit Course';
    const courseId = decodeURIComponent(editCourseMatch[1]);
    content = hasPermission('courses.view') ? (
      <AdminCourseEditorPage courseId={courseId} navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.view" />
    );
  } else if (routePath === '/admin/courses/categories') {
    pageTitle = 'Course Categories';
    content = hasPermission('courses.view') ? (
      <AdminCourseCategoriesPage />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.view" />
    );
  } else if (routePath === '/admin/courses/pricing') {
    pageTitle = 'Course Pricing';
    content = hasPermission('courses.pricing.view') ? (
      <AdminCoursePricingPage initialCourseId={initialCourseId || undefined} />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="courses.pricing.view"
      />
    );
  } else if (routePath === '/admin/courses/syllabus') {
    pageTitle = 'Syllabus Manager';
    content = hasPermission('courses.view') ? (
      <AdminCourseSyllabusPage initialCourseId={initialCourseId || undefined} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.view" />
    );
  } else if (routePath === '/admin/courses/media') {
    pageTitle = 'Media Library';
    content = hasPermission('courses.view') ? (
      <AdminMediaLibraryPage />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="courses.view" />
    );
  } else if (routePath === '/admin/courses/history') {
    pageTitle = 'Course Version History';
    content = hasPermission('courses.history.view') ? (
      <AdminCourseHistoryPage initialCourseId={initialCourseId || undefined} />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="courses.history.view"
      />
    );
  } else if (routePath === '/admin/books') {
    pageTitle = 'Books & e-Books Store';
    content = hasAnyPermission([
      'courses.view',
      'courses.update',
      'materials.manage',
    ]) ? (
      <AdminBooksStorePage navigate={navigate} />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="courses.view | courses.update | materials.manage"
      />
    );
  } else if (routePath === '/admin/cms') {
    pageTitle = 'Website CMS';
    content = hasPermission('cms.view') ? (
      <AdminCmsPage navigate={navigate} />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="cms.view" />
    );
  } else if (routePath === '/admin/hr') {
    pageTitle = 'HR & Staff Management';
    content = hasAnyPermission(['admins.view', 'academics.view', 'settings.view']) ? (
      <AdminHrStaffPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="admins.view | academics.view | settings.view"
      />
    );
  } else if (routePath === '/admin/marketing') {
    pageTitle = 'Marketing & Growth Hub';
    content = hasAnyPermission(['crm.leads.view', 'cms.view', 'courses.view']) ? (
      <AdminMarketingGrowthPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="crm.leads.view | cms.view | courses.view"
      />
    );
  } else if (routePath === '/admin/ai') {
    pageTitle = 'AI Studio & Governance';
    content = hasAnyPermission([
      'settings.view',
      'cms.view',
      'courses.view',
      'crm.leads.view',
    ]) ? (
      <AdminAiControlCenterPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="settings.view | cms.view | courses.view | crm.leads.view"
      />
    );
  } else if (routePath === '/admin/users') {
    pageTitle = 'Admin Users';
    content = hasPermission('admins.view') ? (
      <AdminUsersPage />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="admins.view" />
    );
  } else if (routePath === '/admin/roles') {
    pageTitle = 'Roles & Permissions';
    content = hasPermission('roles.view') ? (
      <AdminRolesPage />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="roles.view" />
    );
  } else if (routePath === '/admin/sessions') {
    pageTitle = 'Active Sessions';
    content = hasPermission('admins.view') ? (
      <AdminSessionsPage />
    ) : (
      <AccessDeniedPanel navigate={navigate} requiredLabel="admins.view" />
    );
  } else if (routePath === '/admin/audit-logs') {
    pageTitle = 'Audit Logs';
    content = hasAnyPermission(['admins.view', 'settings.view']) ? (
      <AdminAuditLogsPage />
    ) : (
      <AccessDeniedPanel
        navigate={navigate}
        requiredLabel="admins.view | settings.view"
      />
    );
  } else if (routePath === '/admin/security') {
    pageTitle = 'Security Settings';
    content = <AdminSecurityPage />;
  } else {
    pageTitle = 'Not Found';
    content = (
      <div className="mx-auto max-w-lg rounded-lg border border-[#E2E8F0] bg-white p-7 text-center space-y-3">
        <p className="font-mono text-xs text-[#64748B]">404 · {routePath}</p>
        <h2 className="text-lg font-semibold text-[#102A43]">
          Admin Route Not Found
        </h2>
        <p className="text-sm text-[#475569]">
          This route is not registered in the Empower Educare Master Admin
          system.
        </p>
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
        >
          Back to Overview
        </button>
      </div>
    );
  }

  return (
    <AdminLayout
      currentPath={routePath}
      pageTitle={pageTitle}
      navigate={navigate}
      onPreviewReset={() => setPreviewResetKey((k) => k + 1)}
    >
      <div key={previewResetKey}>{content}</div>
    </AdminLayout>
  );
}

export function AdminApp(props: AdminAppProps) {
  return (
    <AdminAuthProvider>
      <AdminRouter {...props} />
    </AdminAuthProvider>
  );
}
