import {
  AlertCircle,
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import {
  HR_ATTENDANCE_STATUS_LABELS,
  HR_DEPARTMENT_LABELS,
  HR_DOCUMENT_CATEGORY_LABELS,
  HR_EMPLOYMENT_TYPE_LABELS,
  HR_LEAVE_TYPE_LABELS,
  HR_PERFORMANCE_CATEGORY_LABELS,
  HR_STAFF_STATUS_LABELS,
  getCurrentIstMonthString,
  getTodayIstDateString,
  type HrAttendanceStatus,
  type HrDepartment,
  type HrDocumentCategory,
  type HrDocumentStatus,
  type HrEmploymentType,
  type HrLeaveStatus,
  type HrLeaveType,
  type HrPayrollPaymentMode,
  type HrPayrollStatus,
  type HrPerformanceCategory,
  type HrStaffProfileRecord,
  type HrStaffStatus,
} from '../../data/hrManagementData';
import { exportStructuredDocumentPdf } from '../../utils/pdfExport';
import { devPreviewStore } from '../services/devPreviewData';
import { formatDateTime } from '../utils/formatters';

type HrWorkspaceTab =
  | 'directory'
  | 'attendance_tasks'
  | 'leaves'
  | 'payroll'
  | 'performance_reports';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getStaffStatusStyle(status: HrStaffStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'ON_LEAVE':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'PROBATION':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'INACTIVE':
      return 'border-slate-300 bg-slate-100 text-slate-600';
  }
}

function getLeaveStatusStyle(status: HrLeaveStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'REJECTED':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'PENDING':
      return 'border-amber-200 bg-amber-50 text-amber-800';
  }
}

function getPayrollStatusStyle(status: HrPayrollStatus): string {
  switch (status) {
    case 'PAID':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'APPROVED':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'DRAFT':
      return 'border-slate-300 bg-slate-100 text-slate-700';
  }
}

export function AdminHrStaffPage() {
  const [activeTab, setActiveTab] = useState<HrWorkspaceTab>('directory');
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Directory filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<HrDepartment | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<HrStaffStatus | 'ALL'>('ALL');

  // Add / Edit Staff modal state
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [editingStaff, setEditingStaff] = useState<HrStaffProfileRecord | null>(null);
  const [selectedDocsStaffId, setSelectedDocsStaffId] = useState<string | null>(null);

  // Staff form fields
  const [fullName, setFullName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState<HrDepartment>('ACADEMICS_FACULTY');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [qualification, setQualification] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [joiningDate, setJoiningDate] = useState(getTodayIstDateString());
  const [employmentType, setEmploymentType] = useState<HrEmploymentType>('FULL_TIME');
  const [staffStatus, setStaffStatus] = useState<HrStaffStatus>('ACTIVE');
  const [monthlySalary, setMonthlySalary] = useState('22000');
  const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
  const [responsibilitiesText, setResponsibilitiesText] = useState('');

  // Document checklist add form
  const [newDocLabel, setNewDocLabel] = useState('');
  const [newDocCategory, setNewDocCategory] = useState<HrDocumentCategory>('TRAINING_CERTIFICATE');
  const [newDocLink, setNewDocLink] = useState('');
  const [newDocNotes, setNewDocNotes] = useState('');

  // Attendance state
  const [attendanceDate, setAttendanceDate] = useState(getTodayIstDateString());
  const [attDraftStatus, setAttDraftStatus] = useState<Record<string, HrAttendanceStatus>>({});
  const [attDraftIn, setAttDraftIn] = useState<Record<string, string>>({});
  const [attDraftOut, setAttDraftOut] = useState<Record<string, string>>({});
  const [attDraftRemarks, setAttDraftRemarks] = useState<Record<string, string>>({});

  // Leave state
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<HrLeaveStatus | 'ALL'>('ALL');
  const [leaveStaffId, setLeaveStaffId] = useState('');
  const [leaveType, setLeaveType] = useState<HrLeaveType>('CASUAL');
  const [leaveFromDate, setLeaveFromDate] = useState(getTodayIstDateString());
  const [leaveToDate, setLeaveToDate] = useState(getTodayIstDateString());
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveReviewNote, setLeaveReviewNote] = useState('');

  // Payroll state
  const [payrollMonthFilter, setPayrollMonthFilter] = useState(getCurrentIstMonthString());
  const [payrollStaffId, setPayrollStaffId] = useState('');
  const [payrollWorkingDays, setPayrollWorkingDays] = useState('26');
  const [payrollPresentDays, setPayrollPresentDays] = useState('26');
  const [payrollAllowances, setPayrollAllowances] = useState('0');
  const [payrollDeductions, setPayrollDeductions] = useState('0');
  const [payrollPaymentMode, setPayrollPaymentMode] = useState<HrPayrollPaymentMode>('BANK_TRANSFER');
  const [payrollNotes, setPayrollNotes] = useState('');
  const [payrollPayRefMap, setPayrollPayRefMap] = useState<Record<string, string>>({});

  // Performance state
  const [perfStaffId, setPerfStaffId] = useState('');
  const [perfPeriod, setPerfPeriod] = useState('Q2 2026');
  const [perfRating, setPerfRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [perfCategory, setPerfCategory] = useState<HrPerformanceCategory>('TEACHING_QUALITY');
  const [perfStrengths, setPerfStrengths] = useState('');
  const [perfImprovement, setPerfImprovement] = useState('');

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const flashNotice = useCallback((msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
  }, []);

  const flashError = useCallback((err: unknown) => {
    setNotice(null);
    setErrorMsg(err instanceof Error ? err.message : 'Unable to save HR update.');
  }, []);

  const allStaff = useMemo(() => {
    void version;
    return devPreviewStore.listHrStaff();
  }, [version]);

  const filteredStaff = useMemo(() => {
    void version;
    return devPreviewStore.listHrStaff({
      search,
      department: deptFilter,
      status: statusFilter,
    });
  }, [version, search, deptFilter, statusFilter]);

  const summary = useMemo(() => {
    void version;
    return devPreviewStore.getHrSummaryReport();
  }, [version]);

  const attendanceRows = useMemo(() => {
    void version;
    return devPreviewStore.listHrAttendance({ attendanceDate });
  }, [version, attendanceDate]);

  const attendanceByStaffId = useMemo(() => {
    const map = new Map<string, (typeof attendanceRows)[number]>();
    for (const row of attendanceRows) {
      map.set(row.staffId, row);
    }
    return map;
  }, [attendanceRows]);

  const leaveRequests = useMemo(() => {
    void version;
    return devPreviewStore.listHrLeaves({ status: leaveStatusFilter });
  }, [version, leaveStatusFilter]);

  const payrollRecords = useMemo(() => {
    void version;
    return devPreviewStore.listHrPayroll({
      payMonth: payrollMonthFilter || undefined,
    });
  }, [version, payrollMonthFilter]);

  const performanceNotes = useMemo(() => {
    void version;
    return devPreviewStore.listHrPerformanceNotes();
  }, [version]);

  const selectedDocsStaff = useMemo(
    () => allStaff.find((s) => s.id === selectedDocsStaffId) ?? null,
    [allStaff, selectedDocsStaffId]
  );

  const openCreateStaffModal = () => {
    setEditingStaff(null);
    setFullName('');
    setRoleTitle('');
    setDepartment('ACADEMICS_FACULTY');
    setEmail('');
    setPhone('');
    setQualification('');
    setSpecialization('');
    setJoiningDate(getTodayIstDateString());
    setEmploymentType('FULL_TIME');
    setStaffStatus('ACTIVE');
    setMonthlySalary('22000');
    setSelectedBatches([]);
    setResponsibilitiesText('');
    setShowAddStaff(true);
  };

  const openEditStaffModal = (staff: HrStaffProfileRecord) => {
    setEditingStaff(staff);
    setFullName(staff.fullName);
    setRoleTitle(staff.roleTitle);
    setDepartment(staff.department);
    setEmail(staff.email);
    setPhone(staff.phone);
    setQualification(staff.qualification);
    setSpecialization(staff.specialization);
    setJoiningDate(staff.joiningDate);
    setEmploymentType(staff.employmentType);
    setStaffStatus(staff.status);
    setMonthlySalary(String(staff.monthlyBaseSalaryInr));
    setSelectedBatches([...staff.assignedBatchCodes]);
    setResponsibilitiesText(staff.assignedResponsibilities.join('\n'));
    setShowAddStaff(true);
  };

  const handleSaveStaff = (event: FormEvent) => {
    event.preventDefault();
    try {
      const assignedResponsibilities = responsibilitiesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      if (editingStaff) {
        const updated = devPreviewStore.updateHrStaff(editingStaff.id, {
          fullName,
          roleTitle,
          department,
          email,
          phone,
          qualification,
          specialization,
          employmentType,
          status: staffStatus,
          monthlyBaseSalaryInr: Number(monthlySalary),
          assignedBatchCodes: selectedBatches,
          assignedResponsibilities,
        });
        flashNotice(`Updated profile for ${updated.fullName} (${updated.staffCode}).`);
      } else {
        const created = devPreviewStore.createHrStaff({
          fullName,
          roleTitle,
          department,
          email,
          phone,
          qualification,
          specialization,
          joiningDate,
          employmentType,
          status: staffStatus,
          monthlyBaseSalaryInr: Number(monthlySalary),
          assignedBatchCodes: selectedBatches,
          assignedResponsibilities,
        });
        flashNotice(`Added staff profile ${created.fullName} (${created.staffCode}).`);
      }
      setShowAddStaff(false);
      setEditingStaff(null);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleMarkAttendance = (staff: HrStaffProfileRecord) => {
    try {
      const existing = attendanceByStaffId.get(staff.id);
      const status = attDraftStatus[staff.id] ?? existing?.status ?? 'PRESENT';
      const checkInTime =
        attDraftIn[staff.id] !== undefined
          ? attDraftIn[staff.id]
          : existing?.checkInTime ?? (status === 'PRESENT' ? '09:00' : '');
      const checkOutTime =
        attDraftOut[staff.id] !== undefined
          ? attDraftOut[staff.id]
          : existing?.checkOutTime ?? (status === 'PRESENT' ? '17:30' : '');
      const remarks =
        attDraftRemarks[staff.id] !== undefined
          ? attDraftRemarks[staff.id]
          : existing?.remarks ?? '';

      devPreviewStore.markHrAttendance({
        staffId: staff.id,
        attendanceDate,
        status,
        checkInTime,
        checkOutTime,
        remarks,
      });
      flashNotice(
        `Saved ${HR_ATTENDANCE_STATUS_LABELS[status]} for ${staff.fullName} (${attendanceDate}).`
      );
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreateLeave = (event: FormEvent) => {
    event.preventDefault();
    try {
      const targetStaffId = leaveStaffId || allStaff[0]?.id || '';
      const created = devPreviewStore.createHrLeaveRequest({
        staffId: targetStaffId,
        leaveType,
        fromDate: leaveFromDate,
        toDate: leaveToDate,
        reason: leaveReason,
      });
      setLeaveReason('');
      flashNotice(
        `Leave request ${created.requestNumber} logged for ${created.staffName} (${created.totalDays} day${created.totalDays > 1 ? 's' : ''}).`
      );
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleReviewLeave = (leaveId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const updated = devPreviewStore.reviewHrLeaveRequest(
        leaveId,
        decision,
        leaveReviewNote || undefined
      );
      setLeaveReviewNote('');
      flashNotice(
        `Leave request ${updated.requestNumber} marked ${decision.toLowerCase()}.`
      );
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreatePayroll = (event: FormEvent) => {
    event.preventDefault();
    try {
      const targetStaffId = payrollStaffId || allStaff[0]?.id || '';
      const created = devPreviewStore.createHrPayrollRecord({
        staffId: targetStaffId,
        payMonth: payrollMonthFilter || getCurrentIstMonthString(),
        workingDays: Number(payrollWorkingDays),
        presentDays: Number(payrollPresentDays),
        allowancesInr: Number(payrollAllowances),
        deductionsInr: Number(payrollDeductions),
        paymentMode: payrollPaymentMode,
        notes: payrollNotes || undefined,
      });
      setPayrollAllowances('0');
      setPayrollDeductions('0');
      setPayrollNotes('');
      flashNotice(
        `Payroll draft ${created.payrollRef} created for ${created.staffName} (Net ${formatInr(created.netPayableInr)}).`
      );
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handlePayrollTransition = (
    payrollId: string,
    nextStatus: 'APPROVED' | 'PAID'
  ) => {
    try {
      const updated = devPreviewStore.updateHrPayrollStatus(
        payrollId,
        nextStatus,
        payrollPayRefMap[payrollId]
      );
      flashNotice(`Payroll ${updated.payrollRef} marked ${nextStatus}.`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleAddPerformance = (event: FormEvent) => {
    event.preventDefault();
    try {
      const targetStaffId = perfStaffId || allStaff[0]?.id || '';
      const created = devPreviewStore.addHrPerformanceNote({
        staffId: targetStaffId,
        reviewPeriod: perfPeriod,
        rating: perfRating,
        category: perfCategory,
        strengths: perfStrengths,
        improvementArea: perfImprovement,
      });
      setPerfStrengths('');
      setPerfImprovement('');
      flashNotice(`Saved performance evaluation for ${created.staffName} (${created.rating}/5).`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleUpdateDocStatus = (
    staffId: string,
    docId: string,
    status: HrDocumentStatus,
    linkUrl: string | null,
    notes: string | null
  ) => {
    try {
      devPreviewStore.updateHrStaffDocument(staffId, docId, {
        status,
        linkUrl,
        notes,
      });
      flashNotice('HR document checklist item updated.');
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleAddDocumentItem = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedDocsStaff) return;
    try {
      devPreviewStore.addHrStaffDocument(selectedDocsStaff.id, {
        label: newDocLabel,
        category: newDocCategory,
        status: newDocLink.trim() ? 'VERIFIED' : 'PENDING',
        linkUrl: newDocLink.trim() || null,
        notes: newDocNotes.trim() || null,
      });
      setNewDocLabel('');
      setNewDocLink('');
      setNewDocNotes('');
      flashNotice(`Added document checklist item for ${selectedDocsStaff.fullName}.`);
      refresh();
    } catch (err) {
      flashError(err);
    }
  };

  const handleExportHrReport = () => {
    void exportStructuredDocumentPdf({
      fileName: `empower-educare-hr-report-${getTodayIstDateString()}.pdf`,
      documentType: 'HR Operations Summary',
      title: 'HR & Staff Operations Summary Report',
      subtitle: 'Empower Educare Varanasi (Since 2003) — Master Admin HR Ledger',
      metadataPairs: [
        ['Report Date (IST)', getTodayIstDateString()],
        ['Active Staff / Total', `${summary.activeStaff} / ${summary.totalStaff}`],
        ['Faculty Members', String(summary.facultyCount)],
        [
          'Current Month Payroll Ledger',
          `${formatInr(summary.currentMonthPayrollCommitmentInr)} (Paid: ${formatInr(summary.currentMonthPayrollPaidInr)})`,
        ],
        [
          'HR Document Compliance',
          `${summary.verifiedDocumentsCount} / ${summary.totalDocumentsCount} verified`,
        ],
      ],
      sections: [
        {
          heading: 'Department Headcount & Monthly Base Commitment',
          lines: summary.departmentBreakdown.map(
            (d) =>
              `${HR_DEPARTMENT_LABELS[d.department]}: ${d.staffCount} staff · Monthly base ${formatInr(d.monthlyBaseCommitmentInr)}`
          ),
        },
        {
          heading: 'Staff & Faculty Roster',
          lines: allStaff.map(
            (s) =>
              `${s.staffCode} — ${s.fullName} (${s.roleTitle}, ${HR_DEPARTMENT_LABELS[s.department]}) · Status: ${HR_STAFF_STATUS_LABELS[s.status]} · Batches: ${s.assignedBatchCodes.length ? s.assignedBatchCodes.join(', ') : 'Non-teaching / Admin'}`
          ),
        },
      ],
      footerNote:
        'Generated from Empower Educare Master Admin HR Module. Contains no sensitive government ID numbers.',
    });
    flashNotice('Exported HR & Staff Summary PDF report.');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
            Human Resources & Faculty Operations
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[#0B1F3A]">
            HR & Staff Management
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Manage faculty profiles, batch responsibilities, daily attendance, leave approvals, payroll records, and staff evaluations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportHrReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export HR Report (PDF)
          </button>
          <button
            type="button"
            onClick={openCreateStaffModal}
            data-testid="hr-add-staff-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Staff / Faculty
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Active Staff & Faculty
            </p>
            <Users className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {summary.activeStaff}
            <span className="ml-1.5 text-sm font-medium text-[#64748B]">
              / {summary.totalStaff} total
            </span>
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {summary.facultyCount} faculty members · {summary.verifiedDocumentsCount}/
            {summary.totalDocumentsCount} docs verified
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Present Today (IST)
            </p>
            <CalendarCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {summary.presentTodayCount}
            <span className="ml-1.5 text-sm font-medium text-[#64748B]">
              logged
            </span>
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {summary.onLeaveTodayCount} on approved leave today
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Pending Leave Approvals
            </p>
            <ClipboardList className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {summary.pendingLeavesCount}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Avg staff rating: {summary.averagePerformanceRating || '—'} / 5.0
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Payroll Ledger ({getCurrentIstMonthString()})
            </p>
            <Wallet className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {formatInr(summary.currentMonthPayrollCommitmentInr)}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Disbursed: {formatInr(summary.currentMonthPayrollPaidInr)} (HR Ledger)
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="HR Management Sections"
        className="flex flex-wrap gap-1 border-b border-[#E2E8F0]"
      >
        {(
          [
            { id: 'directory', label: 'Staff & Faculty Directory', icon: Users },
            { id: 'attendance_tasks', label: 'Attendance & Tasks', icon: CalendarCheck },
            { id: 'leaves', label: `Leave Requests (${summary.pendingLeavesCount})`, icon: ClipboardList },
            { id: 'payroll', label: 'Payroll Ledger', icon: Wallet },
            { id: 'performance_reports', label: 'Performance & Reports', icon: Star },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'border-[#174A85] text-[#174A85]'
                  : 'border-transparent text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: STAFF & FACULTY DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by staff ID, name, role, or qualification..."
                className="w-full rounded-md border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-xs text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value as HrDepartment | 'ALL')}
              className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="ALL">All Departments</option>
              {(Object.keys(HR_DEPARTMENT_LABELS) as HrDepartment[]).map((d) => (
                <option key={d} value={d}>
                  {HR_DEPARTMENT_LABELS[d]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as HrStaffStatus | 'ALL')}
              className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="ALL">All Statuses</option>
              {(Object.keys(HR_STAFF_STATUS_LABELS) as HrStaffStatus[]).map((s) => (
                <option key={s} value={s}>
                  {HR_STAFF_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Staff Profile</th>
                  <th className="px-4 py-3">Department & Role</th>
                  <th className="px-4 py-3">Qualification & Joining</th>
                  <th className="px-4 py-3">Batches & Tasks</th>
                  <th className="px-4 py-3">Docs & Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredStaff.map((staff) => {
                  const verifiedDocs = staff.documents.filter(
                    (d) => d.status === 'VERIFIED'
                  ).length;
                  return (
                    <tr key={staff.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono text-[11px] font-semibold text-[#174A85]">
                          {staff.staffCode}
                        </p>
                        <p className="font-semibold text-[#0B1F3A]">{staff.fullName}</p>
                        <p className="text-[11px] text-[#64748B]">{staff.phone}</p>
                        <p className="text-[11px] text-[#64748B]">{staff.email}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-[#0B1F3A]">{staff.roleTitle}</p>
                        <p className="text-[11px] text-[#475569]">
                          {HR_DEPARTMENT_LABELS[staff.department]}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          {HR_EMPLOYMENT_TYPE_LABELS[staff.employmentType]} · Base{' '}
                          <span className="font-semibold tabular-nums text-[#0B1F3A]">
                            {formatInr(staff.monthlyBaseSalaryInr)}
                          </span>
                          /mo
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="text-[#0B1F3A]">{staff.qualification}</p>
                        <p className="text-[11px] text-[#64748B]">{staff.specialization}</p>
                        <p className="mt-1 text-[11px] tabular-nums text-[#64748B]">
                          Joined: {staff.joiningDate}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top max-w-xs">
                        <p className="text-[11px] font-semibold text-[#0B1F3A]">
                          Batches:{' '}
                          <span className="font-mono font-normal text-[#174A85]">
                            {staff.assignedBatchCodes.length
                              ? staff.assignedBatchCodes.join(', ')
                              : 'Admin / Cross-Center'}
                          </span>
                        </p>
                        <ul className="mt-1 space-y-0.5 text-[11px] text-[#475569]">
                          {staff.assignedResponsibilities.slice(0, 2).map((item, idx) => (
                            <li key={idx} className="truncate">
                              • {item}
                            </li>
                          ))}
                          {staff.assignedResponsibilities.length > 2 && (
                            <li className="text-[#64748B]">
                              +{staff.assignedResponsibilities.length - 2} more assigned
                            </li>
                          )}
                        </ul>
                      </td>
                      <td className="px-4 py-3 align-top space-y-1.5">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${getStaffStatusStyle(
                            staff.status
                          )}`}
                        >
                          {HR_STAFF_STATUS_LABELS[staff.status]}
                        </span>
                        <p className="text-[11px] tabular-nums text-[#475569]">
                          Checklist: {verifiedDocs}/{staff.documents.length} verified
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditStaffModal(staff)}
                          className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedDocsStaffId(staff.id)}
                          className="rounded border border-[#174A85]/30 bg-[#F0F7FF] px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#E0EFFF] cursor-pointer"
                        >
                          Docs ({verifiedDocs}/{staff.documents.length})
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredStaff.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#64748B]">
                      No staff or faculty records match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Per-Staff Document Checklist Panel */}
          {selectedDocsStaff && (
            <div className="rounded-lg border border-[#174A85]/30 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#174A85]">
                    HR Document Checklist — {selectedDocsStaff.staffCode}
                  </p>
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    {selectedDocsStaff.fullName} · {selectedDocsStaff.roleTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Store academic, appointment, and training references only. Sensitive government ID numbers are excluded by policy.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDocsStaffId(null)}
                  className="rounded border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Close Checklist
                </button>
              </div>

              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
                {selectedDocsStaff.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileCheck2 className="h-4 w-4 text-[#174A85] shrink-0" aria-hidden="true" />
                        <p className="text-xs font-semibold text-[#0B1F3A]">{doc.label}</p>
                        <span className="text-[11px] text-[#64748B]">
                          ({HR_DOCUMENT_CATEGORY_LABELS[doc.category]})
                        </span>
                      </div>
                      {doc.notes && (
                        <p className="mt-0.5 text-[11px] text-[#475569]">{doc.notes}</p>
                      )}
                      {doc.linkUrl && (
                        <a
                          href={doc.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#174A85] hover:underline"
                        >
                          View Secure HTTPS Link
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Document status for ${doc.label}`}
                        value={doc.status}
                        onChange={(e) =>
                          handleUpdateDocStatus(
                            selectedDocsStaff.id,
                            doc.id,
                            e.target.value as HrDocumentStatus,
                            doc.linkUrl,
                            doc.notes
                          )
                        }
                        className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1F3A]"
                      >
                        <option value="VERIFIED">Verified</option>
                        <option value="PENDING">Pending</option>
                        <option value="REQUIRED">Required</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddDocumentItem}
                className="grid grid-cols-1 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={newDocLabel}
                  onChange={(e) => setNewDocLabel(e.target.value)}
                  placeholder="Document label (e.g., Tally Trainer Cert)"
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
                <select
                  value={newDocCategory}
                  onChange={(e) => setNewDocCategory(e.target.value as HrDocumentCategory)}
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                >
                  {(Object.keys(HR_DOCUMENT_CATEGORY_LABELS) as HrDocumentCategory[]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {HR_DOCUMENT_CATEGORY_LABELS[cat]}
                      </option>
                    )
                  )}
                </select>
                <input
                  type="url"
                  value={newDocLink}
                  onChange={(e) => setNewDocLink(e.target.value)}
                  placeholder="Optional https:// document link"
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDocNotes}
                    onChange={(e) => setNewDocNotes(e.target.value)}
                    placeholder="Verification note"
                    className="min-w-0 flex-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer whitespace-nowrap"
                  >
                    Add Doc
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATTENDANCE & TASK / BATCH RESPONSIBILITY VISIBILITY */}
      {activeTab === 'attendance_tasks' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Daily Staff & Faculty Attendance Register
                </h3>
                <p className="text-xs text-[#64748B]">
                  Mark daily attendance status, check-in/out times, and remarks in IST.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="hr-attendance-date" className="text-xs font-medium text-[#475569]">
                  Attendance Date:
                </label>
                <input
                  id="hr-attendance-date"
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2.5">Staff Member</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Check-In</th>
                    <th className="px-3 py-2.5">Check-Out</th>
                    <th className="px-3 py-2.5">Remarks</th>
                    <th className="px-3 py-2.5 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {allStaff.map((staff) => {
                    const existing = attendanceByStaffId.get(staff.id);
                    const currentStatus =
                      attDraftStatus[staff.id] ?? existing?.status ?? 'PRESENT';
                    const currentIn =
                      attDraftIn[staff.id] ?? existing?.checkInTime ?? '';
                    const currentOut =
                      attDraftOut[staff.id] ?? existing?.checkOutTime ?? '';
                    const currentRemarks =
                      attDraftRemarks[staff.id] ?? existing?.remarks ?? '';
                    return (
                      <tr key={staff.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-[#0B1F3A]">{staff.fullName}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {staff.staffCode} · {HR_DEPARTMENT_LABELS[staff.department]}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label={`Attendance status for ${staff.fullName}`}
                            value={currentStatus}
                            onChange={(e) =>
                              setAttDraftStatus((prev) => ({
                                ...prev,
                                [staff.id]: e.target.value as HrAttendanceStatus,
                              }))
                            }
                            className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0B1F3A]"
                          >
                            {(
                              Object.keys(HR_ATTENDANCE_STATUS_LABELS) as HrAttendanceStatus[]
                            ).map((st) => (
                              <option key={st} value={st}>
                                {HR_ATTENDANCE_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="time"
                            value={currentIn}
                            onChange={(e) =>
                              setAttDraftIn((prev) => ({
                                ...prev,
                                [staff.id]: e.target.value,
                              }))
                            }
                            className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs tabular-nums text-[#0B1F3A]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="time"
                            value={currentOut}
                            onChange={(e) =>
                              setAttDraftOut((prev) => ({
                                ...prev,
                                [staff.id]: e.target.value,
                              }))
                            }
                            className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs tabular-nums text-[#0B1F3A]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={currentRemarks}
                            onChange={(e) =>
                              setAttDraftRemarks((prev) => ({
                                ...prev,
                                [staff.id]: e.target.value,
                              }))
                            }
                            placeholder="Batch / desk note"
                            className="w-full min-w-[160px] rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0B1F3A]"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleMarkAttendance(staff)}
                            className="rounded bg-[#174A85] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Batch & Responsibility Visibility Matrix */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Task, Batch & Responsibility Assignments
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {allStaff.map((staff) => (
                <div
                  key={staff.id}
                  className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0B1F3A]">{staff.fullName}</p>
                      <p className="text-[11px] text-[#475569]">
                        {staff.roleTitle} · {HR_DEPARTMENT_LABELS[staff.department]}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditStaffModal(staff)}
                      className="text-[11px] font-semibold text-[#174A85] hover:underline cursor-pointer"
                    >
                      Reassign
                    </button>
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    <span className="font-semibold text-[#0B1F3A]">Assigned Batches: </span>
                    {staff.assignedBatchCodes.length > 0
                      ? staff.assignedBatchCodes
                          .map((code) => {
                            const match = summary.availableBatches.find(
                              (b) => b.batchCode === code
                            );
                            return match ? `${code} (${match.courseName})` : code;
                          })
                          .join(' · ')
                      : 'Institute Operations / Support'}
                  </div>
                  <ul className="space-y-1 text-xs text-[#334155]">
                    {staff.assignedResponsibilities.map((task, idx) => (
                      <li key={idx}>• {task}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEAVE REQUESTS & APPROVALS */}
      {activeTab === 'leaves' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateLeave}
            className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-[#0B1F3A]">Log Staff Leave Request</h3>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Staff / Faculty Member
              </label>
              <select
                value={leaveStaffId || allStaff[0]?.id || ''}
                onChange={(e) => setLeaveStaffId(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
              >
                {allStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.staffCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Leave Category
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as HrLeaveType)}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
              >
                {(Object.keys(HR_LEAVE_TYPE_LABELS) as HrLeaveType[]).map((lt) => (
                  <option key={lt} value={lt}>
                    {HR_LEAVE_TYPE_LABELS[lt]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  required
                  value={leaveFromDate}
                  onChange={(e) => setLeaveFromDate(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  required
                  value={leaveToDate}
                  onChange={(e) => setLeaveToDate(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Reason / Handover Note
              </label>
              <textarea
                rows={3}
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Briefly describe leave reason and batch coverage..."
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-md bg-[#174A85] py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
            >
              Submit Leave Request
            </button>
          </form>

          <div className="lg:col-span-2 rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Leave Register & Approvals
              </h3>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={leaveReviewNote}
                  onChange={(e) => setLeaveReviewNote(e.target.value)}
                  placeholder="Optional approval/rejection note"
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
                <select
                  aria-label="Filter leave status"
                  value={leaveStatusFilter}
                  onChange={(e) =>
                    setLeaveStatusFilter(e.target.value as HrLeaveStatus | 'ALL')
                  }
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING">Pending</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
              {leaveRequests.map((lv) => (
                <div key={lv.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-[#174A85]">
                        {lv.requestNumber} · {HR_LEAVE_TYPE_LABELS[lv.leaveType]}
                      </p>
                      <p className="text-sm font-semibold text-[#0B1F3A]">
                        {lv.staffName}{' '}
                        <span className="text-xs font-normal text-[#64748B]">
                          ({lv.staffCode} · {HR_DEPARTMENT_LABELS[lv.department]})
                        </span>
                      </p>
                      <p className="text-xs tabular-nums text-[#475569]">
                        {lv.fromDate} to {lv.toDate} ({lv.totalDays} day
                        {lv.totalDays > 1 ? 's' : ''})
                      </p>
                    </div>
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${getLeaveStatusStyle(
                        lv.status
                      )}`}
                    >
                      {lv.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#334155]">{lv.reason}</p>
                  {lv.reviewedBy && (
                    <p className="text-[11px] text-[#64748B]">
                      Reviewed by {lv.reviewedBy}
                      {lv.reviewedAt ? ` · ${formatDateTime(lv.reviewedAt)}` : ''}
                      {lv.reviewNote ? ` — "${lv.reviewNote}"` : ''}
                    </p>
                  )}
                  {lv.status === 'PENDING' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleReviewLeave(lv.id, 'APPROVED')}
                        className="rounded bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        Approve Leave
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewLeave(lv.id, 'REJECTED')}
                        className="rounded border border-rose-300 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {leaveRequests.length === 0 && (
                <p className="p-6 text-center text-xs text-[#64748B]">
                  No leave requests found for this status filter.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SALARY / PAYROLL RECORD LEDGER */}
      {activeTab === 'payroll' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-xs text-[#334155]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#174A85] mt-0.5" aria-hidden="true" />
            <span>
              <strong>Audit Separation Guard:</strong> Staff payroll entries are maintained in an independent HR Payroll Ledger and do not alter immutable student fee receipts or Office Expense audit rules inside Fees & Finance.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreatePayroll}
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-bold text-[#0B1F3A]">Prepare Salary Record</h3>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Staff / Faculty
                </label>
                <select
                  value={payrollStaffId || allStaff[0]?.id || ''}
                  onChange={(e) => setPayrollStaffId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
                >
                  {allStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} · Base {formatInr(s.monthlyBaseSalaryInr)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Pay Month
                  </label>
                  <input
                    type="month"
                    value={payrollMonthFilter}
                    onChange={(e) => setPayrollMonthFilter(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Mode
                  </label>
                  <select
                    value={payrollPaymentMode}
                    onChange={(e) =>
                      setPayrollPaymentMode(e.target.value as HrPayrollPaymentMode)
                    }
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                    <option value="UPI">UPI</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash Voucher</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Working Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={payrollWorkingDays}
                    onChange={(e) => setPayrollWorkingDays(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Present Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={payrollPresentDays}
                    onChange={(e) => setPayrollPresentDays(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Allowances (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={payrollAllowances}
                    onChange={(e) => setPayrollAllowances(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Deductions (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={payrollDeductions}
                    onChange={(e) => setPayrollDeductions(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Payroll Note
                </label>
                <input
                  type="text"
                  value={payrollNotes}
                  onChange={(e) => setPayrollNotes(e.target.value)}
                  placeholder="Optional allowance or adjustment note"
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-md bg-[#174A85] py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                Create Payroll Draft
              </button>
            </form>

            <div className="lg:col-span-2 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Payroll Ref & Staff</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3 text-right">Base / Net</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Release Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {payrollRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono text-[11px] font-semibold text-[#174A85]">
                          {rec.payrollRef}
                        </p>
                        <p className="font-semibold text-[#0B1F3A]">{rec.staffName}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {rec.roleTitle} · {rec.paymentMode.replace('_', ' ')}
                        </p>
                        {rec.paymentReference && (
                          <p className="font-mono text-[10px] text-emerald-800">
                            Ref: {rec.paymentReference}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top tabular-nums text-[#334155]">
                        {rec.presentDays}/{rec.workingDays}
                      </td>
                      <td className="px-4 py-3 align-top text-right tabular-nums">
                        <p className="font-bold text-[#0B1F3A]">
                          {formatInr(rec.netPayableInr)}
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          Base {formatInr(rec.baseSalaryInr)} + {formatInr(rec.allowancesInr)} −{' '}
                          {formatInr(rec.deductionsInr)}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${getPayrollStatusStyle(
                            rec.status
                          )}`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        {rec.status === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => handlePayrollTransition(rec.id, 'APPROVED')}
                            className="rounded border border-[#174A85] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {rec.status === 'APPROVED' && (
                          <div className="flex flex-col items-end gap-1.5">
                            <input
                              type="text"
                              value={payrollPayRefMap[rec.id] ?? ''}
                              onChange={(e) =>
                                setPayrollPayRefMap((prev) => ({
                                  ...prev,
                                  [rec.id]: e.target.value,
                                }))
                              }
                              placeholder="UTR / Ref #"
                              className="w-28 rounded border border-[#CBD5E1] px-2 py-0.5 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handlePayrollTransition(rec.id, 'PAID')}
                              className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          </div>
                        )}
                        {rec.status === 'PAID' && (
                          <span className="text-[11px] font-medium text-emerald-700">
                            Settled
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {payrollRecords.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#64748B]">
                        No payroll ledger entries for {payrollMonthFilter}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PERFORMANCE NOTES & DEPARTMENT REPORTS */}
      {activeTab === 'performance_reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleAddPerformance}
              className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-bold text-[#0B1F3A]">Add Performance Evaluation</h3>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Staff / Faculty
                </label>
                <select
                  value={perfStaffId || allStaff[0]?.id || ''}
                  onChange={(e) => setPerfStaffId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
                >
                  {allStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.staffCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Review Period
                  </label>
                  <input
                    type="text"
                    required
                    value={perfPeriod}
                    onChange={(e) => setPerfPeriod(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Rating (1–5)
                  </label>
                  <select
                    value={perfRating}
                    onChange={(e) =>
                      setPerfRating(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                    }
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    <option value={5}>5 — Exceptional</option>
                    <option value={4}>4 — Exceeds Expectations</option>
                    <option value={3}>3 — Meets Standards</option>
                    <option value={2}>2 — Needs Coaching</option>
                    <option value={1}>1 — Action Plan Required</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Focus Area
                </label>
                <select
                  value={perfCategory}
                  onChange={(e) =>
                    setPerfCategory(e.target.value as HrPerformanceCategory)
                  }
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
                >
                  {(
                    Object.keys(HR_PERFORMANCE_CATEGORY_LABELS) as HrPerformanceCategory[]
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {HR_PERFORMANCE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Strengths & Achievements
                </label>
                <textarea
                  rows={2}
                  required
                  value={perfStrengths}
                  onChange={(e) => setPerfStrengths(e.target.value)}
                  placeholder="Key teaching, counseling, or operational strengths..."
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Next Action / Improvement Goal
                </label>
                <textarea
                  rows={2}
                  value={perfImprovement}
                  onChange={(e) => setPerfImprovement(e.target.value)}
                  placeholder="Actionable goal for next quarter..."
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-md bg-[#174A85] py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                Save Evaluation Note
              </button>
            </form>

            <div className="lg:col-span-2 space-y-5">
              {/* Department Summary Report */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[#0B1F3A]">
                      Department Staffing & Base Salary Summary
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportHrReport}
                    className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
                  >
                    Download PDF Report
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Department</th>
                        <th className="px-3 py-2 text-right">Headcount</th>
                        <th className="px-3 py-2 text-right">Monthly Base Commitment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {summary.departmentBreakdown.map((row) => (
                        <tr key={row.department}>
                          <td className="px-3 py-2 font-medium text-[#0B1F3A]">
                            {HR_DEPARTMENT_LABELS[row.department]}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-[#334155]">
                            {row.staffCount}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#0B1F3A]">
                            {formatInr(row.monthlyBaseCommitmentInr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Performance Evaluations Feed */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Staff Performance Evaluations ({performanceNotes.length})
                </h3>
                <div className="space-y-3">
                  {performanceNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          {note.staffName}{' '}
                          <span className="font-mono font-normal text-[#64748B]">
                            ({note.staffCode})
                          </span>
                        </p>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[#174A85]">
                            {note.reviewPeriod} ·{' '}
                            {HR_PERFORMANCE_CATEGORY_LABELS[note.category]}
                          </span>
                          <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-bold tabular-nums text-amber-900">
                            {note.rating} / 5
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-[#334155]">
                        <strong>Strengths:</strong> {note.strengths}
                      </p>
                      <p className="text-xs text-[#475569]">
                        <strong>Growth Focus:</strong> {note.improvementArea}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        Evaluated by {note.evaluatorName} · {formatDateTime(note.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT STAFF MODAL */}
      {showAddStaff && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingStaff ? 'Edit Staff Profile' : 'Add Staff or Faculty Profile'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  {editingStaff
                    ? `Edit Staff Profile (${editingStaff.staffCode})`
                    : 'Add Staff / Faculty Member'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                aria-label="Close modal"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Deepak Kumar Dubey"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Role / Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="e.g., TallyPrime & Excel Faculty"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as HrDepartment)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0B1F3A]"
                  >
                    {(Object.keys(HR_DEPARTMENT_LABELS) as HrDepartment[]).map((d) => (
                      <option key={d} value={d}>
                        {HR_DEPARTMENT_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Employment Type & Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={employmentType}
                      onChange={(e) =>
                        setEmploymentType(e.target.value as HrEmploymentType)
                      }
                      className="rounded border border-[#CBD5E1] bg-white px-2 py-2 text-xs text-[#0B1F3A]"
                    >
                      {(Object.keys(HR_EMPLOYMENT_TYPE_LABELS) as HrEmploymentType[]).map(
                        (t) => (
                          <option key={t} value={t}>
                            {HR_EMPLOYMENT_TYPE_LABELS[t]}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      value={staffStatus}
                      onChange={(e) => setStaffStatus(e.target.value as HrStaffStatus)}
                      className="rounded border border-[#CBD5E1] bg-white px-2 py-2 text-xs text-[#0B1F3A]"
                    >
                      {(Object.keys(HR_STAFF_STATUS_LABELS) as HrStaffStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {HR_STAFF_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@empowereducare.in"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Phone (+91) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98390 00000"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Qualification *
                  </label>
                  <input
                    type="text"
                    required
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="e.g., MCA / M.Com / MBA"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Specialization
                  </label>
                  <input
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder="Subjects or operational domain"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Monthly Base Salary (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={monthlySalary}
                    onChange={(e) => setMonthlySalary(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-2 text-xs tabular-nums text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-[#475569] mb-1.5">
                  Assigned Academic Batches
                </p>
                <div className="flex flex-wrap gap-2">
                  {summary.availableBatches.map((batch) => {
                    const checked = selectedBatches.includes(batch.batchCode);
                    return (
                      <label
                        key={batch.batchCode}
                        className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0B1F3A] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBatches((prev) => [...prev, batch.batchCode]);
                            } else {
                              setSelectedBatches((prev) =>
                                prev.filter((c) => c !== batch.batchCode)
                              );
                            }
                          }}
                        />
                        <span className="font-mono text-[11px]">{batch.batchCode}</span>
                        <span className="text-[11px] text-[#64748B]">
                          ({batch.courseName})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Responsibilities / Tasks (one per line)
                </label>
                <textarea
                  rows={3}
                  value={responsibilitiesText}
                  onChange={(e) => setResponsibilitiesText(e.target.value)}
                  placeholder="Lead practical sessions&#10;Grade weekly LMS assignments"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddStaff(false)}
                  className="rounded border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                >
                  {editingStaff ? 'Save Changes' : 'Create Staff Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
