import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  History,
  MessageSquarePlus,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Snowflake,
  ThermometerSun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { formatInr, listPublicCourses } from '../../services/courseService';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import {
  CRM_FOLLOWUP_CHANNELS,
  CRM_LEAD_PRIORITIES,
  CRM_LEAD_SOURCES,
  CRM_LEAD_STATUSES,
  CRM_LEAD_TEMPERATURES,
  DIGITAL_ACCESS_STATUSES,
  deriveDefaultLeadTemperature,
  formatCrmSourceLabel,
  type AdmissionDto,
  type CrmCounselorDto,
  type CrmDashboardKpisDto,
  type CrmDuplicateMatchDto,
  type CrmDuplicateMatchReason,
  type CrmFollowUpChannel,
  type CrmLeadDetailDto,
  type CrmLeadDto,
  type CrmLeadPriority,
  type CrmLeadSource,
  type CrmLeadStatus,
  type CrmLeadTemperature,
  type CrmWorkspaceTab,
  type DigitalAccessStatus,
} from '../types';
import { formatDateTime } from '../utils/formatters';

export interface AdminCrmDashboardPageProps {
  readonly navigate: (path: string) => void;
}

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function getStatusAccentClass(status: CrmLeadStatus): string {
  switch (status) {
    case 'NEW':
      return 'bg-[#F0F7FF] text-[#174A85] border-[#174A85]/25';
    case 'CONTACTED':
    case 'INTERESTED':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'FOLLOW_UP_REQUIRED':
    case 'COUNSELING_SCHEDULED':
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/35';
    case 'ADMISSION_IN_PROGRESS':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'CONVERTED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'NOT_INTERESTED':
    case 'LOST':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'ARCHIVED':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function getPriorityAccentClass(priority: CrmLeadPriority): string {
  switch (priority) {
    case 'HOT':
      return 'text-[#EA580C] font-bold';
    case 'HIGH':
      return 'text-[#174A85] font-semibold';
    case 'MEDIUM':
      return 'text-[#475569] font-medium';
    case 'LOW':
    default:
      return 'text-[#64748B]';
  }
}

function getTemperatureAccentClass(temperature: CrmLeadTemperature): string {
  switch (temperature) {
    case 'HOT':
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/40';
    case 'WARM':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'COLD':
    default:
      return 'bg-sky-50 text-sky-800 border-sky-200';
  }
}

function formatDuplicateReasonLabel(reason: CrmDuplicateMatchReason): string {
  switch (reason) {
    case 'PHONE':
      return 'Same Phone';
    case 'EMAIL':
      return 'Same Email';
    case 'NAME':
      return 'Same Name';
  }
}

const WORKSPACE_TABS: readonly {
  readonly key: CrmWorkspaceTab;
  readonly label: string;
  readonly kpiKey?: keyof CrmDashboardKpisDto;
}[] = [
  { key: 'all', label: 'All Leads', kpiKey: 'totalLeads' },
  { key: 'my_leads', label: 'My Leads', kpiKey: 'myLeads' },
  { key: 'today_followups', label: "Today's Follow-ups", kpiKey: 'todayFollowUps' },
  { key: 'overdue', label: 'Overdue Follow-ups', kpiKey: 'overdueFollowUps' },
  { key: 'hot_leads', label: 'Hot Leads', kpiKey: 'hotLeads' },
];

export function AdminCrmDashboardPage({ navigate }: AdminCrmDashboardPageProps) {
  const { hasPermission } = useAdminAuth();
  const courses = useMemo(() => listPublicCourses(), []);

  const canCreateLead = hasPermission('crm.leads.create');
  const canUpdateLead = hasPermission('crm.leads.update');
  const canAssignLead = hasPermission('crm.leads.assign');
  const canManageFollowUps = hasPermission('crm.followups.manage');
  const canConvertLead = hasPermission('crm.leads.convert');

  const [kpis, setKpis] = useState<CrmDashboardKpisDto | null>(null);
  const [counselors, setCounselors] = useState<readonly CrmCounselorDto[]>([]);
  const [leads, setLeads] = useState<readonly CrmLeadDto[]>([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Filters & Workspace Tab
  const [activeTab, setActiveTab] = useState<CrmWorkspaceTab>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CrmLeadStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<CrmLeadPriority | ''>('');
  const [temperatureFilter, setTemperatureFilter] = useState<CrmLeadTemperature | ''>('');
  const [sourceFilter, setSourceFilter] = useState<CrmLeadSource | ''>('');
  const [counselorFilter, setCounselorFilter] = useState('');

  // Create Lead Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newCourseSlug, setNewCourseSlug] = useState('');
  const [newMode, setNewMode] = useState<'Online' | 'Classroom' | 'Hybrid'>('Online');
  const [newSource, setNewSource] = useState<CrmLeadSource>('PHONE_CALL');
  const [newPriority, setNewPriority] = useState<CrmLeadPriority>('HIGH');
  const [newTemperature, setNewTemperature] = useState<CrmLeadTemperature>('WARM');
  const [newCounselorId, setNewCounselorId] = useState('');
  const [newNextFollowUp, setNewNextFollowUp] = useState('');
  const [newNextAction, setNewNextAction] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newRemarks, setNewRemarks] = useState('');
  const [duplicateMatches, setDuplicateMatches] = useState<readonly CrmDuplicateMatchDto[]>([]);

  // Lead Detail Drawer State
  const [selectedLead, setSelectedLead] = useState<CrmLeadDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [archiveSaving, setArchiveSaving] = useState(false);

  // Edit Lead Modal State
  const [editingLead, setEditingLead] = useState<CrmLeadDto | null>(null);
  const [editLeadName, setEditLeadName] = useState('');
  const [editLeadMobile, setEditLeadMobile] = useState('');
  const [editLeadEmail, setEditLeadEmail] = useState('');
  const [editLeadCity, setEditLeadCity] = useState('');
  const [editLeadQualification, setEditLeadQualification] = useState('');
  const [editLeadOrg, setEditLeadOrg] = useState('');
  const [editLeadCourseSlug, setEditLeadCourseSlug] = useState('');
  const [editLeadMode, setEditLeadMode] = useState<
    'Online' | 'Classroom' | 'Hybrid'
  >('Online');
  const [editLeadSource, setEditLeadSource] =
    useState<CrmLeadSource>('PHONE_CALL');
  const [editLeadPriority, setEditLeadPriority] =
    useState<CrmLeadPriority>('MEDIUM');
  const [editLeadTemperature, setEditLeadTemperature] =
    useState<CrmLeadTemperature>('WARM');
  const [editLeadCounselorId, setEditLeadCounselorId] = useState('');
  const [editLeadNextFollowUp, setEditLeadNextFollowUp] = useState('');
  const [editLeadNextAction, setEditLeadNextAction] = useState('');
  const [editLeadMessage, setEditLeadMessage] = useState('');
  const [editLeadRemarks, setEditLeadRemarks] = useState('');
  const [editLeadSubmitting, setEditLeadSubmitting] = useState(false);
  const [editLeadError, setEditLeadError] = useState<string | null>(null);

  // Drawer Action: Counselor Assignment
  const [assignCounselorId, setAssignCounselorId] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  // Drawer Action: Status Transition
  const [nextStatus, setNextStatus] = useState<CrmLeadStatus>('CONTACTED');
  const [statusReason, setStatusReason] = useState('');
  const [statusNextFollowUp, setStatusNextFollowUp] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Drawer Action: Log Follow-Up
  const [fuChannel, setFuChannel] = useState<CrmFollowUpChannel>('CALL');
  const [fuSummary, setFuSummary] = useState('');
  const [fuOutcome, setFuOutcome] = useState('');
  const [fuNextAt, setFuNextAt] = useState('');
  const [fuNextAction, setFuNextAction] = useState('');
  const [fuSaving, setFuSaving] = useState(false);
  const [fuError, setFuError] = useState<string | null>(null);

  // Convert to Admission Modal State
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertSaving, setConvertSaving] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [convertedResult, setConvertedResult] = useState<AdmissionDto | null>(null);
  const [convCourseSlug, setConvCourseSlug] = useState('');
  const [convMode, setConvMode] = useState<'Online' | 'Classroom' | 'Hybrid'>('Online');
  const [convBatchCode, setConvBatchCode] = useState('');
  const [convCampus, setConvCampus] = useState('Varanasi Main Campus');
  const [convOnlineFee, setConvOnlineFee] = useState('');
  const [convClassroomOpted, setConvClassroomOpted] = useState(false);
  const [convClassroomFee, setConvClassroomFee] = useState('');
  const [convDiscount, setConvDiscount] = useState('0');
  const [convDigitalStatus, setConvDigitalStatus] =
    useState<DigitalAccessStatus>('PENDING_ACTIVATION');
  const [convDigitalMonths, setConvDigitalMonths] = useState('12');
  const [convPaymentNote, setConvPaymentNote] = useState('');
  const [convRemarks, setConvRemarks] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [kpiRes, counselorRes, leadsRes] = await Promise.all([
        adminApi.getCrmKpis(),
        adminApi.listCrmCounselors(),
        adminApi.listCrmLeads({
          tab: activeTab,
          search: search.trim() || undefined,
          status: statusFilter,
          priority: priorityFilter,
          temperature: temperatureFilter,
          source: sourceFilter,
          assignedCounselorId: counselorFilter || undefined,
          page: 1,
          pageSize: 50,
        }),
      ]);
      setKpis(kpiRes.kpis);
      setCounselors(counselorRes.counselors);
      setLeads(leadsRes.items);
      setTotalLeads(leadsRes.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CRM workspace.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search, statusFilter, priorityFilter, temperatureFilter, sourceFilter, counselorFilter]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Live non-blocking duplicate lead check while creating a lead (debounced, silent until matches exist)
  useEffect(() => {
    if (!createOpen) {
      setDuplicateMatches([]);
      return;
    }
    const digits = newMobile.replace(/\D/g, '');
    const emailTrim = newEmail.trim();
    const nameTrim = newName.trim();
    if (digits.length < 10 && !emailTrim.includes('@') && nameTrim.length < 3) {
      setDuplicateMatches([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await adminApi.checkCrmDuplicateLeads({
          mobile: digits.length >= 10 ? digits : undefined,
          email: emailTrim.includes('@') ? emailTrim : undefined,
          fullName: nameTrim.length >= 3 ? nameTrim : undefined,
        });
        if (!cancelled) {
          setDuplicateMatches(res.matches);
        }
      } catch {
        if (!cancelled) {
          setDuplicateMatches([]);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [createOpen, newMobile, newEmail, newName]);

  // Highlight rows in current view that share a phone number or email with another visible lead
  const duplicateRowIds = useMemo(() => {
    const phoneMap = new Map<string, string[]>();
    const emailMap = new Map<string, string[]>();
    for (const lead of leads) {
      const digits = lead.mobile.replace(/\D/g, '').slice(-10);
      if (digits.length === 10) {
        phoneMap.set(digits, [...(phoneMap.get(digits) ?? []), lead.id]);
      }
      const em = (lead.email ?? '').trim().toLowerCase();
      if (em.includes('@')) {
        emailMap.set(em, [...(emailMap.get(em) ?? []), lead.id]);
      }
    }
    const dupIds = new Set<string>();
    for (const ids of phoneMap.values()) {
      if (ids.length > 1) ids.forEach((id) => dupIds.add(id));
    }
    for (const ids of emailMap.values()) {
      if (ids.length > 1) ids.forEach((id) => dupIds.add(id));
    }
    return dupIds;
  }, [leads]);

  const openLeadDetail = useCallback(async (leadId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setStatusError(null);
    setFuError(null);
    try {
      const { lead } = await adminApi.getCrmLeadDetail(leadId);
      setSelectedLead(lead);
      setAssignCounselorId(lead.assignedCounselorId ?? '');
      setNextStatus(lead.status);
      setStatusReason('');
      setStatusNextFollowUp('');
      setFuSummary('');
      setFuOutcome('');
      setFuNextAt('');
      setFuNextAction(lead.nextAction ?? '');
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to load lead details.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleCreateLead = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const digits = newMobile.replace(/\D/g, '').slice(-10);
    if (newName.trim().length < 2) {
      setCreateError('Please enter the lead full name (minimum 2 characters).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setCreateError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    const matchedCourse = courses.find((c) => c.slug === newCourseSlug);
    setCreateSubmitting(true);
    try {
      const { lead } = await adminApi.createCrmLead({
        fullName: newName.trim(),
        mobile: digits,
        email: newEmail.trim() || null,
        cityOrArea: newCity.trim() || null,
        courseSlug: matchedCourse?.slug ?? null,
        courseTitle: matchedCourse?.name ?? null,
        learningMode: newMode,
        source: newSource,
        priority: newPriority,
        temperature: newTemperature,
        assignedCounselorId: newCounselorId || null,
        nextFollowUpAt: newNextFollowUp ? new Date(newNextFollowUp).toISOString() : null,
        nextAction: newNextAction.trim() || null,
        message: newMessage.trim() || null,
        remarks: newRemarks.trim() || null,
      });
      setCreateOpen(false);
      setNewName('');
      setNewMobile('');
      setNewEmail('');
      setNewCity('');
      setNewCourseSlug('');
      setNewTemperature('WARM');
      setNewNextAction('');
      setNewMessage('');
      setNewRemarks('');
      setNewNextFollowUp('');
      setDuplicateMatches([]);
      setBannerSuccess(`Lead ${lead.leadRef} (${lead.fullName}) created in CRM.`);
      await loadWorkspace();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create lead.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const openEditLeadModal = (lead: CrmLeadDto) => {
    setEditingLead(lead);
    setEditLeadName(lead.fullName);
    setEditLeadMobile(lead.mobile);
    setEditLeadEmail(lead.email ?? '');
    setEditLeadCity(lead.cityOrArea ?? '');
    setEditLeadQualification(lead.qualification ?? '');
    setEditLeadOrg(lead.organizationName ?? '');
    setEditLeadCourseSlug(lead.courseSlug ?? '');
    setEditLeadMode(
      lead.learningMode === 'Classroom' || lead.learningMode === 'Hybrid'
        ? lead.learningMode
        : 'Online'
    );
    setEditLeadSource(lead.source);
    setEditLeadPriority(lead.priority);
    setEditLeadTemperature(
      lead.temperature ?? deriveDefaultLeadTemperature(lead.priority)
    );
    setEditLeadCounselorId(lead.assignedCounselorId ?? '');
    setEditLeadNextFollowUp(
      lead.nextFollowUpAt
        ? new Date(lead.nextFollowUpAt).toISOString().slice(0, 16)
        : ''
    );
    setEditLeadNextAction(lead.nextAction ?? '');
    setEditLeadMessage(lead.message ?? '');
    setEditLeadRemarks(lead.remarks ?? '');
    setEditLeadError(null);
  };

  const handleUpdateLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    setEditLeadError(null);

    if (editLeadName.trim().length < 2) {
      setEditLeadError('Lead full name must be at least 2 characters.');
      return;
    }
    const digits = editLeadMobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setEditLeadError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    const matchedCourse = courses.find((c) => c.slug === editLeadCourseSlug);
    setEditLeadSubmitting(true);
    try {
      const { lead } = await adminApi.updateCrmLead(editingLead.id, {
        fullName: editLeadName.trim(),
        mobile: digits,
        email: editLeadEmail.trim() || null,
        cityOrArea: editLeadCity.trim() || null,
        qualification: editLeadQualification.trim() || null,
        organizationName: editLeadOrg.trim() || null,
        courseSlug: matchedCourse?.slug ?? null,
        courseTitle: matchedCourse?.name ?? null,
        learningMode: editLeadMode,
        source: editLeadSource,
        priority: editLeadPriority,
        temperature: editLeadTemperature,
        assignedCounselorId: editLeadCounselorId || null,
        nextFollowUpAt: editLeadNextFollowUp
          ? new Date(editLeadNextFollowUp).toISOString()
          : null,
        nextAction: editLeadNextAction.trim() || null,
        message: editLeadMessage.trim() || null,
        remarks: editLeadRemarks.trim() || null,
      });
      setEditingLead(null);
      setBannerSuccess(`Updated lead ${lead.leadRef} (${lead.fullName}).`);
      if (selectedLead?.id === lead.id) {
        await openLeadDetail(lead.id);
      }
      await loadWorkspace();
    } catch (err) {
      setEditLeadError(
        err instanceof Error ? err.message : 'Unable to update lead details.'
      );
    } finally {
      setEditLeadSubmitting(false);
    }
  };

  const handleAssignCounselor = async () => {
    if (!selectedLead) return;
    setAssignSaving(true);
    setDetailError(null);
    try {
      await adminApi.assignCrmLead(selectedLead.id, assignCounselorId || null);
      await openLeadDetail(selectedLead.id);
      await loadWorkspace();
      setBannerSuccess(`Updated counselor assignment for ${selectedLead.leadRef}.`);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to assign counselor.');
    } finally {
      setAssignSaving(false);
    }
  };

  const handleArchiveOrRestoreLead = async () => {
    if (!selectedLead) return;
    setArchiveSaving(true);
    setDetailError(null);
    const isArchived = selectedLead.status === 'ARCHIVED';
    const targetStatus: CrmLeadStatus = isArchived ? 'FOLLOW_UP_REQUIRED' : 'ARCHIVED';
    try {
      await adminApi.transitionCrmLeadStatus(selectedLead.id, {
        nextStatus: targetStatus,
        reason: isArchived
          ? 'Restored lead from archive to active pipeline'
          : 'Archived lead by counselor',
      });
      await openLeadDetail(selectedLead.id);
      await loadWorkspace();
      setBannerSuccess(
        isArchived
          ? `Lead ${selectedLead.leadRef} restored to active follow-up pipeline.`
          : `Lead ${selectedLead.leadRef} archived.`
      );
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to update archive status.');
    } finally {
      setArchiveSaving(false);
    }
  };

  const handleTransitionStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    setStatusError(null);

    const requiresReason = nextStatus === 'LOST' || nextStatus === 'NOT_INTERESTED';
    if (requiresReason && statusReason.trim().length < 5) {
      setStatusError(
        'A closure reason (at least 5 characters) is mandatory when marking a lead LOST or NOT_INTERESTED.'
      );
      return;
    }

    setStatusSaving(true);
    try {
      await adminApi.transitionCrmLeadStatus(selectedLead.id, {
        nextStatus,
        reason: statusReason.trim() || null,
        nextFollowUpAt: statusNextFollowUp
          ? new Date(statusNextFollowUp).toISOString()
          : undefined,
      });
      await openLeadDetail(selectedLead.id);
      await loadWorkspace();
      setBannerSuccess(
        `Lead ${selectedLead.leadRef} transitioned to ${formatEnumLabel(nextStatus)}.`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setStatusSaving(false);
    }
  };

  const handleLogFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    setFuError(null);
    if (fuSummary.trim().length < 3) {
      setFuError('Please enter a follow-up summary (at least 3 characters).');
      return;
    }

    setFuSaving(true);
    try {
      await adminApi.logCrmFollowUp(selectedLead.id, {
        channel: fuChannel,
        summary: fuSummary.trim(),
        outcome: fuOutcome.trim() || null,
        nextFollowUpAt: fuNextAt ? new Date(fuNextAt).toISOString() : null,
        nextAction: fuNextAction.trim() || null,
      });
      await openLeadDetail(selectedLead.id);
      await loadWorkspace();
      setBannerSuccess(`Logged ${formatEnumLabel(fuChannel)} follow-up for ${selectedLead.leadRef}.`);
    } catch (err) {
      setFuError(err instanceof Error ? err.message : 'Unable to log follow-up.');
    } finally {
      setFuSaving(false);
    }
  };

  const openConvertModal = (lead: CrmLeadDetailDto) => {
    const matched =
      courses.find((c) => c.slug === lead.courseSlug) ?? courses[0];
    setConvCourseSlug(matched?.slug ?? '');
    const mode =
      lead.learningMode === 'Classroom' || lead.learningMode === 'Hybrid'
        ? lead.learningMode
        : 'Online';
    setConvMode(mode);
    setConvBatchCode('');
    setConvCampus('Varanasi Main Campus');
    setConvOnlineFee(
      matched?.commercial.onlineCourseFeeInr != null
        ? String(matched.commercial.onlineCourseFeeInr)
        : ''
    );
    const opted = mode === 'Classroom' || mode === 'Hybrid';
    setConvClassroomOpted(opted);
    setConvClassroomFee(
      opted && matched?.commercial.optionalClassroom?.totalClassroomFeeInr != null
        ? String(matched.commercial.optionalClassroom.totalClassroomFeeInr)
        : ''
    );
    setConvDiscount('0');
    setConvDigitalStatus('PENDING_ACTIVATION');
    setConvDigitalMonths(
      matched?.digitalAccess.totalAccessMonths != null
        ? String(matched.digitalAccess.totalAccessMonths)
        : '12'
    );
    setConvPaymentNote('');
    setConvRemarks('');
    setConvertError(null);
    setConvertedResult(null);
    setConvertOpen(true);
  };

  const handleConvertCourseChange = (slug: string) => {
    setConvCourseSlug(slug);
    const matched = courses.find((c) => c.slug === slug);
    if (matched) {
      setConvOnlineFee(
        matched.commercial.onlineCourseFeeInr != null
          ? String(matched.commercial.onlineCourseFeeInr)
          : ''
      );
      if (convClassroomOpted && matched.commercial.optionalClassroom?.totalClassroomFeeInr != null) {
        setConvClassroomFee(String(matched.commercial.optionalClassroom.totalClassroomFeeInr));
      }
      if (matched.digitalAccess.totalAccessMonths != null) {
        setConvDigitalMonths(String(matched.digitalAccess.totalAccessMonths));
      }
    }
  };

  const computedConvertNet = useMemo(() => {
    const online = convOnlineFee.trim() !== '' ? Number(convOnlineFee) : 0;
    const classroom =
      convClassroomOpted && convClassroomFee.trim() !== ''
        ? Number(convClassroomFee)
        : 0;
    const discount = convDiscount.trim() !== '' ? Number(convDiscount) : 0;
    if (!Number.isFinite(online) || !Number.isFinite(classroom) || !Number.isFinite(discount)) {
      return null;
    }
    if (convOnlineFee.trim() === '' && (!convClassroomOpted || convClassroomFee.trim() === '')) {
      return null;
    }
    return Math.max(0, online + classroom - discount);
  }, [convOnlineFee, convClassroomOpted, convClassroomFee, convDiscount]);

  const handleConvertSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    setConvertError(null);
    const matched = courses.find((c) => c.slug === convCourseSlug);
    if (!matched) {
      setConvertError('Please select an official course for this admission.');
      return;
    }

    setConvertSaving(true);
    try {
      const { admission } = await adminApi.convertCrmLeadToAdmission(selectedLead.id, {
        courseSlug: matched.slug,
        courseTitle: matched.name,
        learningMode: convMode,
        batchCode: convBatchCode.trim() || null,
        campusLocation: convClassroomOpted ? convCampus.trim() || null : null,
        onlineFeeInr: convOnlineFee.trim() !== '' ? Number(convOnlineFee) : null,
        optionalClassroomOpted: convClassroomOpted,
        optionalClassroomFeeInr:
          convClassroomOpted && convClassroomFee.trim() !== ''
            ? Number(convClassroomFee)
            : null,
        discountInr: convDiscount.trim() !== '' ? Number(convDiscount) : 0,
        paymentSummaryNote: convPaymentNote.trim() || null,
        digitalAccessStatus: convDigitalStatus,
        digitalAccessMonths:
          convDigitalMonths.trim() !== '' ? Number(convDigitalMonths) : null,
        remarks: convRemarks.trim() || null,
      });
      setConvertedResult(admission);
      setBannerSuccess(
        `Converted ${selectedLead.leadRef} to Admission ${admission.admissionNumber} (${admission.studentCode}).`
      );
      await openLeadDetail(selectedLead.id);
      await loadWorkspace();
    } catch (err) {
      setConvertError(err instanceof Error ? err.message : 'Unable to convert lead to admission.');
    } finally {
      setConvertSaving(false);
    }
  };

  const isOverdue = (lead: CrmLeadDto): boolean => {
    if (!lead.nextFollowUpAt) return false;
    if (
      lead.status === 'CONVERTED' ||
      lead.status === 'LOST' ||
      lead.status === 'NOT_INTERESTED' ||
      lead.status === 'ARCHIVED'
    ) {
      return false;
    }
    return new Date(lead.nextFollowUpAt).getTime() < Date.now();
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
      statusFilter ||
      priorityFilter ||
      temperatureFilter ||
      sourceFilter ||
      counselorFilter
  );

  const clearAllFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setTemperatureFilter('');
    setSourceFilter('');
    setCounselorFilter('');
  };

  const unifiedTimeline = useMemo(() => {
    if (!selectedLead) return [];
    type TimelineItem =
      | {
          readonly kind: 'INTERACTION';
          readonly id: string;
          readonly createdAt: string;
          readonly actorLabel: string;
          readonly badgeLabel: string;
          readonly summary: string;
          readonly outcome: string | null;
          readonly nextFollowUpAt: string | null;
        }
      | {
          readonly kind: 'STATUS';
          readonly id: string;
          readonly createdAt: string;
          readonly actorLabel: string;
          readonly badgeLabel: string;
          readonly summary: string;
          readonly reason: string | null;
        };

    const items: TimelineItem[] = [
      ...selectedLead.followUps.map((fu) => ({
        kind: 'INTERACTION' as const,
        id: `fu-${fu.id}`,
        createdAt: fu.createdAt,
        actorLabel: fu.counselorLabel || 'Counselor',
        badgeLabel: formatEnumLabel(fu.channel),
        summary: fu.summary,
        outcome: fu.outcome,
        nextFollowUpAt: fu.nextFollowUpAt,
      })),
      ...selectedLead.statusHistory.map((h) => ({
        kind: 'STATUS' as const,
        id: `st-${h.id}`,
        createdAt: h.createdAt,
        actorLabel: h.changedByLabel || 'System',
        badgeLabel: 'Status Change',
        summary: `${h.previousStatus ? formatEnumLabel(h.previousStatus) : 'Created'} → ${formatEnumLabel(h.nextStatus)}`,
        reason: h.reason,
      })),
    ];

    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [selectedLead]);

  return (
    <div className="space-y-6 ee-reveal">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
            Phase 3.0 · Admissions CRM &amp; Counselor Workspace
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-[#0B1F3A]">
            Leads Pipeline &amp; Follow-Up Management
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Track website enquiries, Career Assessment leads, follow-up schedules, and convert
            qualified leads into official admissions with separate Online &amp; Optional Classroom
            fee records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/admissions')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#174A85]/30 bg-[#F0F7FF] px-3.5 py-2 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white transition-colors cursor-pointer"
          >
            Admissions Register
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {canCreateLead && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ee-btn-orange"
            >
              <Plus className="h-4 w-4" />
              New Lead
            </button>
          )}
        </div>
      </div>

      {bannerSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            {bannerSuccess}
          </span>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Metrics Row — Crisp white cards with colored top accent borders */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          {
            label: 'Total Leads',
            value: kpis?.totalLeads ?? 0,
            sub: `${kpis?.newLeads ?? 0} new`,
            accent: 'border-t-[#174A85]',
            icon: Users,
          },
          {
            label: 'My Leads',
            value: kpis?.myLeads ?? 0,
            sub: 'Assigned to you',
            accent: 'border-t-[#1E5BB0]',
            icon: UserCheck,
          },
          {
            label: "Today's Follow-ups",
            value: kpis?.todayFollowUps ?? 0,
            sub: 'Scheduled today',
            accent: 'border-t-[#F97316]',
            icon: CalendarClock,
          },
          {
            label: 'Overdue',
            value: kpis?.overdueFollowUps ?? 0,
            sub: 'Action required',
            accent: 'border-t-rose-500',
            icon: AlertCircle,
          },
          {
            label: 'Hot Leads',
            value: kpis?.hotLeads ?? 0,
            sub: 'High intent',
            accent: 'border-t-amber-500',
            icon: Flame,
          },
          {
            label: 'Converted',
            value: kpis?.convertedLeads ?? 0,
            sub: `${kpis?.conversionRatePercent ?? 0}% rate`,
            accent: 'border-t-emerald-600',
            icon: CheckCircle2,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-xl border border-[#E2E8F0] border-t-2 ${card.accent} bg-white p-4 shadow-sm`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {card.label}
                </p>
                <Icon className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">
                {card.value}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Pipeline Stage & Temperature Breakdown Strip */}
      {kpis && (kpis.pipelineCounts || kpis.temperatureCounts) && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
              Pipeline Stage &amp; Lead Temperature Breakdown
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {kpis.temperatureCounts &&
                CRM_LEAD_TEMPERATURES.map((temp) => {
                  const active = temperatureFilter === temp;
                  const count = kpis.temperatureCounts?.[temp] ?? 0;
                  return (
                    <button
                      key={temp}
                      type="button"
                      onClick={() => {
                        setActiveTab('all');
                        setTemperatureFilter(active ? '' : temp);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                          : getTemperatureAccentClass(temp)
                      }`}
                    >
                      {temp === 'HOT' ? (
                        <Flame className="h-3 w-3" aria-hidden="true" />
                      ) : temp === 'WARM' ? (
                        <ThermometerSun className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Snowflake className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{formatEnumLabel(temp)}</span>
                      <span className="font-mono tabular-nums">({count})</span>
                    </button>
                  );
                })}
            </div>
          </div>

          {kpis.pipelineCounts && (
            <div className="flex flex-wrap items-center gap-1.5">
              {CRM_LEAD_STATUSES.map((st) => {
                const count = kpis.pipelineCounts?.[st] ?? 0;
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setActiveTab('all');
                      setStatusFilter(active ? '' : st);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#174A85] bg-[#174A85] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#174A85]/40 hover:bg-[#F0F7FF]'
                    }`}
                  >
                    <span>{formatEnumLabel(st)}</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        active ? 'text-white' : 'text-[#174A85]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Counselor Workspace Tabs + Filter Bar + Leads Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        {/* Counselor Workspace Tabs */}
        <div
          role="tablist"
          aria-label="Counselor Workspace Views"
          className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 pt-3"
        >
          {WORKSPACE_TABS.map((tab) => {
            const active = activeTab === tab.key;
            const count = tab.kpiKey && kpis ? kpis[tab.kpiKey] : null;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-t-lg px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'border-[#F97316] bg-white text-[#0B1F3A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
                }`}
              >
                <span>{tab.label}</span>
                {typeof count === 'number' && (
                  <span className="font-mono text-[11px] tabular-nums text-[#174A85]">
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Filters */}
        <div className="space-y-2.5 border-b border-[#E2E8F0] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search lead ref, name, mobile, course, next action…"
                aria-label="Search CRM leads"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-xs text-[#0B1F3A] placeholder:text-[#64748B] focus:border-[#174A85]"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CrmLeadStatus | '')}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="">All Statuses</option>
              {CRM_LEAD_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {formatEnumLabel(st)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as CrmLeadPriority | '')}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="">All Priorities</option>
              {CRM_LEAD_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {formatEnumLabel(p)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by temperature"
              value={temperatureFilter}
              onChange={(e) => setTemperatureFilter(e.target.value as CrmLeadTemperature | '')}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="">All Temperatures</option>
              {CRM_LEAD_TEMPERATURES.map((temp) => (
                <option key={temp} value={temp}>
                  {formatEnumLabel(temp)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as CrmLeadSource | '')}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="">All Sources</option>
              {CRM_LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {formatCrmSourceLabel(src)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by counselor"
              value={counselorFilter}
              onChange={(e) => setCounselorFilter(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
            >
              <option value="">All Counselors</option>
              {counselors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName || c.email}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          )}
        </div>

        {/* Leads Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#64748B]" aria-busy="true">
              Loading CRM pipeline…
            </div>
          ) : leads.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No leads match the current view
              </p>
              <p className="text-xs text-[#64748B]">
                Adjust your workspace tab or filters, or add a new lead directly.
              </p>
            </div>
          ) : (
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Lead Ref &amp; Student</th>
                  <th className="px-4 py-3">Course &amp; Mode</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status &amp; Classification</th>
                  <th className="px-4 py-3">Counselor</th>
                  <th className="px-4 py-3">Next Follow-Up &amp; Action</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {leads.map((lead) => {
                  const overdue = isOverdue(lead);
                  const temp = lead.temperature ?? deriveDefaultLeadTemperature(lead.priority);
                  const isPotentialDuplicate = duplicateRowIds.has(lead.id);
                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-mono text-[11px] font-semibold text-[#174A85]">
                            {lead.leadRef}
                          </p>
                          {isPotentialDuplicate && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                              Possible Duplicate
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm font-bold text-[#0B1F3A]">
                          {lead.fullName}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          +91 {lead.mobile}
                          {lead.cityOrArea ? ` · ${lead.cityOrArea}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-[#0B1F3A]">
                          {lead.courseTitle || 'General Counselling'}
                        </p>
                        <p className="mt-0.5 text-[#64748B]">{lead.learningMode}</p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-medium text-[#0B1F3A]">
                          {formatCrmSourceLabel(lead.source)}
                        </p>
                        {lead.utmSource && (
                          <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                            utm: {lead.utmSource}
                            {lead.utmCampaign ? ` / ${lead.utmCampaign}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusAccentClass(
                              lead.status
                            )}`}
                          >
                            {formatEnumLabel(lead.status)}
                          </span>
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getTemperatureAccentClass(
                              temp
                            )}`}
                          >
                            {formatEnumLabel(temp)}
                          </span>
                        </div>
                        <p className={`text-[11px] ${getPriorityAccentClass(lead.priority)}`}>
                          {formatEnumLabel(lead.priority)} Priority
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-[#334155]">
                        {lead.assignedCounselorLabel || (
                          <span className="text-[#94A3B8]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        {lead.nextFollowUpAt ? (
                          <div>
                            <p
                              className={`font-mono text-[11px] tabular-nums ${
                                overdue
                                  ? 'font-bold text-rose-700'
                                  : 'font-medium text-[#0B1F3A]'
                              }`}
                            >
                              {formatDateTime(lead.nextFollowUpAt)}
                            </p>
                            {overdue && (
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-600">
                                Overdue
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                        {lead.nextAction && (
                          <p className="mt-1 max-w-[210px] truncate text-[11px] text-[#475569]" title={lead.nextAction}>
                            Next: {lead.nextAction}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canUpdateLead && (
                            <button
                              type="button"
                              onClick={() => openEditLeadModal(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openLeadDetail(lead.id)}
                            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:border-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                          >
                            Manage
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#64748B] flex items-center justify-between">
          <span>
            Showing <strong className="text-[#0B1F3A]">{leads.length}</strong> of{' '}
            <strong className="text-[#0B1F3A]">{totalLeads}</strong> leads
          </span>
          <span>Server-authoritative CRM · RBAC enforced</span>
        </div>
      </div>

      {/* CREATE LEAD MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 overflow-y-auto ee-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Create CRM Lead"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden my-auto ee-modal-panel">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
                  New Admissions Enquiry
                </p>
                <h3 className="text-base font-bold">Create CRM Lead</h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create lead modal"
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="p-5 space-y-4 text-xs">
              {createError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-medium"
                >
                  {createError}
                </div>
              )}

              {/* Non-Blocking Duplicate Lead Detection Warning (rendered only when actual matches exist) */}
              {duplicateMatches.length > 0 && (
                <div
                  role="status"
                  aria-label="Potential duplicate leads warning"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2 text-amber-950"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-xs text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        {`Potential Duplicate Lead${duplicateMatches.length > 1 ? 's' : ''} Detected (${duplicateMatches.length})`}
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                      Warning Only — Save Still Allowed
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {duplicateMatches.map((dup) => (
                      <li
                        key={dup.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-white px-2.5 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0B1F3A]">
                            {dup.fullName}{' '}
                            <span className="font-mono text-[#174A85]">({dup.leadRef})</span>
                          </p>
                          <p className="text-[#475569] font-mono tabular-nums">
                            +91 {dup.mobile}
                            {dup.email ? ` · ${dup.email}` : ''} · {formatEnumLabel(dup.status)}
                            {dup.courseTitle ? ` · ${dup.courseTitle}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {dup.matchedReasons.map((reason) => (
                            <span
                              key={reason}
                              className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900"
                            >
                              {formatDuplicateReasonLabel(reason)}
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setCreateOpen(false);
                              void openLeadDetail(dup.id);
                            }}
                            className="rounded border border-[#174A85]/30 bg-[#F0F7FF] px-2 py-0.5 text-[10px] font-bold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
                          >
                            View Existing
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Student Full Name *</span>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Rahul Verma"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Mobile Number (10 digits) *</span>
                  <input
                    type="tel"
                    required
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value)}
                    placeholder="9839123456"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Email (Optional)</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">City / Area</span>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="Varanasi, UP"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Course Interest</span>
                  <select
                    value={newCourseSlug}
                    onChange={(e) => setNewCourseSlug(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="">General Admission / Counselling</option>
                    {courses.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Learning Mode</span>
                  <select
                    value={newMode}
                    onChange={(e) =>
                      setNewMode(e.target.value as 'Online' | 'Classroom' | 'Hybrid')
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="Online">Online</option>
                    <option value="Classroom">Classroom (Optional Separate Fee)</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Lead Source</span>
                  <select
                    aria-label="New lead source"
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value as CrmLeadSource)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {CRM_LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {formatCrmSourceLabel(src)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Priority</span>
                  <select
                    aria-label="New lead priority"
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as CrmLeadPriority)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {CRM_LEAD_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {formatEnumLabel(p)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Lead Temperature</span>
                  <select
                    aria-label="New lead temperature"
                    value={newTemperature}
                    onChange={(e) => setNewTemperature(e.target.value as CrmLeadTemperature)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {CRM_LEAD_TEMPERATURES.map((temp) => (
                      <option key={temp} value={temp}>
                        {formatEnumLabel(temp)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Assign Counselor</span>
                  <select
                    aria-label="New lead counselor"
                    value={newCounselorId}
                    onChange={(e) => setNewCounselorId(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="">Default (Current Admin)</option>
                    {counselors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName || c.email}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Next Follow-Up Date</span>
                  <input
                    type="datetime-local"
                    aria-label="New lead follow-up date"
                    value={newNextFollowUp}
                    onChange={(e) => setNewNextFollowUp(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Next Action</span>
                  <input
                    type="text"
                    aria-label="New lead next action"
                    value={newNextAction}
                    onChange={(e) => setNewNextAction(e.target.value)}
                    placeholder="e.g., Share fee brochure & book demo"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Notes / Enquiry Details</span>
                  <textarea
                    rows={2}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Preferred batch timing, fee questions, or background..."
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Counselor Remarks</span>
                  <textarea
                    rows={2}
                    aria-label="New lead remarks"
                    value={newRemarks}
                    onChange={(e) => setNewRemarks(e.target.value)}
                    placeholder="Internal counseling remarks or follow-up preferences..."
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="rounded-lg px-5 py-2 text-xs font-bold cursor-pointer ee-btn-orange disabled:opacity-50"
                >
                  {createSubmitting ? 'Creating…' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LEAD DETAIL SLIDE-IN DRAWER */}
      {(selectedLead || detailLoading) && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[#0B1F3A]/55 ee-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="CRM Lead Details"
        >
          <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl ee-drawer-in">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] bg-[#0B1F3A] px-6 py-4 text-white">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#F6A45B]">
                  {selectedLead?.leadRef ?? 'Loading…'}
                </p>
                <h3 className="truncate text-lg font-bold">
                  {selectedLead?.fullName ?? 'Lead Details'}
                </h3>
                {selectedLead && (
                  <p className="mt-0.5 text-xs text-slate-300 font-mono tabular-nums">
                    +91 {selectedLead.mobile}
                    {selectedLead.email ? ` · ${selectedLead.email}` : ''}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canUpdateLead && selectedLead && (
                  <button
                    type="button"
                    onClick={() => openEditLeadModal(selectedLead)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Lead
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedLead(null)}
                  aria-label="Close lead drawer"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {detailLoading ? (
                <p className="text-sm text-[#64748B]">Loading lead timeline…</p>
              ) : !selectedLead ? null : (
                <>
                  {detailError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                    >
                      {detailError}
                    </div>
                  )}

                  {/* Summary Strip + Convert & Archive CTA */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-2.5 py-1 text-xs font-semibold ${getStatusAccentClass(
                            selectedLead.status
                          )}`}
                        >
                          {formatEnumLabel(selectedLead.status)}
                        </span>
                        <span
                          className={`rounded border px-2 py-1 text-xs font-semibold ${getTemperatureAccentClass(
                            selectedLead.temperature ??
                              deriveDefaultLeadTemperature(selectedLead.priority)
                          )}`}
                        >
                          {formatEnumLabel(
                            selectedLead.temperature ??
                              deriveDefaultLeadTemperature(selectedLead.priority)
                          )}
                        </span>
                        <span
                          className={`text-xs ${getPriorityAccentClass(selectedLead.priority)}`}
                        >
                          {formatEnumLabel(selectedLead.priority)} Priority
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canUpdateLead && selectedLead.status !== 'CONVERTED' && (
                          <button
                            type="button"
                            disabled={archiveSaving}
                            onClick={() => void handleArchiveOrRestoreLead()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] hover:border-[#0B1F3A] hover:text-[#0B1F3A] cursor-pointer disabled:opacity-50"
                          >
                            {selectedLead.status === 'ARCHIVED' ? (
                              <>
                                <RotateCcw className="h-3.5 w-3.5" />
                                {archiveSaving ? 'Restoring…' : 'Restore Lead'}
                              </>
                            ) : (
                              <>
                                <Archive className="h-3.5 w-3.5" />
                                {archiveSaving ? 'Archiving…' : 'Archive Lead'}
                              </>
                            )}
                          </button>
                        )}

                        {selectedLead.status === 'CONVERTED' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLead(null);
                              navigate('/admin/admissions');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            View in Admissions Register
                          </button>
                        ) : (
                          canConvertLead && (
                            <button
                              type="button"
                              onClick={() => openConvertModal(selectedLead)}
                              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ee-btn-orange"
                            >
                              Convert to Admission
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E2E8F0]">
                      <div>
                        <dt className="text-[#64748B]">Course Interest</dt>
                        <dd className="font-semibold text-[#0B1F3A] mt-0.5">
                          {selectedLead.courseTitle || 'General Counselling'} ({selectedLead.learningMode})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Source &amp; Attribution</dt>
                        <dd className="font-medium text-[#0B1F3A] mt-0.5">
                          {formatCrmSourceLabel(selectedLead.source)}
                          {selectedLead.sourceDetail ? ` · ${selectedLead.sourceDetail}` : ''}
                          {selectedLead.utmSource ? ` · utm: ${selectedLead.utmSource}` : ''}
                          {selectedLead.utmMedium ? ` / ${selectedLead.utmMedium}` : ''}
                          {selectedLead.utmCampaign ? ` / ${selectedLead.utmCampaign}` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">City / Qualification / Org</dt>
                        <dd className="text-[#0B1F3A] mt-0.5">
                          {selectedLead.cityOrArea || '—'} ·{' '}
                          {selectedLead.qualification || '—'}
                          {selectedLead.organizationName
                            ? ` · ${selectedLead.organizationName}`
                            : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Next Scheduled Follow-Up</dt>
                        <dd className="font-mono text-[#0B1F3A] mt-0.5 tabular-nums">
                          {selectedLead.nextFollowUpAt
                            ? formatDateTime(selectedLead.nextFollowUpAt)
                            : 'Not scheduled'}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[#64748B]">Next Action</dt>
                        <dd className="font-semibold text-[#174A85] mt-0.5">
                          {selectedLead.nextAction || 'No next action set'}
                        </dd>
                      </div>
                    </dl>

                    {selectedLead.message && (
                      <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 text-xs text-[#334155]">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
                          Enquiry Note
                        </p>
                        <p>{selectedLead.message}</p>
                      </div>
                    )}

                    {selectedLead.remarks && (
                      <div className="rounded-lg bg-[#F0F7FF] border border-[#174A85]/20 p-3 text-xs text-[#0B1F3A]">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#174A85] mb-1">
                          Counselor Remarks
                        </p>
                        <p>{selectedLead.remarks}</p>
                      </div>
                    )}

                    {selectedLead.closureReason && (
                      <p className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
                        <strong>Closure Reason:</strong> {selectedLead.closureReason}
                      </p>
                    )}
                  </div>

                  {/* Counselor Assignment */}
                  {canAssignLead && (
                    <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                        Counselor Assignment
                      </h4>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          aria-label="Assign counselor"
                          value={assignCounselorId}
                          onChange={(e) => setAssignCounselorId(e.target.value)}
                          className="flex-1 min-w-[200px] rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                        >
                          <option value="">Unassigned</option>
                          {counselors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.displayName || c.email}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={assignSaving}
                          onClick={() => void handleAssignCounselor()}
                          className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ee-btn-blue disabled:opacity-50"
                        >
                          {assignSaving ? 'Saving…' : 'Assign'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Status Transition Form */}
                  {canUpdateLead && selectedLead.status !== 'CONVERTED' && (
                    <form
                      onSubmit={handleTransitionStatus}
                      className="rounded-xl border border-[#E2E8F0] p-4 space-y-3"
                    >
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                        Transition Lead Status
                      </h4>
                      {statusError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                        >
                          {statusError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="font-semibold text-[#0B1F3A]">Next Status</span>
                          <select
                            aria-label="Next lead status"
                            value={nextStatus}
                            onChange={(e) => {
                              setNextStatus(e.target.value as CrmLeadStatus);
                              setStatusError(null);
                            }}
                            className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                          >
                            {CRM_LEAD_STATUSES.filter((s) => s !== 'CONVERTED').map((st) => (
                              <option key={st} value={st}>
                                {formatEnumLabel(st)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="font-semibold text-[#0B1F3A]">
                            Next Follow-Up (Optional)
                          </span>
                          <input
                            type="datetime-local"
                            value={statusNextFollowUp}
                            onChange={(e) => setStatusNextFollowUp(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-[#0B1F3A]">
                          Reason / Note{' '}
                          {(nextStatus === 'LOST' || nextStatus === 'NOT_INTERESTED') && (
                            <span className="text-rose-700">
                              (Required — min 5 chars for {formatEnumLabel(nextStatus)})
                            </span>
                          )}
                        </span>
                        <input
                          type="text"
                          aria-label="Status transition reason"
                          value={statusReason}
                          onChange={(e) => {
                            setStatusReason(e.target.value);
                            setStatusError(null);
                          }}
                          placeholder="Explain status change or closure reason..."
                          className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                        />
                      </label>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={statusSaving}
                          className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ee-btn-blue disabled:opacity-50"
                        >
                          {statusSaving ? 'Updating…' : 'Update Status'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Log Follow-Up Form */}
                  {canManageFollowUps && (
                    <form
                      onSubmit={handleLogFollowUp}
                      className="rounded-xl border border-[#E2E8F0] bg-[#FFF7ED]/55 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C2410C]">
                        <MessageSquarePlus className="h-4 w-4" />
                        Log Counselor Follow-Up
                      </div>
                      {fuError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                        >
                          {fuError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="font-semibold text-[#0B1F3A]">Channel</span>
                          <select
                            aria-label="Follow-up channel"
                            value={fuChannel}
                            onChange={(e) => setFuChannel(e.target.value as CrmFollowUpChannel)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                          >
                            {CRM_FOLLOWUP_CHANNELS.map((ch) => (
                              <option key={ch} value={ch}>
                                {formatEnumLabel(ch)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="font-semibold text-[#0B1F3A]">
                            Schedule Next Follow-Up
                          </span>
                          <input
                            type="datetime-local"
                            value={fuNextAt}
                            onChange={(e) => setFuNextAt(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-[#0B1F3A]">Interaction Summary *</span>
                        <textarea
                          rows={2}
                          aria-label="Follow-up summary"
                          value={fuSummary}
                          onChange={(e) => {
                            setFuSummary(e.target.value);
                            setFuError(null);
                          }}
                          placeholder="Called student, explained Online vs Optional Classroom fee separation..."
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                        />
                      </label>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block space-y-1 text-xs">
                          <span className="font-semibold text-[#0B1F3A]">Outcome (Optional)</span>
                          <input
                            type="text"
                            value={fuOutcome}
                            onChange={(e) => setFuOutcome(e.target.value)}
                            placeholder="e.g., Interested in weekend batch"
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                          />
                        </label>

                        <label className="block space-y-1 text-xs">
                          <span className="font-semibold text-[#0B1F3A]">Next Action (Optional)</span>
                          <input
                            type="text"
                            aria-label="Follow-up next action"
                            value={fuNextAction}
                            onChange={(e) => setFuNextAction(e.target.value)}
                            placeholder="e.g., Send payment link & confirm batch"
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                          />
                        </label>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={fuSaving}
                          className="rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ee-btn-orange disabled:opacity-50"
                        >
                          {fuSaving ? 'Logging…' : 'Log Follow-Up'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Unified Interaction History Timeline (Calls, Notes, Reassignments & Status Changes) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#174A85]">
                        <History className="h-3.5 w-3.5" />
                        Interaction History Timeline ({unifiedTimeline.length})
                      </h4>
                      <span className="text-[11px] text-[#64748B]">
                        {selectedLead.followUps.length} interactions ·{' '}
                        {selectedLead.statusHistory.length} status updates
                      </span>
                    </div>
                    {unifiedTimeline.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No interactions or status changes recorded yet.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {unifiedTimeline.map((item) => (
                          <li
                            key={item.id}
                            className={`rounded-lg border p-3 text-xs space-y-1 ${
                              item.kind === 'STATUS'
                                ? 'border-[#174A85]/20 bg-[#F0F7FF]/55'
                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 font-semibold ${
                                  item.kind === 'STATUS' ? 'text-[#0B1F3A]' : 'text-[#174A85]'
                                }`}
                              >
                                {item.kind === 'STATUS' ? (
                                  <History className="h-3.5 w-3.5 text-[#F97316]" />
                                ) : (
                                  <PhoneCall className="h-3.5 w-3.5" />
                                )}
                                {item.badgeLabel}
                              </span>
                              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                                {formatDateTime(item.createdAt)}
                              </span>
                            </div>
                            <p className="font-medium text-[#0B1F3A]">{item.summary}</p>
                            {item.kind === 'INTERACTION' && item.outcome && (
                              <p className="text-[#475569]">
                                <strong>Outcome:</strong> {item.outcome}
                              </p>
                            )}
                            {item.kind === 'INTERACTION' && item.nextFollowUpAt && (
                              <p className="text-[11px] font-mono text-[#174A85] tabular-nums">
                                Next Follow-Up: {formatDateTime(item.nextFollowUpAt)}
                              </p>
                            )}
                            {item.kind === 'STATUS' && item.reason && (
                              <p className="text-[#475569]">
                                <strong>Reason:</strong> {item.reason}
                              </p>
                            )}
                            <p className="text-[11px] text-[#64748B]">
                              By {item.actorLabel}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONVERT TO ADMISSION MODAL */}
      {convertOpen && selectedLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/70 p-4 overflow-y-auto ee-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Convert Lead to Admission"
        >
          <div className="w-full max-w-2xl rounded-xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden my-auto ee-modal-panel">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
                  Atomic Lead Conversion · {selectedLead.leadRef}
                </p>
                <h3 className="text-base font-bold">
                  Convert {selectedLead.fullName} to Official Admission
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                aria-label="Close conversion modal"
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {convertedResult ? (
              <div className="p-6 space-y-5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle2 className="h-5 w-5" />
                    Admission &amp; Enrollment Created Successfully
                  </div>
                  <p className="text-xs text-emerald-900">
                    Admission Number:{' '}
                    <strong className="font-mono">{convertedResult.admissionNumber}</strong> ·
                    Student ID: <strong className="font-mono">{convertedResult.studentCode}</strong>
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConvertOpen(false)}
                    className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                  >
                    Stay in CRM
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConvertOpen(false);
                      setSelectedLead(null);
                      navigate('/admin/admissions');
                    }}
                    className="rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ee-btn-blue"
                  >
                    Open Admissions Register →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConvertSubmit} className="p-6 space-y-4 text-xs">
                {convertError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-medium"
                  >
                    {convertError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Official Course *</span>
                    <select
                      aria-label="Admission course"
                      value={convCourseSlug}
                      onChange={(e) => handleConvertCourseChange(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                    >
                      {courses.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Learning Mode *</span>
                    <select
                      aria-label="Admission learning mode"
                      value={convMode}
                      onChange={(e) => {
                        const mode = e.target.value as 'Online' | 'Classroom' | 'Hybrid';
                        setConvMode(mode);
                        setConvClassroomOpted(mode === 'Classroom' || mode === 'Hybrid');
                      }}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                    >
                      <option value="Online">Online</option>
                      <option value="Classroom">Classroom</option>
                      <option value="Hybrid">Hybrid</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Batch Code</span>
                    <input
                      type="text"
                      value={convBatchCode}
                      onChange={(e) => setConvBatchCode(e.target.value)}
                      placeholder="e.g., CAE-VNS-2026-M2"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Digital Access Status</span>
                    <select
                      value={convDigitalStatus}
                      onChange={(e) =>
                        setConvDigitalStatus(e.target.value as DigitalAccessStatus)
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                    >
                      {DIGITAL_ACCESS_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {formatEnumLabel(st)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Strict Commercial Policy Separation: Online Fee vs Optional Classroom Fee */}
                <div className="rounded-xl border border-[#174A85]/20 bg-[#F0F7FF] p-4 space-y-3">
                  <p className="font-bold text-[#174A85]">
                    Fee Separation (Online Course Fee vs Optional Classroom Fee)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="space-y-1">
                      <span className="font-semibold text-[#0B1F3A]">Online Course Fee (INR)</span>
                      <input
                        type="number"
                        min={0}
                        value={convOnlineFee}
                        onChange={(e) => setConvOnlineFee(e.target.value)}
                        placeholder="e.g., 4999"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-[#0B1F3A]">Discount (INR)</span>
                      <input
                        type="number"
                        min={0}
                        value={convDiscount}
                        onChange={(e) => setConvDiscount(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-semibold text-[#0B1F3A]">Digital Access (Months)</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={convDigitalMonths}
                        onChange={(e) => setConvDigitalMonths(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={convClassroomOpted}
                      onChange={(e) => setConvClassroomOpted(e.target.checked)}
                      className="accent-[#174A85]"
                    />
                    <span className="font-semibold text-[#0B1F3A]">
                      Student opted for Optional Classroom Training (billed separately; never
                      auto-bundled)
                    </span>
                  </label>

                  {convClassroomOpted && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                      <label className="space-y-1">
                        <span className="font-semibold text-[#0B1F3A]">
                          Optional Classroom Fee (INR)
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={convClassroomFee}
                          onChange={(e) => setConvClassroomFee(e.target.value)}
                          placeholder="e.g., 6000"
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-[#0B1F3A]">Campus Location</span>
                        <input
                          type="text"
                          value={convCampus}
                          onChange={(e) => setConvCampus(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A]"
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-[#174A85]/15 pt-2.5 text-sm">
                    <span className="font-semibold text-[#0B1F3A]">Net Payable Summary</span>
                    <span className="font-mono font-bold text-[#174A85] tabular-nums">
                      {computedConvertNet !== null ? formatInr(computedConvertNet) : 'Not set'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Payment Summary Note</span>
                    <input
                      type="text"
                      value={convPaymentNote}
                      onChange={(e) => setConvPaymentNote(e.target.value)}
                      placeholder="e.g., Online fee received via UPI"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Remarks</span>
                    <input
                      type="text"
                      value={convRemarks}
                      onChange={(e) => setConvRemarks(e.target.value)}
                      placeholder="Admission counselor notes"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
                  <button
                    type="button"
                    onClick={() => setConvertOpen(false)}
                    className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={convertSaving}
                    className="rounded-lg px-5 py-2.5 text-xs font-bold cursor-pointer ee-btn-orange disabled:opacity-50"
                  >
                    {convertSaving ? 'Converting…' : 'Confirm Admission Conversion'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* EDIT LEAD MODAL */}
      {editingLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 overflow-y-auto ee-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit CRM Lead"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden my-auto ee-modal-panel">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0B1F3A] px-5 py-4 text-white">
              <div>
                <p className="font-mono text-xs text-[#F6A45B]">
                  {editingLead.leadRef}
                </p>
                <h3 className="text-base font-bold">Edit CRM Lead</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                aria-label="Close edit lead modal"
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateLead} className="p-5 space-y-4 text-xs">
              {editLeadError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-medium"
                >
                  {editLeadError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Student Full Name *
                  </span>
                  <input
                    type="text"
                    required
                    value={editLeadName}
                    onChange={(e) => setEditLeadName(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Mobile Number (10 digits) *
                  </span>
                  <input
                    type="tel"
                    required
                    value={editLeadMobile}
                    onChange={(e) => setEditLeadMobile(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Email</span>
                  <input
                    type="email"
                    value={editLeadEmail}
                    onChange={(e) => setEditLeadEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">City / Area</span>
                  <input
                    type="text"
                    value={editLeadCity}
                    onChange={(e) => setEditLeadCity(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Qualification
                  </span>
                  <input
                    type="text"
                    value={editLeadQualification}
                    onChange={(e) => setEditLeadQualification(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    School / College / Organization
                  </span>
                  <input
                    type="text"
                    value={editLeadOrg}
                    onChange={(e) => setEditLeadOrg(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Course Interest
                  </span>
                  <select
                    value={editLeadCourseSlug}
                    onChange={(e) => setEditLeadCourseSlug(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="">General Admission / Counselling</option>
                    {courses.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Learning Mode
                  </span>
                  <select
                    value={editLeadMode}
                    onChange={(e) =>
                      setEditLeadMode(
                        e.target.value as 'Online' | 'Classroom' | 'Hybrid'
                      )
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="Online">Online</option>
                    <option value="Classroom">Classroom</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Lead Source</span>
                  <select
                    aria-label="Edit lead source"
                    value={editLeadSource}
                    onChange={(e) => setEditLeadSource(e.target.value as CrmLeadSource)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {CRM_LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {formatCrmSourceLabel(src)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Priority</span>
                  <select
                    aria-label="Edit lead priority"
                    value={editLeadPriority}
                    onChange={(e) =>
                      setEditLeadPriority(e.target.value as CrmLeadPriority)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {CRM_LEAD_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {formatEnumLabel(p)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Lead Temperature
                  </span>
                  <select
                    aria-label="Edit lead temperature"
                    value={editLeadTemperature}
                    onChange={(e) =>
                      setEditLeadTemperature(e.target.value as CrmLeadTemperature)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    {CRM_LEAD_TEMPERATURES.map((temp) => (
                      <option key={temp} value={temp}>
                        {formatEnumLabel(temp)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Assigned Counselor
                  </span>
                  <select
                    aria-label="Edit lead counselor"
                    value={editLeadCounselorId}
                    onChange={(e) => setEditLeadCounselorId(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  >
                    <option value="">Unassigned</option>
                    {counselors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName || c.email}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Next Follow-Up Date
                  </span>
                  <input
                    type="datetime-local"
                    aria-label="Edit lead follow-up date"
                    value={editLeadNextFollowUp}
                    onChange={(e) => setEditLeadNextFollowUp(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-[#0B1F3A]">
                    Next Action
                  </span>
                  <input
                    type="text"
                    aria-label="Edit lead next action"
                    value={editLeadNextAction}
                    onChange={(e) => setEditLeadNextAction(e.target.value)}
                    placeholder="e.g., Confirm weekend counseling session"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Notes / Enquiry Details
                  </span>
                  <textarea
                    rows={2}
                    value={editLeadMessage}
                    onChange={(e) => setEditLeadMessage(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Counselor Remarks
                  </span>
                  <textarea
                    rows={2}
                    aria-label="Edit lead remarks"
                    value={editLeadRemarks}
                    onChange={(e) => setEditLeadRemarks(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A]"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingLead(null)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLeadSubmitting}
                  className="rounded-lg px-5 py-2 text-xs font-bold cursor-pointer ee-btn-blue disabled:opacity-50"
                >
                  {editLeadSubmitting ? 'Saving…' : 'Save Lead Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
