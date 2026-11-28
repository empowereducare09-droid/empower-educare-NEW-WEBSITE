import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import { devPreviewStore } from '../services/devPreviewData';
import {
  buildSafeCsvContent,
  type FacultyAttendanceRecord,
  type FacultyAttendanceStatus,
} from '../services/section4Governance';
import {
  ACADEMIC_BATCH_MODES,
  ACADEMIC_BATCH_STATUSES,
  ATTENDANCE_STATUSES,
  NOTICE_AUDIENCES,
  NOTICE_PRIORITIES,
  TIMETABLE_DAYS_OF_WEEK,
  type AcademicBatchDetailDto,
  type AcademicBatchMode,
  type AcademicBatchStatus,
  type AcademicBatchSummaryDto,
  type AcademicNoticeDto,
  type AcademicsOverviewKpisDto,
  type AdminCourseListItem,
  type AdmissionDto,
  type AttendanceStatus,
  type BatchAttendanceSheetDto,
  type NoticeAudience,
  type NoticePriority,
  type TimetableDayOfWeek,
} from '../types';
import { formatDateTime } from '../utils/formatters';

type AcademicsTab = 'batches' | 'attendance' | 'notices';

interface DraftTimetableSlot {
  readonly key: string;
  dayOfWeek: TimetableDayOfWeek;
  startTime: string;
  endTime: string;
  topicOrRoom: string;
  facultyName: string;
}

interface DraftAttendanceRow {
  status: AttendanceStatus | null;
  remarks: string;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function getBatchStatusTextClass(status: AcademicBatchStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'text-emerald-700 font-semibold';
    case 'UPCOMING':
      return 'text-[#174A85] font-semibold';
    case 'COMPLETED':
      return 'text-slate-600 font-semibold';
    case 'CANCELLED':
      return 'text-rose-700 font-semibold';
  }
}

function getPriorityTone(priority: NoticePriority): {
  readonly label: string;
  readonly className: string;
} {
  switch (priority) {
    case 'URGENT':
      return {
        label: 'Urgent',
        className: 'border-rose-200 bg-rose-50 text-rose-800',
      };
    case 'IMPORTANT':
      return {
        label: 'Important',
        className: 'border-amber-200 bg-amber-50 text-amber-900',
      };
    default:
      return {
        label: 'Normal',
        className: 'border-slate-200 bg-slate-50 text-slate-700',
      };
  }
}

function getAttendanceButtonStyle(
  option: AttendanceStatus,
  selected: boolean
): string {
  if (!selected) {
    return 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#94A3B8] hover:text-[#0B1F3A]';
  }
  switch (option) {
    case 'PRESENT':
      return 'border-emerald-600 bg-emerald-600 text-white';
    case 'ABSENT':
      return 'border-rose-600 bg-rose-600 text-white';
    case 'LATE':
      return 'border-amber-500 bg-amber-500 text-white';
    case 'EXCUSED':
      return 'border-[#174A85] bg-[#174A85] text-white';
  }
}

export function AdminAcademicsPage() {
  const { user, hasPermission } = useAdminAuth();
  const canViewAcademics = hasPermission('academics.view');
  const canManageBatches = hasPermission('batches.manage');
  const canViewAttendance = hasPermission('attendance.view');
  const canMarkAttendance = hasPermission('attendance.mark');
  const canManageNotices = hasPermission('notices.manage');
  const canListAdmissions = hasPermission('admissions.view');
  const canListCourses = hasPermission('courses.view');
  const canExportReports = hasPermission('reports.export');

  const defaultTab: AcademicsTab = canViewAcademics
    ? 'batches'
    : canViewAttendance || canMarkAttendance
      ? 'attendance'
      : 'notices';

  const [activeTab, setActiveTab] = useState<AcademicsTab>(defaultTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Core data
  const [kpis, setKpis] = useState<AcademicsOverviewKpisDto | null>(null);
  const [batches, setBatches] = useState<readonly AcademicBatchSummaryDto[]>(
    []
  );
  const [notices, setNotices] = useState<readonly AcademicNoticeDto[]>([]);
  const [admissions, setAdmissions] = useState<readonly AdmissionDto[]>([]);
  const [courses, setCourses] = useState<readonly AdminCourseListItem[]>([]);

  // Filters
  const [batchSearch, setBatchSearch] = useState('');
  const [batchStatusFilter, setBatchStatusFilter] = useState<
    AcademicBatchStatus | ''
  >('');
  const [batchModeFilter, setBatchModeFilter] = useState<
    AcademicBatchMode | ''
  >('');
  const [noticeSearch, setNoticeSearch] = useState('');
  const [noticeAudienceFilter, setNoticeAudienceFilter] = useState<
    NoticeAudience | ''
  >('');
  const [noticePriorityFilter, setNoticePriorityFilter] = useState<
    NoticePriority | ''
  >('');

  // Batch Detail Drawer
  const [selectedBatchDetail, setSelectedBatchDetail] =
    useState<AcademicBatchDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Create Batch Modal
  const [showCreateBatchModal, setShowCreateBatchModal] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [batchCourseId, setBatchCourseId] = useState('');
  const [batchMode, setBatchMode] = useState<AcademicBatchMode>('HYBRID');
  const [batchClassroom, setBatchClassroom] = useState('');
  const [batchFaculty, setBatchFaculty] = useState('');
  const [batchCapacity, setBatchCapacity] = useState('25');
  const [batchStartDate, setBatchStartDate] = useState(getTodayIsoDate());
  const [batchEndDate, setBatchEndDate] = useState('');
  const [batchScheduleSummary, setBatchScheduleSummary] = useState('');
  const [batchStatus, setBatchStatus] = useState<AcademicBatchStatus>('ACTIVE');
  const [draftSlots, setDraftSlots] = useState<DraftTimetableSlot[]>([
    {
      key: 'slot-1',
      dayOfWeek: 'MON',
      startTime: '09:00',
      endTime: '11:00',
      topicOrRoom: 'Practical Lab · Lab 01',
      facultyName: 'Ashish Verma',
    },
  ]);
  const [createBatchSubmitting, setCreateBatchSubmitting] = useState(false);
  const [createBatchError, setCreateBatchError] = useState<string | null>(null);

  // Assign / Transfer Student Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignEnrollmentId, setAssignEnrollmentId] = useState('');
  const [assignDate, setAssignDate] = useState(getTodayIsoDate());
  const [assignTransferNote, setAssignTransferNote] = useState('');
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Daily Attendance Tab
  const [attendanceBatchId, setAttendanceBatchId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(getTodayIsoDate());
  const [attendanceSheet, setAttendanceSheet] =
    useState<BatchAttendanceSheetDto | null>(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceDraft, setAttendanceDraft] = useState<
    Record<string, DraftAttendanceRow>
  >({});
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  // Faculty Attendance state (Section 4)
  const facultyDirectory = useMemo(
    () =>
      devPreviewStore
        .listHrStaff()
        .filter((s) => s.status === 'ACTIVE' || s.status === 'ON_LEAVE'),
    []
  );
  const [facultyAttendance, setFacultyAttendance] = useState<
    readonly FacultyAttendanceRecord[]
  >(() => devPreviewStore.listFacultyAttendance(getTodayIsoDate()));
  const [facultyStaffId, setFacultyStaffId] = useState(
    () => facultyDirectory[0]?.id ?? ''
  );
  const [facultyStatus, setFacultyStatus] =
    useState<FacultyAttendanceStatus>('PRESENT');
  const [facultyBatchCode, setFacultyBatchCode] = useState('');
  const [facultyClassroom, setFacultyClassroom] = useState('');
  const [facultyRemarks, setFacultyRemarks] = useState('');
  const [facultyNotice, setFacultyNotice] = useState<string | null>(null);
  const [facultyError, setFacultyError] = useState<string | null>(null);

  useEffect(() => {
    setFacultyAttendance(devPreviewStore.listFacultyAttendance(attendanceDate));
  }, [attendanceDate]);

  const handleMarkFacultyAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    setFacultyNotice(null);
    setFacultyError(null);
    if (!canMarkAttendance) {
      setFacultyError('You do not have permission to mark faculty attendance.');
      return;
    }
    if (!facultyStaffId) {
      setFacultyError('Select a faculty or staff member first.');
      return;
    }
    try {
      const saved = devPreviewStore.markFacultyAttendance({
        date: attendanceDate,
        staffId: facultyStaffId,
        status: facultyStatus,
        batchCode: facultyBatchCode || null,
        classroomName: facultyClassroom.trim() || null,
        remarks: facultyRemarks.trim() || null,
      });
      setFacultyAttendance(devPreviewStore.listFacultyAttendance(attendanceDate));
      setFacultyRemarks('');
      setFacultyNotice(
        `Faculty attendance saved: ${saved.staffName} marked ${formatEnumLabel(
          saved.status
        )} for ${saved.date}.`
      );
    } catch (err) {
      setFacultyError(
        err instanceof Error ? err.message : 'Unable to save faculty attendance.'
      );
    }
  };

  const handleExportAttendanceCsv = () => {
    setFacultyNotice(null);
    setFacultyError(null);
    if (!canExportReports) {
      setFacultyError(
        'Export blocked: "reports.export" permission is required.'
      );
      return;
    }
    try {
      const headers = [
        'Date',
        'Type',
        'Code',
        'Name',
        'Batch / Dept',
        'Status',
        'Remarks',
      ];
      const studentRows = (attendanceSheet?.entries ?? []).map((entry) => [
        attendanceDate,
        'STUDENT',
        entry.studentCode,
        entry.studentName,
        attendanceSheet?.batchCode ?? '',
        entry.status ?? 'UNMARKED',
        entry.remarks ?? '',
      ]);
      const facultyRows = facultyAttendance.map((rec) => [
        rec.date,
        'FACULTY',
        rec.staffCode,
        rec.staffName,
        rec.batchCode ?? rec.department,
        rec.status,
        rec.remarks ?? '',
      ]);
      const rows = [...studentRows, ...facultyRows];
      const csv = buildSafeCsvContent(headers, rows);
      devPreviewStore.recordReportExportAudit({
        reportKey: 'academics_attendance_daily',
        format: 'CSV',
        rowCount: rows.length,
        actorPermissions: user?.permissions,
      });
      if (
        typeof window !== 'undefined' &&
        typeof document !== 'undefined' &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
      ) {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `empower-attendance-${attendanceDate}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      setFacultyNotice(
        `Exported ${rows.length} attendance rows for ${attendanceDate} (formula-safe CSV logged to audit trail).`
      );
    } catch (err) {
      setFacultyError(
        err instanceof Error ? err.message : 'Unable to export attendance CSV.'
      );
    }
  };

  // Publish Notice Modal
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeAudience, setNoticeAudience] = useState<NoticeAudience>('ALL');
  const [noticeBatchId, setNoticeBatchId] = useState('');
  const [noticePriority, setNoticePriority] =
    useState<NoticePriority>('NORMAL');
  const [noticeExpiryDate, setNoticeExpiryDate] = useState('');
  const [noticeSubmitting, setNoticeSubmitting] = useState(false);
  const [noticeFormError, setNoticeFormError] = useState<string | null>(null);

  // Edit Batch Modal
  const [editingBatch, setEditingBatch] =
    useState<AcademicBatchDetailDto | null>(null);
  const [editBatchLoadingId, setEditBatchLoadingId] = useState<string | null>(
    null
  );
  const [editBatchName, setEditBatchName] = useState('');
  const [editBatchCourseId, setEditBatchCourseId] = useState('');
  const [editBatchMode, setEditBatchMode] =
    useState<AcademicBatchMode>('HYBRID');
  const [editBatchClassroom, setEditBatchClassroom] = useState('');
  const [editBatchFaculty, setEditBatchFaculty] = useState('');
  const [editBatchCapacity, setEditBatchCapacity] = useState('25');
  const [editBatchStartDate, setEditBatchStartDate] = useState('');
  const [editBatchEndDate, setEditBatchEndDate] = useState('');
  const [editBatchScheduleSummary, setEditBatchScheduleSummary] = useState('');
  const [editBatchStatus, setEditBatchStatus] =
    useState<AcademicBatchStatus>('ACTIVE');
  const [editDraftSlots, setEditDraftSlots] = useState<DraftTimetableSlot[]>(
    []
  );
  const [editBatchSubmitting, setEditBatchSubmitting] = useState(false);
  const [editBatchError, setEditBatchError] = useState<string | null>(null);

  // Edit Notice Modal
  const [editingNotice, setEditingNotice] = useState<AcademicNoticeDto | null>(
    null
  );
  const [editNoticeTitle, setEditNoticeTitle] = useState('');
  const [editNoticeBody, setEditNoticeBody] = useState('');
  const [editNoticeAudience, setEditNoticeAudience] =
    useState<NoticeAudience>('ALL');
  const [editNoticeBatchId, setEditNoticeBatchId] = useState('');
  const [editNoticePriority, setEditNoticePriority] =
    useState<NoticePriority>('NORMAL');
  const [editNoticeExpiryDate, setEditNoticeExpiryDate] = useState('');
  const [editNoticeSubmitting, setEditNoticeSubmitting] = useState(false);
  const [editNoticeError, setEditNoticeError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tasks: Promise<void>[] = [];

      if (canViewAcademics) {
        tasks.push(
          adminApi.getAcademicsOverview().then((res) => setKpis(res.kpis))
        );
        tasks.push(
          adminApi
            .listAcademicBatches({ page: 1, pageSize: 100 })
            .then((res) => {
              setBatches(res.items);
              setAttendanceBatchId((prev) => {
                if (prev && res.items.some((b) => b.id === prev)) return prev;
                const activeFirst =
                  res.items.find((b) => b.status === 'ACTIVE') ?? res.items[0];
                return activeFirst?.id ?? '';
              });
            })
        );
        tasks.push(
          adminApi
            .listAcademicNotices({ page: 1, pageSize: 100 })
            .then((res) => setNotices(res.items))
        );
      }

      if (canListAdmissions) {
        tasks.push(
          adminApi
            .listAdmissions({ page: 1, pageSize: 100 })
            .then((res) => setAdmissions(res.items))
            .catch(() => {
              /* Optional helper dropdown for student assignment */
            })
        );
      }

      if (canListCourses) {
        tasks.push(
          adminApi
            .listCourses({ page: 1, pageSize: 100 })
            .then((res) => setCourses(res.items))
            .catch(() => {
              /* Optional course linkage dropdown */
            })
        );
      }

      await Promise.all(tasks);
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to load academic operations workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [canListAdmissions, canListCourses, canViewAcademics]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const loadAttendanceSheet = useCallback(
    async (batchId: string, date: string) => {
      if (!batchId || !canViewAttendance) {
        setAttendanceSheet(null);
        setAttendanceDraft({});
        return;
      }
      setAttendanceLoading(true);
      setAttendanceError(null);
      try {
        const { sheet } = await adminApi.getBatchAttendanceSheet(batchId, date);
        setAttendanceSheet(sheet);
        const nextDraft: Record<string, DraftAttendanceRow> = {};
        for (const entry of sheet.entries) {
          nextDraft[entry.studentId] = {
            status: entry.status,
            remarks: entry.remarks ?? '',
          };
        }
        setAttendanceDraft(nextDraft);
      } catch (err) {
        setAttendanceError(
          err instanceof AdminApiError || err instanceof Error
            ? err.message
            : 'Unable to load batch attendance roster.'
        );
      } finally {
        setAttendanceLoading(false);
      }
    },
    [canViewAttendance]
  );

  useEffect(() => {
    if (activeTab === 'attendance' && attendanceBatchId) {
      void loadAttendanceSheet(attendanceBatchId, attendanceDate);
    }
  }, [activeTab, attendanceBatchId, attendanceDate, loadAttendanceSheet]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (batchStatusFilter && b.status !== batchStatusFilter) return false;
      if (batchModeFilter && b.mode !== batchModeFilter) return false;
      if (q) {
        return (
          b.batchCode.toLowerCase().includes(q) ||
          b.batchName.toLowerCase().includes(q) ||
          b.facultyName.toLowerCase().includes(q) ||
          (b.courseTitle ?? '').toLowerCase().includes(q) ||
          (b.classroomLabel ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, batchSearch, batchStatusFilter, batchModeFilter]);

  const filteredNotices = useMemo(() => {
    const q = noticeSearch.trim().toLowerCase();
    return notices.filter((n) => {
      if (noticeAudienceFilter && n.audience !== noticeAudienceFilter) {
        return false;
      }
      if (noticePriorityFilter && n.priority !== noticePriorityFilter) {
        return false;
      }
      if (q) {
        return (
          n.noticeCode.toLowerCase().includes(q) ||
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          (n.batchCode ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [notices, noticeSearch, noticeAudienceFilter, noticePriorityFilter]);

  const assignableAdmissions = useMemo(
    () => admissions.filter((a) => a.enrollment !== null),
    [admissions]
  );

  const liveAttendancePreview = useMemo(() => {
    const entries = attendanceSheet?.entries ?? [];
    let marked = 0;
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    for (const row of entries) {
      const status = attendanceDraft[row.studentId]?.status ?? null;
      if (!status) continue;
      marked += 1;
      if (status === 'PRESENT') present += 1;
      else if (status === 'ABSENT') absent += 1;
      else if (status === 'LATE') late += 1;
      else if (status === 'EXCUSED') excused += 1;
    }
    const percent =
      marked > 0 ? Math.round(((present + late) / marked) * 1000) / 10 : 0;
    return {
      total: entries.length,
      marked,
      present,
      absent,
      late,
      excused,
      percent,
    };
  }, [attendanceSheet, attendanceDraft]);

  const handleOpenBatchDetail = async (batchId: string) => {
    setDetailLoading(true);
    setError(null);
    try {
      const { batch } = await adminApi.getAcademicBatchDetail(batchId);
      setSelectedBatchDetail(batch);
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to load batch details.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAddDraftSlot = () => {
    setDraftSlots((prev) => [
      ...prev,
      {
        key: `slot-${Date.now()}-${prev.length + 1}`,
        dayOfWeek: 'WED',
        startTime: '09:00',
        endTime: '11:00',
        topicOrRoom: '',
        facultyName: batchFaculty || 'Ashish Verma',
      },
    ]);
  };

  const handleUpdateDraftSlot = (
    key: string,
    patch: Partial<Omit<DraftTimetableSlot, 'key'>>
  ) => {
    setDraftSlots((prev) =>
      prev.map((slot) => (slot.key === key ? { ...slot, ...patch } : slot))
    );
  };

  const handleRemoveDraftSlot = (key: string) => {
    setDraftSlots((prev) => prev.filter((slot) => slot.key !== key));
  };

  const handleCreateBatchSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setCreateBatchError(null);
    const parsedCapacity = Number(batchCapacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setCreateBatchError('Max capacity must be a positive whole number.');
      return;
    }
    const validSlots = draftSlots
      .filter((s) => s.topicOrRoom.trim().length > 0)
      .map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        topicOrRoom: s.topicOrRoom.trim(),
        facultyName: (s.facultyName || batchFaculty).trim(),
      }));

    setCreateBatchSubmitting(true);
    try {
      const { batch } = await adminApi.createAcademicBatch({
        batchName: batchName.trim(),
        courseId: batchCourseId || null,
        mode: batchMode,
        classroomLabel: batchClassroom.trim() || null,
        facultyName: batchFaculty.trim(),
        maxCapacity: parsedCapacity,
        startDate: batchStartDate,
        endDate: batchEndDate || null,
        scheduleSummary: batchScheduleSummary.trim() || null,
        status: batchStatus,
        timetableSlots: validSlots,
      });
      setShowCreateBatchModal(false);
      setBatchName('');
      setBatchCourseId('');
      setBatchClassroom('');
      setBatchFaculty('');
      setBatchCapacity('25');
      setBatchEndDate('');
      setBatchScheduleSummary('');
      setDraftSlots([
        {
          key: 'slot-1',
          dayOfWeek: 'MON',
          startTime: '09:00',
          endTime: '11:00',
          topicOrRoom: 'Practical Lab · Lab 01',
          facultyName: 'Ashish Verma',
        },
      ]);
      setBanner(
        `Academic batch ${batch.batchCode} (${batch.batchName}) created successfully.`
      );
      await loadWorkspace();
    } catch (err) {
      setCreateBatchError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to create academic batch.'
      );
    } finally {
      setCreateBatchSubmitting(false);
    }
  };

  const handleBatchStatusChange = async (
    batchId: string,
    nextStatus: AcademicBatchStatus
  ) => {
    setUpdatingStatus(true);
    setError(null);
    try {
      const { batch } = await adminApi.updateAcademicBatch(batchId, {
        status: nextStatus,
      });
      setSelectedBatchDetail(batch);
      setBanner(
        `Batch ${batch.batchCode} status updated to ${formatEnumLabel(nextStatus)}.`
      );
      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to update batch status.'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleOpenAssignModal = () => {
    setAssignError(null);
    setAssignDate(getTodayIsoDate());
    setAssignTransferNote('');
    const firstEnroll = assignableAdmissions[0]?.enrollment?.id ?? '';
    setAssignEnrollmentId(firstEnroll);
    setShowAssignModal(true);
  };

  const handleAssignStudentSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!selectedBatchDetail) return;
    setAssignError(null);

    const matchedAdmission = assignableAdmissions.find(
      (a) => a.enrollment?.id === assignEnrollmentId
    );
    if (!matchedAdmission || !matchedAdmission.enrollment) {
      setAssignError('Please select a valid student enrollment.');
      return;
    }

    setAssignSubmitting(true);
    try {
      const result = await adminApi.assignStudentToBatch(
        selectedBatchDetail.id,
        {
          studentId: matchedAdmission.studentId,
          enrollmentId: matchedAdmission.enrollment.id,
          assignedDate: assignDate,
          transferNote: assignTransferNote.trim() || null,
        }
      );
      setSelectedBatchDetail(result.batch);
      setShowAssignModal(false);
      setBanner(
        result.transferredFromBatchCode
          ? `${result.assignment.studentName} transferred from ${result.transferredFromBatchCode} to ${result.batch.batchCode}.`
          : `${result.assignment.studentName} assigned to ${result.batch.batchCode}.`
      );
      await loadWorkspace();
    } catch (err) {
      setAssignError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to assign student to batch.'
      );
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleMarkAllPresent = () => {
    if (!attendanceSheet) return;
    const next: Record<string, DraftAttendanceRow> = {};
    for (const entry of attendanceSheet.entries) {
      next[entry.studentId] = {
        status: 'PRESENT',
        remarks: attendanceDraft[entry.studentId]?.remarks ?? entry.remarks ?? '',
      };
    }
    setAttendanceDraft(next);
  };

  const handleSaveAttendance = async () => {
    if (!attendanceSheet || !attendanceBatchId) return;
    setAttendanceError(null);
    const entries = attendanceSheet.entries
      .map((row) => {
        const draft = attendanceDraft[row.studentId];
        if (!draft?.status) return null;
        return {
          studentId: row.studentId,
          status: draft.status,
          remarks: draft.remarks.trim() || null,
        };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    if (entries.length === 0) {
      setAttendanceError(
        'Mark at least one student status before saving attendance.'
      );
      return;
    }

    setAttendanceSaving(true);
    try {
      const { sheet } = await adminApi.markBatchAttendance(attendanceBatchId, {
        attendanceDate,
        entries,
      });
      setAttendanceSheet(sheet);
      setBanner(
        `Attendance saved for ${sheet.batchCode} on ${sheet.attendanceDate} (${sheet.summary.attendancePercent}% present/late).`
      );
      await loadWorkspace();
    } catch (err) {
      setAttendanceError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to save daily attendance.'
      );
    } finally {
      setAttendanceSaving(false);
    }
  };

  const handlePublishNoticeSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setNoticeFormError(null);
    if (noticeAudience === 'BATCH_SPECIFIC' && !noticeBatchId) {
      setNoticeFormError(
        'Select a target batch when publishing a batch-specific notice.'
      );
      return;
    }

    setNoticeSubmitting(true);
    try {
      const expiresAt = noticeExpiryDate
        ? new Date(`${noticeExpiryDate}T23:59:59.000Z`).toISOString()
        : null;
      const { notice } = await adminApi.createAcademicNotice({
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
        audience: noticeAudience,
        batchId: noticeAudience === 'BATCH_SPECIFIC' ? noticeBatchId : null,
        priority: noticePriority,
        expiresAt,
      });
      setShowNoticeModal(false);
      setNoticeTitle('');
      setNoticeBody('');
      setNoticeAudience('ALL');
      setNoticeBatchId('');
      setNoticePriority('NORMAL');
      setNoticeExpiryDate('');
      setBanner(`Academic notice ${notice.noticeCode} published successfully.`);
      await loadWorkspace();
    } catch (err) {
      setNoticeFormError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to publish academic notice.'
      );
    } finally {
      setNoticeSubmitting(false);
    }
  };

  const hydrateEditBatchModal = (detail: AcademicBatchDetailDto) => {
    setEditBatchError(null);
    setEditBatchName(detail.batchName);
    setEditBatchCourseId(detail.courseId ?? '');
    setEditBatchMode(detail.mode);
    setEditBatchClassroom(detail.classroomLabel ?? '');
    setEditBatchFaculty(detail.facultyName);
    setEditBatchCapacity(String(detail.maxCapacity));
    setEditBatchStartDate(detail.startDate);
    setEditBatchEndDate(detail.endDate ?? '');
    setEditBatchScheduleSummary(detail.scheduleSummary ?? '');
    setEditBatchStatus(detail.status);
    setEditDraftSlots(
      detail.timetableSlots.map((slot, idx) => ({
        key: `edit-slot-${slot.id}-${idx}`,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        topicOrRoom: slot.topicOrRoom,
        facultyName: slot.facultyName,
      }))
    );
    setEditingBatch(detail);
  };

  const handleOpenEditBatchModal = async (
    batchOrDetail: AcademicBatchSummaryDto | AcademicBatchDetailDto
  ) => {
    setError(null);
    if ('timetableSlots' in batchOrDetail) {
      hydrateEditBatchModal(batchOrDetail);
      return;
    }
    setEditBatchLoadingId(batchOrDetail.id);
    try {
      const { batch } = await adminApi.getAcademicBatchDetail(batchOrDetail.id);
      hydrateEditBatchModal(batch);
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to load batch details for editing.'
      );
    } finally {
      setEditBatchLoadingId(null);
    }
  };

  const handleAddEditDraftSlot = () => {
    setEditDraftSlots((prev) => [
      ...prev,
      {
        key: `edit-slot-${Date.now()}-${prev.length + 1}`,
        dayOfWeek: 'MON',
        startTime: '09:00',
        endTime: '11:00',
        topicOrRoom: '',
        facultyName: editBatchFaculty || 'Ashish Verma',
      },
    ]);
  };

  const handleUpdateEditDraftSlot = (
    key: string,
    patch: Partial<Omit<DraftTimetableSlot, 'key'>>
  ) => {
    setEditDraftSlots((prev) =>
      prev.map((slot) => (slot.key === key ? { ...slot, ...patch } : slot))
    );
  };

  const handleRemoveEditDraftSlot = (key: string) => {
    setEditDraftSlots((prev) => prev.filter((slot) => slot.key !== key));
  };

  const handleEditBatchSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!editingBatch) return;
    setEditBatchError(null);
    const parsedCapacity = Number(editBatchCapacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setEditBatchError('Max capacity must be a positive whole number.');
      return;
    }
    const validSlots = editDraftSlots
      .filter((s) => s.topicOrRoom.trim().length > 0)
      .map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        topicOrRoom: s.topicOrRoom.trim(),
        facultyName: (s.facultyName || editBatchFaculty).trim(),
      }));

    setEditBatchSubmitting(true);
    try {
      const { batch } = await adminApi.updateAcademicBatch(editingBatch.id, {
        batchName: editBatchName.trim(),
        courseId: editBatchCourseId || null,
        mode: editBatchMode,
        classroomLabel: editBatchClassroom.trim() || null,
        facultyName: editBatchFaculty.trim(),
        maxCapacity: parsedCapacity,
        startDate: editBatchStartDate,
        endDate: editBatchEndDate || null,
        scheduleSummary: editBatchScheduleSummary.trim() || null,
        status: editBatchStatus,
        timetableSlots: validSlots,
      });
      setEditingBatch(null);
      if (selectedBatchDetail?.id === batch.id) {
        setSelectedBatchDetail(batch);
      }
      setBanner(
        `Academic batch ${batch.batchCode} (${batch.batchName}) updated successfully.`
      );
      await loadWorkspace();
    } catch (err) {
      setEditBatchError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to update academic batch.'
      );
    } finally {
      setEditBatchSubmitting(false);
    }
  };

  const handleOpenEditNoticeModal = (notice: AcademicNoticeDto) => {
    setEditNoticeError(null);
    setEditNoticeTitle(notice.title);
    setEditNoticeBody(notice.body);
    setEditNoticeAudience(notice.audience);
    setEditNoticeBatchId(notice.batchId ?? '');
    setEditNoticePriority(notice.priority);
    setEditNoticeExpiryDate(
      notice.expiresAt ? notice.expiresAt.slice(0, 10) : ''
    );
    setEditingNotice(notice);
  };

  const handleEditNoticeSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!editingNotice) return;
    setEditNoticeError(null);
    if (editNoticeAudience === 'BATCH_SPECIFIC' && !editNoticeBatchId) {
      setEditNoticeError(
        'Select a target batch when saving a batch-specific notice.'
      );
      return;
    }

    setEditNoticeSubmitting(true);
    try {
      const expiresAt = editNoticeExpiryDate
        ? new Date(`${editNoticeExpiryDate}T23:59:59.000Z`).toISOString()
        : null;
      const { notice } = await adminApi.updateAcademicNotice(editingNotice.id, {
        title: editNoticeTitle.trim(),
        body: editNoticeBody.trim(),
        audience: editNoticeAudience,
        batchId:
          editNoticeAudience === 'BATCH_SPECIFIC' ? editNoticeBatchId : null,
        priority: editNoticePriority,
        expiresAt,
      });
      setEditingNotice(null);
      setBanner(`Academic notice ${notice.noticeCode} updated successfully.`);
      await loadWorkspace();
    } catch (err) {
      setEditNoticeError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to update academic notice.'
      );
    } finally {
      setEditNoticeSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0B1F3A]">
            Academic Operations, Batches & Attendance
          </h2>
          <p className="mt-0.5 text-sm text-[#475569]">
            Manage active cohorts, weekly lab timetables, student seat transfers,
            daily attendance registers, and academic notices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>

          {canManageNotices && (
            <button
              type="button"
              onClick={() => {
                setNoticeFormError(null);
                setShowNoticeModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85] bg-white px-3.5 py-2 text-xs font-semibold text-[#174A85] hover:bg-[#EFF6FF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              Publish Notice
            </button>
          )}

          {canManageBatches && (
            <button
              type="button"
              onClick={() => {
                setCreateBatchError(null);
                setShowCreateBatchModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Batch
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {banner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle
              className="h-4 w-4 shrink-0 text-rose-700"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Active Batches</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {kpis ? kpis.activeBatches : '—'}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] tabular-nums">
            {kpis
              ? `${kpis.upcomingBatches} upcoming · ${kpis.totalBatches} total cohorts`
              : 'Loading cohorts…'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">
            Total Seated Students
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {kpis ? kpis.totalSeatedStudents : '—'}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] tabular-nums">
            {kpis
              ? `of ${kpis.totalCapacitySeats} seats (${kpis.seatUtilizationPercent}% utilized)`
              : 'Loading capacity…'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">
            Today&apos;s Attendance Rate
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#174A85]">
            {kpis ? `${kpis.todayAttendancePercent}%` : '—'}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] tabular-nums">
            {kpis
              ? `${kpis.todayPresentOrLateCount} present/late of ${kpis.todayAttendanceMarkedCount} marked`
              : 'Loading attendance…'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Active Notices</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {kpis ? kpis.activeNoticesCount : '—'}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] tabular-nums">
            {kpis
              ? `${kpis.urgentNoticesCount} urgent announcement${kpis.urgentNoticesCount === 1 ? '' : 's'}`
              : 'Loading notices…'}
          </p>
        </div>
      </div>

      {/* Primary Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Academic Operations Sections"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1"
      >
        {canViewAcademics && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'batches'}
            onClick={() => setActiveTab('batches')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'batches'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:text-[#0B1F3A]'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Batches & Timetable
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              ({batches.length})
            </span>
          </button>
        )}

        {(canViewAttendance || canMarkAttendance) && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'attendance'}
            onClick={() => setActiveTab('attendance')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'attendance'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:text-[#0B1F3A]'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Daily Attendance
          </button>
        )}

        {canViewAcademics && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notices'}
            onClick={() => setActiveTab('notices')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'notices'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#475569] hover:text-[#0B1F3A]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            Academic Notices
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              ({notices.length})
            </span>
          </button>
        )}
      </div>

      {/* TAB 1: BATCHES & TIMETABLE */}
      {activeTab === 'batches' && (
        <section
          aria-label="Batches and Timetable"
          className="rounded-lg border border-[#E2E8F0] bg-white"
        >
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Search by batch code, name, faculty, or classroom…"
                aria-label="Search batches"
                className="w-full rounded-md border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] placeholder:text-[#94A3B8] focus:border-[#174A85] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={batchStatusFilter}
                onChange={(e) =>
                  setBatchStatusFilter(
                    e.target.value as AcademicBatchStatus | ''
                  )
                }
                aria-label="Filter batches by status"
                className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
              >
                <option value="">All Statuses</option>
                {ACADEMIC_BATCH_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatEnumLabel(st)}
                  </option>
                ))}
              </select>

              <select
                value={batchModeFilter}
                onChange={(e) =>
                  setBatchModeFilter(e.target.value as AcademicBatchMode | '')
                }
                aria-label="Filter batches by mode"
                className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
              >
                <option value="">All Modes</option>
                {ACADEMIC_BATCH_MODES.map((m) => (
                  <option key={m} value={m}>
                    {formatEnumLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Batch Table */}
          {loading ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              Loading academic batches…
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No academic batches match your current filter.
              </p>
              <p className="text-xs text-[#64748B]">
                Create a new cohort or clear the search filters to view existing
                batches.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Batch & Program</th>
                    <th className="px-4 py-3">Faculty & Classroom</th>
                    <th className="px-4 py-3">Schedule</th>
                    <th className="px-4 py-3">Seat Capacity</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredBatches.map((batch) => {
                    const pct =
                      batch.maxCapacity > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (batch.enrolledCount / batch.maxCapacity) * 100
                            )
                          )
                        : 0;
                    const barColor =
                      pct >= 90
                        ? 'bg-rose-600'
                        : pct >= 70
                          ? 'bg-[#F97316]'
                          : 'bg-[#174A85]';

                    return (
                      <tr
                        key={batch.id}
                        className="hover:bg-[#F8FAFC] transition-colors"
                      >
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-semibold text-[#0B1F3A]">
                            {batch.batchName}
                          </p>
                          <p className="mt-0.5 text-xs text-[#64748B]">
                            <span className="font-mono text-[#174A85]">
                              {batch.batchCode}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{formatEnumLabel(batch.mode)}</span>
                            {batch.courseTitle && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{batch.courseTitle}</span>
                              </>
                            )}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="font-medium text-[#0B1F3A]">
                            {batch.facultyName}
                          </p>
                          <p className="mt-0.5 text-xs text-[#64748B]">
                            {batch.classroomLabel ?? 'Location TBD'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="text-xs font-medium text-[#0B1F3A]">
                            {batch.scheduleSummary ?? 'Custom weekly schedule'}
                          </p>
                          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                            Starts {batch.startDate} · {batch.slotCount} slot
                            {batch.slotCount === 1 ? '' : 's'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top min-w-[160px]">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="font-semibold text-[#0B1F3A]">
                              {batch.enrolledCount} / {batch.maxCapacity}
                            </span>
                            <span className="text-[#64748B]">{pct}%</span>
                          </div>
                          <div
                            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]"
                            role="progressbar"
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${batch.batchCode} seat utilization`}
                          >
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span
                            className={`text-xs ${getBatchStatusTextClass(batch.status)}`}
                          >
                            {formatEnumLabel(batch.status)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center gap-2">
                            {canManageBatches && (
                              <button
                                type="button"
                                disabled={editBatchLoadingId === batch.id}
                                onClick={() =>
                                  void handleOpenEditBatchModal(batch)
                                }
                                aria-label={`Edit batch ${batch.batchCode}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                {editBatchLoadingId === batch.id
                                  ? 'Loading…'
                                  : 'Edit'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleOpenBatchDetail(batch.id)}
                              className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Manage Batch
                            </button>
                            {(canViewAttendance || canMarkAttendance) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAttendanceBatchId(batch.id);
                                  setActiveTab('attendance');
                                }}
                                className="rounded-md bg-[#F1F5F9] px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#E2E8F0] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Attendance
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: DAILY ATTENDANCE */}
      {activeTab === 'attendance' && (
        <section
          aria-label="Daily Batch Attendance"
          className="rounded-lg border border-[#E2E8F0] bg-white"
        >
          {/* Controls Bar */}
          <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="attendance-batch-select"
                  className="block text-xs font-semibold text-[#475569] mb-1"
                >
                  Academic Batch
                </label>
                <select
                  id="attendance-batch-select"
                  value={attendanceBatchId}
                  onChange={(e) => setAttendanceBatchId(e.target.value)}
                  className="min-w-[260px] rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                >
                  <option value="">Select a batch…</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} — {b.batchName} ({b.enrolledCount} seated)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="attendance-date-input"
                  className="block text-xs font-semibold text-[#475569] mb-1"
                >
                  Session Date
                </label>
                <input
                  id="attendance-date-input"
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>
            </div>

            {canMarkAttendance &&
              attendanceSheet &&
              attendanceSheet.entries.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleMarkAllPresent}
                    className="rounded-md border border-emerald-600 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveAttendance()}
                    disabled={attendanceSaving}
                    className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {attendanceSaving ? 'Saving…' : 'Save Attendance'}
                  </button>
                </div>
              )}
          </div>

          {attendanceError && (
            <div
              role="alert"
              className="mx-4 mt-4 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              {attendanceError}
            </div>
          )}

          {/* Attendance Summary Strip */}
          {attendanceSheet && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569] tabular-nums">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[#0B1F3A]">
                  {attendanceSheet.batchCode} · {attendanceSheet.attendanceDate}
                </span>
                <span aria-hidden="true">/</span>
                <span>
                  Roster: <strong>{liveAttendancePreview.total}</strong>
                </span>
                <span>
                  Marked: <strong>{liveAttendancePreview.marked}</strong>
                </span>
                <span className="text-emerald-700">
                  Present: <strong>{liveAttendancePreview.present}</strong>
                </span>
                <span className="text-amber-700">
                  Late: <strong>{liveAttendancePreview.late}</strong>
                </span>
                <span className="text-rose-700">
                  Absent: <strong>{liveAttendancePreview.absent}</strong>
                </span>
                <span className="text-[#174A85]">
                  Excused: <strong>{liveAttendancePreview.excused}</strong>
                </span>
              </div>
              <div className="font-semibold text-[#0B1F3A]">
                Session Attendance:{' '}
                <span className="text-[#174A85]">
                  {liveAttendancePreview.percent}%
                </span>
              </div>
            </div>
          )}

          {/* Attendance Roster Table */}
          {attendanceLoading ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              Loading attendance sheet…
            </div>
          ) : !attendanceBatchId ? (
            <div className="p-10 text-center text-sm text-[#64748B]">
              Select an academic batch above to load its daily attendance roster.
            </div>
          ) : !attendanceSheet || attendanceSheet.entries.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No active students assigned to this batch yet.
              </p>
              <p className="text-xs text-[#64748B]">
                Open the batch in Batches &amp; Timetable to assign enrolled
                students before marking attendance.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Overall Rate</th>
                    <th className="px-4 py-3">Daily Status</th>
                    <th className="px-4 py-3">Session Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {attendanceSheet.entries.map((entry) => {
                    const draft = attendanceDraft[entry.studentId] ?? {
                      status: entry.status,
                      remarks: entry.remarks ?? '',
                    };
                    return (
                      <tr key={entry.studentId} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1F3A]">
                            {entry.studentName}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono">
                            {entry.studentCode} · {entry.enrollmentCode}
                          </p>
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          <span className="font-semibold text-[#0B1F3A]">
                            {entry.overallAttendancePercent}%
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <div
                            className="inline-flex flex-wrap gap-1.5"
                            role="group"
                            aria-label={`Attendance status for ${entry.studentName}`}
                          >
                            {ATTENDANCE_STATUSES.map((statusOpt) => {
                              const selected = draft.status === statusOpt;
                              return (
                                <button
                                  key={statusOpt}
                                  type="button"
                                  disabled={!canMarkAttendance}
                                  aria-pressed={selected}
                                  onClick={() =>
                                    setAttendanceDraft((prev) => ({
                                      ...prev,
                                      [entry.studentId]: {
                                        status: statusOpt,
                                        remarks: prev[entry.studentId]?.remarks ?? '',
                                      },
                                    }))
                                  }
                                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${getAttendanceButtonStyle(
                                    statusOpt,
                                    selected
                                  )}`}
                                >
                                  {formatEnumLabel(statusOpt)}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={draft.remarks}
                            disabled={!canMarkAttendance}
                            onChange={(e) =>
                              setAttendanceDraft((prev) => ({
                                ...prev,
                                [entry.studentId]: {
                                  status:
                                    prev[entry.studentId]?.status ?? entry.status,
                                  remarks: e.target.value,
                                },
                              }))
                            }
                            placeholder="Optional note (e.g. arrived 10m late)"
                            aria-label={`Remarks for ${entry.studentName}`}
                            className="w-full min-w-[200px] rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A] placeholder:text-[#94A3B8] focus:border-[#174A85] focus:outline-none disabled:bg-[#F8FAFC]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Faculty & Instructor Daily Attendance (Section 4) */}
          <div
            data-testid="faculty-attendance-section"
            className="border-t border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                  <UserCheck className="h-4 w-4 text-[#174A85]" />
                  Faculty &amp; Instructor Daily Attendance ({attendanceDate})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Record daily faculty presence, assigned batch, and classroom lab coverage alongside student attendance.
                </p>
              </div>
              {canExportReports && (
                <button
                  type="button"
                  data-testid="export-attendance-csv-btn"
                  onClick={handleExportAttendanceCsv}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Safe Attendance CSV
                </button>
              )}
            </div>

            {facultyNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>{facultyNotice}</span>
              </div>
            )}
            {facultyError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{facultyError}</span>
              </div>
            )}

            {canMarkAttendance && (
              <form
                onSubmit={handleMarkFacultyAttendance}
                className="grid grid-cols-1 gap-2.5 rounded-lg border border-[#E2E8F0] bg-white p-3.5 sm:grid-cols-6"
              >
                <div className="sm:col-span-2">
                  <label
                    htmlFor="faculty-att-staff"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Faculty / Staff Member
                  </label>
                  <select
                    id="faculty-att-staff"
                    value={facultyStaffId}
                    onChange={(e) => setFacultyStaffId(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    {facultyDirectory.map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.fullName} ({staff.staffCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="faculty-att-status"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="faculty-att-status"
                    value={facultyStatus}
                    onChange={(e) =>
                      setFacultyStatus(e.target.value as FacultyAttendanceStatus)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    <option value="PRESENT">Present</option>
                    <option value="LATE">Late</option>
                    <option value="HALF_DAY">Half Day</option>
                    <option value="ON_LEAVE">On Leave</option>
                    <option value="ABSENT">Absent</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="faculty-att-batch"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Batch (Optional)
                  </label>
                  <select
                    id="faculty-att-batch"
                    value={facultyBatchCode}
                    onChange={(e) => setFacultyBatchCode(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    <option value="">General / All</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.batchCode}>
                        {b.batchCode}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="faculty-att-room"
                    className="block text-[11px] font-semibold text-[#334155] mb-1"
                  >
                    Classroom / Lab
                  </label>
                  <input
                    id="faculty-att-room"
                    type="text"
                    value={facultyClassroom}
                    onChange={(e) => setFacultyClassroom(e.target.value)}
                    placeholder="e.g. Lab 01"
                    className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    data-testid="mark-faculty-attendance-btn"
                    className="w-full rounded-md bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer"
                  >
                    Save Faculty Attendance
                  </button>
                </div>

                <div className="sm:col-span-6">
                  <input
                    type="text"
                    value={facultyRemarks}
                    onChange={(e) => setFacultyRemarks(e.target.value)}
                    placeholder="Optional faculty session remark (e.g. Practical assessment supervision)"
                    aria-label="Faculty attendance remarks"
                    className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  <tr>
                    <th className="px-3.5 py-2.5">Faculty / Staff</th>
                    <th className="px-3.5 py-2.5">Batch &amp; Classroom</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {facultyAttendance.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3.5 py-6 text-center text-xs text-[#64748B]"
                      >
                        No faculty attendance marked for {attendanceDate} yet.
                      </td>
                    </tr>
                  ) : (
                    facultyAttendance.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3.5 py-2.5">
                          <p className="font-semibold text-[#0B1F3A]">
                            {rec.staffName}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B]">
                            {rec.staffCode} · {formatEnumLabel(rec.department)}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 text-[#475569]">
                          {rec.batchCode ?? 'General'}
                          {rec.classroomName ? ` · ${rec.classroomName}` : ''}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${
                              rec.status === 'PRESENT'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : rec.status === 'ABSENT'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-900'
                            }`}
                          >
                            {formatEnumLabel(rec.status)}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-[#475569]">
                          {rec.remarks ?? '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: ACADEMIC NOTICES */}
      {activeTab === 'notices' && (
        <section
          aria-label="Academic Notices Board"
          className="rounded-lg border border-[#E2E8F0] bg-white"
        >
          <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={noticeSearch}
                onChange={(e) => setNoticeSearch(e.target.value)}
                placeholder="Search notices by code, title, or content…"
                aria-label="Search academic notices"
                className="w-full rounded-md border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm text-[#0B1F3A] placeholder:text-[#94A3B8] focus:border-[#174A85] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={noticeAudienceFilter}
                onChange={(e) =>
                  setNoticeAudienceFilter(e.target.value as NoticeAudience | '')
                }
                aria-label="Filter notices by audience"
                className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
              >
                <option value="">All Audiences</option>
                {NOTICE_AUDIENCES.map((aud) => (
                  <option key={aud} value={aud}>
                    {formatEnumLabel(aud)}
                  </option>
                ))}
              </select>

              <select
                value={noticePriorityFilter}
                onChange={(e) =>
                  setNoticePriorityFilter(e.target.value as NoticePriority | '')
                }
                aria-label="Filter notices by priority"
                className="rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
              >
                <option value="">All Priorities</option>
                {NOTICE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {formatEnumLabel(p)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredNotices.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No academic notices found.
              </p>
              <p className="text-xs text-[#64748B]">
                Publish an official announcement for students, faculty, or a
                specific batch.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredNotices.map((notice) => {
                const priorityTone = getPriorityTone(notice.priority);
                return (
                  <article key={notice.id} className="p-5 hover:bg-[#F8FAFC]">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#174A85]">
                            {notice.noticeCode}
                          </span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${priorityTone.className}`}
                          >
                            {priorityTone.label}
                          </span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">
                            ·
                          </span>
                          <span className="font-medium text-[#475569]">
                            Audience: {formatEnumLabel(notice.audience)}
                            {notice.batchCode ? ` (${notice.batchCode})` : ''}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[#0B1F3A]">
                          {notice.title}
                        </h3>
                      </div>

                      <div className="text-xs text-[#64748B] sm:text-right shrink-0 tabular-nums">
                        <p>Published {formatDateTime(notice.publishedAt)}</p>
                        {notice.expiresAt && (
                          <p className="mt-0.5">
                            Expires {formatDateTime(notice.expiresAt)}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="mt-2.5 text-sm leading-relaxed text-[#334155]">
                      {notice.body}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>
                          Posted by {notice.createdByLabel ?? 'Academic Desk'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            notice.isActive
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {notice.isActive ? 'Active on Notice Board' : 'Expired'}
                        </span>
                      </div>
                      {canManageNotices && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditNoticeModal(notice)}
                          aria-label={`Edit notice ${notice.noticeCode}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Edit
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* BATCH DETAIL DRAWER */}
      {(selectedBatchDetail || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1F3A]/50"
          role="dialog"
          aria-modal="true"
          aria-label="Batch Details"
        >
          <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#174A85]">
                  {selectedBatchDetail?.batchCode ?? 'Loading…'}
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-[#0B1F3A]">
                  {selectedBatchDetail?.batchName ?? 'Academic Batch Detail'}
                </h3>
                {selectedBatchDetail && (
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {formatEnumLabel(selectedBatchDetail.mode)} ·{' '}
                    {selectedBatchDetail.facultyName} ·{' '}
                    {selectedBatchDetail.classroomLabel ?? 'Campus Room TBD'}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canManageBatches && selectedBatchDetail && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleOpenEditBatchModal(selectedBatchDetail)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit Batch
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedBatchDetail(null)}
                  aria-label="Close batch details"
                  className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1F3A] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {detailLoading || !selectedBatchDetail ? (
              <div className="flex-1 p-8 text-center text-sm text-[#64748B]">
                Loading batch timetable and student roster…
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Status & Capacity Strip */}
                <div className="flex flex-col gap-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">
                      Seat Capacity & Schedule
                    </p>
                    <p className="text-sm font-semibold text-[#0B1F3A] tabular-nums">
                      {selectedBatchDetail.enrolledCount} /{' '}
                      {selectedBatchDetail.maxCapacity} seats filled (
                      {selectedBatchDetail.availableSeats} open)
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {selectedBatchDetail.startDate}
                      {selectedBatchDetail.endDate
                        ? ` to ${selectedBatchDetail.endDate}`
                        : ''}
                      {selectedBatchDetail.scheduleSummary
                        ? ` · ${selectedBatchDetail.scheduleSummary}`
                        : ''}
                    </p>
                  </div>

                  {canManageBatches && (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="drawer-batch-status"
                        className="text-xs font-semibold text-[#475569]"
                      >
                        Status
                      </label>
                      <select
                        id="drawer-batch-status"
                        value={selectedBatchDetail.status}
                        disabled={updatingStatus}
                        onChange={(e) =>
                          void handleBatchStatusChange(
                            selectedBatchDetail.id,
                            e.target.value as AcademicBatchStatus
                          )
                        }
                        className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A]"
                      >
                        {ACADEMIC_BATCH_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {formatEnumLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Weekly Timetable Slots */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#0B1F3A] inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                      Weekly Timetable ({selectedBatchDetail.timetableSlots.length})
                    </h4>
                  </div>

                  {selectedBatchDetail.timetableSlots.length === 0 ? (
                    <p className="rounded-md border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                      No weekly timetable slots configured for this batch yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#475569]">
                          <tr>
                            <th className="px-3 py-2.5">Day</th>
                            <th className="px-3 py-2.5">Time (IST)</th>
                            <th className="px-3 py-2.5">Topic / Room</th>
                            <th className="px-3 py-2.5">Faculty</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {selectedBatchDetail.timetableSlots.map((slot) => (
                            <tr key={slot.id}>
                              <td className="px-3 py-2.5 font-mono font-semibold text-[#174A85]">
                                {slot.dayOfWeek}
                              </td>
                              <td className="px-3 py-2.5 tabular-nums text-[#0B1F3A]">
                                {slot.startTime} – {slot.endTime}
                              </td>
                              <td className="px-3 py-2.5 text-[#0B1F3A]">
                                {slot.topicOrRoom}
                              </td>
                              <td className="px-3 py-2.5 text-[#475569]">
                                {slot.facultyName}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Assigned Students Roster */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-bold text-[#0B1F3A] inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                      Assigned Students ({selectedBatchDetail.students.length})
                    </h4>
                    {canManageBatches &&
                      selectedBatchDetail.status !== 'COMPLETED' &&
                      selectedBatchDetail.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={handleOpenAssignModal}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Assign / Transfer Student
                        </button>
                      )}
                  </div>

                  {selectedBatchDetail.students.length === 0 ? (
                    <p className="rounded-md border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                      No students are currently seated in this batch.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#475569]">
                          <tr>
                            <th className="px-3 py-2.5">Student</th>
                            <th className="px-3 py-2.5">Enrollment</th>
                            <th className="px-3 py-2.5">Attendance</th>
                            <th className="px-3 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {selectedBatchDetail.students.map((st) => (
                            <tr key={st.assignmentId}>
                              <td className="px-3 py-2.5">
                                <p className="font-semibold text-[#0B1F3A]">
                                  {st.studentName}
                                </p>
                                <p className="font-mono text-[11px] text-[#64748B]">
                                  {st.studentCode}
                                </p>
                              </td>
                              <td className="px-3 py-2.5">
                                <p className="font-mono text-[#0B1F3A]">
                                  {st.enrollmentCode}
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  {st.courseTitle}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 tabular-nums">
                                <p className="font-semibold text-[#0B1F3A]">
                                  {st.attendancePercent}%
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  {st.attendedSessions}/{st.totalSessions} sessions
                                </p>
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={
                                    st.status === 'ACTIVE'
                                      ? 'font-semibold text-emerald-700'
                                      : 'font-medium text-[#64748B]'
                                  }
                                >
                                  {formatEnumLabel(st.status)}
                                </span>
                                {st.transferNote && (
                                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                                    {st.transferNote}
                                  </p>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE BATCH MODAL */}
      {showCreateBatchModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Academic Batch"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Create Academic Batch & Timetable
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateBatchModal(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateBatchSubmit(e)}
              className="p-6 space-y-5"
            >
              {createBatchError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {createBatchError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="create-batch-name"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Batch Name *
                  </label>
                  <input
                    id="create-batch-name"
                    type="text"
                    required
                    minLength={3}
                    value={batchName}
                    onChange={(e) => setBatchName(e.target.value)}
                    placeholder="e.g. GST & TallyPrime Evening Lab Cohort"
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-batch-course"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Linked Course (Optional)
                  </label>
                  <select
                    id="create-batch-course"
                    value={batchCourseId}
                    onChange={(e) => setBatchCourseId(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    <option value="">General / Unlinked</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.courseCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="create-batch-mode"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Delivery Mode *
                  </label>
                  <select
                    id="create-batch-mode"
                    value={batchMode}
                    onChange={(e) =>
                      setBatchMode(e.target.value as AcademicBatchMode)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {ACADEMIC_BATCH_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="create-batch-faculty"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Lead Faculty *
                  </label>
                  <input
                    id="create-batch-faculty"
                    type="text"
                    required
                    minLength={2}
                    value={batchFaculty}
                    onChange={(e) => setBatchFaculty(e.target.value)}
                    placeholder="e.g. Ashish Verma"
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-batch-room"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Classroom / Virtual Room
                  </label>
                  <input
                    id="create-batch-room"
                    type="text"
                    value={batchClassroom}
                    onChange={(e) => setBatchClassroom(e.target.value)}
                    placeholder="e.g. Lab 02 · Varanasi Main Campus"
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-batch-capacity"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Max Seat Capacity *
                  </label>
                  <input
                    id="create-batch-capacity"
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={batchCapacity}
                    onChange={(e) => setBatchCapacity(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-batch-status"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Initial Status
                  </label>
                  <select
                    id="create-batch-status"
                    value={batchStatus}
                    onChange={(e) =>
                      setBatchStatus(e.target.value as AcademicBatchStatus)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {ACADEMIC_BATCH_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatEnumLabel(st)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="create-batch-start"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Start Date *
                  </label>
                  <input
                    id="create-batch-start"
                    type="date"
                    required
                    value={batchStartDate}
                    onChange={(e) => setBatchStartDate(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-batch-end"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    End Date (Optional)
                  </label>
                  <input
                    id="create-batch-end"
                    type="date"
                    value={batchEndDate}
                    onChange={(e) => setBatchEndDate(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="create-batch-summary"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Schedule Summary
                  </label>
                  <input
                    id="create-batch-summary"
                    type="text"
                    value={batchScheduleSummary}
                    onChange={(e) => setBatchScheduleSummary(e.target.value)}
                    placeholder="e.g. Mon / Wed / Fri · 17:00–19:00 IST"
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>
              </div>

              {/* Weekly Timetable Builder */}
              <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#0B1F3A]">
                    Weekly Timetable Slots
                  </p>
                  <button
                    type="button"
                    onClick={handleAddDraftSlot}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Slot
                  </button>
                </div>

                <div className="space-y-2">
                  {draftSlots.map((slot) => (
                    <div
                      key={slot.key}
                      className="grid grid-cols-1 gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-12"
                    >
                      <select
                        value={slot.dayOfWeek}
                        aria-label="Timetable day"
                        onChange={(e) =>
                          handleUpdateDraftSlot(slot.key, {
                            dayOfWeek: e.target.value as TimetableDayOfWeek,
                          })
                        }
                        className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs font-semibold text-[#0B1F3A]"
                      >
                        {TIMETABLE_DAYS_OF_WEEK.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>

                      <input
                        type="time"
                        value={slot.startTime}
                        aria-label="Slot start time"
                        onChange={(e) =>
                          handleUpdateDraftSlot(slot.key, {
                            startTime: e.target.value,
                          })
                        }
                        className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                      />

                      <input
                        type="time"
                        value={slot.endTime}
                        aria-label="Slot end time"
                        onChange={(e) =>
                          handleUpdateDraftSlot(slot.key, {
                            endTime: e.target.value,
                          })
                        }
                        className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                      />

                      <input
                        type="text"
                        value={slot.topicOrRoom}
                        aria-label="Slot topic or room"
                        onChange={(e) =>
                          handleUpdateDraftSlot(slot.key, {
                            topicOrRoom: e.target.value,
                          })
                        }
                        placeholder="Topic / Room"
                        className="sm:col-span-3 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                      />

                      <input
                        type="text"
                        value={slot.facultyName}
                        aria-label="Slot faculty"
                        onChange={(e) =>
                          handleUpdateDraftSlot(slot.key, {
                            facultyName: e.target.value,
                          })
                        }
                        placeholder="Faculty"
                        className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                      />

                      <div className="sm:col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftSlot(slot.key)}
                          aria-label="Remove timetable slot"
                          className="rounded p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateBatchModal(false)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createBatchSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {createBatchSubmitting ? 'Creating…' : 'Create Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN / TRANSFER STUDENT MODAL */}
      {showAssignModal && selectedBatchDetail && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1F3A]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Assign or Transfer Student"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Assign or Transfer Student
                </h3>
                <p className="text-xs text-[#64748B]">
                  Target batch: {selectedBatchDetail.batchCode} (
                  {selectedBatchDetail.availableSeats} seat
                  {selectedBatchDetail.availableSeats === 1 ? '' : 's'} left)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                aria-label="Close assignment modal"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAssignStudentSubmit(e)}
              className="p-6 space-y-4"
            >
              {assignError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {assignError}
                </div>
              )}

              <div>
                <label
                  htmlFor="assign-enrollment-select"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Student Enrollment *
                </label>
                <select
                  id="assign-enrollment-select"
                  required
                  value={assignEnrollmentId}
                  onChange={(e) => setAssignEnrollmentId(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                >
                  <option value="">Select enrolled student…</option>
                  {assignableAdmissions.map((adm) => (
                    <option key={adm.enrollment!.id} value={adm.enrollment!.id}>
                      {adm.studentName} ({adm.studentCode}) — {adm.courseTitle} [
                      {adm.enrollment!.enrollmentCode}]
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  If the enrollment is currently active in another batch, it
                  will be atomically transferred here.
                </p>
              </div>

              <div>
                <label
                  htmlFor="assign-date-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Effective Date
                </label>
                <input
                  id="assign-date-input"
                  type="date"
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="assign-transfer-note"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Assignment / Transfer Note
                </label>
                <input
                  id="assign-transfer-note"
                  type="text"
                  value={assignTransferNote}
                  onChange={(e) => setAssignTransferNote(e.target.value)}
                  placeholder="Optional reason for placement or cohort transfer"
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignSubmitting}
                  className="rounded-md bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] disabled:opacity-50 cursor-pointer"
                >
                  {assignSubmitting ? 'Assigning…' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PUBLISH NOTICE MODAL */}
      {showNoticeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Publish Academic Notice"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Publish Academic Notice
              </h3>
              <button
                type="button"
                onClick={() => setShowNoticeModal(false)}
                aria-label="Close notice modal"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handlePublishNoticeSubmit(e)}
              className="p-6 space-y-4"
            >
              {noticeFormError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {noticeFormError}
                </div>
              )}

              <div>
                <label
                  htmlFor="notice-title-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Notice Title *
                </label>
                <input
                  id="notice-title-input"
                  type="text"
                  required
                  minLength={3}
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="e.g. Holiday & Revised Practical Lab Timing"
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="notice-priority-select"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Priority *
                  </label>
                  <select
                    id="notice-priority-select"
                    value={noticePriority}
                    onChange={(e) =>
                      setNoticePriority(e.target.value as NoticePriority)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {NOTICE_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {formatEnumLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="notice-audience-select"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Target Audience *
                  </label>
                  <select
                    id="notice-audience-select"
                    value={noticeAudience}
                    onChange={(e) =>
                      setNoticeAudience(e.target.value as NoticeAudience)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {NOTICE_AUDIENCES.map((aud) => (
                      <option key={aud} value={aud}>
                        {formatEnumLabel(aud)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {noticeAudience === 'BATCH_SPECIFIC' && (
                <div>
                  <label
                    htmlFor="notice-batch-select"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Target Batch *
                  </label>
                  <select
                    id="notice-batch-select"
                    required
                    value={noticeBatchId}
                    onChange={(e) => setNoticeBatchId(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    <option value="">Select batch…</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchCode} — {b.batchName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="notice-expiry-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Expiry Date (Optional)
                </label>
                <input
                  id="notice-expiry-input"
                  type="date"
                  value={noticeExpiryDate}
                  onChange={(e) => setNoticeExpiryDate(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="notice-body-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Notice Details *
                </label>
                <textarea
                  id="notice-body-input"
                  required
                  minLength={5}
                  rows={4}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Write the official notice announcement…"
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setShowNoticeModal(false)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={noticeSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {noticeSubmitting ? 'Publishing…' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT BATCH MODAL */}
      {editingBatch && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-[#0B1F3A]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Academic Batch"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#174A85]">
                  {editingBatch.batchCode}
                </p>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Edit Academic Batch &amp; Timetable
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                aria-label="Close edit batch modal"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleEditBatchSubmit(e)}
              className="p-6 space-y-5"
            >
              {editBatchError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {editBatchError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-batch-name"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Batch Name *
                  </label>
                  <input
                    id="edit-batch-name"
                    type="text"
                    required
                    minLength={3}
                    value={editBatchName}
                    onChange={(e) => setEditBatchName(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-course"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Linked Course (Optional)
                  </label>
                  <select
                    id="edit-batch-course"
                    value={editBatchCourseId}
                    onChange={(e) => setEditBatchCourseId(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    <option value="">General / Unlinked</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.courseCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-mode"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Delivery Mode *
                  </label>
                  <select
                    id="edit-batch-mode"
                    value={editBatchMode}
                    onChange={(e) =>
                      setEditBatchMode(e.target.value as AcademicBatchMode)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {ACADEMIC_BATCH_MODES.map((m) => (
                      <option key={m} value={m}>
                        {formatEnumLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-faculty"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Lead Faculty *
                  </label>
                  <input
                    id="edit-batch-faculty"
                    type="text"
                    required
                    minLength={2}
                    value={editBatchFaculty}
                    onChange={(e) => setEditBatchFaculty(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-room"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Classroom / Virtual Room
                  </label>
                  <input
                    id="edit-batch-room"
                    type="text"
                    value={editBatchClassroom}
                    onChange={(e) => setEditBatchClassroom(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-capacity"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Max Seat Capacity * (Seated: {editingBatch.enrolledCount})
                  </label>
                  <input
                    id="edit-batch-capacity"
                    type="number"
                    required
                    min={Math.max(1, editingBatch.enrolledCount)}
                    max={500}
                    value={editBatchCapacity}
                    onChange={(e) => setEditBatchCapacity(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-status"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Batch Status
                  </label>
                  <select
                    id="edit-batch-status"
                    value={editBatchStatus}
                    onChange={(e) =>
                      setEditBatchStatus(e.target.value as AcademicBatchStatus)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {ACADEMIC_BATCH_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatEnumLabel(st)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-start"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Start Date *
                  </label>
                  <input
                    id="edit-batch-start"
                    type="date"
                    required
                    value={editBatchStartDate}
                    onChange={(e) => setEditBatchStartDate(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-batch-end"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    End Date (Optional)
                  </label>
                  <input
                    id="edit-batch-end"
                    type="date"
                    value={editBatchEndDate}
                    onChange={(e) => setEditBatchEndDate(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-batch-summary"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Schedule Summary
                  </label>
                  <input
                    id="edit-batch-summary"
                    type="text"
                    value={editBatchScheduleSummary}
                    onChange={(e) =>
                      setEditBatchScheduleSummary(e.target.value)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#0B1F3A]">
                    Weekly Timetable Slots
                  </p>
                  <button
                    type="button"
                    onClick={handleAddEditDraftSlot}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Slot
                  </button>
                </div>

                {editDraftSlots.length === 0 ? (
                  <p className="rounded-md border border-dashed border-[#CBD5E1] p-3 text-xs text-[#64748B]">
                    No timetable slots configured. Click &ldquo;Add Slot&rdquo; to
                    schedule weekly sessions.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {editDraftSlots.map((slot) => (
                      <div
                        key={slot.key}
                        className="grid grid-cols-1 gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-12"
                      >
                        <select
                          value={slot.dayOfWeek}
                          aria-label="Edit timetable day"
                          onChange={(e) =>
                            handleUpdateEditDraftSlot(slot.key, {
                              dayOfWeek: e.target.value as TimetableDayOfWeek,
                            })
                          }
                          className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs font-semibold text-[#0B1F3A]"
                        >
                          {TIMETABLE_DAYS_OF_WEEK.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>

                        <input
                          type="time"
                          value={slot.startTime}
                          aria-label="Edit slot start time"
                          onChange={(e) =>
                            handleUpdateEditDraftSlot(slot.key, {
                              startTime: e.target.value,
                            })
                          }
                          className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                        />

                        <input
                          type="time"
                          value={slot.endTime}
                          aria-label="Edit slot end time"
                          onChange={(e) =>
                            handleUpdateEditDraftSlot(slot.key, {
                              endTime: e.target.value,
                            })
                          }
                          className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs tabular-nums text-[#0B1F3A]"
                        />

                        <input
                          type="text"
                          value={slot.topicOrRoom}
                          aria-label="Edit slot topic or room"
                          onChange={(e) =>
                            handleUpdateEditDraftSlot(slot.key, {
                              topicOrRoom: e.target.value,
                            })
                          }
                          placeholder="Topic / Room"
                          className="sm:col-span-3 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                        />

                        <input
                          type="text"
                          value={slot.facultyName}
                          aria-label="Edit slot faculty"
                          onChange={(e) =>
                            handleUpdateEditDraftSlot(slot.key, {
                              facultyName: e.target.value,
                            })
                          }
                          placeholder="Faculty"
                          className="sm:col-span-2 rounded border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                        />

                        <div className="sm:col-span-1 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveEditDraftSlot(slot.key)}
                            aria-label="Remove edit timetable slot"
                            className="rounded p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingBatch(null)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBatchSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {editBatchSubmitting ? 'Saving…' : 'Save Batch Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT NOTICE MODAL */}
      {editingNotice && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-[#0B1F3A]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Academic Notice"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#174A85]">
                  {editingNotice.noticeCode}
                </p>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Edit Academic Notice
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingNotice(null)}
                aria-label="Close edit notice modal"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleEditNoticeSubmit(e)}
              className="p-6 space-y-4"
            >
              {editNoticeError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {editNoticeError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-notice-title-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Notice Title *
                </label>
                <input
                  id="edit-notice-title-input"
                  type="text"
                  required
                  minLength={3}
                  value={editNoticeTitle}
                  onChange={(e) => setEditNoticeTitle(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-notice-priority-select"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Priority *
                  </label>
                  <select
                    id="edit-notice-priority-select"
                    value={editNoticePriority}
                    onChange={(e) =>
                      setEditNoticePriority(e.target.value as NoticePriority)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {NOTICE_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {formatEnumLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-notice-audience-select"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Target Audience *
                  </label>
                  <select
                    id="edit-notice-audience-select"
                    value={editNoticeAudience}
                    onChange={(e) =>
                      setEditNoticeAudience(e.target.value as NoticeAudience)
                    }
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    {NOTICE_AUDIENCES.map((aud) => (
                      <option key={aud} value={aud}>
                        {formatEnumLabel(aud)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editNoticeAudience === 'BATCH_SPECIFIC' && (
                <div>
                  <label
                    htmlFor="edit-notice-batch-select"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Target Batch *
                  </label>
                  <select
                    id="edit-notice-batch-select"
                    required
                    value={editNoticeBatchId}
                    onChange={(e) => setEditNoticeBatchId(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                  >
                    <option value="">Select batch…</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchCode} — {b.batchName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-notice-expiry-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Expiry Date (Optional)
                </label>
                <input
                  id="edit-notice-expiry-input"
                  type="date"
                  value={editNoticeExpiryDate}
                  onChange={(e) => setEditNoticeExpiryDate(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-notice-body-input"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Notice Details *
                </label>
                <textarea
                  id="edit-notice-body-input"
                  required
                  minLength={5}
                  rows={4}
                  value={editNoticeBody}
                  onChange={(e) => setEditNoticeBody(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingNotice(null)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editNoticeSubmitting}
                  className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  {editNoticeSubmitting ? 'Saving…' : 'Save Notice Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
