import {
  AlertCircle,
  CheckCircle2,
  History,
  IndianRupee,
  Lock,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCourseListItem,
  AdminPriceHistoryEntry,
  CourseCommercialDoc,
  CourseContentCompleteness,
  CoursePricingType,
} from '../types';
import { formatDateTime } from '../utils/formatters';

function formatInr(amount: number | null): string {
  if (amount === null) return 'Not set / Pending';
  return `₹${amount.toLocaleString('en-IN')}`;
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
}

export interface AdminCoursePricingPageProps {
  readonly initialCourseId?: string;
}

export function AdminCoursePricingPage({
  initialCourseId,
}: AdminCoursePricingPageProps = {}) {
  const { hasPermission } = useAdminAuth();
  const canManagePricing = hasPermission('courses.pricing.manage');

  const requestedCourseId =
    initialCourseId ??
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('courseId') ?? ''
      : '');

  const [courses, setCourses] = useState<readonly AdminCourseListItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(requestedCourseId);
  const [loadingCourses, setLoadingCourses] = useState(true);

  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [lockVersion, setLockVersion] = useState<number>(1);
  const [publishedPricing, setPublishedPricing] =
    useState<CourseCommercialDoc | null>(null);
  const [priceHistory, setPriceHistory] = useState<
    readonly AdminPriceHistoryEntry[]
  >([]);

  // Draft form state
  const [pricingType, setPricingType] = useState<CoursePricingType>('paid');
  const [onlineCourseFeeInr, setOnlineCourseFeeInr] = useState('');
  const [listFeeInr, setListFeeInr] = useState('');
  const [promotionalFeeInr, setPromotionalFeeInr] = useState('');
  const [discountLabel, setDiscountLabel] = useState('');
  const [discountValidFrom, setDiscountValidFrom] = useState('');
  const [discountValidUntil, setDiscountValidUntil] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [installmentNote, setInstallmentNote] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [feeVerificationStatus, setFeeVerificationStatus] =
    useState<CourseContentCompleteness>('pending_owner_input');

  // Optional classroom fee state (strictly separate from online fee)
  const [classroomEnabled, setClassroomEnabled] = useState(false);
  const [classroomAvailable, setClassroomAvailable] = useState<string>('true');
  const [campusLocation, setCampusLocation] = useState('');
  const [classroomDurationMonths, setClassroomDurationMonths] = useState('');
  const [classroomInstallmentAmount, setClassroomInstallmentAmount] =
    useState('');
  const [classroomInstallmentCount, setClassroomInstallmentCount] =
    useState('');
  const [classroomTotalFee, setClassroomTotalFee] = useState('');
  const [classroomCombinedTotal, setClassroomCombinedTotal] = useState('');
  const [classroomTermsNote, setClassroomTermsNote] = useState('');

  // Mandatory audit reason
  const [changeReason, setChangeReason] = useState('');

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    setError(null);
    try {
      const res = await adminApi.listCourses({
        page: 1,
        pageSize: 100,
        sortBy: 'displayOrder',
        sortDir: 'asc',
      });
      setCourses(res.items);
      if (res.items.length > 0) {
        setSelectedCourseId((prev) => {
          if (requestedCourseId && res.items.some((item) => item.id === requestedCourseId)) {
            return requestedCourseId;
          }
          if (prev && res.items.some((item) => item.id === prev)) {
            return prev;
          }
          return res.items[0].id;
        });
      }
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load courses for pricing.'
      );
    } finally {
      setLoadingCourses(false);
    }
  }, [requestedCourseId]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const hydratePricingForm = useCallback(
    (data: {
      readonly courseCode: string;
      readonly name: string;
      readonly lockVersion: number;
      readonly draftPricing: CourseCommercialDoc;
      readonly publishedPricing: CourseCommercialDoc | null;
      readonly feeVerificationStatus: CourseContentCompleteness;
      readonly priceHistory: readonly AdminPriceHistoryEntry[];
    }) => {
      setCourseCode(data.courseCode);
      setCourseName(data.name);
      setLockVersion(data.lockVersion);
      setPublishedPricing(data.publishedPricing);
      setPriceHistory(data.priceHistory);
      setFeeVerificationStatus(data.feeVerificationStatus);

      const d = data.draftPricing;
      setPricingType(d.pricingType);
      setOnlineCourseFeeInr(
        d.onlineCourseFeeInr !== null ? String(d.onlineCourseFeeInr) : ''
      );
      setListFeeInr(d.listFeeInr !== null ? String(d.listFeeInr) : '');
      setPromotionalFeeInr(
        d.promotionalFeeInr !== null ? String(d.promotionalFeeInr) : ''
      );
      setDiscountLabel(d.discountLabel ?? '');
      setDiscountValidFrom(d.discountValidFrom ?? '');
      setDiscountValidUntil(d.discountValidUntil ?? '');
      setEffectiveFrom(d.effectiveFrom ?? '');
      setInstallmentNote(d.installmentNote ?? '');
      setPaymentTerms(d.paymentTerms ?? '');

      if (d.optionalClassroom) {
        setClassroomEnabled(true);
        setClassroomAvailable(
          d.optionalClassroom.available === null
            ? 'null'
            : String(d.optionalClassroom.available)
        );
        setCampusLocation(d.optionalClassroom.campusLocation ?? '');
        setClassroomDurationMonths(
          d.optionalClassroom.durationMonths !== null
            ? String(d.optionalClassroom.durationMonths)
            : ''
        );
        setClassroomInstallmentAmount(
          d.optionalClassroom.installmentAmountInr !== null
            ? String(d.optionalClassroom.installmentAmountInr)
            : ''
        );
        setClassroomInstallmentCount(
          d.optionalClassroom.installmentCount !== null
            ? String(d.optionalClassroom.installmentCount)
            : ''
        );
        setClassroomTotalFee(
          d.optionalClassroom.totalClassroomFeeInr !== null
            ? String(d.optionalClassroom.totalClassroomFeeInr)
            : ''
        );
        setClassroomCombinedTotal(
          d.optionalClassroom.combinedTotalInr !== null
            ? String(d.optionalClassroom.combinedTotalInr)
            : ''
        );
        setClassroomTermsNote(d.optionalClassroom.paymentTermsNote ?? '');
      } else {
        setClassroomEnabled(false);
        setClassroomAvailable('true');
        setCampusLocation('');
        setClassroomDurationMonths('');
        setClassroomInstallmentAmount('');
        setClassroomInstallmentCount('');
        setClassroomTotalFee('');
        setClassroomCombinedTotal('');
        setClassroomTermsNote('');
      }
      setChangeReason('');
    },
    []
  );

  const loadSelectedPricing = useCallback(
    async (courseId: string) => {
      if (!courseId) return;
      setLoadingDetail(true);
      setError(null);
      setSuccess(null);
      try {
        const res = await adminApi.getCoursePricing(courseId);
        hydratePricingForm(res);
      } catch (err) {
        setError(
          err instanceof AdminApiError
            ? err.message
            : 'Unable to load pricing details.'
        );
      } finally {
        setLoadingDetail(false);
      }
    },
    [hydratePricingForm]
  );

  useEffect(() => {
    if (selectedCourseId) {
      void loadSelectedPricing(selectedCourseId);
    }
  }, [selectedCourseId, loadSelectedPricing]);

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePricing || !selectedCourseId) return;
    if (changeReason.trim().length < 5) {
      setError(
        'A clear pricing change reason (minimum 5 characters) is mandatory for the immutable price history log.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi.updateCoursePricing(selectedCourseId, {
        expectedLockVersion: lockVersion,
        pricingType,
        onlineCourseFeeInr: parseOptionalInt(onlineCourseFeeInr),
        listFeeInr: parseOptionalInt(listFeeInr),
        promotionalFeeInr: parseOptionalInt(promotionalFeeInr),
        discountLabel: discountLabel.trim() || null,
        discountValidFrom: discountValidFrom.trim() || null,
        discountValidUntil: discountValidUntil.trim() || null,
        effectiveFrom: effectiveFrom.trim() || null,
        installmentNote: installmentNote.trim() || null,
        paymentTerms: paymentTerms.trim() || null,
        optionalClassroom: classroomEnabled
          ? {
              available:
                classroomAvailable === 'null'
                  ? null
                  : classroomAvailable === 'true',
              campusLocation: campusLocation.trim() || null,
              durationMonths: parseOptionalInt(classroomDurationMonths),
              installmentAmountInr: parseOptionalInt(
                classroomInstallmentAmount
              ),
              installmentCount: parseOptionalInt(classroomInstallmentCount),
              totalClassroomFeeInr: parseOptionalInt(classroomTotalFee),
              combinedTotalInr: parseOptionalInt(classroomCombinedTotal),
              paymentTermsNote: classroomTermsNote.trim() || null,
            }
          : null,
        feeVerificationStatus,
        reason: changeReason.trim(),
      });
      await loadSelectedPricing(selectedCourseId);
      setSuccess(
        'Draft pricing updated and recorded in the immutable price history ledger. Publish the course from the Course Editor to push updated fees live.'
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to save pricing update.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Course Pricing &amp; Immutable Price History
          </h2>
          <p className="text-sm text-[#64748B]">
            Online course fees and strictly optional campus classroom fees are
            governed separately. Every pricing update is append-only.
          </p>
        </div>

        <div className="w-full sm:w-80">
          <label
            htmlFor="pricing-course-select"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1"
          >
            Select Course
          </label>
          <select
            id="pricing-course-select"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            disabled={loadingCourses}
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#174A85] focus:outline-none"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Existing-student fee protection policy */}
      <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
        <div>
          <p className="font-semibold">
            Existing-Student Fee Snapshot Protection Policy
          </p>
          <p className="mt-0.5 text-amber-900">
            Future fee changes apply only to new enrollments after publication.
            Previously enrolled students retain the exact fee terms captured at
            their time of enrollment.
          </p>
        </div>
      </div>

      {!canManagePricing && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748B]" />
          <span>
            Read-only mode: your role includes{' '}
            <span className="font-mono">courses.pricing.view</span> but not{' '}
            <span className="font-mono">courses.pricing.manage</span>. Pricing
            edits are enforced server-side.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {loadingDetail ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading pricing ledger…
        </div>
      ) : (
        <>
          {/* Draft vs Published comparison strip */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Live Published Snapshot ({courseCode})
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-[#64748B]">Online Course Fee</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-[#102A43]">
                    {publishedPricing
                      ? formatInr(publishedPricing.onlineCourseFeeInr)
                      : 'Not published'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">
                    Optional Classroom Total
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums text-[#102A43]">
                    {publishedPricing?.optionalClassroom
                      ? formatInr(
                          publishedPricing.optionalClassroom.totalClassroomFeeInr
                        )
                      : 'None / Not applicable'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#174A85]">
                Current Working Draft ({courseName})
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-[#64748B]">Draft Online Fee</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-[#102A43]">
                    {formatInr(parseOptionalInt(onlineCourseFeeInr))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">
                    Fee Verification Status
                  </p>
                  <p className="mt-0.5 font-medium text-[#102A43]">
                    {feeVerificationStatus.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Pricing Editor Form */}
          <form
            onSubmit={handleSavePricing}
            className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-[#174A85]" />
                <h3 className="text-sm font-semibold text-[#102A43]">
                  Draft Pricing Configuration
                </h3>
              </div>
              <span className="font-mono text-xs text-[#64748B]">
                Lock v{lockVersion}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Pricing Model
                </label>
                <select
                  value={pricingType}
                  disabled={!canManagePricing}
                  onChange={(e) =>
                    setPricingType(e.target.value as CoursePricingType)
                  }
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                >
                  <option value="paid">Paid Course</option>
                  <option value="free">Free Course</option>
                  <option value="enquiry_only">Enquiry Only / Unverified</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Online Course Fee (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="Leave blank if pending"
                  value={onlineCourseFeeInr}
                  disabled={!canManagePricing}
                  onChange={(e) => setOnlineCourseFeeInr(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#102A43] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Fee Verification Status
                </label>
                <select
                  value={feeVerificationStatus}
                  disabled={!canManagePricing}
                  onChange={(e) =>
                    setFeeVerificationStatus(
                      e.target.value as CourseContentCompleteness
                    )
                  }
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                >
                  <option value="owner_verified">Owner Verified</option>
                  <option value="partial_verified">Partial Verified</option>
                  <option value="pending_owner_input">
                    Pending Owner Input
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Standard / List Fee (INR, Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="Optional"
                  value={listFeeInr}
                  disabled={!canManagePricing}
                  onChange={(e) => setListFeeInr(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#102A43] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Promotional / Offer Fee (INR, Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="Optional"
                  value={promotionalFeeInr}
                  disabled={!canManagePricing}
                  onChange={(e) => setPromotionalFeeInr(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums text-[#102A43] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Discount Label (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Early Admission Offer"
                  value={discountLabel}
                  disabled={!canManagePricing}
                  onChange={(e) => setDiscountLabel(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Discount Valid From
                </label>
                <input
                  type="date"
                  value={discountValidFrom}
                  disabled={!canManagePricing}
                  onChange={(e) => setDiscountValidFrom(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Discount Valid Until
                </label>
                <input
                  type="date"
                  value={discountValidUntil}
                  disabled={!canManagePricing}
                  onChange={(e) => setDiscountValidUntil(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Effective From
                </label>
                <input
                  type="date"
                  value={effectiveFrom}
                  disabled={!canManagePricing}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Installment Note (Optional)
                </label>
                <input
                  type="text"
                  value={installmentNote}
                  disabled={!canManagePricing}
                  onChange={(e) => setInstallmentNote(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Payment Terms
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  disabled={!canManagePricing}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43] disabled:bg-slate-50"
                />
              </div>
            </div>

            {/* Strictly Optional Classroom Fee Section */}
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#102A43]">
                    Optional Campus Classroom Training Fee (Strictly Separate)
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Classroom practical training is always strictly optional and
                    never bundled implicitly into the online course fee.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43]">
                  <input
                    type="checkbox"
                    checked={classroomEnabled}
                    disabled={!canManagePricing}
                    onChange={(e) => setClassroomEnabled(e.target.checked)}
                  />
                  Configure Optional Classroom Fee
                </label>
              </div>

              {classroomEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Availability
                    </label>
                    <select
                      value={classroomAvailable}
                      disabled={!canManagePricing}
                      onChange={(e) => setClassroomAvailable(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                    >
                      <option value="true">Available (Optional)</option>
                      <option value="false">Not Available</option>
                      <option value="null">Pending Confirmation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Campus Location
                    </label>
                    <input
                      type="text"
                      value={campusLocation}
                      disabled={!canManagePricing}
                      onChange={(e) => setCampusLocation(e.target.value)}
                      placeholder="e.g., Barrackpore, Kolkata"
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Classroom Duration (Months)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={classroomDurationMonths}
                      disabled={!canManagePricing}
                      onChange={(e) =>
                        setClassroomDurationMonths(e.target.value)
                      }
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Total Classroom Fee (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={classroomTotalFee}
                      disabled={!canManagePricing}
                      onChange={(e) => setClassroomTotalFee(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Installment Amount (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={classroomInstallmentAmount}
                      disabled={!canManagePricing}
                      onChange={(e) =>
                        setClassroomInstallmentAmount(e.target.value)
                      }
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Installment Count
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={classroomInstallmentCount}
                      disabled={!canManagePricing}
                      onChange={(e) =>
                        setClassroomInstallmentCount(e.target.value)
                      }
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Combined Total (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={classroomCombinedTotal}
                      disabled={!canManagePricing}
                      onChange={(e) =>
                        setClassroomCombinedTotal(e.target.value)
                      }
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Classroom Terms Note
                    </label>
                    <input
                      type="text"
                      value={classroomTermsNote}
                      disabled={!canManagePricing}
                      onChange={(e) => setClassroomTermsNote(e.target.value)}
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            {canManagePricing && (
              <div className="flex flex-col gap-3 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="pricing-change-reason"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Mandatory Pricing Change Reason (Immutable Audit Record)
                  </label>
                  <input
                    id="pricing-change-reason"
                    type="text"
                    required
                    minLength={5}
                    placeholder="e.g., Owner approved 2026 revised online fee structure"
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Recording Price Update…' : 'Save Draft Pricing'}
                </button>
              </div>
            )}
          </form>

          {/* Immutable Price History Ledger */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#174A85]" />
                <h3 className="text-sm font-semibold text-[#102A43]">
                  Immutable Price History Ledger
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#64748B]">
                APPEND-ONLY · {priceHistory.length} RECORD
                {priceHistory.length === 1 ? '' : 'S'}
              </span>
            </div>

            {priceHistory.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#64748B]">
                No pricing revisions recorded yet for this course.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5">Effective / Recorded</th>
                      <th className="px-4 py-2.5">Online Fee Change</th>
                      <th className="px-4 py-2.5">Classroom Fee Change</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-[#334155]">
                    {priceHistory.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px]">
                          {formatDateTime(entry.createdAt)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <span className="text-[#64748B]">
                            {formatInr(entry.previousOnlineFeeInr)}
                          </span>{' '}
                          →{' '}
                          <span className="font-semibold text-[#102A43]">
                            {formatInr(entry.newOnlineFeeInr)}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <span className="text-[#64748B]">
                            {formatInr(entry.previousClassroomFeeInr)}
                          </span>{' '}
                          →{' '}
                          <span className="font-semibold text-[#102A43]">
                            {formatInr(entry.newClassroomFeeInr)}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-xs">{entry.reason}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#64748B]">
                          {entry.changedByEmail ?? 'System Seed'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
