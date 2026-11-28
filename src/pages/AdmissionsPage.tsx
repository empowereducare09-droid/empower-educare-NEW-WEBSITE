import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  Info,
  MessageCircle,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  CAMPUS_CONTACT,
} from '../config/campusContact';
import {
  formatDuration,
  formatInr,
  getPublicCourseBySlug,
  hasVerifiedCombinedFee,
  hasVerifiedCommercialInfo,
  hasVerifiedDuration,
  hasVerifiedModuleOutline,
  listPublicCourseCategories,
  listPublicCourses,
} from '../services/courseService';
import {
  ADMISSION_GENDERS,
  ALLOWED_LEARNING_MODES,
  containsSensitiveGovId,
  GENERAL_COUNSELLING_SLUG,
  GENERAL_COUNSELLING_TITLE,
  MAX_STUDENT_PHOTO_BYTES,
  MAX_SUPPORTING_DOC_BYTES,
  PREFERRED_BATCH_TIMINGS,
  PUBLIC_ADMISSION_DOC_TYPES,
  submitAdmissionEnquiry,
  submitPublicAdmissionApplication,
} from '../services/enquiryService';
import {
  EnquirySubmissionResult,
  LearningMode,
  PublicAdmissionDocumentType,
  PublicAdmissionDocumentUpload,
  PublicAdmissionGender,
  PublicAdmissionSubmissionResult,
} from '../types';
import { CourseFeeInvoiceModal } from '../components/finance/CourseFeeInvoiceModal';
import {
  buildProvisionalPublicReceipt,
  type PublicInstallmentOption,
} from '../utils/feeReceiptBuilder';
import { CourseMasterRecord } from '../types/courseMaster';
import { triggerIsolatedPrint } from '../utils/pdfExport';

interface AdmissionsPageProps {
  initialCourseSlug?: string;
  initialMode?: string;
  initialSource?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  navigate: (path: string) => void;
  onOpenCareerQuiz: () => void;
}

type AdmissionsTabMode = 'full_admission' | 'quick_enquiry';

const NOT_ANNOUNCED = 'Not yet announced';

const QUALIFICATION_OPTIONS = [
  '10th Pass',
  '12th Pass',
  'Undergraduate (Pursuing)',
  'Graduate (B.Com / B.A / B.Sc / BBA)',
  'Postgraduate',
  'Working Professional',
  'Business Owner',
  'Other',
];

const ALLOWED_PHOTO_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function parseLearningMode(raw?: string): LearningMode {
  if (raw && (ALLOWED_LEARNING_MODES as readonly string[]).includes(raw)) {
    return raw as LearningMode;
  }
  return 'Online';
}

function resolveInitialCourseSlug(raw?: string, fallbackFirstSlug?: string): string {
  if (raw && raw.trim() !== GENERAL_COUNSELLING_SLUG) {
    const match = getPublicCourseBySlug(raw);
    if (match) return match.slug;
  }
  return fallbackFirstSlug || GENERAL_COUNSELLING_SLUG;
}

function formatSourceLabel(raw?: string): string {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'career-assessment':
    case 'career-quiz':
      return 'Career Quiz';
    case 'ai-career-counselor':
    case 'ai_career_counselor':
      return 'AI Career Counselor';
    case 'course-detail':
    case 'course-enquiry':
      return 'Course Enquiry';
    case 'admission-form':
    case 'admissions-page':
      return 'Admission Form';
    case 'whatsapp':
    case 'whatsapp-cta':
      return 'WhatsApp';
    case 'partner':
    case 'partner-portal':
      return 'Authorized Partner Referral';
    case 'landing-page':
    case 'landing-pages':
      return 'Landing Pages';
    case 'campaign-utm':
    case 'utm':
      return 'Campaign Links (UTM)';
    case 'navbar':
      return 'Navigation Bar';
    case 'hero':
      return 'Homepage Hero';
    default:
      return 'Direct Website Visit';
  }
}

function formatDigitalAccessDetail(course: CourseMasterRecord): string | null {
  const isNinetyDayAccess =
    course.academic.durationLabel === '45 Days' &&
    course.digitalAccess.totalAccessMonths === 3 &&
    course.digitalAccess.additionalAccessMonths === 1.5;
  const total = isNinetyDayAccess
    ? '90 Days'
    : formatDuration(course.digitalAccess.totalAccessMonths);
  if (!total) return null;
  const additional = course.digitalAccess.additionalAccessMonths;
  if (typeof additional === 'number' && Number.isFinite(additional) && additional > 0) {
    if (additional === 1.5) {
      return `${total} total digital access (incl. 45 Days additional)`;
    }
    const unit = additional === 1 ? 'month' : 'months';
    return `${total} total digital access (incl. ${additional} additional ${unit})`;
  }
  return `${total} total digital access`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read file contents.'));
    reader.readAsDataURL(file);
  });
}

function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function AdmissionsPage({
  initialCourseSlug,
  initialMode,
  initialSource,
  utmSource,
  utmMedium,
  utmCampaign,
  navigate,
  onOpenCareerQuiz,
}: AdmissionsPageProps) {
  const publicCourses = useMemo(() => listPublicCourses(), []);
  const approvedCategories = useMemo(() => listPublicCourseCategories(), []);
  const defaultCourseSlug = publicCourses[0]?.slug ?? GENERAL_COUNSELLING_SLUG;

  const [activeTab, setActiveTab] = useState<AdmissionsTabMode>('full_admission');
  const receiptRef = useRef<HTMLDivElement | null>(null);

  // Shared course + mode context (keeps right-hand course fee sidebar live for both tabs)
  const [courseSlug, setCourseSlug] = useState<string>(() =>
    resolveInitialCourseSlug(initialCourseSlug, defaultCourseSlug)
  );
  const [learningMode, setLearningMode] = useState<LearningMode>(() =>
    parseLearningMode(initialMode)
  );

  // Full Public Admission Form state
  const [appStudentName, setAppStudentName] = useState('');
  const [appDob, setAppDob] = useState('');
  const [appGender, setAppGender] = useState<PublicAdmissionGender>('Male');
  const [appMobile, setAppMobile] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appAddress, setAppAddress] = useState('');
  const [appQualification, setAppQualification] = useState('Graduate (B.Com / B.A / B.Sc / BBA)');
  const [appGuardianName, setAppGuardianName] = useState('');
  const [appGuardianContact, setAppGuardianContact] = useState('');
  const [appBatchTiming, setAppBatchTiming] = useState<string>(PREFERRED_BATCH_TIMINGS[0]!);
  const [appPaymentPlan, setAppPaymentPlan] =
    useState<PublicInstallmentOption>('ONE_TIME');
  const [appRemarks, setAppRemarks] = useState('');
  const [appConsent, setAppConsent] = useState(false);
  const [appHoneypot, setAppHoneypot] = useState('');

  // Photo & Academic Supporting Documents state
  const [studentPhotoUrl, setStudentPhotoUrl] = useState<string | null>(null);
  const [studentPhotoName, setStudentPhotoName] = useState<string | null>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);

  const [supportingDocs, setSupportingDocs] = useState<PublicAdmissionDocumentUpload[]>([]);
  const [pendingDocType, setPendingDocType] = useState<PublicAdmissionDocumentType>('MARKSHEET');
  const [pendingDocTitle, setPendingDocTitle] = useState('');
  const [docUploadError, setDocUploadError] = useState<string | null>(null);

  const [appErrors, setAppErrors] = useState<Record<string, string>>({});
  const [appSubmitting, setAppSubmitting] = useState(false);
  const [appResult, setAppResult] = useState<PublicAdmissionSubmissionResult | null>(null);
  const [showOfficialReceiptModal, setShowOfficialReceiptModal] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  // Quick Course Enquiry state (preserved seamlessly)
  const [enquiryStudentName, setEnquiryStudentName] = useState('');
  const [enquiryMobile, setEnquiryMobile] = useState('');
  const [enquiryEmail, setEnquiryEmail] = useState('');
  const [enquiryCourseSlug, setEnquiryCourseSlug] = useState<string>(() =>
    resolveInitialCourseSlug(initialCourseSlug, GENERAL_COUNSELLING_SLUG)
  );
  const [enquiryQualification, setEnquiryQualification] = useState('');
  const [enquiryCityOrArea, setEnquiryCityOrArea] = useState('');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquiryConsent, setEnquiryConsent] = useState(false);
  const [enquiryHoneypot, setEnquiryHoneypot] = useState('');

  const [enquiryErrors, setEnquiryErrors] = useState<Record<string, string>>({});
  const [enquirySubmitting, setEnquirySubmitting] = useState(false);
  const [enquiryResult, setEnquiryResult] = useState<EnquirySubmissionResult | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  // Sync course & learning mode whenever URL query parameters change
  useEffect(() => {
    setCourseSlug(resolveInitialCourseSlug(initialCourseSlug, defaultCourseSlug));
    setEnquiryCourseSlug(resolveInitialCourseSlug(initialCourseSlug, GENERAL_COUNSELLING_SLUG));
    setLearningMode(parseLearningMode(initialMode));
    setAppResult(null);
    setEnquiryResult(null);
    setAppErrors({});
    setEnquiryErrors({});
  }, [initialCourseSlug, initialMode, defaultCourseSlug]);

  const invalidCourseQueryProvided = Boolean(
    initialCourseSlug &&
      initialCourseSlug.trim() !== '' &&
      initialCourseSlug.trim() !== GENERAL_COUNSELLING_SLUG &&
      !getPublicCourseBySlug(initialCourseSlug)
  );

  const activeSlugForSidebar = activeTab === 'full_admission' ? courseSlug : enquiryCourseSlug;
  const selectedCourse = useMemo(
    () =>
      activeSlugForSidebar === GENERAL_COUNSELLING_SLUG
        ? undefined
        : getPublicCourseBySlug(activeSlugForSidebar),
    [activeSlugForSidebar]
  );

  const activeCourseTitle = selectedCourse
    ? selectedCourse.name
    : GENERAL_COUNSELLING_TITLE;

  const selectedClassroomVerified =
    selectedCourse?.commercial.optionalClassroom?.available === true;

  const activeStudentDisplayName =
    activeTab === 'full_admission' ? appStudentName : enquiryStudentName;
  const activeNoteText =
    activeTab === 'full_admission'
      ? `Preferred Batch: ${appBatchTiming}`
      : enquiryMessage;
  const activeEnquiryRef =
    activeTab === 'full_admission'
      ? appResult?.ok
        ? appResult.applicationRef || appResult.admissionNumber || null
        : null
      : enquiryResult?.ok
        ? enquiryResult.enquiryRef || null
        : null;

  const whatsappDraftMessage = useMemo(
    () =>
      buildWhatsAppMessage({
        enquiryKind: 'admission',
        courseTitle: activeCourseTitle,
        learningMode,
        studentName: activeStudentDisplayName,
        note: activeNoteText,
        enquiryRef: activeEnquiryRef,
      }),
    [activeCourseTitle, learningMode, activeStudentDisplayName, activeNoteText, activeEnquiryRef]
  );

  const whatsappUrl = useMemo(
    () => buildWhatsAppUrl(CAMPUS_CONTACT.whatsappNumberE164, whatsappDraftMessage),
    [whatsappDraftMessage]
  );

  const clearAppError = (field: string) => {
    setAppErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };

  const clearEnquiryError = (field: string) => {
    setEnquiryErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };

  const handlePhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoUploadError(null);
    clearAppError('studentPhotoUrl');

    if (containsSensitiveGovId(file.name)) {
      setPhotoUploadError(
        'Government ID files cannot be uploaded. Please select a student passport photograph only.'
      );
      return;
    }

    if (!ALLOWED_PHOTO_MIMES.has(file.type.toLowerCase())) {
      setPhotoUploadError('Please upload a PNG, JPEG, or WEBP student photo (SVG/HTML blocked).');
      return;
    }

    if (file.size > MAX_STUDENT_PHOTO_BYTES) {
      setPhotoUploadError('Student photo must be 450 KB or smaller.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setStudentPhotoUrl(dataUrl);
      setStudentPhotoName(`${file.name} (${formatBytesLabel(file.size)})`);
    } catch {
      setPhotoUploadError('Could not read the selected image file. Please try another file.');
    }
  };

  const handleDocumentFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDocUploadError(null);
    clearAppError('supportingDocuments');

    if (supportingDocs.length >= 5) {
      setDocUploadError('Maximum 5 supporting academic documents can be attached.');
      return;
    }

    const defaultLabel =
      PUBLIC_ADMISSION_DOC_TYPES.find((t) => t.value === pendingDocType)?.label ??
      'Academic Document';
    const resolvedTitle = pendingDocTitle.trim() || `${defaultLabel} — ${file.name.replace(/\.[^.]+$/, '')}`;

    if (containsSensitiveGovId(file.name) || containsSensitiveGovId(resolvedTitle)) {
      setDocUploadError(
        'Government ID documents (Aadhaar, PAN, Passport, Voter ID, Driving License) are strictly excluded. Upload academic marksheets or signed admission forms only.'
      );
      return;
    }

    if (!ALLOWED_DOC_MIMES.has(file.type.toLowerCase())) {
      setDocUploadError('Supporting documents must be PDF, PNG, JPEG, or WEBP files.');
      return;
    }

    if (file.size > MAX_SUPPORTING_DOC_BYTES) {
      setDocUploadError('Each supporting document must be 1 MB or smaller.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const docEntry: PublicAdmissionDocumentUpload = {
        id: `pubdoc-${Date.now()}-${supportingDocs.length + 1}`,
        title: resolvedTitle.slice(0, 140),
        documentType: pendingDocType,
        fileName: file.name.slice(0, 140),
        mimeType: file.type.toLowerCase(),
        sizeBytes: file.size,
        dataUrl,
      };
      setSupportingDocs((prev) => [...prev, docEntry]);
      setPendingDocTitle('');
    } catch {
      setDocUploadError('Could not read the selected document file. Please try again.');
    }
  };

  const handleRemoveDocument = (docId: string) => {
    setSupportingDocs((prev) => prev.filter((d) => d.id !== docId));
    setDocUploadError(null);
    clearAppError('supportingDocuments');
  };

  const handleAdmissionSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAppSubmitting(true);

    const chosenCourse = getPublicCourseBySlug(courseSlug);
    const result = await submitPublicAdmissionApplication({
      studentName: appStudentName,
      dateOfBirth: appDob,
      gender: appGender,
      mobile: appMobile,
      email: appEmail,
      residentialAddress: appAddress,
      academicQualification: appQualification,
      guardianName: appGuardianName,
      guardianContact: appGuardianContact,
      courseSlug,
      courseTitle: chosenCourse ? chosenCourse.name : '',
      learningMode,
      preferredBatchTiming: appBatchTiming,
      studentPhotoUrl,
      supportingDocuments: supportingDocs,
      remarks: appRemarks,
      utmSource,
      utmMedium,
      utmCampaign,
      consentAccepted: appConsent,
      websiteHoneypot: appHoneypot,
    });

    setAppSubmitting(false);

    if (!result.ok) {
      setAppErrors(result.errors ?? { form: result.notice });
      setAppResult(null);
      return;
    }

    setAppErrors({});
    setAppResult(result);
  };

  const handleResetAdmissionForm = () => {
    setAppStudentName('');
    setAppDob('');
    setAppGender('Male');
    setAppMobile('');
    setAppEmail('');
    setAppAddress('');
    setAppQualification('Graduate (B.Com / B.A / B.Sc / BBA)');
    setAppGuardianName('');
    setAppGuardianContact('');
    setAppBatchTiming(PREFERRED_BATCH_TIMINGS[0]!);
    setAppPaymentPlan('ONE_TIME');
    setAppRemarks('');
    setStudentPhotoUrl(null);
    setStudentPhotoName(null);
    setPhotoUploadError(null);
    setSupportingDocs([]);
    setPendingDocTitle('');
    setDocUploadError(null);
    setAppConsent(false);
    setAppHoneypot('');
    setAppErrors({});
    setAppResult(null);
    setShowOfficialReceiptModal(false);
  };

  const handleCopyApplicationRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2500);
    } catch {
      setCopiedRef(false);
    }
  };

  const handleEnquirySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEnquirySubmitting(true);

    const enquiryCourse =
      enquiryCourseSlug === GENERAL_COUNSELLING_SLUG
        ? undefined
        : getPublicCourseBySlug(enquiryCourseSlug);

    const result = await submitAdmissionEnquiry({
      enquiryType:
        enquiryCourseSlug === GENERAL_COUNSELLING_SLUG
          ? 'general_admission'
          : 'course_admission',
      studentName: enquiryStudentName,
      mobile: enquiryMobile,
      email: enquiryEmail,
      courseSlug: enquiryCourseSlug,
      courseTitle: enquiryCourse ? enquiryCourse.name : GENERAL_COUNSELLING_TITLE,
      learningMode,
      qualification: enquiryQualification,
      cityOrArea: enquiryCityOrArea,
      message: enquiryMessage,
      enquirySource: initialSource || 'course-enquiry',
      utmSource,
      utmMedium,
      utmCampaign,
      consentAccepted: enquiryConsent,
      websiteHoneypot: enquiryHoneypot,
    });

    setEnquirySubmitting(false);

    if (!result.ok) {
      setEnquiryErrors(result.errors ?? { form: result.notice });
      setEnquiryResult(null);
      return;
    }

    setEnquiryErrors({});
    setEnquiryResult(result);
  };

  const handleResetEnquiry = () => {
    setEnquiryStudentName('');
    setEnquiryMobile('');
    setEnquiryEmail('');
    setEnquiryQualification('');
    setEnquiryCityOrArea('');
    setEnquiryMessage('');
    setEnquiryConsent(false);
    setEnquiryHoneypot('');
    setEnquiryErrors({});
    setEnquiryResult(null);
  };

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(whatsappDraftMessage);
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setCopiedDraft(false);
    }
  };

  const inputBaseClass =
    'w-full px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B] bg-white border rounded-lg transition-colors';

  const selectedOnlineFee = selectedCourse
    ? formatInr(selectedCourse.commercial.onlineCourseFeeInr)
    : null;
  const selectedDuration = selectedCourse
    ? formatDuration(selectedCourse.academic.durationMonths)
    : null;
  const selectedDigitalAccess = selectedCourse
    ? formatDigitalAccessDetail(selectedCourse)
    : null;
  const selectedClassroom = selectedCourse?.commercial.optionalClassroom ?? null;
  const selectedClassroomDuration = formatDuration(selectedClassroom?.durationMonths);
  const selectedClassroomInstAmt = formatInr(selectedClassroom?.installmentAmountInr);
  const selectedClassroomTotal = formatInr(selectedClassroom?.totalClassroomFeeInr);
  const selectedCombinedTotal =
    selectedCourse && hasVerifiedCombinedFee(selectedCourse)
      ? formatInr(selectedClassroom?.combinedTotalInr)
      : null;

  const admissionReceiptBundle = useMemo(() => {
    if (!appResult?.ok || !appResult.summary) return null;
    const onlineFee = selectedCourse?.commercial.onlineCourseFeeInr ?? 0;
    const classroomOpted =
      (appResult.summary.learningMode === 'Classroom' ||
        appResult.summary.learningMode === 'Hybrid') &&
      Boolean(selectedCourse?.commercial.optionalClassroom?.available);
    const classroomFee = classroomOpted
      ? selectedCourse?.commercial.optionalClassroom?.totalClassroomFeeInr ?? 0
      : 0;
    return buildProvisionalPublicReceipt({
      referenceId: appResult.admissionNumber ?? `ADM-${Date.now()}`,
      studentName: appResult.summary.studentName,
      studentCode: appResult.studentCode ?? appResult.admissionNumber,
      studentMobile: appMobile.trim() || appResult.summary.maskedMobile,
      studentEmail: appEmail.trim() || null,
      guardianName: appResult.summary.guardianName,
      studentAddress: appAddress.trim() || 'Varanasi, Uttar Pradesh',
      batchName: appResult.summary.preferredBatchTiming,
      courseSlug,
      courseTitle: appResult.summary.courseTitle,
      onlineFeeInr: onlineFee,
      optionalClassroomOpted: classroomOpted,
      optionalClassroomFeeInr: classroomFee,
      discountInr: 0,
      amountPaidNowInr: 0,
      paymentMode: 'UPI',
      transactionRef: appResult.admissionNumber ?? null,
      paymentDateIso: new Date().toISOString(),
      installmentOption: appPaymentPlan,
      statusLabel:
        appPaymentPlan === 'ONE_TIME'
          ? 'PROVISIONAL ADMISSION — FEE DUE'
          : 'PROVISIONAL INSTALLMENT PLAN SCHEDULED',
      remarks:
        appRemarks.trim() ||
        `Provisional Admission Confirmation (${appResult.admissionNumber ?? 'Pending Fee Desk Verification'})`,
    });
  }, [
    appResult,
    selectedCourse,
    appMobile,
    appEmail,
    appAddress,
    courseSlug,
    appPaymentPlan,
    appRemarks,
  ]);

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Header Band */}
      <section className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-5">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
            <span className="w-8 h-1 bg-[#F6A45B] rounded-full shrink-0" aria-hidden="true" />
            <span>
              Empower Educare · Since 2003 · {publicCourses.length} Official Programs
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#174A85]">
            Online Admission Form &amp; Course Enquiry
          </h1>
          <p className="text-base text-[#64748B] max-w-2xl leading-relaxed">
            Apply directly for admission across Empower Educare’s {publicCourses.length} verified
            programs with student photo and academic document upload, or submit a quick counselling
            enquiry. Online Course Fees and Optional Classroom Training fees are always transparent
            and billed separately.
          </p>

          {/* Clean 2-Mode Switcher */}
          <div
            role="tablist"
            aria-label="Admission portal mode"
            className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'full_admission'}
              onClick={() => setActiveTab('full_admission')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'full_admission'
                  ? 'bg-[#174A85] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#102A43]'
              }`}
            >
              Online Admission Form
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'quick_enquiry'}
              onClick={() => setActiveTab('quick_enquiry')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'quick_enquiry'
                  ? 'bg-[#174A85] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#102A43]'
              }`}
            >
              Quick Course Enquiry
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN */}
          <div className="lg:col-span-7 space-y-6">
            {(initialCourseSlug || initialSource) && !appResult && !enquiryResult && (
              <div className="bg-white border border-[#E5E7EB] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#102A43]">
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#174A85]">
                    Program Context Loaded · Source: {formatSourceLabel(initialSource)}
                  </p>
                  <p className="text-[#64748B]">
                    {invalidCourseQueryProvided
                      ? 'The requested course parameter was not found in the official public catalogue—please choose your desired course below.'
                      : selectedCourse
                        ? `Pre-selected ${selectedCourse.name} (${learningMode} mode). You may change course or batch timing anytime before submitting.`
                        : `Preferred mode: ${learningMode}. Choose your official program below.`}
                  </p>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 1: COMPLETE ONLINE ADMISSION FORM                             */}
            {/* ================================================================= */}
            {activeTab === 'full_admission' && (
              <>
                {appResult?.ok && appResult.summary ? (
                  <section
                    ref={receiptRef}
                    aria-live="polite"
                    className="bg-white border border-emerald-300 rounded-xl p-6 sm:p-8 space-y-6 shadow-xs ee-reveal"
                  >
                    <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] pb-5">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="w-7 h-7 shrink-0 text-emerald-600 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                            Provisional Admission Application Submitted
                          </p>
                          <h2 className="text-2xl font-bold text-[#174A85]">
                            Admission Confirmation Receipt
                          </h2>
                          <p className="text-xs text-[#64748B]">
                            Empower Educare · Official Admissions Register · Since 2003
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => triggerIsolatedPrint(receiptRef.current)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer print:hidden"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print Receipt
                      </button>
                    </div>

                    <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-[#102A43] leading-relaxed space-y-2">
                      <p>{appResult.notice}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <div>
                          <span className="text-xs text-[#475569] block">
                            Official Admission Reference ID
                          </span>
                          <span className="font-mono text-base font-bold text-emerald-900 bg-white border border-emerald-300 px-2.5 py-0.5 rounded inline-block mt-0.5">
                            {appResult.admissionNumber}
                          </span>
                        </div>
                        {appResult.studentCode && (
                          <div>
                            <span className="text-xs text-[#475569] block">Student Code</span>
                            <span className="font-mono text-sm font-semibold text-[#174A85] bg-white border border-[#CBD5E1] px-2.5 py-0.5 rounded inline-block mt-0.5">
                              {appResult.studentCode}
                            </span>
                          </div>
                        )}
                        {appResult.admissionNumber && (
                          <button
                            type="button"
                            onClick={() => handleCopyApplicationRef(appResult.admissionNumber!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 cursor-pointer print:hidden"
                          >
                            {copiedRef ? (
                              <>
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                Copied ID
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy Reference ID
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl text-sm">
                      <div>
                        <dt className="text-xs text-[#64748B]">Applicant Full Name</dt>
                        <dd className="font-semibold text-[#102A43] mt-0.5">
                          {appResult.summary.studentName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Guardian / Parent Name</dt>
                        <dd className="font-semibold text-[#102A43] mt-0.5">
                          {appResult.summary.guardianName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Registered Mobile (Masked)</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#102A43] mt-0.5">
                          +91 {appResult.summary.maskedMobile}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Submitted At (IST)</dt>
                        <dd className="font-mono text-xs font-semibold text-[#102A43] mt-1">
                          {appResult.submittedAtIst}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-[#64748B]">Applied Program</dt>
                        <dd className="font-semibold text-[#174A85] mt-0.5">
                          {appResult.summary.courseTitle}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Learning Mode</dt>
                        <dd className="font-semibold text-[#102A43] mt-0.5">
                          {appResult.summary.learningMode}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Preferred Batch Timing</dt>
                        <dd className="font-semibold text-[#102A43] mt-0.5">
                          {appResult.summary.preferredBatchTiming}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Student Photo</dt>
                        <dd className="font-medium text-[#102A43] mt-0.5">
                          {appResult.summary.photoAttached
                            ? 'Uploaded (Stored Privately for Admin Verification)'
                            : 'Not uploaded — can be submitted at campus/desk'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Academic Documents</dt>
                        <dd className="font-medium text-[#102A43] mt-0.5">
                          {appResult.summary.documentsCount > 0
                            ? `${appResult.summary.documentsCount} file(s) securely archived (${appResult.summary.documentNames.join(', ')})`
                            : 'None attached'}
                        </dd>
                      </div>
                    </dl>

                    {/* Official Student Fee Receipt & Installment Schedule Quick Card */}
                    {admissionReceiptBundle && (
                      <div
                        data-testid="admission-fee-receipt-card"
                        className="rounded-xl border border-[#174A85]/25 bg-[#F0F7FF] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden"
                      >
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold text-[#0B1F3A]">
                            Official Student Fee Receipt &amp; Schedule Ready (
                            <span className="font-mono text-[#174A85]">
                              {admissionReceiptBundle.receipt.receiptNumber}
                            </span>
                            )
                          </p>
                          <p className="text-[#475569]">
                            Plan:{' '}
                            <strong className="text-[#0B1F3A]">
                              {admissionReceiptBundle.installmentSummary.paymentPlanType}
                              {admissionReceiptBundle.installmentSummary.isInstallmentPlan
                                ? ` (${admissionReceiptBundle.installmentSummary.totalInstallments} Installments)`
                                : ''}
                            </strong>{' '}
                            · Net Course Fee:{' '}
                            <strong className="font-mono text-[#0B1F3A]">
                              ₹{admissionReceiptBundle.feePlan.netPayableInr.toLocaleString('en-IN')}
                            </strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="admission-view-print-fee-receipt-btn"
                          onClick={() => setShowOfficialReceiptModal(true)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#0B1F3A] text-white hover:bg-[#174A85] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View / Print Fee Receipt
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E5E7EB] print:hidden">
                      <button
                        type="button"
                        onClick={() => navigate('/pay-now')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg cursor-pointer ee-btn-orange"
                      >
                        Proceed to Fee Payment
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleResetAdmissionForm}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer ee-btn-blue"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Submit Another Application
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/courses')}
                        className="px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer ee-btn-outline"
                      >
                        Explore Courses
                      </button>
                    </div>

                    {showOfficialReceiptModal && admissionReceiptBundle && (
                      <CourseFeeInvoiceModal
                        receipt={admissionReceiptBundle.receipt}
                        feePlan={admissionReceiptBundle.feePlan}
                        student={admissionReceiptBundle.student}
                        studentEmail={appEmail.trim() || null}
                        batchName={admissionReceiptBundle.batchName}
                        courseCode={admissionReceiptBundle.courseCode}
                        installmentSummaryOverride={
                          admissionReceiptBundle.installmentSummary
                        }
                        paymentStatusOverride={
                          admissionReceiptBundle.paymentStatusOverride
                        }
                        allowAdminLookup={false}
                        onClose={() => setShowOfficialReceiptModal(false)}
                      />
                    )}
                  </section>
                ) : (
                  <form
                    onSubmit={handleAdmissionSubmit}
                    noValidate
                    aria-label="Online Admission Application Form"
                    className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-7"
                  >
                    <div className="space-y-1.5 pb-4 border-b border-[#E5E7EB]">
                      <h2 className="text-xl font-bold text-[#174A85]">
                        Official Student Admission Form
                      </h2>
                      <p className="text-xs text-[#64748B] leading-relaxed">
                        Complete all fields marked with{' '}
                        <span className="text-[#102A43] font-semibold">*</span>. Submitted
                        applications sync directly with Empower Educare’s Admissions Register for
                        counselor verification and batch allocation.
                      </p>
                    </div>

                    {appErrors.form && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-xs font-medium text-red-900"
                      >
                        {appErrors.form}
                      </div>
                    )}

                    {/* Anti-spam honeypot */}
                    <div className="sr-only" aria-hidden="true">
                      <label htmlFor="full-adm-website">Leave this field blank</label>
                      <input
                        id="full-adm-website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={appHoneypot}
                        onChange={(e) => setAppHoneypot(e.target.value)}
                      />
                    </div>

                    {/* SECTION 1: Student Personal & Academic Details */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85] border-b border-[#E2E8F0] pb-1.5">
                        1. Student Personal &amp; Academic Details
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5 sm:col-span-2">
                          <label
                            htmlFor="app-student-name"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Student Full Name <span aria-hidden="true">*</span>
                          </label>
                          <input
                            id="app-student-name"
                            name="studentName"
                            type="text"
                            required
                            autoComplete="name"
                            maxLength={120}
                            placeholder="As per academic marksheet (e.g., Ananya Tiwari)"
                            value={appStudentName}
                            onChange={(e) => {
                              setAppStudentName(e.target.value);
                              clearAppError('studentName');
                            }}
                            aria-invalid={Boolean(appErrors.studentName)}
                            className={`${inputBaseClass} ${
                              appErrors.studentName
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.studentName && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.studentName}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="app-dob"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Date of Birth <span aria-hidden="true">*</span>
                          </label>
                          <input
                            id="app-dob"
                            name="dateOfBirth"
                            type="date"
                            required
                            value={appDob}
                            onChange={(e) => {
                              setAppDob(e.target.value);
                              clearAppError('dateOfBirth');
                            }}
                            aria-invalid={Boolean(appErrors.dateOfBirth)}
                            className={`${inputBaseClass} font-mono ${
                              appErrors.dateOfBirth
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.dateOfBirth && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.dateOfBirth}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="app-gender"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Gender <span aria-hidden="true">*</span>
                          </label>
                          <select
                            id="app-gender"
                            name="gender"
                            value={appGender}
                            onChange={(e) => {
                              setAppGender(e.target.value as PublicAdmissionGender);
                              clearAppError('gender');
                            }}
                            className={`${inputBaseClass} border-[#CBD5E1] focus:border-[#174A85]`}
                          >
                            {ADMISSION_GENDERS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                          {appErrors.gender && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.gender}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="app-mobile"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Student Contact Number (+91) <span aria-hidden="true">*</span>
                          </label>
                          <input
                            id="app-mobile"
                            name="mobile"
                            type="tel"
                            inputMode="numeric"
                            required
                            placeholder="10-digit mobile number"
                            value={appMobile}
                            onChange={(e) => {
                              setAppMobile(e.target.value);
                              clearAppError('mobile');
                            }}
                            aria-invalid={Boolean(appErrors.mobile)}
                            className={`${inputBaseClass} font-mono tabular-nums ${
                              appErrors.mobile
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.mobile && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.mobile}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="app-email"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Email Address{' '}
                            <span className="text-[#64748B] font-normal">(Optional)</span>
                          </label>
                          <input
                            id="app-email"
                            name="email"
                            type="email"
                            placeholder="student@example.com"
                            value={appEmail}
                            onChange={(e) => {
                              setAppEmail(e.target.value);
                              clearAppError('email');
                            }}
                            aria-invalid={Boolean(appErrors.email)}
                            className={`${inputBaseClass} ${
                              appErrors.email
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.email && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.email}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                          <label
                            htmlFor="app-qualification"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Academic Qualification <span aria-hidden="true">*</span>
                          </label>
                          <select
                            id="app-qualification"
                            name="academicQualification"
                            value={appQualification}
                            onChange={(e) => {
                              setAppQualification(e.target.value);
                              clearAppError('academicQualification');
                            }}
                            className={`${inputBaseClass} border-[#CBD5E1] focus:border-[#174A85]`}
                          >
                            {QUALIFICATION_OPTIONS.map((q) => (
                              <option key={q} value={q}>
                                {q}
                              </option>
                            ))}
                          </select>
                          {appErrors.academicQualification && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.academicQualification}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                          <label
                            htmlFor="app-address"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Residential Address <span aria-hidden="true">*</span>
                          </label>
                          <textarea
                            id="app-address"
                            name="residentialAddress"
                            rows={2}
                            required
                            maxLength={320}
                            placeholder="House/Flat No., Street/Locality, City, State & PIN Code"
                            value={appAddress}
                            onChange={(e) => {
                              setAppAddress(e.target.value);
                              clearAppError('residentialAddress');
                            }}
                            aria-invalid={Boolean(appErrors.residentialAddress)}
                            className={`${inputBaseClass} resize-y ${
                              appErrors.residentialAddress
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.residentialAddress && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.residentialAddress}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* SECTION 2: Guardian / Parent Contact */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85] border-b border-[#E2E8F0] pb-1.5">
                        2. Guardian / Parent Contact Details
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="app-guardian-name"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Father / Mother / Guardian Name <span aria-hidden="true">*</span>
                          </label>
                          <input
                            id="app-guardian-name"
                            name="guardianName"
                            type="text"
                            required
                            maxLength={120}
                            placeholder="e.g., Shri Rajesh Tiwari"
                            value={appGuardianName}
                            onChange={(e) => {
                              setAppGuardianName(e.target.value);
                              clearAppError('guardianName');
                            }}
                            aria-invalid={Boolean(appErrors.guardianName)}
                            className={`${inputBaseClass} ${
                              appErrors.guardianName
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.guardianName && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.guardianName}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="app-guardian-contact"
                            className="block text-xs font-semibold text-[#102A43]"
                          >
                            Guardian Contact Number (+91) <span aria-hidden="true">*</span>
                          </label>
                          <input
                            id="app-guardian-contact"
                            name="guardianContact"
                            type="tel"
                            inputMode="numeric"
                            required
                            placeholder="10-digit guardian mobile"
                            value={appGuardianContact}
                            onChange={(e) => {
                              setAppGuardianContact(e.target.value);
                              clearAppError('guardianContact');
                            }}
                            aria-invalid={Boolean(appErrors.guardianContact)}
                            className={`${inputBaseClass} font-mono tabular-nums ${
                              appErrors.guardianContact
                                ? 'border-red-600'
                                : 'border-[#CBD5E1] focus:border-[#174A85]'
                            }`}
                          />
                          {appErrors.guardianContact && (
                            <p role="alert" className="text-xs text-red-700">
                              {appErrors.guardianContact}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* SECTION 3: Course & Batch Selection */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85] border-b border-[#E2E8F0] pb-1.5">
                        3. Course Selection &amp; Preferred Batch Timing
                      </h3>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="app-course"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Select Official Course ({publicCourses.length} Verified Programs){' '}
                          <span aria-hidden="true">*</span>
                        </label>
                        <select
                          id="app-course"
                          name="courseSlug"
                          value={courseSlug}
                          onChange={(e) => {
                            setCourseSlug(e.target.value);
                            clearAppError('courseSlug');
                          }}
                          className={`${inputBaseClass} ${
                            appErrors.courseSlug
                              ? 'border-red-600'
                              : 'border-[#CBD5E1] focus:border-[#174A85]'
                          }`}
                        >
                          {approvedCategories.length > 0
                            ? approvedCategories.map((cat) => (
                                <optgroup key={cat.id} label={cat.label}>
                                  {publicCourses
                                    .filter((c) => c.category?.id === cat.id)
                                    .map((c) => (
                                      <option key={c.slug} value={c.slug}>
                                        {c.name}
                                      </option>
                                    ))}
                                </optgroup>
                              ))
                            : publicCourses.map((c) => (
                                <option key={c.slug} value={c.slug}>
                                  {c.name}
                                </option>
                              ))}
                        </select>
                        {appErrors.courseSlug && (
                          <p role="alert" className="text-xs text-red-700">
                            {appErrors.courseSlug}
                          </p>
                        )}
                      </div>

                      <fieldset className="space-y-2">
                        <legend className="text-xs font-semibold text-[#102A43]">
                          Preferred Learning Mode <span aria-hidden="true">*</span>
                        </legend>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {ALLOWED_LEARNING_MODES.map((m) => {
                            const active = learningMode === m;
                            const helper =
                              m === 'Online'
                                ? 'Online LMS from anywhere'
                                : m === 'Classroom'
                                  ? selectedClassroomVerified
                                    ? 'Optional classroom (separate fee)'
                                    : 'Subject to center schedule'
                                  : selectedClassroomVerified
                                    ? 'Online + optional classroom'
                                    : 'Online + classroom (if available)';
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => {
                                  setLearningMode(m);
                                  clearAppError('learningMode');
                                }}
                                aria-pressed={active}
                                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#F6A45B] border-[#102A43]/25 text-[#102A43]'
                                    : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#102A43] hover:border-[#174A85]'
                                }`}
                              >
                                <span className="block text-sm font-bold">{m}</span>
                                <span
                                  className={`block text-[11px] mt-0.5 ${
                                    active ? 'text-[#102A43]/85' : 'text-[#64748B]'
                                  }`}
                                >
                                  {helper}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="app-batch-timing"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Preferred Batch Timing <span aria-hidden="true">*</span>
                        </label>
                        <select
                          id="app-batch-timing"
                          name="preferredBatchTiming"
                          value={appBatchTiming}
                          onChange={(e) => {
                            setAppBatchTiming(e.target.value);
                            clearAppError('preferredBatchTiming');
                          }}
                          className={`${inputBaseClass} border-[#CBD5E1] focus:border-[#174A85]`}
                        >
                          {PREFERRED_BATCH_TIMINGS.map((slot) => (
                            <option key={slot} value={slot}>
                              {slot}
                            </option>
                          ))}
                        </select>
                        {appErrors.preferredBatchTiming && (
                          <p role="alert" className="text-xs text-red-700">
                            {appErrors.preferredBatchTiming}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="app-payment-plan"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Preferred Fee Payment Plan{' '}
                          <span className="text-[#64748B] font-normal">
                            (Reflected on Official Fee Receipt &amp; Schedule)
                          </span>
                        </label>
                        <select
                          id="app-payment-plan"
                          name="paymentPlan"
                          value={appPaymentPlan}
                          onChange={(e) =>
                            setAppPaymentPlan(
                              e.target.value as PublicInstallmentOption
                            )
                          }
                          className={`${inputBaseClass} border-[#CBD5E1] focus:border-[#174A85]`}
                        >
                          <option value="ONE_TIME">
                            One-Time Full Fee Payment
                          </option>
                          <option value="TWO_INSTALLMENTS">
                            2 Installments Plan (Monthly Schedule)
                          </option>
                          <option value="THREE_INSTALLMENTS">
                            3 Installments Plan (Monthly Schedule)
                          </option>
                        </select>
                      </div>
                    </div>

                    {/* SECTION 4: Student Photo & Private Academic Supporting Documents */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85] border-b border-[#E2E8F0] pb-1.5">
                        4. Student Photograph &amp; Academic Supporting Documents
                      </h3>

                      <div className="flex items-start gap-2.5 rounded-lg border border-[#174A85]/20 bg-[#F0F7FF] p-3.5 text-xs text-[#102A43] leading-relaxed">
                        <ShieldCheck className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-[#174A85]">
                            Strict Student Privacy Policy — No Government IDs Required
                          </p>
                          <p className="text-[#475569] mt-0.5">
                            Do <strong>not</strong> upload or enter Aadhaar, PAN, Passport, Voter
                            ID, or Driving License numbers/scans. Only passport photographs and
                            academic marksheets or signed admission forms are accepted and stored
                            privately for Admissions Desk verification.
                          </p>
                        </div>
                      </div>

                      {/* Passport Photo Upload with Live Thumbnail Preview */}
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            {studentPhotoUrl ? (
                              <img
                                src={studentPhotoUrl}
                                alt="Student passport photo preview"
                                className="h-16 w-16 rounded-lg border border-[#CBD5E1] object-cover bg-white shrink-0"
                              />
                            ) : (
                              <div className="h-16 w-16 rounded-lg border border-dashed border-[#94A3B8] bg-white flex items-center justify-center text-[#64748B] shrink-0">
                                <Camera className="w-5 h-5" />
                              </div>
                            )}
                            <div>
                              <p className="text-xs font-bold text-[#102A43]">
                                Student Passport Photograph (Optional, Max 450 KB)
                              </p>
                              <p className="text-[11px] text-[#64748B] mt-0.5">
                                {studentPhotoName
                                  ? `Attached: ${studentPhotoName}`
                                  : 'Accepted formats: PNG, JPEG, or WEBP'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <label
                              htmlFor="app-photo-upload"
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#174A85] bg-white text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {studentPhotoUrl ? 'Replace Photo' : 'Upload Photo'}
                            </label>
                            <input
                              id="app-photo-upload"
                              aria-label="Upload student passport photograph"
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handlePhotoFileChange}
                              className="sr-only"
                            />
                            {studentPhotoUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentPhotoUrl(null);
                                  setStudentPhotoName(null);
                                  setPhotoUploadError(null);
                                }}
                                aria-label="Remove student photo"
                                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {(photoUploadError || appErrors.studentPhotoUrl) && (
                          <p role="alert" className="text-xs font-medium text-red-700">
                            {photoUploadError || appErrors.studentPhotoUrl}
                          </p>
                        )}
                      </div>

                      {/* Academic Supporting Document Upload */}
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                        <div>
                          <p className="text-xs font-bold text-[#102A43]">
                            Academic / Supporting Documents (Optional, PDF/PNG/JPEG/WEBP, Max 1 MB
                            each)
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            Attach latest marksheet, qualification certificate, or signed admission
                            form (up to 5 files).
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-5 space-y-1">
                            <label
                              htmlFor="app-doc-type"
                              className="block text-[11px] font-semibold text-[#475569]"
                            >
                              Document Category
                            </label>
                            <select
                              id="app-doc-type"
                              value={pendingDocType}
                              onChange={(e) =>
                                setPendingDocType(e.target.value as PublicAdmissionDocumentType)
                              }
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43]"
                            >
                              {PUBLIC_ADMISSION_DOC_TYPES.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-4 space-y-1">
                            <label
                              htmlFor="app-doc-title"
                              className="block text-[11px] font-semibold text-[#475569]"
                            >
                              Document Title
                            </label>
                            <input
                              id="app-doc-title"
                              type="text"
                              maxLength={120}
                              placeholder="e.g., 12th Marksheet"
                              value={pendingDocTitle}
                              onChange={(e) => {
                                setPendingDocTitle(e.target.value);
                                setDocUploadError(null);
                              }}
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#102A43]"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label
                              htmlFor="app-doc-file"
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#174A85] bg-white text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Attach File
                            </label>
                            <input
                              id="app-doc-file"
                              aria-label="Attach academic supporting document"
                              type="file"
                              accept="application/pdf,image/png,image/jpeg,image/webp"
                              onChange={handleDocumentFileChange}
                              className="sr-only"
                            />
                          </div>
                        </div>

                        {(docUploadError || appErrors.supportingDocuments) && (
                          <p role="alert" className="text-xs font-medium text-red-700">
                            {docUploadError || appErrors.supportingDocuments}
                          </p>
                        )}

                        {supportingDocs.length > 0 && (
                          <ul className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
                            {supportingDocs.map((doc) => (
                              <li
                                key={doc.id}
                                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#102A43] truncate">
                                    {doc.title}
                                  </p>
                                  <p className="text-[11px] text-[#64748B] truncate">
                                    {doc.fileName} · {formatBytesLabel(doc.sizeBytes)} · Private
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDocument(doc.id)}
                                  aria-label={`Remove ${doc.title}`}
                                  className="text-rose-700 hover:text-rose-900 p-1 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Optional Notes & Consent */}
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="app-remarks"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Additional Notes / Questions{' '}
                          <span className="text-[#64748B] font-normal">(Optional)</span>
                        </label>
                        <textarea
                          id="app-remarks"
                          rows={2}
                          maxLength={600}
                          placeholder="Mention scholarship query, preferred start date, or prior computer knowledge..."
                          value={appRemarks}
                          onChange={(e) => {
                            setAppRemarks(e.target.value);
                            clearAppError('remarks');
                          }}
                          className={`${inputBaseClass} resize-y ${
                            appErrors.remarks
                              ? 'border-red-600'
                              : 'border-[#CBD5E1] focus:border-[#174A85]'
                          }`}
                        />
                        {appErrors.remarks && (
                          <p role="alert" className="text-xs text-red-700">
                            {appErrors.remarks}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <label className="flex items-start gap-3 cursor-pointer text-xs text-[#102A43] leading-relaxed">
                          <input
                            id="app-consent"
                            type="checkbox"
                            checked={appConsent}
                            onChange={(e) => {
                              setAppConsent(e.target.checked);
                              clearAppError('consentAccepted');
                            }}
                            aria-invalid={Boolean(appErrors.consentAccepted)}
                            className="mt-0.5 accent-[#174A85] shrink-0"
                          />
                          <span>
                            I declare that the information provided above is true to the best of my
                            knowledge and authorize Empower Educare to verify my admission
                            application and contact me or my guardian regarding batch allocation and
                            fees. <span aria-hidden="true">*</span>
                          </span>
                        </label>
                        {appErrors.consentAccepted && (
                          <p role="alert" className="text-xs text-red-700 pl-6">
                            {appErrors.consentAccepted}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="submit"
                        disabled={appSubmitting}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange disabled:opacity-60"
                      >
                        {appSubmitting
                          ? 'Submitting Application...'
                          : 'Submit Online Admission Form'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleResetAdmissionForm}
                        className="text-xs font-medium text-[#64748B] hover:text-[#102A43] cursor-pointer"
                      >
                        Clear Form
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}

            {/* ================================================================= */}
            {/* TAB 2: QUICK COURSE ENQUIRY (PRESERVED)                           */}
            {/* ================================================================= */}
            {activeTab === 'quick_enquiry' && (
              <>
                {enquiryResult?.ok && enquiryResult.summary ? (
                  <section
                    aria-live="polite"
                    className="bg-white border border-[#F6A45B] rounded-xl p-6 sm:p-8 space-y-6 shadow-xs ee-reveal"
                  >
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className={`w-6 h-6 shrink-0 mt-0.5 ${
                          enquiryResult.mode === 'backend_accepted'
                            ? 'text-emerald-600'
                            : 'text-[#174A85]'
                        }`}
                      />
                      <div className="space-y-1.5">
                        <p
                          className={`text-xs font-semibold ${
                            enquiryResult.mode === 'backend_accepted'
                              ? 'text-emerald-700'
                              : 'text-[#174A85]'
                          }`}
                        >
                          {enquiryResult.mode === 'backend_accepted'
                            ? 'Enquiry Registered · Empower Educare Admissions CRM'
                            : enquiryResult.enquiryRef
                              ? 'Preview Fallback · Saved Locally (Pending Live Sync)'
                              : 'Validation Complete · Preview Fallback (Not Persisted)'}
                        </p>
                        <h2 className="text-2xl font-bold text-[#174A85]">
                          {enquiryResult.mode === 'backend_accepted'
                            ? 'Admission Enquiry Received'
                            : enquiryResult.enquiryRef
                              ? 'Course Enquiry Saved — Preview Reference Issued'
                              : 'Admission Enquiry Ready — No Permanent Record Saved Yet'}
                        </h2>
                      </div>
                    </div>

                    <div
                      className={`p-4 rounded-lg text-xs sm:text-sm text-[#102A43] leading-relaxed space-y-1.5 border ${
                        enquiryResult.mode === 'backend_accepted'
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-[#FFF7ED] border-[#F6A45B]'
                      }`}
                    >
                      <p>{enquiryResult.notice}</p>
                      {enquiryResult.mode === 'backend_accepted' && enquiryResult.enquiryRef ? (
                        <p className="font-semibold text-[#102A43]">
                          Official Enquiry Reference ID:{' '}
                          <span className="font-mono bg-white border border-emerald-200 px-2 py-0.5 rounded text-emerald-800">
                            {enquiryResult.enquiryRef}
                          </span>
                        </p>
                      ) : enquiryResult.enquiryRef ? (
                        <p className="font-semibold text-[#102A43]">
                          Preview Enquiry Reference ID:{' '}
                          <span
                            data-testid="enquiry-preview-ref"
                            className="font-mono bg-white border border-[#F6A45B] px-2 py-0.5 rounded text-[#174A85]"
                          >
                            {enquiryResult.enquiryRef}
                          </span>{' '}
                          <span className="font-normal text-xs text-[#64748B]">
                            (Saved in local/preview CRM under Course Enquiry · pending live sync)
                          </span>
                        </p>
                      ) : (
                        <p className="font-semibold">
                          Enquiry Reference ID: Not generated in preview fallback mode (issued only
                          when saved by the backend CRM).
                        </p>
                      )}
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl text-sm">
                      <div>
                        <dt className="text-xs text-[#64748B]">Student Name</dt>
                        <dd className="font-semibold text-[#102A43] mt-0.5">
                          {enquiryResult.summary.displayName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Mobile (Masked)</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#102A43] mt-0.5">
                          +91 {enquiryResult.summary.maskedMobile}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-[#64748B]">Selected Program / Counselling</dt>
                        <dd className="font-semibold text-[#174A85] mt-0.5">
                          {enquiryResult.summary.topicOrCourse}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Preferred Learning Mode</dt>
                        <dd className="font-semibold text-[#102A43] mt-0.5">
                          {enquiryResult.summary.learningMode}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Enquiry Source</dt>
                        <dd className="font-medium text-[#102A43] mt-0.5">
                          {formatSourceLabel(enquiryResult.summary.enquirySource)}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E5E7EB]">
                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold rounded-lg ee-btn-orange"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Continue on WhatsApp with Ref ID
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleResetEnquiry}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer ee-btn-blue"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Submit Another Enquiry
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('full_admission')}
                        className="px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer ee-btn-outline"
                      >
                        Open Full Admission Form
                      </button>
                    </div>
                  </section>
                ) : (
                  <form
                    onSubmit={handleEnquirySubmit}
                    noValidate
                    aria-label="Admission Enquiry Form"
                    className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-6"
                  >
                    <div className="space-y-1 pb-4 border-b border-[#E5E7EB]">
                      <h2 className="text-xl font-bold text-[#174A85]">
                        Quick Course &amp; Counselling Enquiry
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Fields marked with <span className="text-[#102A43] font-semibold">*</span>{' '}
                        are required. Use this quick form if you only need counselor guidance before
                        submitting the full admission form.
                      </p>
                    </div>

                    {enquiryErrors.form && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-xs font-medium text-red-900"
                      >
                        {enquiryErrors.form}
                      </div>
                    )}

                    <div className="sr-only" aria-hidden="true">
                      <label htmlFor="adm-website">Leave this field blank</label>
                      <input
                        id="adm-website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={enquiryHoneypot}
                        onChange={(e) => setEnquiryHoneypot(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="adm-student-name"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Student Full Name <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="adm-student-name"
                          name="studentName"
                          type="text"
                          required
                          maxLength={80}
                          placeholder="e.g., Priya Verma"
                          value={enquiryStudentName}
                          onChange={(e) => {
                            setEnquiryStudentName(e.target.value);
                            clearEnquiryError('studentName');
                          }}
                          className={`${inputBaseClass} ${
                            enquiryErrors.studentName
                              ? 'border-red-600'
                              : 'border-[#E5E7EB] focus:border-[#174A85]'
                          }`}
                        />
                        {enquiryErrors.studentName && (
                          <p role="alert" className="text-xs text-red-700">
                            {enquiryErrors.studentName}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="adm-mobile"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Mobile Number (India) <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="adm-mobile"
                          name="mobile"
                          type="tel"
                          inputMode="numeric"
                          required
                          placeholder="10-digit mobile"
                          value={enquiryMobile}
                          onChange={(e) => {
                            setEnquiryMobile(e.target.value);
                            clearEnquiryError('mobile');
                          }}
                          className={`${inputBaseClass} font-mono tabular-nums ${
                            enquiryErrors.mobile
                              ? 'border-red-600'
                              : 'border-[#E5E7EB] focus:border-[#174A85]'
                          }`}
                        />
                        {enquiryErrors.mobile && (
                          <p role="alert" className="text-xs text-red-700">
                            {enquiryErrors.mobile}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="adm-course"
                        className="block text-xs font-semibold text-[#102A43]"
                      >
                        Course / Program Interest <span aria-hidden="true">*</span>
                      </label>
                      <select
                        id="adm-course"
                        name="courseSlug"
                        value={enquiryCourseSlug}
                        onChange={(e) => {
                          setEnquiryCourseSlug(e.target.value);
                          clearEnquiryError('courseSlug');
                        }}
                        className={`${inputBaseClass} border-[#E5E7EB] focus:border-[#174A85]`}
                      >
                        <option value={GENERAL_COUNSELLING_SLUG}>{GENERAL_COUNSELLING_TITLE}</option>
                        {approvedCategories.length > 0
                          ? approvedCategories.map((cat) => (
                              <optgroup key={cat.id} label={cat.label}>
                                {publicCourses
                                  .filter((c) => c.category?.id === cat.id)
                                  .map((c) => (
                                    <option key={c.slug} value={c.slug}>
                                      {c.name}
                                    </option>
                                  ))}
                              </optgroup>
                            ))
                          : publicCourses.map((c) => (
                              <option key={c.slug} value={c.slug}>
                                {c.name}
                              </option>
                            ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="adm-email"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Email Address <span className="text-[#64748B] font-normal">(Optional)</span>
                        </label>
                        <input
                          id="adm-email"
                          type="email"
                          placeholder="name@example.com"
                          value={enquiryEmail}
                          onChange={(e) => {
                            setEnquiryEmail(e.target.value);
                            clearEnquiryError('email');
                          }}
                          className={`${inputBaseClass} border-[#E5E7EB] focus:border-[#174A85]`}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="adm-qualification"
                          className="block text-xs font-semibold text-[#102A43]"
                        >
                          Current Qualification{' '}
                          <span className="text-[#64748B] font-normal">(Optional)</span>
                        </label>
                        <select
                          id="adm-qualification"
                          value={enquiryQualification}
                          onChange={(e) => setEnquiryQualification(e.target.value)}
                          className={`${inputBaseClass} border-[#E5E7EB] focus:border-[#174A85]`}
                        >
                          <option value="">Select qualification</option>
                          {QUALIFICATION_OPTIONS.map((q) => (
                            <option key={q} value={q}>
                              {q}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="adm-city"
                        className="block text-xs font-semibold text-[#102A43]"
                      >
                        City / Area <span className="text-[#64748B] font-normal">(Optional)</span>
                      </label>
                      <input
                        id="adm-city"
                        type="text"
                        maxLength={120}
                        placeholder="e.g., Varanasi, Prayagraj, or your city & state"
                        value={enquiryCityOrArea}
                        onChange={(e) => setEnquiryCityOrArea(e.target.value)}
                        className={`${inputBaseClass} border-[#E5E7EB] focus:border-[#174A85]`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="adm-message"
                        className="block text-xs font-semibold text-[#102A43]"
                      >
                        Questions or Preferred Batch Timing{' '}
                        <span className="text-[#64748B] font-normal">(Optional)</span>
                      </label>
                      <textarea
                        id="adm-message"
                        rows={3}
                        maxLength={600}
                        placeholder="Share your preferred timing, career goal, or syllabus question..."
                        value={enquiryMessage}
                        onChange={(e) => setEnquiryMessage(e.target.value)}
                        className={`${inputBaseClass} resize-y border-[#E5E7EB] focus:border-[#174A85]`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-start gap-3 cursor-pointer text-xs text-[#102A43] leading-relaxed">
                        <input
                          id="adm-consent"
                          type="checkbox"
                          checked={enquiryConsent}
                          onChange={(e) => {
                            setEnquiryConsent(e.target.checked);
                            clearEnquiryError('consentAccepted');
                          }}
                          className="mt-0.5 accent-[#174A85] shrink-0"
                        />
                        <span>
                          I agree to be contacted by Empower Educare counselors regarding this
                          admission enquiry via phone, WhatsApp, or email.{' '}
                          <span aria-hidden="true">*</span>
                        </span>
                      </label>
                      {enquiryErrors.consentAccepted && (
                        <p role="alert" className="text-xs text-red-700 pl-6">
                          {enquiryErrors.consentAccepted}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="submit"
                        disabled={enquirySubmitting}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange disabled:opacity-60"
                      >
                        {enquirySubmitting ? 'Submitting...' : 'Submit Admission Enquiry'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleResetEnquiry}
                        className="text-xs font-medium text-[#64748B] hover:text-[#102A43] cursor-pointer"
                      >
                        Clear Form
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>

          {/* RIGHT COLUMN: Dynamic Verified Course Context + WhatsApp Assistance */}
          <aside className="lg:col-span-5 space-y-6">
            {selectedCourse ? (
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
                <div className="space-y-1.5 pb-4 border-b border-[#E5E7EB]">
                  <p className="text-xs font-semibold text-[#174A85] flex flex-wrap items-center gap-x-2 gap-y-1">
                    {selectedCourse.code && (
                      <>
                        <span className="font-mono">{selectedCourse.code}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>
                      {hasVerifiedCommercialInfo(selectedCourse)
                        ? 'Verified Details'
                        : 'Catalogue Listing · Details Being Updated'}
                    </span>
                    {selectedCourse.aiPowered === true && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>AI-Powered</span>
                      </>
                    )}
                  </p>
                  <h2 className="text-lg font-bold text-[#102A43] leading-snug">
                    {selectedCourse.name}
                  </h2>
                  {selectedCourse.fullForm && (
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      {selectedCourse.fullForm}
                    </p>
                  )}
                </div>

                {hasVerifiedCommercialInfo(selectedCourse) && selectedOnlineFee ? (
                  <div className="space-y-3">
                    {(hasVerifiedDuration(selectedCourse) || selectedDigitalAccess) && (
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB]">
                          <span className="text-[#64748B] block">Academic Duration</span>
                          <span className="font-mono font-bold tabular-nums text-[#102A43] text-sm mt-0.5 block">
                            {selectedDuration ?? NOT_ANNOUNCED}
                          </span>
                        </div>
                        <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB]">
                          <span className="text-[#64748B] block">Total Digital Access</span>
                          <span className="font-mono font-bold tabular-nums text-[#102A43] text-sm mt-0.5 block">
                            {(selectedCourse.academic.durationLabel === '45 Days' &&
                            selectedCourse.digitalAccess.totalAccessMonths === 3 &&
                            selectedCourse.digitalAccess.additionalAccessMonths === 1.5
                              ? '90 Days'
                              : formatDuration(selectedCourse.digitalAccess.totalAccessMonths)) ??
                              NOT_ANNOUNCED}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] space-y-1">
                      <p className="text-xs font-semibold text-[#174A85]">
                        Verified Online Course Fee
                      </p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#102A43]">
                        {selectedOnlineFee}
                      </p>
                      {selectedDigitalAccess && (
                        <p className="text-xs text-[#64748B]">{selectedDigitalAccess}</p>
                      )}
                    </div>

                    {selectedClassroomVerified && selectedClassroom ? (
                      <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] space-y-1.5">
                        <p className="text-xs font-semibold text-[#102A43]">
                          Optional Classroom Training (Billed Separately)
                        </p>
                        {selectedClassroomDuration && (
                          <p className="text-xs text-[#64748B]">
                            Classroom Training Duration:{' '}
                            <span className="font-semibold text-[#102A43]">
                              {selectedClassroomDuration}
                            </span>
                            {selectedClassroom.campusLocation
                              ? ` · ${selectedClassroom.campusLocation}`
                              : ''}
                          </p>
                        )}
                        {selectedClassroomInstAmt &&
                        typeof selectedClassroom.installmentCount === 'number' &&
                        selectedClassroom.installmentCount > 0 &&
                        selectedClassroomTotal ? (
                          <p className="text-base font-bold font-mono tabular-nums text-[#174A85]">
                            {selectedClassroomInstAmt} × {selectedClassroom.installmentCount}{' '}
                            installments = {selectedClassroomTotal}
                          </p>
                        ) : selectedClassroomTotal ? (
                          <p className="text-base font-bold font-mono tabular-nums text-[#174A85]">
                            {selectedClassroomTotal}
                          </p>
                        ) : selectedClassroomInstAmt ? (
                          <p className="text-base font-bold font-mono tabular-nums text-[#174A85]">
                            {selectedClassroomInstAmt}/month
                          </p>
                        ) : null}

                        {selectedCombinedTotal && (
                          <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between gap-2 text-xs">
                            <span className="text-[#64748B]">
                              Combined Total (Online + Optional Classroom)
                            </span>
                            <span className="font-mono font-bold tabular-nums text-[#102A43]">
                              {selectedCombinedTotal}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : selectedClassroom?.available === false ? (
                      <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs text-[#0B1F3A] space-y-1">
                        <p className="font-semibold">
                          Optional Classroom Training: Not Required
                        </p>
                        {selectedClassroom.paymentTermsNote && (
                          <p className="text-[#64748B] leading-relaxed">
                            {selectedClassroom.paymentTermsNote}
                          </p>
                        )}
                      </div>
                    ) : null}

                    {hasVerifiedModuleOutline(selectedCourse) && (
                      <p className="text-xs text-[#64748B]">
                        Verified Curriculum Outline:{' '}
                        <strong className="text-[#102A43]">
                          {selectedCourse.academic.moduleCount} Modules
                        </strong>
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <dl className="grid grid-cols-1 gap-2.5 p-4 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#64748B]">Online Course Fee</dt>
                        <dd className="font-medium text-[#102A43]">{NOT_ANNOUNCED}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#64748B]">Academic Duration</dt>
                        <dd className="font-medium text-[#102A43]">{NOT_ANNOUNCED}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#64748B]">Optional Classroom Training</dt>
                        <dd className="font-medium text-[#102A43]">{NOT_ANNOUNCED}</dd>
                      </div>
                    </dl>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => navigate(`/courses/${selectedCourse.slug}`)}
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg cursor-pointer ee-btn-blue"
                >
                  Inspect Course Page &amp; Syllabus →
                </button>
              </div>
            ) : (
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
                <div className="w-8 h-1 bg-[#F6A45B] rounded-full" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[#174A85]">
                  General Admission &amp; Course Counselling
                </h2>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Unsure which of Empower Educare’s {publicCourses.length} official programs fits
                  your background and goal? Try our 4-step Career Assessment for instant guidance.
                </p>
                <button
                  type="button"
                  onClick={onOpenCareerQuiz}
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg cursor-pointer ee-btn-outline"
                >
                  Take Free 4-Step Career Assessment
                </button>
              </div>
            )}

            {/* WhatsApp Assistance Card */}
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp Admissions Desk</span>
              </div>

              <h3 className="text-base font-bold text-[#102A43]">
                Prefilled WhatsApp Message Context
              </h3>

              <pre className="p-3.5 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg text-xs text-[#102A43] whitespace-pre-wrap font-sans leading-relaxed">
                {whatsappDraftMessage}
              </pre>

              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg ee-btn-orange"
                >
                  <MessageCircle className="w-4 h-4" />
                  Continue on WhatsApp
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs text-[#64748B] leading-relaxed">
                    <Info className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>
                      Copy the drafted message below to share with Empower Educare’s Varanasi desk.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ee-btn-outline"
                  >
                    {copiedDraft ? (
                      <>
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Draft Message Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Prefilled Draft Message
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#102A43]">Institutional or B2B Enquiry?</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Campus visits, partners, or White-Label Study Materials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="text-xs font-semibold text-[#174A85] hover:text-[#102A43] hover:underline whitespace-nowrap cursor-pointer"
              >
                Go to Contact →
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
