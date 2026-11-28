import {
  AlertCircle,
  BookPlus,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  Laptop,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { formatInr } from '../../services/courseService';
import { EnrollExistingStudentModal } from '../components/EnrollExistingStudentModal';
import {
  extractReconciledFieldsClient,
  ReconciledStudentTabsPanel,
} from '../components/ReconciledStudentTabsPanel';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import {
  ADMISSION_STATUSES,
  DEFAULT_RECONCILED_REGISTER_FIELDS,
  DIGITAL_ACCESS_STATUSES,
  type AdmissionDto,
  type AdmissionStatus,
  type DigitalAccessStatus,
  type ReconciledRegisterFields,
} from '../types';
import { formatDateTime } from '../utils/formatters';

function formatEnumLabel(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

function getAdmissionStatusClass(status: AdmissionStatus): string {
  switch (status) {
    case 'PROVISIONAL':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'CONFIRMED':
    case 'ACTIVE':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'COMPLETED':
      return 'bg-[#F0F7FF] text-[#174A85] border-[#174A85]/25';
    case 'ON_HOLD':
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/35';
    case 'CANCELLED':
    default:
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

function getDigitalAccessClass(status: DigitalAccessStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'PENDING_ACTIVATION':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'EXPIRED':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'REVOKED':
    default:
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

export interface AdminAdmissionsPageProps {
  readonly navigate?: (path: string) => void;
}

export function AdminAdmissionsPage({ navigate }: AdminAdmissionsPageProps = {}) {
  const { hasPermission } = useAdminAuth();
  const canUpdate = hasPermission('admissions.update');
  const canCreateAdmission = hasPermission('admissions.create');

  const [admissions, setAdmissions] = useState<readonly AdmissionDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [showEnrollModal, setShowEnrollModal] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdmissionStatus | ''>('');
  const [accessFilter, setAccessFilter] = useState<DigitalAccessStatus | ''>('');
  const [modeFilter, setModeFilter] = useState<'Online' | 'Classroom' | 'Hybrid' | ''>('');

  // Drawer state
  const [selected, setSelected] = useState<AdmissionDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [editLearningMode, setEditLearningMode] = useState<
    'Online' | 'Classroom' | 'Hybrid'
  >('Online');
  const [editBatchCode, setEditBatchCode] = useState('');
  const [editCampus, setEditCampus] = useState('');
  const [editAdmissionStatus, setEditAdmissionStatus] =
    useState<AdmissionStatus>('CONFIRMED');
  const [editDigitalStatus, setEditDigitalStatus] =
    useState<DigitalAccessStatus>('PENDING_ACTIVATION');
  const [editDigitalMonths, setEditDigitalMonths] = useState('');
  const [editOnlineFee, setEditOnlineFee] = useState('');
  const [editClassroomOpted, setEditClassroomOpted] = useState(false);
  const [editClassroomFee, setEditClassroomFee] = useState('');
  const [editDiscount, setEditDiscount] = useState('0');
  const [editPaymentNote, setEditPaymentNote] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editReconciled, setEditReconciled] = useState<ReconciledRegisterFields>(
    DEFAULT_RECONCILED_REGISTER_FIELDS
  );

  const loadAdmissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAdmissions({
        search: search.trim() || undefined,
        status: statusFilter,
        digitalAccessStatus: accessFilter,
        learningMode: modeFilter || undefined,
        page: 1,
        pageSize: 50,
      });
      setAdmissions(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admissions register.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, accessFilter, modeFilter]);

  useEffect(() => {
    void loadAdmissions();
  }, [loadAdmissions]);

  const metrics = useMemo(() => {
    const confirmed = admissions.filter((a) => a.admissionStatus === 'CONFIRMED').length;
    const digitalActive = admissions.filter((a) => a.digitalAccessStatus === 'ACTIVE').length;
    const classroomOpted = admissions.filter((a) => a.optionalClassroomOpted).length;
    return { confirmed, digitalActive, classroomOpted };
  }, [admissions]);

  const openDrawer = (adm: AdmissionDto) => {
    setSelected(adm);
    setSaveError(null);
    setEditLearningMode(
      adm.learningMode === 'Classroom' || adm.learningMode === 'Hybrid'
        ? adm.learningMode
        : 'Online'
    );
    setEditBatchCode(adm.batchCode ?? '');
    setEditCampus(adm.campusLocation ?? '');
    setEditAdmissionStatus(adm.admissionStatus);
    setEditDigitalStatus(adm.digitalAccessStatus);
    setEditDigitalMonths(adm.digitalAccessMonths != null ? String(adm.digitalAccessMonths) : '');
    setEditOnlineFee(adm.onlineFeeInr != null ? String(adm.onlineFeeInr) : '');
    setEditClassroomOpted(adm.optionalClassroomOpted);
    setEditClassroomFee(
      adm.optionalClassroomFeeInr != null ? String(adm.optionalClassroomFeeInr) : ''
    );
    setEditDiscount(String(adm.discountInr ?? 0));
    setEditPaymentNote(adm.paymentSummaryNote ?? '');
    setEditRemarks(adm.remarks ?? '');
    setEditReconciled(extractReconciledFieldsClient(adm));
  };

  const handleSaveAdmission = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { admission } = await adminApi.updateAdmission(selected.id, {
        learningMode: editLearningMode,
        batchCode: editBatchCode.trim() || null,
        campusLocation: editClassroomOpted ? editCampus.trim() || null : null,
        admissionStatus: editAdmissionStatus,
        digitalAccessStatus: editDigitalStatus,
        digitalAccessMonths:
          editDigitalMonths.trim() !== '' ? Number(editDigitalMonths) : null,
        onlineFeeInr: editOnlineFee.trim() !== '' ? Number(editOnlineFee) : null,
        optionalClassroomOpted: editClassroomOpted,
        optionalClassroomFeeInr:
          editClassroomOpted && editClassroomFee.trim() !== ''
            ? Number(editClassroomFee)
            : null,
        discountInr: editDiscount.trim() !== '' ? Number(editDiscount) : 0,
        paymentSummaryNote: editPaymentNote.trim() || null,
        remarks: editRemarks.trim() || null,
        ...editReconciled,
      });
      setSelected(admission);
      setEditReconciled(extractReconciledFieldsClient(admission));
      setSuccessNotice(`Updated admission ${admission.admissionNumber}.`);
      await loadAdmissions();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to update admission record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 ee-reveal">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
            Phase 3.0 · Admissions &amp; Student Enrollment Register
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-[#0B1F3A]">
            Official Admissions Register
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Track Admission Numbers, Student IDs, Batch &amp; Learning Mode, separated Online vs
            Optional Classroom Fees, and LMS Digital Access status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          {canCreateAdmission && (
            <button
              type="button"
              onClick={() => setShowEnrollModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C] transition-colors cursor-pointer"
            >
              <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
              + Enroll Additional Course
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAdmissions()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Register
          </button>
        </div>
      </div>

      {successNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            {successNotice}
          </span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            aria-label="Dismiss notice"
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

      {/* Summary KPI Cards with Top Accent Borders */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Total Admissions',
            value: total,
            sub: 'Active institutional register',
            accent: 'border-t-[#174A85]',
            icon: GraduationCap,
          },
          {
            label: 'Confirmed',
            value: metrics.confirmed,
            sub: 'Verified admissions in view',
            accent: 'border-t-emerald-600',
            icon: CheckCircle2,
          },
          {
            label: 'Digital Access Active',
            value: metrics.digitalActive,
            sub: 'Read-only LMS entitlement active',
            accent: 'border-t-[#1E5BB0]',
            icon: Laptop,
          },
          {
            label: 'Optional Classroom Opt-Ins',
            value: metrics.classroomOpted,
            sub: 'Billed separately from online fee',
            accent: 'border-t-[#F97316]',
            icon: Building2,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-xl border border-[#E2E8F0] border-t-2 ${card.accent} bg-white p-5 shadow-sm`}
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

      {/* Filters & Register Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        <div className="grid grid-cols-1 gap-3 border-b border-[#E2E8F0] p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
            <input
              type="search"
              aria-label="Search admissions"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Admission No., Student ID, name, mobile, course…"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-xs text-[#0B1F3A] placeholder:text-[#64748B]"
            />
          </div>

          <select
            aria-label="Filter by admission status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AdmissionStatus | '')}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
          >
            <option value="">All Admission Statuses</option>
            {ADMISSION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {formatEnumLabel(st)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by digital access status"
            value={accessFilter}
            onChange={(e) => setAccessFilter(e.target.value as DigitalAccessStatus | '')}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
          >
            <option value="">All Digital Access States</option>
            {DIGITAL_ACCESS_STATUSES.map((st) => (
              <option key={st} value={st}>
                {formatEnumLabel(st)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by learning mode"
            value={modeFilter}
            onChange={(e) =>
              setModeFilter(e.target.value as 'Online' | 'Classroom' | 'Hybrid' | '')
            }
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
          >
            <option value="">All Learning Modes</option>
            <option value="Online">Online</option>
            <option value="Classroom">Classroom</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#64748B]" aria-busy="true">
              Loading admissions register…
            </div>
          ) : admissions.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No admission records match the current filters
              </p>
              <p className="text-xs text-[#64748B]">
                Convert a qualified lead in CRM Leads to create an official admission record.
              </p>
            </div>
          ) : (
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Admission &amp; Student ID</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course · Batch / Mode</th>
                  <th className="px-4 py-3">Fee &amp; Discount Breakdown</th>
                  <th className="px-4 py-3">Status &amp; Digital Access</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {admissions.map((adm) => (
                  <tr key={adm.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-mono font-bold text-[#174A85]">{adm.admissionNumber}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#475569]">
                        {adm.studentCode}
                      </p>
                      {adm.applicationSource === 'ONLINE_ADMISSION_FORM' && (
                        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#174A85]">
                          Online Form
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                        {formatDateTime(adm.admittedAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-start gap-2.5">
                        {adm.studentPhotoUrl && (
                          <img
                            src={adm.studentPhotoUrl}
                            alt={`${adm.studentName} photo`}
                            className="h-9 w-9 shrink-0 rounded-md border border-[#CBD5E1] object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0B1F3A]">{adm.studentName}</p>
                          <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                            +91 {adm.studentMobile}
                          </p>
                          {adm.guardianName && (
                            <p className="text-[11px] text-[#475569]">
                              Guardian: {adm.guardianName}
                              {adm.guardianContact ? ` (+91 ${adm.guardianContact})` : ''}
                            </p>
                          )}
                          {adm.documentsJson && adm.documentsJson.length > 0 && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#174A85]">
                              <FileText className="h-3 w-3" />
                              {adm.documentsJson.length} private doc
                              {adm.documentsJson.length === 1 ? '' : 's'}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-[#0B1F3A]">{adm.courseTitle}</p>
                      <p className="mt-0.5 text-[#475569]">
                        {adm.learningMode}
                        {adm.batchCode ? ` · Batch ${adm.batchCode}` : ''}
                      </p>
                      {adm.batchTiming && (
                        <p className="text-[11px] text-[#475569]">Timing: {adm.batchTiming}</p>
                      )}
                      {adm.campusLocation && (
                        <p className="text-[11px] text-[#64748B]">{adm.campusLocation}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-[11px] tabular-nums space-y-0.5">
                      <p className="text-[#0B1F3A]">
                        Online: <strong>{formatInr(adm.onlineFeeInr) ?? '—'}</strong>
                      </p>
                      <p className="text-[#475569]">
                        Opt. Classroom:{' '}
                        <strong>
                          {adm.optionalClassroomOpted
                            ? formatInr(adm.optionalClassroomFeeInr) ?? 'Opted'
                            : 'Not opted'}
                        </strong>
                      </p>
                      {adm.discountInr > 0 && (
                        <p className="text-emerald-700">
                          Discount: -{formatInr(adm.discountInr)}
                        </p>
                      )}
                      <p className="pt-0.5 text-[#174A85] font-bold">
                        Net: {formatInr(adm.netPayableInr) ?? '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top space-y-1.5">
                      <div>
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getAdmissionStatusClass(
                            adm.admissionStatus
                          )}`}
                        >
                          {formatEnumLabel(adm.admissionStatus)}
                        </span>
                      </div>
                      <div>
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${getDigitalAccessClass(
                            adm.digitalAccessStatus
                          )}`}
                        >
                          Digital: {formatEnumLabel(adm.digitalAccessStatus)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDrawer(adm)}
                          className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:border-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                        >
                          {canUpdate ? 'Edit' : 'View'}
                        </button>
                        {navigate && (
                          <button
                            type="button"
                            onClick={() => navigate('/admin/students')}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] hover:text-[#174A85] cursor-pointer"
                          >
                            Student 360°
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ADMISSION DETAIL & UPDATE SLIDE-IN DRAWER */}
      {selected && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[#0B1F3A]/55 ee-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Admission Details"
        >
          <div className="relative flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl ee-drawer-in">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] bg-[#0B1F3A] px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                {editReconciled.studentPhotoUrl && (
                  <img
                    src={editReconciled.studentPhotoUrl}
                    alt={`${selected.studentName} photo`}
                    className="h-11 w-11 shrink-0 rounded-lg border border-white/25 object-cover"
                  />
                )}
                <div>
                  <p className="font-mono text-xs text-[#F6A45B]">
                    {selected.admissionNumber} · {selected.studentCode}
                    {editReconciled.registrationNo
                      ? ` · Reg: ${editReconciled.registrationNo}`
                      : ''}
                  </p>
                  <h3 className="text-lg font-bold">{selected.studentName}</h3>
                  <p className="text-xs text-slate-300">
                    {selected.courseTitle} ({selected.learningMode})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close admission drawer"
                className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAdmission}
              className="flex-1 overflow-y-auto p-6 space-y-5 text-xs"
            >
              {saveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-medium"
                >
                  {saveError}
                </div>
              )}

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[#64748B] block">Enrollment Code</span>
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {selected.enrollment?.enrollmentCode ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Student Mobile</span>
                  <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                    +91 {selected.studentMobile}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Date of Birth / Gender</span>
                  <span className="font-semibold text-[#0B1F3A]">
                    {selected.studentDateOfBirth || '—'}
                    {selected.studentGender ? ` · ${selected.studentGender}` : ''}
                  </span>
                </div>
                {selected.studentAddress && (
                  <div className="col-span-2 sm:col-span-3">
                    <span className="text-[#64748B] block">Residential Address</span>
                    <span className="font-medium text-[#0B1F3A]">{selected.studentAddress}</span>
                  </div>
                )}
              </div>

              {canUpdate && selected.admissionStatus === 'PROVISIONAL' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                  <div>
                    <p className="font-bold text-emerald-900">
                      Provisional Online Application — Ready for Verification
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Approve this application to mark Admission &amp; Digital Access as ACTIVE and
                      sync full Student 360° profile.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      setSaveError(null);
                      try {
                        const res = await adminApi.updateAdmission(selected.id, {
                          learningMode: editLearningMode,
                          batchCode: editBatchCode.trim() || null,
                          campusLocation: editCampus.trim() || null,
                          admissionStatus: 'ACTIVE',
                          digitalAccessStatus: 'ACTIVE',
                          ...editReconciled,
                        });
                        setSelected(res.admission);
                        setEditAdmissionStatus('ACTIVE');
                        setEditDigitalStatus('ACTIVE');
                        setSuccessNotice(
                          `Approved & activated ${res.admission.studentName} (${res.admission.studentCode}) in Student 360°.`
                        );
                        await loadAdmissions();
                      } catch (err) {
                        setSaveError(
                          err instanceof Error ? err.message : 'Could not approve admission.'
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Approve &amp; Activate Student
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Admission Status</span>
                  <select
                    aria-label="Edit admission status"
                    disabled={!canUpdate}
                    value={editAdmissionStatus}
                    onChange={(e) =>
                      setEditAdmissionStatus(e.target.value as AdmissionStatus)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
                  >
                    {ADMISSION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatEnumLabel(st)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Digital Access Status</span>
                  <select
                    aria-label="Edit digital access status"
                    disabled={!canUpdate}
                    value={editDigitalStatus}
                    onChange={(e) =>
                      setEditDigitalStatus(e.target.value as DigitalAccessStatus)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
                  >
                    {DIGITAL_ACCESS_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatEnumLabel(st)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Learning Mode</span>
                  <select
                    aria-label="Edit learning mode"
                    disabled={!canUpdate}
                    value={editLearningMode}
                    onChange={(e) =>
                      setEditLearningMode(
                        e.target.value as 'Online' | 'Classroom' | 'Hybrid'
                      )
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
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
                    disabled={!canUpdate}
                    value={editBatchCode}
                    onChange={(e) => setEditBatchCode(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A] disabled:bg-slate-100"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-[#0B1F3A]">Digital Access (Months)</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    disabled={!canUpdate}
                    value={editDigitalMonths}
                    onChange={(e) => setEditDigitalMonths(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0B1F3A] disabled:bg-slate-100"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[#174A85]/20 bg-[#F0F7FF] p-4 space-y-3">
                <p className="font-bold text-[#174A85]">
                  Separated Fee Ledger (Online vs Optional Classroom)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Online Course Fee (INR)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={!canUpdate}
                      value={editOnlineFee}
                      onChange={(e) => setEditOnlineFee(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A] disabled:bg-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">Discount (INR)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={!canUpdate}
                      value={editDiscount}
                      onChange={(e) => setEditDiscount(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A] disabled:bg-slate-100"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canUpdate}
                    checked={editClassroomOpted}
                    onChange={(e) => setEditClassroomOpted(e.target.checked)}
                    className="accent-[#174A85]"
                  />
                  <span className="font-semibold text-[#0B1F3A]">
                    Optional Classroom Training Opted (Separate Fee)
                  </span>
                </label>

                {editClassroomOpted && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="font-semibold text-[#0B1F3A]">
                        Optional Classroom Fee (INR)
                      </span>
                      <input
                        type="number"
                        min={0}
                        disabled={!canUpdate}
                        value={editClassroomFee}
                        onChange={(e) => setEditClassroomFee(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-mono text-[#0B1F3A] disabled:bg-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[#0B1F3A]">Campus Location</span>
                      <input
                        type="text"
                        disabled={!canUpdate}
                        value={editCampus}
                        onChange={(e) => setEditCampus(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
                      />
                    </label>
                  </div>
                )}
              </div>

              <ReconciledStudentTabsPanel
                studentCode={selected.studentCode}
                studentName={selected.studentName}
                value={editReconciled}
                onChange={setEditReconciled}
                disabled={!canUpdate}
              />

              <label className="block space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Payment Summary Note</span>
                <input
                  type="text"
                  disabled={!canUpdate}
                  value={editPaymentNote}
                  onChange={(e) => setEditPaymentNote(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Remarks</span>
                <textarea
                  rows={2}
                  disabled={!canUpdate}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] pt-4">
                <div>
                  {navigate && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(null);
                        navigate('/admin/students');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#174A85]/30 bg-[#F0F7FF] px-3.5 py-2 text-xs font-semibold text-[#174A85] hover:bg-[#E0EFFF] cursor-pointer"
                    >
                      Open in Student 360°
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                  >
                    Close
                  </button>
                  {canUpdate && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg px-5 py-2 text-xs font-bold cursor-pointer ee-btn-orange disabled:opacity-50"
                    >
                      {saving ? 'Saving…' : 'Save Admission Changes'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <EnrollExistingStudentModal
        open={showEnrollModal}
        onClose={() => setShowEnrollModal(false)}
        onSuccess={(created) => {
          setSuccessNotice(
            `Enrolled ${created.studentName} (${created.studentCode}) in ${created.courseTitle} — ${created.admissionNumber}.`
          );
          void loadAdmissions();
        }}
      />
    </div>
  );
}
