import { AlertCircle, BookPlus, GraduationCap, Search, UserCheck, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { formatInr, listPublicCourses } from '../../services/courseService';
import { adminApi, AdminApiError } from '../services/adminApi';
import {
  DIGITAL_ACCESS_STATUSES,
  type AcademicBatchSummaryDto,
  type AdmissionDto,
  type DigitalAccessStatus,
  type StudentSummaryDto,
} from '../types';

export interface PreselectedStudentRef {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly mobile: string;
}

interface EnrollExistingStudentModalProps {
  readonly open: boolean;
  readonly preselectedStudent?: PreselectedStudentRef | null;
  readonly onClose: () => void;
  readonly onSuccess: (admission: AdmissionDto) => void | Promise<void>;
}

type LearningModeOption = 'ONLINE' | 'CLASSROOM' | 'HYBRID';

export function EnrollExistingStudentModal({
  open,
  preselectedStudent = null,
  onClose,
  onSuccess,
}: EnrollExistingStudentModalProps) {
  const catalogCourses = useMemo(() => listPublicCourses(), []);

  const [students, setStudents] = useState<readonly StudentSummaryDto[]>([]);
  const [batches, setBatches] = useState<readonly AcademicBatchSummaryDto[]>([]);
  const [loadingLookups, setLoadingLookups] = useState(false);

  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedCourseSlug, setSelectedCourseSlug] = useState('');
  const [learningMode, setLearningMode] = useState<LearningModeOption>('ONLINE');
  const [onlineFeeInr, setOnlineFeeInr] = useState('');
  const [optionalClassroomOpted, setOptionalClassroomOpted] = useState(false);
  const [optionalClassroomFeeInr, setOptionalClassroomFeeInr] = useState('');
  const [campusLocation, setCampusLocation] = useState('Varanasi Main Campus');
  const [discountInr, setDiscountInr] = useState('0');
  const [digitalAccessMonths, setDigitalAccessMonths] = useState('6');
  const [digitalAccessStatus, setDigitalAccessStatus] =
    useState<DigitalAccessStatus>('ACTIVE');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [paymentSummaryNote, setPaymentSummaryNote] = useState('');
  const [remarks, setRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyCourseDefaults = (slug: string, mode: LearningModeOption) => {
    const course = catalogCourses.find((c) => c.slug === slug);
    if (!course) return;
    setOnlineFeeInr(
      course.commercial.onlineCourseFeeInr !== null
        ? String(course.commercial.onlineCourseFeeInr)
        : ''
    );
    const classroomAvailable = Boolean(course.commercial.optionalClassroom?.available);
    const shouldOptClassroom =
      classroomAvailable && (mode === 'CLASSROOM' || mode === 'HYBRID');
    setOptionalClassroomOpted(shouldOptClassroom);
    setOptionalClassroomFeeInr(
      course.commercial.optionalClassroom?.totalClassroomFeeInr !== null &&
        course.commercial.optionalClassroom?.totalClassroomFeeInr !== undefined
        ? String(course.commercial.optionalClassroom.totalClassroomFeeInr)
        : ''
    );
    setCampusLocation(
      course.commercial.optionalClassroom?.campusLocation ?? 'Varanasi Main Campus'
    );
    const months =
      course.digitalAccess.totalAccessMonths ?? course.academic.durationMonths ?? 6;
    setDigitalAccessMonths(String(months));
  };

  useEffect(() => {
    if (!open) {
      setSelectedStudentId('');
      setError(null);
      return;
    }
    setError(null);
    setStudentSearch('');
    setDiscountInr('0');
    setSelectedBatchId('');
    setPaymentSummaryNote('');
    setRemarks('');
    setDigitalAccessStatus('ACTIVE');
    setLearningMode('ONLINE');

    const defaultSlug = catalogCourses[0]?.slug ?? '';
    setSelectedCourseSlug(defaultSlug);
    if (defaultSlug) {
      applyCourseDefaults(defaultSlug, 'ONLINE');
    }

    if (preselectedStudent) {
      setSelectedStudentId(preselectedStudent.id);
    } else {
      setSelectedStudentId('');
    }

    let cancelled = false;
    setLoadingLookups(true);
    void Promise.all([
      preselectedStudent
        ? Promise.resolve(null)
        : adminApi.listStudents({ page: 1, pageSize: 100 }),
      adminApi.listAcademicBatches({ page: 1, pageSize: 50 }),
    ])
      .then(([studentsRes, batchesRes]) => {
        if (cancelled) return;
        if (studentsRes) {
          setStudents(studentsRes.items);
          if (!preselectedStudent && studentsRes.items.length > 0) {
            setSelectedStudentId(studentsRes.items[0]!.id);
          }
        }
        setBatches(
          batchesRes.items.filter(
            (b) => b.status === 'ACTIVE' || b.status === 'UPCOMING'
          )
        );
      })
      .catch(() => {
        // Non-fatal; allow manual retry or submission validation
      })
      .finally(() => {
        if (!cancelled) setLoadingLookups(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preselectedStudent]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.mobile.includes(q)
    );
  }, [students, studentSearch]);

  const selectedCourse = useMemo(
    () => catalogCourses.find((c) => c.slug === selectedCourseSlug) ?? null,
    [catalogCourses, selectedCourseSlug]
  );

  const selectedStudentSummary = useMemo(() => {
    if (preselectedStudent) return preselectedStudent;
    return students.find((s) => s.id === selectedStudentId) ?? null;
  }, [preselectedStudent, students, selectedStudentId]);

  const netPayablePreview = useMemo(() => {
    const onl = onlineFeeInr.trim() !== '' ? Number(onlineFeeInr) : 0;
    const cls =
      optionalClassroomOpted && optionalClassroomFeeInr.trim() !== ''
        ? Number(optionalClassroomFeeInr)
        : 0;
    const disc = discountInr.trim() !== '' ? Number(discountInr) : 0;
    if (
      onlineFeeInr.trim() === '' &&
      (!optionalClassroomOpted || optionalClassroomFeeInr.trim() === '')
    ) {
      return null;
    }
    return Math.max(0, onl + cls - disc);
  }, [onlineFeeInr, optionalClassroomOpted, optionalClassroomFeeInr, discountInr]);

  if (!open) return null;

  const handleCourseChange = (slug: string) => {
    setSelectedCourseSlug(slug);
    applyCourseDefaults(slug, learningMode);
    setError(null);
  };

  const handleModeChange = (mode: LearningModeOption) => {
    setLearningMode(mode);
    const classroomAvailable = Boolean(
      selectedCourse?.commercial.optionalClassroom?.available
    );
    if (mode === 'ONLINE') {
      setOptionalClassroomOpted(false);
    } else if (classroomAvailable) {
      setOptionalClassroomOpted(true);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) {
      setError('Please select an existing student.');
      return;
    }
    if (!selectedCourseSlug || !selectedCourse) {
      setError('Please select a course to enroll.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const { admission } = await adminApi.enrollExistingStudent({
        studentId: selectedStudentId,
        courseId: selectedCourse.slug,
        courseTitle: selectedCourse.name,
        learningMode,
        onlineFeeInr:
          onlineFeeInr.trim() !== '' ? Math.max(0, Math.round(Number(onlineFeeInr))) : null,
        optionalClassroomOpted,
        optionalClassroomFeeInr:
          optionalClassroomOpted && optionalClassroomFeeInr.trim() !== ''
            ? Math.max(0, Math.round(Number(optionalClassroomFeeInr)))
            : null,
        discountInr:
          discountInr.trim() !== '' ? Math.max(0, Math.round(Number(discountInr))) : 0,
        digitalAccessMonths:
          digitalAccessMonths.trim() !== ''
            ? Math.max(1, Math.min(60, Math.round(Number(digitalAccessMonths))))
            : null,
        digitalAccessStatus,
        batchId: selectedBatchId || null,
        campusLocation: optionalClassroomOpted ? campusLocation.trim() || null : null,
        paymentSummaryNote: paymentSummaryNote.trim() || null,
        remarks: remarks.trim() || null,
      });
      await onSuccess(admission);
      onClose();
    } catch (err) {
      setError(
        err instanceof AdminApiError || err instanceof Error
          ? err.message
          : 'Unable to enroll existing student in the selected course.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-existing-student-title"
    >
      <div className="my-8 w-full max-w-2xl rounded-xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] bg-[#0B1F3A] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F97316] text-white">
              <BookPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="enroll-existing-student-title"
                className="text-base font-bold text-white"
              >
                Enroll Existing Student in Additional Course
              </h3>
              <p className="text-xs text-slate-300">
                Adds a new course admission &amp; fee plan under the learner&apos;s permanent
                Student ID without duplicating their profile.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multi-course enrollment modal"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[80vh] overflow-y-auto p-6 space-y-5 text-xs">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Existing Student Selector */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174A85]">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>1. Existing Student Identity</span>
            </div>

            {preselectedStudent ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5">
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A]">
                    {preselectedStudent.fullName}
                  </p>
                  <p className="font-mono text-xs text-[#475569]">
                    {preselectedStudent.studentCode} · {preselectedStudent.mobile}
                  </p>
                </div>
                <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  Existing Student ID Linked
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Filter by name, mobile, or EE-STU ID..."
                    aria-label="Search existing student"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>

                <label className="block space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Select Existing Student *
                  </span>
                  <select
                    required
                    value={selectedStudentId}
                    onChange={(e) => {
                      setSelectedStudentId(e.target.value);
                      setError(null);
                    }}
                    disabled={loadingLookups && students.length === 0}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                  >
                    <option value="">
                      {loadingLookups ? 'Loading students…' : '-- Choose existing learner --'}
                    </option>
                    {filteredStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.studentCode} · {s.mobile} · {s.enrollmentCount} course
                        {s.enrollmentCount === 1 ? '' : 's'})
                      </option>
                    ))}
                  </select>
                </label>

                {selectedStudentSummary && (
                  <p className="text-[11px] text-[#475569]">
                    Enrolling under permanent ID{' '}
                    <span className="font-mono font-semibold text-[#174A85]">
                      {selectedStudentSummary.studentCode}
                    </span>{' '}
                    — personal &amp; guardian profile will be reused automatically.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 2. Course, Mode & Optional Batch */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174A85]">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              <span>2. New Course &amp; Delivery Mode</span>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold text-[#0B1F3A]">
                Course from Central Course Master *
              </span>
              <select
                required
                value={selectedCourseSlug}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
              >
                {catalogCourses.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                    {c.commercial.onlineCourseFeeInr !== null
                      ? ` (Online ${formatInr(c.commercial.onlineCourseFeeInr)})`
                      : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <span className="block font-semibold text-[#0B1F3A]">Learning Mode *</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['ONLINE', 'CLASSROOM', 'HYBRID'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleModeChange(mode)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        learningMode === mode
                          ? 'border-[#174A85] bg-[#174A85] text-white'
                          : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {mode === 'ONLINE'
                        ? 'Online'
                        : mode === 'CLASSROOM'
                          ? 'Classroom'
                          : 'Hybrid'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Training Batch (Optional)
                </span>
                <select
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  <option value="">Self-paced / Assign batch later</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id} disabled={b.availableSeats <= 0}>
                      {b.batchCode} · {b.batchName} ({b.availableSeats} seats left)
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* 3. Separated Fee Structure & Digital Access */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#0B1F3A]">
                3. Separated Fee Structure &amp; LMS Digital Access
              </p>
              {netPayablePreview !== null && (
                <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-800">
                  Net Payable: {formatInr(netPayablePreview)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Online Course Fee (INR)</span>
                <input
                  type="number"
                  min={0}
                  value={onlineFeeInr}
                  onChange={(e) => setOnlineFeeInr(e.target.value)}
                  placeholder="e.g. 2999"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0B1F3A]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Discount (INR)</span>
                <input
                  type="number"
                  min={0}
                  value={discountInr}
                  onChange={(e) => setDiscountInr(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0B1F3A]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Digital Access (Months)
                </span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={digitalAccessMonths}
                  onChange={(e) => setDigitalAccessMonths(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0B1F3A]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={optionalClassroomOpted}
                  onChange={(e) => setOptionalClassroomOpted(e.target.checked)}
                  className="accent-[#174A85]"
                />
                <span className="font-semibold text-[#0B1F3A]">
                  Add Optional Varanasi Classroom Training (Separate Fee)
                </span>
              </label>

              <label className="inline-flex items-center gap-2">
                <span className="font-semibold text-[#475569]">LMS Access:</span>
                <select
                  value={digitalAccessStatus}
                  onChange={(e) =>
                    setDigitalAccessStatus(e.target.value as DigitalAccessStatus)
                  }
                  className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F3A]"
                >
                  {DIGITAL_ACCESS_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {optionalClassroomOpted && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">
                    Optional Classroom Fee (INR)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={optionalClassroomFeeInr}
                    onChange={(e) => setOptionalClassroomFeeInr(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0B1F3A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#0B1F3A]">Campus Location</span>
                  <input
                    type="text"
                    value={campusLocation}
                    onChange={(e) => setCampusLocation(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-semibold text-[#0B1F3A]">
                Payment Summary Note (Optional)
              </span>
              <input
                type="text"
                value={paymentSummaryNote}
                onChange={(e) => setPaymentSummaryNote(e.target.value)}
                placeholder="e.g. Online course fee settled via UPI"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#0B1F3A]">Remarks (Optional)</span>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Second skill program under same Student ID"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedStudentId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C] disabled:opacity-50 cursor-pointer"
            >
              <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Enrolling Course…' : 'Confirm Additional Course'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
