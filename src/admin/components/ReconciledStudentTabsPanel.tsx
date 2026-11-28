import {
  Award,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FolderLock,
  IndianRupee,
  PackageCheck,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  UserCircle2,
} from 'lucide-react';
import { ChangeEvent, useMemo, useState } from 'react';
import {
  DEFAULT_RECONCILED_REGISTER_FIELDS,
  PLACEMENT_STATUSES,
  STUDENT_DOCUMENT_TYPES,
  type ReconciledInstallmentEntry,
  type ReconciledModuleExamRecord,
  type ReconciledPlacementStatus,
  type ReconciledRegisterFields,
  type ReconciledStudentDocument,
  type ReconciledStudentDocumentType,
} from '../types';

export type ReconciledTabId =
  | 'profile-docs'
  | 'kit-materials'
  | 'installments'
  | 'module-marks'
  | 'job-placement';

const TABS: readonly {
  readonly id: ReconciledTabId;
  readonly label: string;
}[] = [
  { id: 'profile-docs', label: 'Profile & Docs' },
  { id: 'kit-materials', label: 'Kit & Materials' },
  { id: 'installments', label: 'Installments (1–10)' },
  { id: 'module-marks', label: 'Module Marks' },
  { id: 'job-placement', label: 'Job Placement' },
];

const DISALLOWED_GOV_ID_KEYWORDS_RE =
  /\b(aadhaar|aadhar|uidai|pan\s*card|pan\s*no|passport|voter\s*id|epic\s*no|driving\s*licen[cs]e|dl\s*no)\b/i;

const DOC_TYPE_LABELS: Record<ReconciledStudentDocumentType, string> = {
  ADMISSION_FORM: 'Signed Admission Form',
  MARKSHEET: 'Academic Marksheet / Certificate',
  ASSIGNMENT_PROJECT: 'Course Assignment / Project',
  CERTIFICATE_COPY: 'Empower Certificate Copy',
  PLACEMENT_LETTER: 'Offer / Placement Letter',
  FEE_SLIP: 'Fee Receipt / Deposit Slip',
  ACADEMIC_OTHER: 'Other Academic Record',
};

const PLACEMENT_LABELS: Record<ReconciledPlacementStatus, string> = {
  NOT_APPLICABLE: 'Not Applicable',
  SEEKING: 'Seeking Placement',
  INTERVIEWING: 'Interviewing',
  PLACED: 'Placed',
  SELF_EMPLOYED: 'Self Employed / Freelance',
};

export function normalizeGoogleDriveShareUrlClient(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const fileMatch = trimmed.match(
    /^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/i
  );
  if (fileMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${fileMatch[1]}`;
  }
  const openMatch = trimmed.match(
    /^https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,})/i
  );
  if (openMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${openMatch[1]}`;
  }
  return trimmed;
}

export function buildPrivateDocsFolderClient(
  studentCode: string,
  fullName: string
): string {
  const safeCode =
    studentCode.replace(/[^A-Za-z0-9_-]/g, '') || 'STUDENT';
  const safeName =
    fullName
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'PROFILE';
  return `Empower-Private-Student-Docs/${safeCode}_${safeName}`;
}

export function extractReconciledFieldsClient(
  source?: Partial<ReconciledRegisterFields> | null
): ReconciledRegisterFields {
  return {
    registrationNo: source?.registrationNo ?? DEFAULT_RECONCILED_REGISTER_FIELDS.registrationNo,
    rollNo: source?.rollNo ?? DEFAULT_RECONCILED_REGISTER_FIELDS.rollNo,
    admissionDate: source?.admissionDate ?? DEFAULT_RECONCILED_REGISTER_FIELDS.admissionDate,
    guardianName: source?.guardianName ?? DEFAULT_RECONCILED_REGISTER_FIELDS.guardianName,
    guardianContact:
      source?.guardianContact ?? DEFAULT_RECONCILED_REGISTER_FIELDS.guardianContact,
    academicQualification:
      source?.academicQualification ??
      DEFAULT_RECONCILED_REGISTER_FIELDS.academicQualification,
    batchTiming: source?.batchTiming ?? DEFAULT_RECONCILED_REGISTER_FIELDS.batchTiming,
    kitIssued: source?.kitIssued ?? DEFAULT_RECONCILED_REGISTER_FIELDS.kitIssued,
    kitIssuedDate: source?.kitIssuedDate ?? DEFAULT_RECONCILED_REGISTER_FIELDS.kitIssuedDate,
    studyMaterialIssued:
      source?.studyMaterialIssued ??
      DEFAULT_RECONCILED_REGISTER_FIELDS.studyMaterialIssued,
    studyMaterialIssuedDate:
      source?.studyMaterialIssuedDate ??
      DEFAULT_RECONCILED_REGISTER_FIELDS.studyMaterialIssuedDate,
    giftOffered: source?.giftOffered ?? DEFAULT_RECONCILED_REGISTER_FIELDS.giftOffered,
    giftNotes: source?.giftNotes ?? DEFAULT_RECONCILED_REGISTER_FIELDS.giftNotes,
    installmentsJson: Array.isArray(source?.installmentsJson)
      ? source.installmentsJson
      : [],
    moduleExamRecordsJson: Array.isArray(source?.moduleExamRecordsJson)
      ? source.moduleExamRecordsJson
      : [],
    overallPercentage:
      source?.overallPercentage ?? DEFAULT_RECONCILED_REGISTER_FIELDS.overallPercentage,
    finalGrade: source?.finalGrade ?? DEFAULT_RECONCILED_REGISTER_FIELDS.finalGrade,
    placementDetails: source?.placementDetails ?? null,
    studentPhotoUrl:
      source?.studentPhotoUrl ?? DEFAULT_RECONCILED_REGISTER_FIELDS.studentPhotoUrl,
    documentsJson: Array.isArray(source?.documentsJson) ? source.documentsJson : [],
  };
}

function computeGradeFromPercentage(pct: number): string {
  if (pct >= 85) return 'A+';
  if (pct >= 75) return 'A';
  if (pct >= 60) return 'B';
  if (pct >= 45) return 'C';
  if (pct >= 33) return 'D';
  return 'FAIL';
}

function isSafeExternalHref(url: string | null): url is string {
  if (!url) return false;
  return /^https:\/\/[^\s<>"{}|\\^`]+$/i.test(url);
}

interface ReconciledStudentTabsPanelProps {
  readonly studentCode: string;
  readonly studentName: string;
  readonly value: ReconciledRegisterFields;
  readonly onChange: (next: ReconciledRegisterFields) => void;
  readonly disabled?: boolean;
  readonly hideGuardianInputs?: boolean;
}

export function ReconciledStudentTabsPanel({
  studentCode,
  studentName,
  value,
  onChange,
  disabled = false,
  hideGuardianInputs = false,
}: ReconciledStudentTabsPanelProps) {
  const [activeTab, setActiveTab] = useState<ReconciledTabId>('profile-docs');
  const [photoInput, setPhotoInput] = useState(value.studentPhotoUrl ?? '');
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Add-document subform state
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] =
    useState<ReconciledStudentDocumentType>('ADMISSION_FORM');
  const [docUrl, setDocUrl] = useState('');
  const [docFileName, setDocFileName] = useState<string | null>(null);
  const [docMimeType, setDocMimeType] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  const folderPath = useMemo(
    () => buildPrivateDocsFolderClient(studentCode, studentName),
    [studentCode, studentName]
  );

  const installmentSummary = useMemo(() => {
    const totalPaid = value.installmentsJson.reduce(
      (sum, row) => sum + (Number.isFinite(row.amount) ? row.amount : 0),
      0
    );
    return {
      count: value.installmentsJson.length,
      totalPaid,
    };
  }, [value.installmentsJson]);

  const moduleMarksSummary = useMemo(() => {
    const rows = value.moduleExamRecordsJson;
    if (rows.length === 0) {
      return { maxTotal: 0, obtainedTotal: 0, computedPct: null as number | null };
    }
    const maxTotal = rows.reduce((sum, r) => sum + (r.maxMarks || 0), 0);
    const obtainedTotal = rows.reduce((sum, r) => sum + (r.obtainedMarks || 0), 0);
    const computedPct =
      maxTotal > 0 ? Math.round((obtainedTotal / maxTotal) * 100) : null;
    return { maxTotal, obtainedTotal, computedPct };
  }, [value.moduleExamRecordsJson]);

  const updateField = <K extends keyof ReconciledRegisterFields>(
    key: K,
    fieldValue: ReconciledRegisterFields[K]
  ) => {
    onChange({ ...value, [key]: fieldValue });
  };

  // Photo handlers
  const handlePhotoUrlApply = () => {
    setPhotoError(null);
    const trimmed = photoInput.trim();
    if (!trimmed) {
      updateField('studentPhotoUrl', null);
      return;
    }
    const normalized = trimmed.startsWith('https://drive.google.com/')
      ? normalizeGoogleDriveShareUrlClient(trimmed)
      : trimmed;
    const isSafe =
      /^https:\/\/[^\s<>"{}|\\^`]+$/i.test(normalized) ||
      /^\/(?:images|assets)\/[a-zA-Z0-9._/-]+$/i.test(normalized) ||
      /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,650000}$/i.test(
        normalized
      );
    if (!isSafe) {
      setPhotoError(
        'Enter a valid HTTPS image/Google Drive URL or upload PNG/JPEG/WEBP under 450 KB.'
      );
      return;
    }
    setPhotoInput(normalized);
    updateField('studentPhotoUrl', normalized);
  };

  const handlePhotoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPhotoError('Only PNG, JPEG, or WEBP photos are permitted (SVG blocked).');
      return;
    }
    if (file.size > 450 * 1024) {
      setPhotoError('Student photo must be 450 KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoInput(reader.result);
        updateField('studentPhotoUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Document vault handlers
  const handleDocumentFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setDocError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(
        file.type
      )
    ) {
      setDocError('Allowed file types: PDF, PNG, JPEG, or WEBP only.');
      return;
    }
    if (file.size > 850 * 1024) {
      setDocError('Uploaded file must be 850 KB or smaller.');
      return;
    }
    if (DISALLOWED_GOV_ID_KEYWORDS_RE.test(file.name)) {
      setDocError(
        'Privacy Policy: Do not upload Aadhaar, PAN, Passport, Voter ID, or Driving License files.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocUrl(reader.result);
        setDocFileName(file.name);
        setDocMimeType(file.type);
        if (!docTitle.trim()) {
          setDocTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 80));
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddDocument = () => {
    setDocError(null);
    const cleanTitle = docTitle.trim();
    if (cleanTitle.length < 2) {
      setDocError('Enter a descriptive document title (minimum 2 characters).');
      return;
    }
    if (DISALLOWED_GOV_ID_KEYWORDS_RE.test(cleanTitle)) {
      setDocError(
        'Government ID documents (Aadhaar, PAN, Passport, Voter ID) are strictly excluded by privacy policy.'
      );
      return;
    }
    const trimmedUrl = docUrl.trim();
    let normalizedUrl: string | null = null;
    if (trimmedUrl) {
      normalizedUrl = trimmedUrl.startsWith('https://drive.google.com/')
        ? normalizeGoogleDriveShareUrlClient(trimmedUrl)
        : trimmedUrl;
      const isSafe =
        /^https:\/\/[^\s<>"{}|\\^`]+$/i.test(normalizedUrl) ||
        /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]{16,1200000}$/i.test(
          normalizedUrl
        );
      if (!isSafe) {
        setDocError('Provide an HTTPS/Google Drive link or upload a PDF/PNG/JPEG/WEBP file.');
        return;
      }
    }

    const newDoc: ReconciledStudentDocument = {
      id: `doc-${Date.now().toString(36)}`,
      title: cleanTitle,
      documentType: docType,
      folderPath,
      url: normalizedUrl,
      fileName: docFileName,
      mimeType: docMimeType,
      uploadedAt: new Date().toISOString(),
      privateOnly: true,
    };

    updateField('documentsJson', [newDoc, ...value.documentsJson]);
    setDocTitle('');
    setDocUrl('');
    setDocFileName(null);
    setDocMimeType(null);
  };

  const handleRemoveDocument = (docId: string) => {
    updateField(
      'documentsJson',
      value.documentsJson.filter((d) => d.id !== docId)
    );
  };

  // Installment handlers (1–10)
  const handleAddInstallment = () => {
    if (value.installmentsJson.length >= 10) return;
    const nextNo = value.installmentsJson.length + 1;
    const entry: ReconciledInstallmentEntry = {
      installmentNo: nextNo,
      amount: 0,
      paidDate: new Date().toISOString().slice(0, 10),
      receiptNo: null,
      paymentMode: 'UPI',
      transactionRef: null,
      bankDetails: null,
    };
    updateField('installmentsJson', [...value.installmentsJson, entry]);
  };

  const handleUpdateInstallment = (
    idx: number,
    patch: Partial<ReconciledInstallmentEntry>
  ) => {
    updateField(
      'installmentsJson',
      value.installmentsJson.map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      )
    );
  };

  const handleRemoveInstallment = (idx: number) => {
    const filtered = value.installmentsJson
      .filter((_, i) => i !== idx)
      .map((item, i) => ({ ...item, installmentNo: i + 1 }));
    updateField('installmentsJson', filtered);
  };

  // Module Exam Records handlers
  const handleAddModuleRecord = () => {
    const nextNo = value.moduleExamRecordsJson.length + 1;
    const row: ReconciledModuleExamRecord = {
      moduleNo: nextNo,
      moduleTitle: `Module ${nextNo}`,
      assignmentSubmitted: false,
      maxMarks: 100,
      obtainedMarks: 0,
      examDate: null,
      passed: false,
    };
    updateField('moduleExamRecordsJson', [...value.moduleExamRecordsJson, row]);
  };

  const handleUpdateModuleRecord = (
    idx: number,
    patch: Partial<ReconciledModuleExamRecord>
  ) => {
    updateField(
      'moduleExamRecordsJson',
      value.moduleExamRecordsJson.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      )
    );
  };

  const handleRemoveModuleRecord = (idx: number) => {
    const filtered = value.moduleExamRecordsJson
      .filter((_, i) => i !== idx)
      .map((row, i) => ({ ...row, moduleNo: i + 1 }));
    updateField('moduleExamRecordsJson', filtered);
  };

  const handleApplyCalculatedAggregate = () => {
    if (moduleMarksSummary.computedPct === null) return;
    onChange({
      ...value,
      overallPercentage: moduleMarksSummary.computedPct,
      finalGrade: computeGradeFromPercentage(moduleMarksSummary.computedPct),
    });
  };

  // Placement updater
  const placement = value.placementDetails ?? {
    companyName: null,
    location: null,
    jobRole: null,
    salary: null,
    placementDate: null,
    status: 'NOT_APPLICABLE' as ReconciledPlacementStatus,
  };

  const updatePlacement = (patch: Partial<typeof placement>) => {
    updateField('placementDetails', { ...placement, ...patch });
  };

  return (
    <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <FolderLock className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A]">
            S. No. 119 Register &amp; Academic Vault
          </span>
        </div>
        <span className="text-[11px] font-medium text-[#475569]">
          Private Admin-Only · No Govt IDs Stored
        </span>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Reconciled Register Sections"
        className="flex flex-wrap gap-1 border-b border-[#E2E8F0] bg-white px-3 pt-2"
      >
        {TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-t-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'border-b-2 border-[#174A85] bg-[#F0F7FF] text-[#174A85]'
                  : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0B1F3A]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="p-4 text-xs space-y-4">
        {activeTab === 'profile-docs' && (
          <div className="space-y-4">
            {/* Student Photo Upload & Link */}
            <div className="flex flex-col gap-3 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]">
                {value.studentPhotoUrl ? (
                  <img
                    src={value.studentPhotoUrl}
                    alt={`${studentName} passport photo`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserCircle2
                    className="h-9 w-9 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                )}
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0B1F3A]">
                    Student Passport Photo (Private Admin Vault)
                  </span>
                  {value.studentPhotoUrl && !disabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoInput('');
                        updateField('studentPhotoUrl', null);
                      }}
                      className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    aria-label="Student photo HTTPS or Google Drive URL"
                    disabled={disabled}
                    value={photoInput}
                    onChange={(e) => setPhotoInput(e.target.value)}
                    placeholder="Paste HTTPS photo link or Google Drive share URL…"
                    className="min-w-[200px] flex-1 rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                  />
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={handlePhotoUrlApply}
                    className="rounded-md border border-[#174A85] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F0F7FF] disabled:opacity-50 cursor-pointer"
                  >
                    Apply URL
                  </button>
                  <label
                    className={`inline-flex items-center gap-1 rounded-md bg-[#174A85] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] ${
                      disabled ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload Photo
                    <input
                      type="file"
                      aria-label="Upload student photo"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={disabled}
                      onChange={handlePhotoFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>
                {photoError && (
                  <p role="alert" className="text-[11px] font-medium text-rose-700">
                    {photoError}
                  </p>
                )}
              </div>
            </div>

            {/* Register Profile Fields */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Registration No. (S. No. 119)
                </span>
                <input
                  type="text"
                  aria-label="Registration No."
                  disabled={disabled}
                  value={value.registrationNo ?? ''}
                  onChange={(e) =>
                    updateField('registrationNo', e.target.value || null)
                  }
                  placeholder="e.g. EE/2026/0119"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Roll No.</span>
                <input
                  type="text"
                  aria-label="Roll No."
                  disabled={disabled}
                  value={value.rollNo ?? ''}
                  onChange={(e) => updateField('rollNo', e.target.value || null)}
                  placeholder="e.g. CAE-M1-019"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Admission Date</span>
                <input
                  type="date"
                  aria-label="Admission Date"
                  disabled={disabled}
                  value={value.admissionDate ?? ''}
                  onChange={(e) =>
                    updateField('admissionDate', e.target.value || null)
                  }
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Batch Timing</span>
                <input
                  type="text"
                  aria-label="Batch Timing"
                  disabled={disabled}
                  value={value.batchTiming ?? ''}
                  onChange={(e) =>
                    updateField('batchTiming', e.target.value || null)
                  }
                  placeholder="e.g. 08:00 AM – 09:30 AM"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#0B1F3A]">
                  Academic Qualification
                </span>
                <input
                  type="text"
                  aria-label="Academic Qualification"
                  disabled={disabled}
                  value={value.academicQualification ?? ''}
                  onChange={(e) =>
                    updateField('academicQualification', e.target.value || null)
                  }
                  placeholder="e.g. Graduate (B.Com), 12th Commerce"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              {!hideGuardianInputs && (
                <>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">
                      Guardian Name
                    </span>
                    <input
                      type="text"
                      aria-label="Register Guardian Name"
                      disabled={disabled}
                      value={value.guardianName ?? ''}
                      onChange={(e) =>
                        updateField('guardianName', e.target.value || null)
                      }
                      placeholder="Father / Mother / Guardian"
                      className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0B1F3A]">
                      Guardian Contact
                    </span>
                    <input
                      type="text"
                      aria-label="Register Guardian Contact"
                      disabled={disabled}
                      value={value.guardianContact ?? ''}
                      onChange={(e) =>
                        updateField('guardianContact', e.target.value || null)
                      }
                      placeholder="10-digit mobile number"
                      className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 font-mono tabular-nums text-xs text-[#0B1F3A] disabled:bg-slate-100"
                    />
                  </label>
                </>
              )}
            </div>

            {/* Private Document Vault */}
            <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                    <FileCheck2
                      className="h-4 w-4 text-[#174A85]"
                      aria-hidden="true"
                    />
                    Private Academic Document Vault ({value.documentsJson.length})
                  </h5>
                  <p className="text-[11px] font-mono text-[#64748B]">
                    Folder: {folderPath}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                <ShieldAlert
                  className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700"
                  aria-hidden="true"
                />
                <span>
                  Private Admin-Only Vault · Government IDs such as Aadhaar, PAN,
                  Passport &amp; Voter ID are strictly excluded. Only store academic
                  marksheets, signed forms, assignments &amp; placement letters.
                </span>
              </div>

              {!disabled && (
                <div className="grid grid-cols-1 gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0] sm:grid-cols-2">
                  <input
                    type="text"
                    aria-label="Academic document title"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Document title (e.g. 12th Marksheet, Admission Form)"
                    className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  />
                  <select
                    aria-label="Academic document type"
                    value={docType}
                    onChange={(e) =>
                      setDocType(e.target.value as ReconciledStudentDocumentType)
                    }
                    className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                  >
                    {STUDENT_DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {DOC_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    aria-label="Academic document HTTPS or Google Drive link"
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                    placeholder="Optional HTTPS / Google Drive link or upload PDF/image"
                    className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A] sm:col-span-2"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                    <label className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F0F7FF] cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-[#174A85]" />
                      {docFileName ? `Selected: ${docFileName}` : 'Attach PDF / Image'}
                      <input
                        type="file"
                        aria-label="Attach academic document file"
                        accept="application/pdf,image/png,image/jpeg,image/webp"
                        onChange={handleDocumentFileChange}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleAddDocument}
                      className="inline-flex items-center gap-1 rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add to Vault
                    </button>
                  </div>
                  {docError && (
                    <p
                      role="alert"
                      className="text-[11px] font-semibold text-rose-700 sm:col-span-2"
                    >
                      {docError}
                    </p>
                  )}
                </div>
              )}

              {value.documentsJson.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">
                  No academic documents attached yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {value.documentsJson.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1F3A] truncate">
                          {doc.title}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {DOC_TYPE_LABELS[doc.documentType]}
                          {doc.fileName ? ` · ${doc.fileName}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isSafeExternalHref(doc.url) && (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#174A85] hover:underline"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {!disabled && (
                          <button
                            type="button"
                            aria-label={`Remove document ${doc.title}`}
                            onClick={() => handleRemoveDocument(doc.id)}
                            className="p-1 text-[#64748B] hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'kit-materials' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[#0B1F3A] font-bold">
              <PackageCheck className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
              <span>Welcome Kit, Printed Books &amp; Material Issue Register</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Student Kit Issued"
                  disabled={disabled}
                  checked={value.kitIssued}
                  onChange={(e) => updateField('kitIssued', e.target.checked)}
                  className="accent-[#174A85]"
                />
                <span className="font-semibold text-[#0B1F3A]">
                  Welcome Bag / Student Kit Issued
                </span>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Kit Issue Date</span>
                <input
                  type="date"
                  aria-label="Kit Issue Date"
                  disabled={disabled}
                  value={value.kitIssuedDate ?? ''}
                  onChange={(e) =>
                    updateField('kitIssuedDate', e.target.value || null)
                  }
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Study Material Issued"
                  disabled={disabled}
                  checked={value.studyMaterialIssued}
                  onChange={(e) =>
                    updateField('studyMaterialIssued', e.target.checked)
                  }
                  className="accent-[#174A85]"
                />
                <span className="font-semibold text-[#0B1F3A]">
                  Printed Study Material / Books Issued
                </span>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Study Material Issue Date
                </span>
                <input
                  type="date"
                  aria-label="Study Material Issue Date"
                  disabled={disabled}
                  value={value.studyMaterialIssuedDate ?? ''}
                  onChange={(e) =>
                    updateField('studyMaterialIssuedDate', e.target.value || null)
                  }
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="flex items-center gap-2 pt-1 sm:col-span-2 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Promotional Gift Offered"
                  disabled={disabled}
                  checked={value.giftOffered}
                  onChange={(e) => updateField('giftOffered', e.target.checked)}
                  className="accent-[#F97316]"
                />
                <span className="font-semibold text-[#0B1F3A]">
                  Course Bonus / Promotional Gift Offered
                </span>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#0B1F3A]">
                  Gift / Material Dispatch Notes
                </span>
                <input
                  type="text"
                  aria-label="Gift and Material Notes"
                  disabled={disabled}
                  value={value.giftNotes ?? ''}
                  onChange={(e) =>
                    updateField('giftNotes', e.target.value || null)
                  }
                  placeholder="Optional tracking or handover notes"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'installments' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <IndianRupee
                  className="h-4 w-4 text-emerald-700"
                  aria-hidden="true"
                />
                <span className="font-bold text-[#0B1F3A]">
                  Register Installment Entries ({installmentSummary.count}/10)
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold tabular-nums text-emerald-700">
                  Total Recorded: ₹
                  {installmentSummary.totalPaid.toLocaleString('en-IN')}
                </span>
                {!disabled && (
                  <button
                    type="button"
                    disabled={value.installmentsJson.length >= 10}
                    onClick={handleAddInstallment}
                    className="inline-flex items-center gap-1 rounded-md bg-[#174A85] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Installment
                  </button>
                )}
              </div>
            </div>

            {value.installmentsJson.length === 0 ? (
              <p className="text-[11px] text-[#64748B]">
                No register installments entered yet (supports up to 10 installments).
              </p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                {value.installmentsJson.map((inst, idx) => (
                  <div
                    key={`${inst.installmentNo}-${idx}`}
                    className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-6 items-end"
                  >
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Inst #{inst.installmentNo} Amount
                      </span>
                      <input
                        type="number"
                        min={0}
                        disabled={disabled}
                        value={inst.amount}
                        onChange={(e) =>
                          handleUpdateInstallment(idx, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 font-mono tabular-nums text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Paid Date
                      </span>
                      <input
                        type="date"
                        disabled={disabled}
                        value={inst.paidDate ?? ''}
                        onChange={(e) =>
                          handleUpdateInstallment(idx, {
                            paidDate: e.target.value || null,
                          })
                        }
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 tabular-nums text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Receipt No.
                      </span>
                      <input
                        type="text"
                        disabled={disabled}
                        value={inst.receiptNo ?? ''}
                        onChange={(e) =>
                          handleUpdateInstallment(idx, {
                            receiptNo: e.target.value || null,
                          })
                        }
                        placeholder="EE-RCP-..."
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Mode
                      </span>
                      <input
                        type="text"
                        disabled={disabled}
                        value={inst.paymentMode ?? ''}
                        onChange={(e) =>
                          handleUpdateInstallment(idx, {
                            paymentMode: e.target.value || null,
                          })
                        }
                        placeholder="UPI / Cash"
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        UTR / Ref
                      </span>
                      <input
                        type="text"
                        disabled={disabled}
                        value={inst.transactionRef ?? ''}
                        onChange={(e) =>
                          handleUpdateInstallment(idx, {
                            transactionRef: e.target.value || null,
                          })
                        }
                        placeholder="Transaction ref"
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <div className="flex items-center justify-end">
                      {!disabled && (
                        <button
                          type="button"
                          aria-label={`Delete installment ${inst.installmentNo}`}
                          onClick={() => handleRemoveInstallment(idx)}
                          className="rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'module-marks' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
                <span className="font-bold text-[#0B1F3A]">
                  Module Exam Marks &amp; Final Result ({value.moduleExamRecordsJson.length})
                </span>
              </div>
              {!disabled && (
                <button
                  type="button"
                  onClick={handleAddModuleRecord}
                  className="inline-flex items-center gap-1 rounded-md bg-[#174A85] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Module Exam
                </button>
              )}
            </div>

            {value.moduleExamRecordsJson.length > 0 && (
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                {value.moduleExamRecordsJson.map((mod, idx) => (
                  <div
                    key={`${mod.moduleNo}-${idx}`}
                    className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-6 items-end"
                  >
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Module #{mod.moduleNo} Title
                      </span>
                      <input
                        type="text"
                        disabled={disabled}
                        value={mod.moduleTitle}
                        onChange={(e) =>
                          handleUpdateModuleRecord(idx, {
                            moduleTitle: e.target.value,
                          })
                        }
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Obtained / Max
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          disabled={disabled}
                          value={mod.obtainedMarks}
                          onChange={(e) =>
                            handleUpdateModuleRecord(idx, {
                              obtainedMarks: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-14 rounded border border-[#CBD5E1] px-1.5 py-1 font-mono tabular-nums text-xs"
                        />
                        <span>/</span>
                        <input
                          type="number"
                          min={1}
                          disabled={disabled}
                          value={mod.maxMarks}
                          onChange={(e) =>
                            handleUpdateModuleRecord(idx, {
                              maxMarks: Math.max(1, Number(e.target.value) || 100),
                            })
                          }
                          className="w-14 rounded border border-[#CBD5E1] px-1.5 py-1 font-mono tabular-nums text-xs"
                        />
                      </div>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Exam Date
                      </span>
                      <input
                        type="date"
                        disabled={disabled}
                        value={mod.examDate ?? ''}
                        onChange={(e) =>
                          handleUpdateModuleRecord(idx, {
                            examDate: e.target.value || null,
                          })
                        }
                        className="w-full rounded border border-[#CBD5E1] px-2 py-1 tabular-nums text-xs"
                      />
                    </label>
                    <div className="flex flex-col gap-1">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={mod.assignmentSubmitted}
                          onChange={(e) =>
                            handleUpdateModuleRecord(idx, {
                              assignmentSubmitted: e.target.checked,
                            })
                          }
                          className="accent-[#174A85]"
                        />
                        Assign.
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={mod.passed}
                          onChange={(e) =>
                            handleUpdateModuleRecord(idx, {
                              passed: e.target.checked,
                            })
                          }
                          className="accent-emerald-700"
                        />
                        Passed
                      </label>
                    </div>
                    <div className="flex items-center justify-end">
                      {!disabled && (
                        <button
                          type="button"
                          aria-label={`Remove module ${mod.moduleNo}`}
                          onClick={() => handleRemoveModuleRecord(idx)}
                          className="rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-3 items-end">
              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Overall Percentage (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label="Overall Percentage"
                  disabled={disabled}
                  value={value.overallPercentage ?? ''}
                  onChange={(e) =>
                    updateField(
                      'overallPercentage',
                      e.target.value === ''
                        ? null
                        : Math.min(100, Math.max(0, Number(e.target.value)))
                    )
                  }
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 font-mono tabular-nums text-xs text-[#0B1F3A]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Final Grade</span>
                <input
                  type="text"
                  aria-label="Final Grade"
                  disabled={disabled}
                  value={value.finalGrade ?? ''}
                  onChange={(e) =>
                    updateField('finalGrade', e.target.value || null)
                  }
                  placeholder="A+ / A / B / C"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs text-[#0B1F3A]"
                />
              </label>

              {moduleMarksSummary.computedPct !== null && !disabled && (
                <button
                  type="button"
                  onClick={handleApplyCalculatedAggregate}
                  className="inline-flex items-center justify-center gap-1 rounded-md border border-[#174A85] bg-[#F0F7FF] px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Apply Calculated ({moduleMarksSummary.computedPct}%)
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'job-placement' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-[#0B1F3A]">
              <Briefcase className="h-4 w-4 text-[#174A85]" aria-hidden="true" />
              <span>Career &amp; Job Placement Tracking (Optional Support)</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Placement Status
                </span>
                <select
                  aria-label="Placement Status"
                  disabled={disabled}
                  value={placement.status}
                  onChange={(e) =>
                    updatePlacement({
                      status: e.target.value as ReconciledPlacementStatus,
                    })
                  }
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                >
                  {PLACEMENT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {PLACEMENT_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Placement Date
                </span>
                <input
                  type="date"
                  aria-label="Placement Date"
                  disabled={disabled}
                  value={placement.placementDate ?? ''}
                  onChange={(e) =>
                    updatePlacement({ placementDate: e.target.value || null })
                  }
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Employer / Company Name
                </span>
                <input
                  type="text"
                  aria-label="Placement Company Name"
                  disabled={disabled}
                  value={placement.companyName ?? ''}
                  onChange={(e) =>
                    updatePlacement({ companyName: e.target.value || null })
                  }
                  placeholder="Company or Firm name"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Job Role</span>
                <input
                  type="text"
                  aria-label="Placement Job Role"
                  disabled={disabled}
                  value={placement.jobRole ?? ''}
                  onChange={(e) =>
                    updatePlacement({ jobRole: e.target.value || null })
                  }
                  placeholder="e.g. Junior Accounts Executive"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">Work City / Location</span>
                <input
                  type="text"
                  aria-label="Placement Location"
                  disabled={disabled}
                  value={placement.location ?? ''}
                  onChange={(e) =>
                    updatePlacement({ location: e.target.value || null })
                  }
                  placeholder="e.g. Varanasi / Lucknow"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#0B1F3A]">
                  Package / Monthly Salary
                </span>
                <input
                  type="text"
                  aria-label="Placement Salary"
                  disabled={disabled}
                  value={placement.salary ?? ''}
                  onChange={(e) =>
                    updatePlacement({ salary: e.target.value || null })
                  }
                  placeholder="e.g. ₹18,000 / month"
                  className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums text-xs text-[#0B1F3A] disabled:bg-slate-100"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
