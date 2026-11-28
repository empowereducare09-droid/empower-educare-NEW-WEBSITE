/**
 * Empower Educare — HR & Staff Management Domain Models & Seed Data
 *
 * Privacy & Compliance Invariants:
 * - Strictly excludes sensitive government ID numbers (Aadhaar, PAN, Voter ID, Passport, etc.).
 * - Document links allow only validated HTTPS URLs (no javascript:, data:, or unverified schemes).
 * - Payroll ledger is stored independently of Finance Office Expenses so existing financial
 *   audit and immutability rules remain completely untouched.
 */

export type HrStaffStatus = 'ACTIVE' | 'ON_LEAVE' | 'PROBATION' | 'INACTIVE';

export type HrDepartment =
  | 'ACADEMICS_FACULTY'
  | 'COUNSELING_ADMISSIONS'
  | 'FINANCE_ADMIN'
  | 'OPERATIONS_IT'
  | 'MARKETING_OUTREACH';

export type HrEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'VISITING_FACULTY';

export type HrDocumentCategory =
  | 'RESUME_CV'
  | 'APPOINTMENT_LETTER'
  | 'ACADEMIC_DEGREE'
  | 'EXPERIENCE_LETTER'
  | 'TRAINING_CERTIFICATE';

export type HrDocumentStatus = 'VERIFIED' | 'PENDING' | 'REQUIRED';

export interface HrStaffDocumentItem {
  readonly id: string;
  readonly label: string;
  readonly category: HrDocumentCategory;
  readonly status: HrDocumentStatus;
  readonly linkUrl: string | null;
  readonly verifiedAt: string | null;
  readonly notes: string | null;
}

export interface HrStaffProfileRecord {
  readonly id: string;
  readonly staffCode: string;
  readonly fullName: string;
  readonly roleTitle: string;
  readonly department: HrDepartment;
  readonly email: string;
  readonly phone: string;
  readonly qualification: string;
  readonly specialization: string;
  readonly joiningDate: string; // YYYY-MM-DD
  readonly employmentType: HrEmploymentType;
  readonly status: HrStaffStatus;
  readonly monthlyBaseSalaryInr: number;
  readonly assignedBatchCodes: readonly string[];
  readonly assignedResponsibilities: readonly string[];
  readonly documents: readonly HrStaffDocumentItem[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type HrAttendanceStatus =
  | 'PRESENT'
  | 'HALF_DAY'
  | 'LATE'
  | 'ON_LEAVE'
  | 'ABSENT'
  | 'WORK_FROM_HOME';

export interface HrAttendanceRecord {
  readonly id: string;
  readonly staffId: string;
  readonly staffCode: string;
  readonly staffName: string;
  readonly attendanceDate: string; // YYYY-MM-DD
  readonly status: HrAttendanceStatus;
  readonly checkInTime: string | null;
  readonly checkOutTime: string | null;
  readonly remarks: string | null;
  readonly markedBy: string;
  readonly updatedAt: string;
}

export type HrLeaveType =
  | 'CASUAL'
  | 'SICK'
  | 'EARNED'
  | 'ACADEMIC_DUTY'
  | 'UNPAID';

export type HrLeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface HrLeaveRequestRecord {
  readonly id: string;
  readonly requestNumber: string;
  readonly staffId: string;
  readonly staffCode: string;
  readonly staffName: string;
  readonly department: HrDepartment;
  readonly leaveType: HrLeaveType;
  readonly fromDate: string; // YYYY-MM-DD
  readonly toDate: string; // YYYY-MM-DD
  readonly totalDays: number;
  readonly reason: string;
  readonly status: HrLeaveStatus;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly reviewNote: string | null;
  readonly createdAt: string;
}

export type HrPayrollStatus = 'DRAFT' | 'APPROVED' | 'PAID';
export type HrPayrollPaymentMode = 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CASH';

export interface HrPayrollRecord {
  readonly id: string;
  readonly payrollRef: string;
  readonly staffId: string;
  readonly staffCode: string;
  readonly staffName: string;
  readonly department: HrDepartment;
  readonly roleTitle: string;
  readonly payMonth: string; // YYYY-MM
  readonly workingDays: number;
  readonly presentDays: number;
  readonly baseSalaryInr: number;
  readonly allowancesInr: number;
  readonly deductionsInr: number;
  readonly netPayableInr: number;
  readonly paymentMode: HrPayrollPaymentMode;
  readonly paymentReference: string | null;
  readonly status: HrPayrollStatus;
  readonly notes: string | null;
  readonly approvedBy: string | null;
  readonly paidAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type HrPerformanceCategory =
  | 'TEACHING_QUALITY'
  | 'COUNSELING_CONVERSION'
  | 'PUNCTUALITY'
  | 'OPERATIONAL_EXCELLENCE'
  | 'GENERAL';

export interface HrPerformanceNoteRecord {
  readonly id: string;
  readonly staffId: string;
  readonly staffCode: string;
  readonly staffName: string;
  readonly reviewPeriod: string;
  readonly rating: 1 | 2 | 3 | 4 | 5;
  readonly category: HrPerformanceCategory;
  readonly strengths: string;
  readonly improvementArea: string;
  readonly evaluatorName: string;
  readonly createdAt: string;
}

export const HR_DEPARTMENT_LABELS: Record<HrDepartment, string> = {
  ACADEMICS_FACULTY: 'Academics & Faculty',
  COUNSELING_ADMISSIONS: 'Counseling & Admissions',
  FINANCE_ADMIN: 'Finance & Administration',
  OPERATIONS_IT: 'Lab Operations & IT',
  MARKETING_OUTREACH: 'Marketing & Outreach',
};

export const HR_STAFF_STATUS_LABELS: Record<HrStaffStatus, string> = {
  ACTIVE: 'Active',
  ON_LEAVE: 'On Leave',
  PROBATION: 'Probation',
  INACTIVE: 'Inactive',
};

export const HR_EMPLOYMENT_TYPE_LABELS: Record<HrEmploymentType, string> = {
  FULL_TIME: 'Full-Time',
  PART_TIME: 'Part-Time',
  VISITING_FACULTY: 'Visiting Faculty',
};

export const HR_ATTENDANCE_STATUS_LABELS: Record<HrAttendanceStatus, string> = {
  PRESENT: 'Present',
  HALF_DAY: 'Half Day',
  LATE: 'Late Arrival',
  ON_LEAVE: 'On Leave',
  ABSENT: 'Absent',
  WORK_FROM_HOME: 'Remote / WFH',
};

export const HR_LEAVE_TYPE_LABELS: Record<HrLeaveType, string> = {
  CASUAL: 'Casual Leave',
  SICK: 'Medical / Sick Leave',
  EARNED: 'Earned Leave',
  ACADEMIC_DUTY: 'Academic / Workshop Duty',
  UNPAID: 'Leave Without Pay',
};

export const HR_PERFORMANCE_CATEGORY_LABELS: Record<HrPerformanceCategory, string> = {
  TEACHING_QUALITY: 'Teaching & Lab Delivery',
  COUNSELING_CONVERSION: 'Counseling & Student Support',
  PUNCTUALITY: 'Attendance & Punctuality',
  OPERATIONAL_EXCELLENCE: 'Operational Excellence',
  GENERAL: 'General Evaluation',
};

export const HR_DOCUMENT_CATEGORY_LABELS: Record<HrDocumentCategory, string> = {
  RESUME_CV: 'Updated Resume / CV',
  APPOINTMENT_LETTER: 'Signed Appointment Letter',
  ACADEMIC_DEGREE: 'Academic Qualification Certificates',
  EXPERIENCE_LETTER: 'Prior Experience / Relieving Letter',
  TRAINING_CERTIFICATE: 'Domain / Faculty Certification',
};

const SENSITIVE_GOV_ID_PATTERNS: readonly RegExp[] = [
  /\baadhaar\b/i,
  /\baadhar\b/i,
  /\buidai\b/i,
  /\bpan\s*(card|no|number)\b/i,
  /\bpassport\s*(no|number)\b/i,
  /\bvoter\s*id\b/i,
  /\b[A-Z]{5}\d{4}[A-Z]\b/, // Indian PAN pattern
  /\b\d{4}\s?\d{4}\s?\d{4}\b/, // 12-digit Aadhaar-like sequence
];

export function containsSensitiveGovIdPattern(value: string): boolean {
  const text = value.trim();
  if (!text) return false;
  return SENSITIVE_GOV_ID_PATTERNS.some((pattern) => pattern.test(text));
}

export function sanitizeHrText(raw: string, maxLen = 400): string {
  return raw
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateSafeHrDocumentUrl(rawUrl: string | null | undefined): {
  readonly valid: boolean;
  readonly normalizedUrl: string | null;
  readonly error?: string;
} {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: null };
  }
  if (trimmed.length > 500) {
    return {
      valid: false,
      normalizedUrl: null,
      error: 'Document link must be 500 characters or fewer.',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'Only secure HTTPS document links are allowed.',
      };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      error: 'Enter a valid HTTPS URL (for example, https://docs.empowereducare.org/...).',
    };
  }
}

export function createDefaultHrDocumentChecklist(
  staffId: string,
  verified = false
): HrStaffDocumentItem[] {
  const nowIso = new Date().toISOString();
  const baseItems: readonly { readonly category: HrDocumentCategory; readonly label: string }[] = [
    { category: 'RESUME_CV', label: 'Updated Faculty / Staff Resume' },
    { category: 'APPOINTMENT_LETTER', label: 'Signed Appointment Letter' },
    { category: 'ACADEMIC_DEGREE', label: 'Highest Academic Qualification Copy' },
    { category: 'TRAINING_CERTIFICATE', label: 'Subject Specialization Certificate' },
  ];

  return baseItems.map((item, index) => ({
    id: `${staffId}-doc-${index + 1}`,
    label: item.label,
    category: item.category,
    status: verified ? 'VERIFIED' : index < 2 ? 'PENDING' : 'REQUIRED',
    linkUrl: null,
    verifiedAt: verified ? nowIso : null,
    notes: verified ? 'Checked at Varanasi Head Office HR desk' : null,
  }));
}

export function getTodayIstDateString(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '04';
    const d = parts.find((p) => p.type === 'day')?.value ?? '15';
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getCurrentIstMonthString(): string {
  return getTodayIstDateString().slice(0, 7);
}

export function createSeededHrStaffProfiles(): HrStaffProfileRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'hr-staff-001',
      staffCode: 'EE-STF-001',
      fullName: 'Ramesh Chandra Mishra',
      roleTitle: 'Senior Accounts & Taxation Faculty',
      department: 'ACADEMICS_FACULTY',
      email: 'ramesh.mishra@empowereducare.in',
      phone: '+91 94152 34011',
      qualification: 'M.Com, TallyPrime Certified Trainer',
      specialization: 'TallyPrime with GST, TDS & Practical Accounting',
      joiningDate: '2021-07-05',
      employmentType: 'FULL_TIME',
      status: 'ACTIVE',
      monthlyBaseSalaryInr: 28000,
      assignedBatchCodes: ['BATCH-2026-01'],
      assignedResponsibilities: [
        'Lead Morning & Evening TallyPrime + GST Practical Lab',
        'Review Accounting Module Assignments & Mock Returns',
        'Conduct Monthly College Seminar Demonstrations',
      ],
      documents: [
        {
          id: 'hr-staff-001-doc-1',
          label: 'Updated Faculty Resume',
          category: 'RESUME_CV',
          status: 'VERIFIED',
          linkUrl: 'https://records.empowereducare.in/hr/ee-stf-001-resume',
          verifiedAt: '2025-11-12T09:30:00.000Z',
          notes: 'Verified by Academic Director',
        },
        {
          id: 'hr-staff-001-doc-2',
          label: 'Signed Appointment Letter',
          category: 'APPOINTMENT_LETTER',
          status: 'VERIFIED',
          linkUrl: 'https://records.empowereducare.in/hr/ee-stf-001-appointment',
          verifiedAt: '2021-07-05T10:00:00.000Z',
          notes: 'Filed in Head Office HR Register',
        },
        {
          id: 'hr-staff-001-doc-3',
          label: 'M.Com Degree & Tally Certification',
          category: 'ACADEMIC_DEGREE',
          status: 'VERIFIED',
          linkUrl: null,
          verifiedAt: '2021-07-05T10:00:00.000Z',
          notes: 'Physical copy verified',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hr-staff-002',
      staffCode: 'EE-STF-002',
      fullName: 'Priya Srivastava',
      roleTitle: 'Senior Academic Counselor & Admissions Lead',
      department: 'COUNSELING_ADMISSIONS',
      email: 'priya.srivastava@empowereducare.in',
      phone: '+91 98391 22408',
      qualification: 'MBA (HR & Operations)',
      specialization: 'Student Career Counseling & CRM Follow-ups',
      joiningDate: '2022-03-14',
      employmentType: 'FULL_TIME',
      status: 'ACTIVE',
      monthlyBaseSalaryInr: 22500,
      assignedBatchCodes: ['BATCH-2026-01', 'BATCH-2026-02'],
      assignedResponsibilities: [
        'Handle Walk-in, Website & WhatsApp Enquiries',
        'Verify S. No. 119 Admission Forms & Fee Installment Schedules',
        'Coordinate Parent Orientation & Batch Induction',
      ],
      documents: createDefaultHrDocumentChecklist('hr-staff-002', true),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hr-staff-003',
      staffCode: 'EE-STF-003',
      fullName: 'Ankit Kumar Pandey',
      roleTitle: 'IT, Python & Data Analytics Faculty',
      department: 'ACADEMICS_FACULTY',
      email: 'ankit.pandey@empowereducare.in',
      phone: '+91 96954 71204',
      qualification: 'MCA, Microsoft Office Specialist',
      specialization: 'ADCA, O-Level, Python, Advanced Excel & Power BI',
      joiningDate: '2023-01-09',
      employmentType: 'FULL_TIME',
      status: 'ACTIVE',
      monthlyBaseSalaryInr: 26000,
      assignedBatchCodes: ['BATCH-2026-02', 'BATCH-2026-03'],
      assignedResponsibilities: [
        'Deliver ADCA, Advanced Excel & Python Practical Batches',
        'Manage LMS Module Uploads & Online MCQ Assessments',
        'Maintain Varanasi Computer Lab Systems',
      ],
      documents: createDefaultHrDocumentChecklist('hr-staff-003', true),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hr-staff-004',
      staffCode: 'EE-STF-004',
      fullName: 'Rohit Tiwari',
      roleTitle: 'Campus Outreach & Digital Marketing Executive',
      department: 'MARKETING_OUTREACH',
      email: 'rohit.tiwari@empowereducare.in',
      phone: '+91 91256 48310',
      qualification: 'BBA, Digital Marketing Diploma',
      specialization: 'College Workshops, UTM Campaigns & Partner Coordination',
      joiningDate: '2024-06-03',
      employmentType: 'FULL_TIME',
      status: 'ACTIVE',
      monthlyBaseSalaryInr: 18500,
      assignedBatchCodes: [],
      assignedResponsibilities: [
        'Coordinate SMS Varanasi & Local College Workshops',
        'Manage Campaign UTM Links & Referral Tracking',
        'Support Authorized Partner Onboarding Queries',
      ],
      documents: [
        {
          id: 'hr-staff-004-doc-1',
          label: 'Updated Staff Resume',
          category: 'RESUME_CV',
          status: 'VERIFIED',
          linkUrl: null,
          verifiedAt: '2024-06-03T09:00:00.000Z',
          notes: 'Verified on joining',
        },
        {
          id: 'hr-staff-004-doc-2',
          label: 'Signed Appointment Letter',
          category: 'APPOINTMENT_LETTER',
          status: 'VERIFIED',
          linkUrl: null,
          verifiedAt: '2024-06-03T09:00:00.000Z',
          notes: 'Filed in HR register',
        },
        {
          id: 'hr-staff-004-doc-3',
          label: 'BBA Provisional / Degree Copy',
          category: 'ACADEMIC_DEGREE',
          status: 'PENDING',
          linkUrl: null,
          verifiedAt: null,
          notes: 'Awaiting updated university convocation copy',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hr-staff-005',
      staffCode: 'EE-STF-005',
      fullName: 'Sunita Verma',
      roleTitle: 'Accounts & Examination Coordinator',
      department: 'FINANCE_ADMIN',
      email: 'sunita.verma@empowereducare.in',
      phone: '+91 94518 60295',
      qualification: 'B.Com (Hons), DCA',
      specialization: 'Fee Reconciliation, Certificate Dispatch & Office Admin',
      joiningDate: '2020-09-01',
      employmentType: 'FULL_TIME',
      status: 'ON_LEAVE',
      monthlyBaseSalaryInr: 21000,
      assignedBatchCodes: [],
      assignedResponsibilities: [
        'Daily Cash/UPI Receipt Verification Support',
        'Certificate & Marksheet Printing Quality Check',
        'Student Attendance Register Archival',
      ],
      documents: createDefaultHrDocumentChecklist('hr-staff-005', true),
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeededHrAttendance(): HrAttendanceRecord[] {
  const today = getTodayIstDateString();
  const now = new Date().toISOString();
  return [
    {
      id: 'hr-att-001',
      staffId: 'hr-staff-001',
      staffCode: 'EE-STF-001',
      staffName: 'Ramesh Chandra Mishra',
      attendanceDate: today,
      status: 'PRESENT',
      checkInTime: '08:50',
      checkOutTime: '17:30',
      remarks: 'Morning TallyPrime batch on schedule',
      markedBy: 'Ashish Verma (Preview Owner)',
      updatedAt: now,
    },
    {
      id: 'hr-att-002',
      staffId: 'hr-staff-002',
      staffCode: 'EE-STF-002',
      staffName: 'Priya Srivastava',
      attendanceDate: today,
      status: 'PRESENT',
      checkInTime: '09:05',
      checkOutTime: '18:00',
      remarks: 'Counseling desk + walk-in admissions',
      markedBy: 'Ashish Verma (Preview Owner)',
      updatedAt: now,
    },
    {
      id: 'hr-att-003',
      staffId: 'hr-staff-003',
      staffCode: 'EE-STF-003',
      staffName: 'Ankit Kumar Pandey',
      attendanceDate: today,
      status: 'PRESENT',
      checkInTime: '09:15',
      checkOutTime: '17:45',
      remarks: 'ADCA & Python lab sessions',
      markedBy: 'Ashish Verma (Preview Owner)',
      updatedAt: now,
    },
    {
      id: 'hr-att-004',
      staffId: 'hr-staff-004',
      staffCode: 'EE-STF-004',
      staffName: 'Rohit Tiwari',
      attendanceDate: today,
      status: 'WORK_FROM_HOME',
      checkInTime: '09:30',
      checkOutTime: null,
      remarks: 'Field visit to college workshop desk',
      markedBy: 'Ashish Verma (Preview Owner)',
      updatedAt: now,
    },
    {
      id: 'hr-att-005',
      staffId: 'hr-staff-005',
      staffCode: 'EE-STF-005',
      staffName: 'Sunita Verma',
      attendanceDate: today,
      status: 'ON_LEAVE',
      checkInTime: null,
      checkOutTime: null,
      remarks: 'Approved casual leave',
      markedBy: 'Ashish Verma (Preview Owner)',
      updatedAt: now,
    },
  ];
}

export function createSeededHrLeaveRequests(): HrLeaveRequestRecord[] {
  const today = getTodayIstDateString();
  const now = new Date().toISOString();
  return [
    {
      id: 'hr-lv-001',
      requestNumber: 'EE-LV-2026-001',
      staffId: 'hr-staff-005',
      staffCode: 'EE-STF-005',
      staffName: 'Sunita Verma',
      department: 'FINANCE_ADMIN',
      leaveType: 'CASUAL',
      fromDate: today,
      toDate: today,
      totalDays: 1,
      reason: 'Family engagement in Varanasi',
      status: 'APPROVED',
      reviewedBy: 'Ashish Verma (Preview Owner)',
      reviewedAt: now,
      reviewNote: 'Approved; fee desk covered by Priya Srivastava.',
      createdAt: now,
    },
    {
      id: 'hr-lv-002',
      requestNumber: 'EE-LV-2026-002',
      staffId: 'hr-staff-003',
      staffCode: 'EE-STF-003',
      staffName: 'Ankit Kumar Pandey',
      department: 'ACADEMICS_FACULTY',
      leaveType: 'ACADEMIC_DUTY',
      fromDate: today,
      toDate: today,
      totalDays: 1,
      reason: 'External college workshop guest session on Excel & AI Productivity',
      status: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: now,
    },
  ];
}

export function createSeededHrPayrollRecords(): HrPayrollRecord[] {
  const month = getCurrentIstMonthString();
  const now = new Date().toISOString();
  return [
    {
      id: 'hr-pay-001',
      payrollRef: `EE-PAY-${month}-001`,
      staffId: 'hr-staff-001',
      staffCode: 'EE-STF-001',
      staffName: 'Ramesh Chandra Mishra',
      department: 'ACADEMICS_FACULTY',
      roleTitle: 'Senior Accounts & Taxation Faculty',
      payMonth: month,
      workingDays: 26,
      presentDays: 26,
      baseSalaryInr: 28000,
      allowancesInr: 2000,
      deductionsInr: 0,
      netPayableInr: 30000,
      paymentMode: 'BANK_TRANSFER',
      paymentReference: 'NEFT-EE-260401',
      status: 'PAID',
      notes: 'Includes workshop mentoring allowance',
      approvedBy: 'Ashish Verma (Preview Owner)',
      paidAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hr-pay-002',
      payrollRef: `EE-PAY-${month}-002`,
      staffId: 'hr-staff-002',
      staffCode: 'EE-STF-002',
      staffName: 'Priya Srivastava',
      department: 'COUNSELING_ADMISSIONS',
      roleTitle: 'Senior Academic Counselor & Admissions Lead',
      payMonth: month,
      workingDays: 26,
      presentDays: 25,
      baseSalaryInr: 22500,
      allowancesInr: 1500,
      deductionsInr: 0,
      netPayableInr: 24000,
      paymentMode: 'BANK_TRANSFER',
      paymentReference: null,
      status: 'APPROVED',
      notes: 'Approved for monthly salary release',
      approvedBy: 'Ashish Verma (Preview Owner)',
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hr-pay-003',
      payrollRef: `EE-PAY-${month}-003`,
      staffId: 'hr-staff-003',
      staffCode: 'EE-STF-003',
      staffName: 'Ankit Kumar Pandey',
      department: 'ACADEMICS_FACULTY',
      roleTitle: 'IT, Python & Data Analytics Faculty',
      payMonth: month,
      workingDays: 26,
      presentDays: 26,
      baseSalaryInr: 26000,
      allowancesInr: 1000,
      deductionsInr: 0,
      netPayableInr: 27000,
      paymentMode: 'UPI',
      paymentReference: null,
      status: 'DRAFT',
      notes: 'Pending final attendance reconciliation',
      approvedBy: null,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeededHrPerformanceNotes(): HrPerformanceNoteRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'hr-perf-001',
      staffId: 'hr-staff-001',
      staffCode: 'EE-STF-001',
      staffName: 'Ramesh Chandra Mishra',
      reviewPeriod: 'Q1 2026',
      rating: 5,
      category: 'TEACHING_QUALITY',
      strengths:
        'Consistent 95%+ practical lab completion in TallyPrime & GST batches with strong student placement feedback.',
      improvementArea:
        'Publish two additional GST E-Invoicing practical case assignments in the LMS.',
      evaluatorName: 'Ashish Verma (Preview Owner)',
      createdAt: now,
    },
    {
      id: 'hr-perf-002',
      staffId: 'hr-staff-002',
      staffCode: 'EE-STF-002',
      staffName: 'Priya Srivastava',
      reviewPeriod: 'Q1 2026',
      rating: 4,
      category: 'COUNSELING_CONVERSION',
      strengths:
        'Prompt follow-ups on website and walk-in leads; maintains complete S. No. 119 admission records.',
      improvementArea:
        'Standardize overdue follow-up clearance before 5:00 PM IST daily.',
      evaluatorName: 'Ashish Verma (Preview Owner)',
      createdAt: now,
    },
  ];
}
