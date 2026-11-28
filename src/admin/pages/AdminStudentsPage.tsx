import {
  AlertCircle,
  ArrowRightLeft,
  BookOpen,
  BookPlus,
  CheckCircle2,
  Eye,
  GraduationCap,
  IndianRupee,
  LifeBuoy,
  Link2,
  MessageCircle,
  Pencil,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CourseFeeInvoiceModal } from '../../components/finance/CourseFeeInvoiceModal';
import { listPublicCourses } from '../../services/courseService';
import { buildWhatsAppReceiptShareUrl } from '../../utils/pdfExport';
import { EnrollExistingStudentModal } from '../components/EnrollExistingStudentModal';
import {
  extractReconciledFieldsClient,
  ReconciledStudentTabsPanel,
} from '../components/ReconciledStudentTabsPanel';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import {
  resolveEffectivePaymentLinkStatus,
  type CourseTransferRecord,
  type FeePaymentLinkRecord,
  type StudentSupportCategory,
  type StudentSupportNoteRecord,
  type StudentSupportStatus,
} from '../services/section4Governance';
import {
  DEFAULT_RECONCILED_REGISTER_FIELDS,
  STUDENT_STATUSES,
  type AdmissionDto,
  type FeeInstallmentStatus,
  type FeePaymentReceiptDto,
  type FeePlanStatus,
  type LmsDrmDeviceSummaryDto,
  type ReconciledRegisterFields,
  type Student360Dto,
  type StudentStatus,
  type StudentSummaryDto,
} from '../types';
import { formatDateTime } from '../utils/formatters';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function getStudentStatusBadgeClass(status: StudentStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'COMPLETED':
    case 'ALUMNI':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'PAUSED':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'ON_HOLD':
      return 'border-orange-200 bg-orange-50 text-orange-800';
    case 'DROPPED':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-700';
  }
}

function getFeePlanStatusBadgeClass(status: FeePlanStatus): string {
  switch (status) {
    case 'PAID':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'PARTIAL':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'OVERDUE':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'REFUNDED':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    default:
      return 'border-amber-200 bg-amber-50 text-amber-800';
  }
}

function getInstallmentStatusBadgeClass(status: FeeInstallmentStatus): string {
  switch (status) {
    case 'PAID':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'OVERDUE':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'DUE':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'WAIVED':
      return 'border-slate-300 bg-slate-100 text-slate-600';
    default:
      return 'border-sky-200 bg-sky-50 text-sky-800';
  }
}

export interface AdminStudentsPageProps {
  readonly navigate?: (path: string) => void;
}

export function AdminStudentsPage({ navigate }: AdminStudentsPageProps = {}) {
  const { user, hasPermission, hasAnyPermission } = useAdminAuth();
  const canManageStudents = hasPermission('students.manage');
  const canCreateAdmission = hasPermission('admissions.create');
  const canTransferCourse =
    hasPermission('admissions.update') || canCreateAdmission;
  const canViewFinance = hasAnyPermission([
    'finance.view',
    'fees.view',
    'fees.collect',
  ]);
  const publicCourses = useMemo(() => listPublicCourses(), []);
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [invoiceReceipt, setInvoiceReceipt] =
    useState<FeePaymentReceiptDto | null>(null);

  const [students, setStudents] = useState<readonly StudentSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StudentStatus | ''>('');

  // Student 360 drawer state
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Student360Dto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Editable profile form state inside 360 drawer
  const [guardianName, setGuardianName] = useState('');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [guardianRelation, setGuardianRelation] = useState('');
  const [address, setAddress] = useState('');
  const [studentStatus, setStudentStatus] = useState<StudentStatus>('ACTIVE');
  const [remarks, setRemarks] = useState('');
  const [reconciledFields, setReconciledFields] =
    useState<ReconciledRegisterFields>(DEFAULT_RECONCILED_REGISTER_FIELDS);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // DRM Device Binding state inside 360 drawer
  const [drmDevices, setDrmDevices] = useState<LmsDrmDeviceSummaryDto | null>(
    null
  );
  const [drmDevicesLoading, setDrmDevicesLoading] = useState(false);
  const [resettingDevices, setResettingDevices] = useState(false);
  const [confirmResetDevices, setConfirmResetDevices] = useState(false);
  const [drmNotice, setDrmNotice] = useState<string | null>(null);
  const [drmError, setDrmError] = useState<string | null>(null);

  // Student 360 Section 4 tabs, Course Transfer/Upgrade, Payment Links & Support Notes
  const [drawerTab, setDrawerTab] = useState<
    'all' | 'profile' | 'enrollments' | 'fees' | 'support' | 'drm'
  >('all');
  const [courseTransfers, setCourseTransfers] = useState<
    readonly CourseTransferRecord[]
  >([]);
  const [studentAdmissions, setStudentAdmissions] = useState<
    readonly AdmissionDto[]
  >([]);
  const [studentPaymentLinks, setStudentPaymentLinks] = useState<
    readonly FeePaymentLinkRecord[]
  >([]);
  const [supportNotes, setSupportNotes] = useState<
    readonly StudentSupportNoteRecord[]
  >([]);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferAdmissionId, setTransferAdmissionId] = useState('');
  const [transferTargetSlug, setTransferTargetSlug] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferNotice, setTransferNotice] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [supportCategory, setSupportCategory] =
    useState<StudentSupportCategory>('ACADEMIC');
  const [supportPriority, setSupportPriority] = useState<
    'LOW' | 'MEDIUM' | 'HIGH'
  >('MEDIUM');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportNotice, setSupportNotice] = useState<string | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  // Full Edit Student Profile Modal
  const [editModalStudentId, setEditModalStudentId] = useState<string | null>(
    null
  );
  const [editModalCode, setEditModalCode] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDateOfBirth, setEditDateOfBirth] = useState('');
  const [editQualification, setEditQualification] = useState('');
  const [editCityOrArea, setEditCityOrArea] = useState('');
  const [editGuardianName, setEditGuardianName] = useState('');
  const [editGuardianMobile, setEditGuardianMobile] = useState('');
  const [editGuardianRelation, setEditGuardianRelation] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editStatus, setEditStatus] = useState<StudentStatus>('ACTIVE');
  const [editRemarks, setEditRemarks] = useState('');
  const [editModalSaving, setEditModalSaving] = useState(false);
  const [editModalError, setEditModalError] = useState<string | null>(null);
  const [directoryNotice, setDirectoryNotice] = useState<string | null>(null);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminApi.listStudents({
        page: 1,
        pageSize: 50,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setStudents(response.items);
      setTotal(response.total);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load student records right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void fetchStudents();
  }, [fetchStudents]);

  const hydrateProfileForm = useCallback((record: Student360Dto) => {
    setGuardianName(record.profile.guardianName ?? '');
    setGuardianMobile(record.profile.guardianMobile ?? '');
    setGuardianRelation(record.profile.guardianRelation ?? '');
    setAddress(record.profile.address ?? '');
    setStudentStatus(record.profile.status);
    setRemarks(record.profile.remarks ?? '');
    setReconciledFields(extractReconciledFieldsClient(record.profile));
  }, []);

  const openStudent360 = useCallback(
    async (studentId: string) => {
      setSelectedStudentId(studentId);
      setDetail(null);
      setDetailLoading(true);
      setDetailError(null);
      setProfileNotice(null);
      setProfileError(null);
      setDrmDevices(null);
      setDrmDevicesLoading(true);
      setConfirmResetDevices(false);
      setDrmNotice(null);
      setDrmError(null);
      setDrawerTab('all');
      setShowTransferForm(false);
      setTransferNotice(null);
      setTransferError(null);
      setSupportNotice(null);
      setSupportError(null);
      setCourseTransfers(devPreviewStore.listCourseTransfers(studentId));
      setStudentPaymentLinks(devPreviewStore.listPaymentLinks(studentId));
      setSupportNotes(devPreviewStore.listStudentSupportNotes(studentId));

      // Load DRM bound devices in parallel (non-blocking for Student 360)
      void adminApi
        .getStudentDrmDevices(studentId)
        .then((summary) => {
          setDrmDevices(summary);
        })
        .catch(() => {
          setDrmDevices(null);
        })
        .finally(() => {
          setDrmDevicesLoading(false);
        });

      try {
        const record = await adminApi.getStudent360(studentId);
        setDetail(record);
        hydrateProfileForm(record);
        const matchingAdmissions = devPreviewStore
          .listAdmissions({ page: 1, pageSize: 500 })
          .items.filter((a) => a.studentId === studentId);
        setStudentAdmissions(matchingAdmissions);
        const firstAdmId = matchingAdmissions[0]?.id ?? '';
        setTransferAdmissionId(firstAdmId);
        const defaultTarget =
          publicCourses.find(
            (c) => c.slug !== matchingAdmissions[0]?.courseSlug
          )?.slug ?? '';
        setTransferTargetSlug(defaultTarget);
      } catch (err) {
        setDetailError(
          err instanceof AdminApiError
            ? err.message
            : 'Unable to load Student 360 profile.'
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [hydrateProfileForm, publicCourses]
  );

  const handleCourseTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !selectedStudentId) return;
    setTransferNotice(null);
    setTransferError(null);
    try {
      const result = devPreviewStore.transferOrUpgradeStudentCourse({
        studentId: selectedStudentId,
        admissionId: transferAdmissionId,
        targetCourseSlugOrId: transferTargetSlug,
        reason: transferReason,
        actorPermissions: user?.permissions,
      });
      setTransferReason('');
      setShowTransferForm(false);
      setTransferNotice(
        `${result.transfer.transferType === 'UPGRADE' ? 'Course upgraded' : 'Course transferred'}: ${result.transfer.fromCourseTitle} → ${result.transfer.toCourseTitle} (online/classroom fee separation preserved).`
      );
      setCourseTransfers(devPreviewStore.listCourseTransfers(selectedStudentId));
      setStudentAdmissions(
        devPreviewStore
          .listAdmissions({ page: 1, pageSize: 500 })
          .items.filter((a) => a.studentId === selectedStudentId)
      );
      const refreshed = await adminApi.getStudent360(selectedStudentId);
      setDetail(refreshed);
      hydrateProfileForm(refreshed);
      void fetchStudents();
    } catch (err) {
      setTransferError(
        err instanceof Error
          ? err.message
          : 'Unable to transfer or upgrade course.'
      );
    }
  };

  const handleAddSupportNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setSupportNotice(null);
    setSupportError(null);
    try {
      const created = devPreviewStore.createStudentSupportNote({
        studentId: selectedStudentId,
        category: supportCategory,
        priority: supportPriority,
        subject: supportSubject,
        message: supportMessage,
        assignedTo: user?.displayName ?? user?.email ?? 'Admin Counselor',
      });
      setSupportSubject('');
      setSupportMessage('');
      setSupportNotes(devPreviewStore.listStudentSupportNotes(selectedStudentId));
      setSupportNotice(`Logged support ticket "${created.subject}" (${created.status}).`);
    } catch (err) {
      setSupportError(
        err instanceof Error ? err.message : 'Unable to save support note.'
      );
    }
  };

  const handleUpdateSupportNoteStatus = (
    noteId: string,
    nextStatus: StudentSupportStatus
  ) => {
    if (!selectedStudentId) return;
    setSupportNotice(null);
    setSupportError(null);
    try {
      const updated = devPreviewStore.updateStudentSupportNoteStatus(
        noteId,
        nextStatus,
        nextStatus === 'RESOLVED' ? 'Resolved by Admin Counselor' : undefined
      );
      setSupportNotes(devPreviewStore.listStudentSupportNotes(selectedStudentId));
      setSupportNotice(
        `Ticket "${updated.subject}" marked ${formatEnumLabel(updated.status)}.`
      );
    } catch (err) {
      setSupportError(
        err instanceof Error ? err.message : 'Unable to update ticket status.'
      );
    }
  };

  const closeStudent360 = () => {
    setSelectedStudentId(null);
    setDetail(null);
    setDetailError(null);
    setProfileNotice(null);
    setProfileError(null);
    setDrmDevices(null);
    setDrmDevicesLoading(false);
    setConfirmResetDevices(false);
    setDrmNotice(null);
    setDrmError(null);
    setShowTransferForm(false);
    setTransferNotice(null);
    setTransferError(null);
    setSupportNotice(null);
    setSupportError(null);
  };

  const handleResetDrmDevices = async () => {
    if (!selectedStudentId || !canManageStudents) return;
    setResettingDevices(true);
    setDrmNotice(null);
    setDrmError(null);
    try {
      const res = await adminApi.resetStudentDrmDevices(selectedStudentId, {
        reason: 'Admin verified genuine student device change reset',
      });
      setConfirmResetDevices(false);
      setDrmNotice(
        `Reset complete: ${res.revokedCount} registered device binding${
          res.revokedCount === 1 ? '' : 's'
        } revoked for ${res.studentCode}. Learner can now bind up to 2 devices.`
      );
      const refreshed = await adminApi.getStudentDrmDevices(selectedStudentId);
      setDrmDevices(refreshed);
    } catch (err) {
      setDrmError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to reset registered DRM devices.'
      );
    } finally {
      setResettingDevices(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !canManageStudents) return;
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      const updated = await adminApi.updateStudentProfile(selectedStudentId, {
        ...reconciledFields,
        guardianName: guardianName.trim() || null,
        guardianMobile: guardianMobile.trim() || null,
        guardianContact: guardianMobile.trim() || null,
        guardianRelation: guardianRelation.trim() || null,
        address: address.trim() || null,
        status: studentStatus,
        remarks: remarks.trim() || null,
      });
      setDetail(updated);
      hydrateProfileForm(updated);
      setProfileNotice('Student guardian profile & status saved successfully.');
      void fetchStudents();
    } catch (err) {
      setProfileError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to update student profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const hydrateEditModalFrom360 = useCallback((record: Student360Dto) => {
    setEditModalCode(record.student.studentCode);
    setEditFullName(record.student.fullName);
    setEditMobile(record.student.mobile);
    setEditEmail(record.student.email ?? '');
    setEditDateOfBirth(record.student.dateOfBirth ?? '');
    setEditQualification(record.student.qualification ?? '');
    setEditCityOrArea(record.student.cityOrArea ?? '');
    setEditGuardianName(record.profile.guardianName ?? '');
    setEditGuardianMobile(record.profile.guardianMobile ?? '');
    setEditGuardianRelation(record.profile.guardianRelation ?? '');
    setEditAddress(record.profile.address ?? '');
    setEditStatus(record.profile.status);
    setEditRemarks(record.profile.remarks ?? '');
  }, []);

  const openEditStudentModalFromSummary = useCallback(
    async (student: StudentSummaryDto) => {
      setEditModalError(null);
      setEditModalStudentId(student.id);
      setEditModalCode(student.studentCode);
      setEditFullName(student.fullName);
      setEditMobile(student.mobile);
      setEditEmail('');
      setEditDateOfBirth(student.dateOfBirth ?? '');
      setEditQualification('');
      setEditCityOrArea(student.cityOrArea ?? '');
      setEditGuardianName(student.guardianName ?? '');
      setEditGuardianMobile(student.guardianMobile ?? '');
      setEditGuardianRelation('');
      setEditAddress('');
      setEditStatus(student.status);
      setEditRemarks('');

      try {
        const record = await adminApi.getStudent360(student.id);
        hydrateEditModalFrom360(record);
      } catch {
        // Summary values already pre-populated
      }
    },
    [hydrateEditModalFrom360]
  );

  const openEditStudentModalFromDetail = useCallback(
    (record: Student360Dto) => {
      setEditModalError(null);
      setEditModalStudentId(record.student.id);
      hydrateEditModalFrom360(record);
    },
    [hydrateEditModalFrom360]
  );

  const handleSaveEditModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalStudentId || !canManageStudents) return;
    setEditModalError(null);

    if (editFullName.trim().length < 2) {
      setEditModalError('Student full name must be at least 2 characters.');
      return;
    }
    const digits = editMobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setEditModalError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setEditModalSaving(true);
    try {
      const updated = await adminApi.updateStudentProfile(editModalStudentId, {
        fullName: editFullName.trim(),
        mobile: digits,
        email: editEmail.trim() || null,
        dateOfBirth: editDateOfBirth.trim() || null,
        qualification: editQualification.trim() || null,
        academicQualification: editQualification.trim() || null,
        cityOrArea: editCityOrArea.trim() || null,
        guardianName: editGuardianName.trim() || null,
        guardianMobile: editGuardianMobile.trim() || null,
        guardianContact: editGuardianMobile.trim() || null,
        guardianRelation: editGuardianRelation.trim() || null,
        address: editAddress.trim() || null,
        status: editStatus,
        remarks: editRemarks.trim() || null,
      });
      setEditModalStudentId(null);
      setDirectoryNotice(
        `Updated student profile for ${updated.student.fullName} (${updated.student.studentCode}).`
      );
      if (selectedStudentId === editModalStudentId) {
        setDetail(updated);
        hydrateProfileForm(updated);
        setProfileNotice('Student profile updated successfully.');
      }
      void fetchStudents();
    } catch (err) {
      setEditModalError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to update student profile.'
      );
    } finally {
      setEditModalSaving(false);
    }
  };

  const summaryStats = useMemo(() => {
    let activeCount = 0;
    let totalCollected = 0;
    let totalDue = 0;
    for (const s of students) {
      if (s.status === 'ACTIVE') activeCount += 1;
      totalCollected += s.totalPaidInr;
      totalDue += s.totalBalanceDueInr;
    }
    return { activeCount, totalCollected, totalDue };
  }, [students]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0B1F3A]">
            Student Directory &amp; 360° Profiles
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Manage enrolled learners, guardian records, course enrollments, and
            live fee ledger balances.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {navigate && canViewFinance && (
            <button
              type="button"
              onClick={() => navigate('/admin/finance')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              Fees &amp; Receipts
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchStudents()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Total Students
            </p>
            <Users className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {total}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Registered across active cohorts
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Active Learners
            </p>
            <UserCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {summaryStats.activeCount}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Currently in active academic status
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Fees Collected
            </p>
            <IndianRupee className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {formatInr(summaryStats.totalCollected)}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Verified paid balance in view
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Outstanding Dues
            </p>
            <GraduationCap className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {formatInr(summaryStats.totalDue)}
          </p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Remaining fee plan balance
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name, code, mobile, or city…"
              aria-label="Search students"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] placeholder:text-[#94A3B8] focus:border-[#174A85] focus:outline-none focus:ring-2 focus:ring-[#174A85]/15"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as StudentStatus | '')
            }
            aria-label="Filter by student status"
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
          >
            <option value="">All Statuses</option>
            {STUDENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {formatEnumLabel(st)}
              </option>
            ))}
          </select>

          {(search || statusFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('');
              }}
              className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {directoryNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{directoryNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDirectoryNotice(null)}
            aria-label="Dismiss directory notice"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Students Table */}
      <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-sm">
            <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-[#475569]">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Guardian</th>
                <th className="px-4 py-3 text-center">Enrollments</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
                <th className="px-4 py-3 text-right">Paid / Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-[#64748B]"
                  >
                    Loading student directory…
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-[#64748B]"
                  >
                    No students match the selected filters.
                  </td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr
                    key={student.id}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs font-semibold text-[#174A85]">
                        {student.studentCode}
                      </p>
                      <p className="font-semibold text-[#0B1F3A]">
                        {student.fullName}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {student.mobile}
                        {student.cityOrArea ? ` · ${student.cityOrArea}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475569]">
                      {student.guardianName ? (
                        <>
                          <p className="font-medium text-[#0B1F3A]">
                            {student.guardianName}
                          </p>
                          <p className="text-[#64748B]">
                            {student.guardianMobile ?? '—'}
                          </p>
                        </>
                      ) : (
                        <span className="text-[#94A3B8]">Not recorded</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center tabular-nums font-semibold text-[#0B1F3A]">
                      {student.enrollmentCount}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-[#0B1F3A]">
                      {formatInr(student.totalNetPayableInr)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-xs">
                      <p className="font-semibold text-emerald-700">
                        Paid: {formatInr(student.totalPaidInr)}
                      </p>
                      <p
                        className={
                          student.totalBalanceDueInr > 0
                            ? 'font-semibold text-[#C2410C]'
                            : 'text-[#64748B]'
                        }
                      >
                        Due: {formatInr(student.totalBalanceDueInr)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${getStudentStatusBadgeClass(
                          student.status
                        )}`}
                      >
                        {formatEnumLabel(student.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {canManageStudents && (
                          <button
                            type="button"
                            onClick={() =>
                              void openEditStudentModalFromSummary(student)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Edit Profile
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openStudent360(student.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85]/30 bg-[#F0F7FF] px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View 360
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Student 360 Slide-Over Drawer */}
      {selectedStudentId && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1F3A]/55"
          role="dialog"
          aria-modal="true"
          aria-label="Student 360 Profile"
        >
          <div className="relative flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] bg-[#0B1F3A] px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                {reconciledFields.studentPhotoUrl && (
                  <img
                    src={reconciledFields.studentPhotoUrl}
                    alt={`${detail?.student.fullName ?? 'Student'} photo`}
                    className="h-12 w-12 shrink-0 rounded-lg border border-white/25 object-cover"
                  />
                )}
                <div>
                  <p className="font-mono text-xs font-semibold text-[#F6A45B]">
                    {detail?.student.studentCode ?? 'Loading…'}
                    {reconciledFields.registrationNo
                      ? ` · Reg: ${reconciledFields.registrationNo}`
                      : ''}
                    {reconciledFields.rollNo
                      ? ` · Roll: ${reconciledFields.rollNo}`
                      : ''}
                  </p>
                  <h3 className="mt-0.5 text-lg font-bold">
                    {detail?.student.fullName ?? 'Student 360° Profile'}
                  </h3>
                  {detail && (
                    <p className="mt-0.5 text-xs text-slate-300">
                      {detail.student.mobile}
                      {detail.student.email ? ` · ${detail.student.email}` : ''}
                      {detail.student.dateOfBirth
                        ? ` · DOB: ${detail.student.dateOfBirth}`
                        : ''}
                      {detail.student.qualification
                        ? ` · ${detail.student.qualification}`
                        : ''}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canManageStudents && detail && (
                  <button
                    type="button"
                    onClick={() => openEditStudentModalFromDetail(detail)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Profile
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeStudent360}
                  aria-label="Close Student 360 drawer"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {detailLoading ? (
                <p className="py-12 text-center text-sm text-[#64748B]">
                  Loading complete Student 360° record…
                </p>
              ) : detailError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
                >
                  {detailError}
                </div>
              ) : detail ? (
                <>
                  {/* Quick Balance Bar */}
                  <div className="grid grid-cols-3 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Net Payable
                      </p>
                      <p className="mt-1 text-base font-bold tabular-nums text-[#0B1F3A]">
                        {formatInr(detail.student.totalNetPayableInr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Total Paid
                      </p>
                      <p className="mt-1 text-base font-bold tabular-nums text-emerald-700">
                        {formatInr(detail.student.totalPaidInr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Balance Due
                      </p>
                      <p className="mt-1 text-base font-bold tabular-nums text-[#C2410C]">
                        {formatInr(detail.student.totalBalanceDueInr)}
                      </p>
                    </div>
                  </div>

                  {/* Student 360° Section Filter Tabs */}
                  <div
                    role="tablist"
                    aria-label="Student 360 sections"
                    className="flex flex-wrap gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1"
                  >
                    {(
                      [
                        { id: 'all', label: 'All 360°' },
                        { id: 'profile', label: 'Profile' },
                        {
                          id: 'enrollments',
                          label: `Courses & Transfer (${detail.enrollments.length})`,
                        },
                        {
                          id: 'fees',
                          label: `Fees & Links (${detail.feePlans.length})`,
                        },
                        {
                          id: 'support',
                          label: `Support & Notes (${supportNotes.length})`,
                        },
                        { id: 'drm', label: 'DRM & Access' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        data-testid={`student-360-tab-${tab.id}`}
                        aria-selected={drawerTab === tab.id}
                        onClick={() => setDrawerTab(tab.id)}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          drawerTab === tab.id
                            ? 'bg-[#0B1F3A] text-white'
                            : 'text-[#475569] hover:bg-white hover:text-[#0B1F3A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Guardian & Profile Form */}
                  {(drawerTab === 'all' || drawerTab === 'profile') && (
                  <section className="space-y-3 border-b border-[#E2E8F0] pb-6">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[#0B1F3A]">
                        Guardian Details, Address &amp; Academic Status
                      </h4>
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${getStudentStatusBadgeClass(
                          detail.profile.status
                        )}`}
                      >
                        {formatEnumLabel(detail.profile.status)}
                      </span>
                    </div>

                    {profileNotice && (
                      <div
                        role="status"
                        className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{profileNotice}</span>
                      </div>
                    )}
                    {profileError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{profileError}</span>
                      </div>
                    )}

                    <form onSubmit={handleSaveProfile} className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="student-guardian-name"
                            className="block text-xs font-semibold text-[#334155]"
                          >
                            Guardian Name
                          </label>
                          <input
                            id="student-guardian-name"
                            type="text"
                            value={guardianName}
                            onChange={(e) => setGuardianName(e.target.value)}
                            disabled={!canManageStudents || savingProfile}
                            placeholder="Father / Mother / Guardian full name"
                            className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="student-guardian-mobile"
                            className="block text-xs font-semibold text-[#334155]"
                          >
                            Guardian Mobile
                          </label>
                          <input
                            id="student-guardian-mobile"
                            type="text"
                            value={guardianMobile}
                            onChange={(e) => setGuardianMobile(e.target.value)}
                            disabled={!canManageStudents || savingProfile}
                            placeholder="+91 9XXXXXXXXX"
                            className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="student-guardian-relation"
                            className="block text-xs font-semibold text-[#334155]"
                          >
                            Relation
                          </label>
                          <input
                            id="student-guardian-relation"
                            type="text"
                            value={guardianRelation}
                            onChange={(e) =>
                              setGuardianRelation(e.target.value)
                            }
                            disabled={!canManageStudents || savingProfile}
                            placeholder="Father / Mother / Local Guardian"
                            className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="student-status-select"
                            className="block text-xs font-semibold text-[#334155]"
                          >
                            Student Status
                          </label>
                          <select
                            id="student-status-select"
                            value={studentStatus}
                            onChange={(e) =>
                              setStudentStatus(e.target.value as StudentStatus)
                            }
                            disabled={!canManageStudents || savingProfile}
                            className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC]"
                          >
                            {STUDENT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {formatEnumLabel(st)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="student-address"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Residential Address
                        </label>
                        <input
                          id="student-address"
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          disabled={!canManageStudents || savingProfile}
                          placeholder="Full address with town / district"
                          className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="student-remarks"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Academic / Administrative Remarks
                        </label>
                        <textarea
                          id="student-remarks"
                          rows={2}
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          disabled={!canManageStudents || savingProfile}
                          placeholder="Optional administrative remarks"
                          className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0B1F3A] disabled:bg-[#F8FAFC]"
                        />
                      </div>

                      <ReconciledStudentTabsPanel
                        studentCode={detail.student.studentCode}
                        studentName={detail.student.fullName}
                        value={reconciledFields}
                        onChange={setReconciledFields}
                        disabled={!canManageStudents || savingProfile}
                        hideGuardianInputs
                      />

                      {canManageStudents && (
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={savingProfile}
                            className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                          >
                            {savingProfile
                              ? 'Saving Profile…'
                              : 'Save Student Profile'}
                          </button>
                        </div>
                      )}
                    </form>
                  </section>
                  )}

                  {/* Course Enrollments & Course Transfer / Upgrade */}
                  {(drawerTab === 'all' || drawerTab === 'enrollments') && (
                  <section className="space-y-3 border-b border-[#E2E8F0] pb-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                        <BookOpen className="h-4 w-4 text-[#174A85]" />
                        Course Enrollments ({detail.enrollments.length})
                      </h4>
                      <div className="flex flex-wrap items-center gap-2">
                        {canTransferCourse && studentAdmissions.length > 0 && (
                          <button
                            type="button"
                            data-testid="toggle-course-transfer-btn"
                            onClick={() => {
                              setShowTransferForm((v) => !v);
                              setTransferError(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85] bg-[#F0F7FF] px-3 py-1.5 text-xs font-bold text-[#174A85] hover:bg-[#E0EFFF] cursor-pointer"
                          >
                            <ArrowRightLeft
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Transfer / Upgrade Course
                          </button>
                        )}
                        {canCreateAdmission && (
                          <button
                            type="button"
                            onClick={() => setShowEnrollModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                          >
                            <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            + Enroll Additional Course
                          </button>
                        )}
                      </div>
                    </div>

                    {transferNotice && (
                      <div
                        role="status"
                        className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>{transferNotice}</span>
                      </div>
                    )}
                    {transferError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{transferError}</span>
                      </div>
                    )}

                    {showTransferForm && canTransferCourse && (
                      <form
                        onSubmit={(e) => void handleCourseTransferSubmit(e)}
                        data-testid="course-transfer-form"
                        className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-3"
                      >
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          Controlled Course Transfer / Upgrade (Duplicate-Protected)
                        </p>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="transfer-admission-select"
                              className="block text-[11px] font-semibold text-[#334155] mb-1"
                            >
                              Active Admission to Transfer
                            </label>
                            <select
                              id="transfer-admission-select"
                              value={transferAdmissionId}
                              onChange={(e) =>
                                setTransferAdmissionId(e.target.value)
                              }
                              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                            >
                              {studentAdmissions.map((adm) => (
                                <option key={adm.id} value={adm.id}>
                                  {adm.admissionNumber} · {adm.courseTitle}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="transfer-target-course"
                              className="block text-[11px] font-semibold text-[#334155] mb-1"
                            >
                              Target Course (Central Catalogue)
                            </label>
                            <select
                              id="transfer-target-course"
                              value={transferTargetSlug}
                              onChange={(e) =>
                                setTransferTargetSlug(e.target.value)
                              }
                              className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                            >
                              {publicCourses.map((c) => (
                                <option key={c.id} value={c.slug}>
                                  {c.name} (Online ₹
                                  {(
                                    c.commercial.onlineCourseFeeInr ?? 0
                                  ).toLocaleString('en-IN')}
                                  )
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="transfer-reason-input"
                            className="block text-[11px] font-semibold text-[#334155] mb-1"
                          >
                            Transfer / Upgrade Reason (min 6 characters)
                          </label>
                          <input
                            id="transfer-reason-input"
                            type="text"
                            required
                            minLength={6}
                            value={transferReason}
                            onChange={(e) => setTransferReason(e.target.value)}
                            placeholder="e.g. Student upgraded to full diploma track after counseling"
                            className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowTransferForm(false)}
                            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            data-testid="confirm-course-transfer-btn"
                            className="rounded-md bg-[#0B1F3A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                          >
                            Confirm Transfer / Upgrade
                          </button>
                        </div>
                      </form>
                    )}

                    {detail.enrollments.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No enrollments recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                        {detail.enrollments.map((enr) => (
                          <div
                            key={enr.id}
                            className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#0B1F3A]">
                                {enr.courseTitle}
                              </p>
                              <p className="font-mono text-xs text-[#64748B]">
                                {enr.enrollmentCode}
                                {enr.batchCode ? ` · Batch ${enr.batchCode}` : ''}
                                {` · ${enr.learningMode}`}
                              </p>
                            </div>
                            <span className="inline-flex w-fit items-center rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">
                              Access: {formatEnumLabel(enr.digitalAccessStatus)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {courseTransfers.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                          Course Transfer &amp; Upgrade Audit Trail ({courseTransfers.length})
                        </p>
                        <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                          {courseTransfers.map((tr) => (
                            <div
                              key={tr.id}
                              className="px-3.5 py-2.5 text-xs space-y-0.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-[#0B1F3A]">
                                  {tr.fromCourseTitle} → {tr.toCourseTitle}
                                </p>
                                <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
                                  {tr.transferType} · Delta{' '}
                                  {tr.feeDeltaInr >= 0 ? '+' : ''}
                                  {formatInr(tr.feeDeltaInr)}
                                </span>
                              </div>
                              <p className="text-[#475569]">
                                {tr.reason} · Online/Classroom separation preserved
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                  )}

                  {/* Fee Plans & Installments */}
                  {(drawerTab === 'all' || drawerTab === 'fees') && (
                  <>
                  <section className="space-y-3 border-b border-[#E2E8F0] pb-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#0B1F3A]">
                        Fee Plans &amp; Installment Schedules (
                        {detail.feePlans.length})
                      </h4>
                      {navigate && canViewFinance && (
                        <button
                          type="button"
                          onClick={() => {
                            const code = detail.student.studentCode;
                            closeStudent360();
                            navigate(
                              `/admin/finance?tab=fee_plans&search=${encodeURIComponent(code)}`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                          Record Payment / Fee Receipt
                        </button>
                      )}
                    </div>
                    {detail.feePlans.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
                        <span>No fee plan assigned yet for this student.</span>
                        {navigate && canViewFinance && (
                          <button
                            type="button"
                            onClick={() => {
                              const code = detail.student.studentCode;
                              closeStudent360();
                              navigate(
                                `/admin/finance?tab=fee_plans&search=${encodeURIComponent(code)}`
                              );
                            }}
                            className="font-semibold text-[#174A85] hover:underline cursor-pointer"
                          >
                            Open Fees &amp; Finance →
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {detail.feePlans.map((plan) => (
                          <div
                            key={plan.id}
                            className="rounded-lg border border-[#E2E8F0] p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-[#0B1F3A]">
                                  {plan.courseTitle}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  Online: {formatInr(plan.onlineFeeInr)}
                                  {plan.optionalClassroomOpted
                                    ? ` + Optional Classroom: ${formatInr(
                                        plan.optionalClassroomFeeInr
                                      )}`
                                    : ' (Online Only)'}
                                  {plan.discountInr > 0
                                    ? ` − Discount: ${formatInr(plan.discountInr)}`
                                    : ''}
                                </p>
                              </div>
                              <span
                                className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${getFeePlanStatusBadgeClass(
                                  plan.status
                                )}`}
                              >
                                {formatEnumLabel(plan.status)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                              <div className="flex flex-wrap gap-4">
                                <span className="font-semibold text-[#0B1F3A]">
                                  Net: {formatInr(plan.netPayableInr)}
                                </span>
                                <span className="font-semibold text-emerald-700">
                                  Paid: {formatInr(plan.paidAmountInr)}
                                </span>
                                <span className="font-semibold text-[#C2410C]">
                                  Due: {formatInr(plan.balanceDueInr)}
                                </span>
                              </div>
                              {(() => {
                                const latestReceipt = detail.receipts.find(
                                  (r) => r.feePlanId === plan.id && !r.isVoided
                                );
                                return latestReceipt ? (
                                  <button
                                    type="button"
                                    onClick={() => setInvoiceReceipt(latestReceipt)}
                                    className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer whitespace-nowrap"
                                  >
                                    <Printer className="h-3 w-3 text-[#174A85]" />
                                    View / Print Receipt
                                  </button>
                                ) : null;
                              })()}
                            </div>

                            {plan.installments.length > 0 && (
                              <div className="overflow-x-auto border-t border-[#E2E8F0] pt-2">
                                <table className="min-w-full text-left text-xs">
                                  <thead className="text-[#64748B]">
                                    <tr>
                                      <th className="py-1.5 pr-3">#</th>
                                      <th className="py-1.5 pr-3">Due Date</th>
                                      <th className="py-1.5 pr-3 text-right">
                                        Amount
                                      </th>
                                      <th className="py-1.5 pr-3 text-right">
                                        Paid
                                      </th>
                                      <th className="py-1.5 text-right">
                                        Status
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#F1F5F9]">
                                    {plan.installments.map((inst) => (
                                      <tr key={inst.id}>
                                        <td className="py-1.5 pr-3 font-mono">
                                          #{inst.installmentNumber}
                                        </td>
                                        <td className="py-1.5 pr-3">
                                          {inst.dueDate}
                                        </td>
                                        <td className="py-1.5 pr-3 text-right tabular-nums">
                                          {formatInr(inst.amountInr)}
                                        </td>
                                        <td className="py-1.5 pr-3 text-right tabular-nums text-emerald-700">
                                          {formatInr(inst.paidAmountInr)}
                                        </td>
                                        <td className="py-1.5 text-right">
                                          <span
                                            className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getInstallmentStatusBadgeClass(
                                              inst.status
                                            )}`}
                                          >
                                            {formatEnumLabel(inst.status)}
                                          </span>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Receipts & Refunds History */}
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#0B1F3A]">
                        Payment Receipts ({detail.receipts.length}) &amp; Refunds (
                        {detail.refunds.length})
                      </h4>
                      {navigate && canViewFinance && (
                        <button
                          type="button"
                          onClick={() => {
                            const code = detail.student.studentCode;
                            closeStudent360();
                            navigate(
                              `/admin/finance?tab=receipts_refunds&search=${encodeURIComponent(code)}`
                            );
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                          Open in Receipts Ledger →
                        </button>
                      )}
                    </div>
                    {detail.receipts.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No fee receipts issued yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                        {detail.receipts.map((rcp) => {
                          const matchingPlan =
                            detail.feePlans.find((fp) => fp.id === rcp.feePlanId) ??
                            null;
                          return (
                            <div
                              key={rcp.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                            >
                              <div>
                                <p className="font-mono font-semibold text-[#174A85]">
                                  {rcp.receiptNumber}
                                </p>
                                <p className="text-[#64748B]">
                                  {formatEnumLabel(rcp.paymentMode)} ·{' '}
                                  {formatDateTime(rcp.paymentDate)}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="text-right tabular-nums mr-1">
                                  <p className="font-bold text-emerald-700">
                                    {formatInr(rcp.amountInr)}
                                  </p>
                                  {rcp.refundedAmountInr > 0 && (
                                    <p className="text-rose-700">
                                      Refunded: {formatInr(rcp.refundedAmountInr)}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setInvoiceReceipt(rcp)}
                                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                                >
                                  <Printer className="h-3 w-3 text-[#174A85]" />
                                  View / Print Receipt
                                </button>
                                <a
                                  href={buildWhatsAppReceiptShareUrl({
                                    studentMobile: detail.student.mobile,
                                    receiptNumber: rcp.receiptNumber,
                                    studentName: detail.student.fullName,
                                    studentCode: detail.student.studentCode,
                                    courseTitle: rcp.courseTitle,
                                    amountPaidInr: rcp.amountInr,
                                    balanceDueInr: matchingPlan?.balanceDueInr ?? 0,
                                    paymentModeLabel: formatEnumLabel(
                                      rcp.paymentMode
                                    ),
                                    paymentDateIso: rcp.paymentDate,
                                    transactionRef: rcp.transactionRef,
                                    isVoided: rcp.isVoided,
                                  })}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#166534]"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  WhatsApp
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {detail.refunds.length > 0 && (
                      <div className="divide-y divide-[#E2E8F0] rounded-lg border border-rose-200 bg-rose-50/40">
                        {detail.refunds.map((rfd) => (
                          <div
                            key={rfd.id}
                            className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-mono font-semibold text-rose-800">
                                {rfd.refundNumber} (Ref: {rfd.receiptNumber})
                              </p>
                              <p className="text-[#475569]">{rfd.reason}</p>
                            </div>
                            <p className="font-bold tabular-nums text-rose-700">
                              −{formatInr(rfd.amountInr)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Student Fee Payment Links */}
                  <section className="space-y-2.5 border-b border-[#E2E8F0] pb-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                        <Link2 className="h-4 w-4 text-[#174A85]" />
                        Fee Payment Links ({studentPaymentLinks.length})
                      </h4>
                      {navigate && canViewFinance && (
                        <button
                          type="button"
                          onClick={() => {
                            const code = detail.student.studentCode;
                            closeStudent360();
                            navigate(
                              `/admin/finance?tab=payment_links&search=${encodeURIComponent(code)}`
                            );
                          }}
                          className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                        >
                          Manage Payment Links →
                        </button>
                      )}
                    </div>
                    {studentPaymentLinks.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No payment links generated for this student yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                        {studentPaymentLinks.map((lnk) => {
                          const eff = resolveEffectivePaymentLinkStatus(lnk);
                          return (
                            <div
                              key={lnk.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div>
                                <p className="font-mono font-bold text-[#174A85]">
                                  {lnk.linkCode} · {formatInr(lnk.amountInr)}
                                </p>
                                <p className="text-[#64748B]">
                                  {lnk.installmentLabel} · Expires{' '}
                                  {formatDateTime(lnk.expiresAt)}
                                </p>
                              </div>
                              <span
                                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  eff === 'REDEEMED'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : eff === 'ACTIVE'
                                      ? 'border-sky-200 bg-sky-50 text-sky-800'
                                      : 'border-rose-200 bg-rose-50 text-rose-800'
                                }`}
                              >
                                {eff}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                  </>
                  )}

                  {/* Student Support Tickets & Counselor Notes */}
                  {(drawerTab === 'all' || drawerTab === 'support') && (
                  <section
                    data-testid="student-360-support-section"
                    className="space-y-3 border-b border-[#E2E8F0] pb-6"
                  >
                    <h4 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                      <LifeBuoy className="h-4 w-4 text-[#174A85]" />
                      Support Tickets &amp; Counselor Notes ({supportNotes.length})
                    </h4>

                    {supportNotice && (
                      <div
                        role="status"
                        className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>{supportNotice}</span>
                      </div>
                    )}
                    {supportError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{supportError}</span>
                      </div>
                    )}

                    <form
                      onSubmit={handleAddSupportNote}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          aria-label="Support note category"
                          value={supportCategory}
                          onChange={(e) =>
                            setSupportCategory(
                              e.target.value as StudentSupportCategory
                            )
                          }
                          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                        >
                          <option value="ACADEMIC">Academic</option>
                          <option value="FEES">Fees &amp; Installment</option>
                          <option value="TECHNICAL">Technical / LMS</option>
                          <option value="CERTIFICATE">Certificate</option>
                          <option value="COUNSELOR_NOTE">Counselor Note</option>
                        </select>
                        <select
                          aria-label="Support note priority"
                          value={supportPriority}
                          onChange={(e) =>
                            setSupportPriority(
                              e.target.value as 'LOW' | 'MEDIUM' | 'HIGH'
                            )
                          }
                          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                        >
                          <option value="LOW">Low Priority</option>
                          <option value="MEDIUM">Medium Priority</option>
                          <option value="HIGH">High Priority</option>
                        </select>
                        <input
                          type="text"
                          required
                          value={supportSubject}
                          onChange={(e) => setSupportSubject(e.target.value)}
                          placeholder="Ticket subject…"
                          aria-label="Support ticket subject"
                          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                        />
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          required
                          value={supportMessage}
                          onChange={(e) => setSupportMessage(e.target.value)}
                          placeholder="Counselor note or student support request details (no sensitive ID numbers)…"
                          aria-label="Support ticket message"
                          className="flex-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                        />
                        <button
                          type="submit"
                          data-testid="add-support-note-btn"
                          className="rounded-md bg-[#174A85] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] whitespace-nowrap cursor-pointer"
                        >
                          Log Ticket / Note
                        </button>
                      </div>
                    </form>

                    {supportNotes.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No support tickets or counselor notes recorded for this student yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                        {supportNotes.map((note) => (
                          <div
                            key={note.id}
                            className="flex flex-col gap-2 px-3.5 py-3 text-xs sm:flex-row sm:items-start sm:justify-between"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#0B1F3A]">
                                  {note.subject}
                                </span>
                                <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                                  {formatEnumLabel(note.category)}
                                </span>
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    note.status === 'RESOLVED'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : note.status === 'IN_PROGRESS'
                                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                                        : 'border-amber-200 bg-amber-50 text-amber-900'
                                  }`}
                                >
                                  {formatEnumLabel(note.status)}
                                </span>
                              </div>
                              <p className="text-[#475569]">{note.message}</p>
                              <p className="text-[11px] text-[#64748B]">
                                Assigned: {note.assignedTo} ·{' '}
                                {formatDateTime(note.updatedAt)}
                              </p>
                            </div>
                            {note.status !== 'RESOLVED' && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                {note.status === 'OPEN' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateSupportNoteStatus(
                                        note.id,
                                        'IN_PROGRESS'
                                      )
                                    }
                                    className="rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
                                  >
                                    In Progress
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid={`resolve-support-note-${note.id}`}
                                  onClick={() =>
                                    handleUpdateSupportNoteStatus(
                                      note.id,
                                      'RESOLVED'
                                    )
                                  }
                                  className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                >
                                  Resolve
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                  )}

                  {/* Registered DRM Devices & Offline Vault Binding */}
                  {(drawerTab === 'all' || drawerTab === 'drm') && (
                  <section className="space-y-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Smartphone
                          className="h-4 w-4 text-[#174A85]"
                          aria-hidden="true"
                        />
                        <h4 className="text-sm font-bold text-[#0B1F3A]">
                          DRM Device Binding &amp; Offline Vault
                        </h4>
                        {drmDevices && (
                          <span className="rounded border border-[#174A85]/25 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#174A85]">
                            {drmDevices.activeDeviceCount} /{' '}
                            {drmDevices.maxDevices} Devices
                          </span>
                        )}
                      </div>

                      {canManageStudents &&
                        drmDevices &&
                        drmDevices.activeDeviceCount > 0 && (
                          <div className="flex items-center gap-2">
                            {confirmResetDevices ? (
                              <>
                                <span className="text-[11px] font-semibold text-amber-800">
                                  Revoke all {drmDevices.activeDeviceCount}{' '}
                                  devices?
                                </span>
                                <button
                                  type="button"
                                  disabled={resettingDevices}
                                  onClick={() => void handleResetDrmDevices()}
                                  className="rounded bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                                >
                                  {resettingDevices
                                    ? 'Resetting…'
                                    : 'Confirm Reset'}
                                </button>
                                <button
                                  type="button"
                                  disabled={resettingDevices}
                                  onClick={() => setConfirmResetDevices(false)}
                                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-semibold text-[#334155] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmResetDevices(true)}
                                className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                              >
                                <RotateCcw
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Reset Devices</span>
                              </button>
                            )}
                          </div>
                        )}
                    </div>

                    <p className="text-xs text-[#475569]">
                      Learners can bind up to 2 authorized devices for
                      zero-forward study materials and encrypted offline vault
                      access. Reset only after verifying a genuine phone or
                      laptop change.
                    </p>

                    {drmNotice && (
                      <div
                        role="status"
                        className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>{drmNotice}</span>
                      </div>
                    )}

                    {drmError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{drmError}</span>
                      </div>
                    )}

                    {drmDevicesLoading ? (
                      <p className="text-xs text-[#64748B]">
                        Loading bound DRM devices…
                      </p>
                    ) : !drmDevices || drmDevices.devices.length === 0 ? (
                      <p className="rounded border border-dashed border-[#CBD5E1] bg-white px-3 py-2.5 text-xs text-[#64748B]">
                        No devices registered yet (0 / 2 slots used).
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
                        {drmDevices.devices.map((dev) => (
                          <div
                            key={dev.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#0B1F3A]">
                                {dev.deviceLabel}
                              </p>
                              <p className="font-mono text-[11px] text-[#64748B]">
                                Fingerprint: {dev.deviceIdMasked}
                              </p>
                            </div>
                            <div className="text-right text-[11px] text-[#475569]">
                              <p>Registered: {formatDateTime(dev.registeredAt)}</p>
                              <p>Last Seen: {formatDateTime(dev.lastSeenAt)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <EnrollExistingStudentModal
        open={showEnrollModal && detail !== null}
        preselectedStudent={
          detail
            ? {
                id: detail.student.id,
                studentCode: detail.student.studentCode,
                fullName: detail.student.fullName,
                mobile: detail.student.mobile,
              }
            : null
        }
        onClose={() => setShowEnrollModal(false)}
        onSuccess={async (created) => {
          setProfileNotice(
            `Enrolled ${created.studentName} in ${created.courseTitle} (${created.admissionNumber}) under Student ID ${created.studentCode}.`
          );
          if (selectedStudentId) {
            const refreshed = await adminApi.getStudent360(selectedStudentId);
            setDetail(refreshed);
            hydrateProfileForm(refreshed);
          }
          await fetchStudents();
        }}
      />

      {/* MODAL: FULL EDIT STUDENT PROFILE */}
      {editModalStudentId && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1F3A]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Student Profile"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-4 text-white">
              <div>
                <p className="font-mono text-xs text-[#F6A45B]">
                  {editModalCode}
                </p>
                <h3 className="text-base font-bold">Edit Student Profile</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModalStudentId(null)}
                aria-label="Close edit student profile modal"
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditModal} className="space-y-4 p-5">
              {editModalError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {editModalError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-student-full-name"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Full Name *
                  </label>
                  <input
                    id="edit-student-full-name"
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-mobile"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Mobile (10 digits) *
                  </label>
                  <input
                    id="edit-student-mobile"
                    type="tel"
                    required
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-email"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Email
                  </label>
                  <input
                    id="edit-student-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-dob"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Date of Birth
                  </label>
                  <input
                    id="edit-student-dob"
                    type="date"
                    value={editDateOfBirth}
                    onChange={(e) => setEditDateOfBirth(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-qualification"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Qualification
                  </label>
                  <input
                    id="edit-student-qualification"
                    type="text"
                    value={editQualification}
                    onChange={(e) => setEditQualification(e.target.value)}
                    placeholder="e.g. B.Com / 12th Pass"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-city"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    City / Area
                  </label>
                  <input
                    id="edit-student-city"
                    type="text"
                    value={editCityOrArea}
                    onChange={(e) => setEditCityOrArea(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-guardian-name"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Guardian Name
                  </label>
                  <input
                    id="edit-student-guardian-name"
                    type="text"
                    value={editGuardianName}
                    onChange={(e) => setEditGuardianName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-guardian-mobile"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Guardian Mobile
                  </label>
                  <input
                    id="edit-student-guardian-mobile"
                    type="text"
                    value={editGuardianMobile}
                    onChange={(e) => setEditGuardianMobile(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-guardian-relation"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Guardian Relation
                  </label>
                  <input
                    id="edit-student-guardian-relation"
                    type="text"
                    value={editGuardianRelation}
                    onChange={(e) => setEditGuardianRelation(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-student-status"
                    className="block text-xs font-semibold text-[#334155]"
                  >
                    Academic Status
                  </label>
                  <select
                    id="edit-student-status"
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as StudentStatus)
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {STUDENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatEnumLabel(st)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-student-address"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Residential Address
                </label>
                <input
                  id="edit-student-address"
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-student-remarks"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Academic / Administrative Remarks
                </label>
                <textarea
                  id="edit-student-remarks"
                  rows={2}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setEditModalStudentId(null)}
                  className="rounded-md border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editModalSaving}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {editModalSaving ? 'Saving…' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Executive Course Fee Invoice Modal from Student 360 */}
      {invoiceReceipt && detail && (() => {
        const matchedPlan =
          detail.feePlans.find((fp) => fp.id === invoiceReceipt.feePlanId) ??
          null;
        const matchedEnrollment =
          (matchedPlan
            ? detail.enrollments.find((e) => e.id === matchedPlan.enrollmentId)
            : null) ??
          detail.enrollments[0] ??
          null;
        return (
          <CourseFeeInvoiceModal
            receipt={invoiceReceipt}
            feePlan={matchedPlan}
            student={detail.student}
            studentEmail={detail.student.email}
            batchName={matchedEnrollment?.batchCode ?? null}
            allowAdminLookup={false}
            onClose={() => setInvoiceReceipt(null)}
          />
        );
      })()}
    </div>
  );
}
