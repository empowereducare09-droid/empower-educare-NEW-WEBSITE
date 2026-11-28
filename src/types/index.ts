export type CourseCategory =
  | 'Accounting'
  | 'Office & Excel'
  | 'Computer & IT'
  | 'Career & Soft Skills';

export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type LearningMode = 'Online' | 'Classroom' | 'Hybrid';

export interface WhiteLabelSlide {
  slideNumber: number;
  title: string;
  subtitle: string;
  bulletPoints: string[];
  practicalExample: string;
  keyTakeaway: string;
}

export interface CourseSyllabusModule {
  moduleNumber: string;
  title: string;
  topics: string[];
  practicalLab: string;
}

export interface Course {
  id: string;
  slug: string;
  code: string;
  title: string;
  tagline: string;
  category: CourseCategory;
  level: CourseLevel;
  modes: LearningMode[];
  durationMonths: number;
  durationLabel: string;
  onlineFee: number;
  classroomMonthlyMin: number;
  classroomMonthlyMax: number;
  onlineAccessDuration: string;
  offlineAccessNote: string;
  aiPowered: boolean;
  aiIntegrationDetail: string;
  featured: boolean;
  introduction: string;
  learningOutcomes: string[];
  highlights: string[];
  whoShouldJoin: string[];
  syllabus: CourseSyllabusModule[];
  practicalTraining: string[];
  projectsAndAssignments: string[];
  learningMaterials: string[];
  certificateAndAssessment: string;
  careerOpportunities: string[];
  faqs: { question: string; answer: string }[];
  whiteLabelPdfTitle: string;
  whiteLabelPptTitle: string;
  sampleSlides: WhiteLabelSlide[];
  seoTitle: string;
  seoDescription: string;
}

export interface StudentVerificationRecord {
  registrationNumber: string;
  studentName: string;
  fatherName: string;
  courseName: string;
  admissionDate: string;
  batchCode: string;
  centerName: string;
  status: 'Active' | 'Completed' | 'Alumni (Legacy Verified)';
  sourceSystem: 'Legacy IFAP Archive' | 'EDU-OS Master';
  dobLast4: string; // YYYY for secondary verification when searching by name
  pendingFee: number;
  totalFee: number;
  paidFee: number;
}

export interface CertificateVerificationRecord {
  certificateNumber: string;
  registrationNumber: string;
  holderName: string;
  fatherName: string;
  courseName: string;
  grade: string;
  issueDate: string;
  verificationStatus: 'Verified Authentic' | 'Legacy Record Verified';
  qrToken: string;
  sourceSystem: 'Legacy Certificate Engine' | 'EDU-OS Master';
}

export interface BookItem {
  id: string;
  title: string;
  author: string;
  category: 'Accounting' | 'TallyPrime' | 'Excel & Office' | 'Computer' | 'Career';
  isbn: string;
  pages: number;
  edition: string;
  description: string;
  printedPrice: number;
  digitalPrice: number;
  inStock: boolean;
  featured?: boolean;
}

export interface BookOrder {
  orderId: string;
  bookId: string;
  bookTitle: string;
  editionType: 'Printed' | 'Digital E-book';
  quantity: number;
  amount: number;
  customerName: string;
  mobile: string;
  email: string;
  address: string;
  paymentStatus: 'Pending Manual Confirmation' | 'Paid (Reconciled)';
  orderStatus: 'Order Received' | 'Processing' | 'Dispatched';
  createdAt: string;
}

export interface AdmissionEnquiry {
  enquiryId: string;
  studentName: string;
  fatherName: string;
  mobile: string;
  email: string;
  courseSlug: string;
  courseTitle: string;
  learningMode: LearningMode;
  qualification: string;
  address: string;
  enquirySource: string;
  photoName?: string;
  status: 'New Lead' | 'Counselor Assigned' | 'Admitted';
  createdAt: string;
}

export type AdmissionEnquiryType = 'course_admission' | 'general_admission';

export type ContactSubjectCategory =
  | 'Admissions & Course Fees'
  | 'Varanasi Campus Visit'
  | 'Certificate & Student Support'
  | 'Franchise & Partner Inquiry'
  | 'White-Label Study Materials (B2B / Institutes)'
  | 'General Enquiry';

export interface AdmissionEnquiryPayload {
  enquiryType: AdmissionEnquiryType;
  studentName: string;
  mobile: string;
  email?: string;
  courseSlug: string;
  courseTitle: string;
  learningMode: LearningMode;
  qualification?: string;
  cityOrArea?: string;
  message?: string;
  enquirySource: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  consentAccepted: boolean;
  websiteHoneypot?: string;
}

export interface ContactEnquiryPayload {
  enquiryType: 'general_contact';
  fullName: string;
  mobile: string;
  email?: string;
  subjectCategory: ContactSubjectCategory;
  organizationName?: string;
  message: string;
  enquirySource?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  consentAccepted: boolean;
  websiteHoneypot?: string;
}

export interface CareerQuizLeadPayload {
  fullName: string;
  mobile: string;
  email?: string;
  recommendedCourseSlug: string;
  recommendedCourseTitle: string;
  learningMode: LearningMode;
  answers?: {
    background?: string;
    goal?: string;
    timeline?: string;
    mode?: string;
  };
  enquirySource?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  consentAccepted: boolean;
  websiteHoneypot?: string;
}

export interface EnquirySubmissionSummary {
  displayName: string;
  maskedMobile: string;
  topicOrCourse: string;
  learningMode?: LearningMode;
  enquirySource?: string;
  organizationName?: string;
}

export interface EnquirySubmissionResult {
  ok: boolean;
  mode: 'preview_only' | 'backend_accepted';
  /** Official backend reference ID when accepted by live CRM, or preview reference ID (e.g., EE-PRV-YYYY-XXXX) when persisted locally in offline/preview fallback mode. */
  enquiryRef?: string;
  submittedAtIso: string;
  notice: string;
  summary?: EnquirySubmissionSummary;
  errors?: Record<string, string>;
}

export type PublicAdmissionGender = 'Male' | 'Female' | 'Other' | 'Prefer not to say';

export type PublicAdmissionDocumentType =
  | 'MARKSHEET'
  | 'ADMISSION_FORM'
  | 'ACADEMIC_OTHER';

export interface PublicAdmissionDocumentUpload {
  readonly id: string;
  readonly title: string;
  readonly documentType: PublicAdmissionDocumentType;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly dataUrl: string;
}

export interface PublicAdmissionApplicationPayload {
  readonly studentName: string;
  readonly dateOfBirth: string;
  readonly gender: PublicAdmissionGender;
  readonly mobile: string;
  readonly email?: string;
  readonly residentialAddress: string;
  readonly academicQualification: string;
  readonly guardianName: string;
  readonly guardianContact: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: LearningMode;
  readonly preferredBatchTiming: string;
  readonly studentPhotoUrl?: string | null;
  readonly supportingDocuments?: readonly PublicAdmissionDocumentUpload[];
  readonly remarks?: string;
  readonly utmSource?: string;
  readonly utmMedium?: string;
  readonly utmCampaign?: string;
  readonly consentAccepted: boolean;
  readonly websiteHoneypot?: string;
}

export interface PublicAdmissionSubmissionResult {
  readonly ok: boolean;
  readonly mode: 'backend_accepted' | 'dev_preview_synced' | 'preview_only';
  readonly applicationRef?: string;
  readonly admissionNumber?: string;
  readonly studentCode?: string;
  readonly admissionStatus?: 'PROVISIONAL';
  readonly submittedAtIso: string;
  readonly submittedAtIst: string;
  readonly notice: string;
  readonly summary?: {
    readonly studentName: string;
    readonly maskedMobile: string;
    readonly guardianName: string;
    readonly courseTitle: string;
    readonly learningMode: LearningMode;
    readonly preferredBatchTiming: string;
    readonly photoAttached: boolean;
    readonly documentsCount: number;
    readonly documentNames: readonly string[];
  };
  readonly errors?: Record<string, string>;
}

export interface JobOpening {
  id: string;
  title: string;
  company: string;
  location: string;
  salaryRange: string;
  experience: string;
  requiredSkills: string[];
  type: 'Full-Time' | 'Internship' | 'Hybrid';
  postedDate: string;
}

export interface JobApplication {
  applicationId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  candidateName: string;
  mobile: string;
  email: string;
  registrationNumber: string;
  resumeFileName: string;
  status: 'Submitted' | 'Shortlisted' | 'Interview Scheduled';
  appliedAt: string;
}

export interface PartnerRecord {
  partnerCode: string;
  centerName: string;
  directorName: string;
  city: string;
  joinedYear: number;
  legacyMigrated: boolean;
  totalStudents: number;
  activeBatchCount: number;
  commissionEarned: number;
  pendingPayout: number;
  status: 'Active Partner' | 'Gold Partner';
}

export interface PartnerEnquiry {
  id: string;
  applicantName: string;
  organization: string;
  city: string;
  mobile: string;
  email: string;
  spaceSqFt: string;
  createdAt: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  category: 'Announcement' | 'Course Offer' | 'Scholarship' | 'New Batch' | 'Exam Notice' | 'Event';
  date: string;
  summary: string;
  ctaLabel?: string;
  ctaRoute?: string;
  publishedBy: string;
}

export interface FeeReceipt {
  receiptNo: string;
  registrationNumber: string;
  studentName: string;
  courseName: string;
  amountPaid: number;
  paymentMethod: 'Razorpay UPI / Card' | 'NetBanking';
  transactionRef: string;
  reconciliationStatus: 'Recorded — Pending EDU-OS Ledger Sync' | 'Reconciled in EDU-OS';
  paidAt: string;
}

export interface FreeTest {
  id: string;
  title: string;
  category: CourseCategory;
  durationMinutes: number;
  recommendedCourseSlug: string;
  description: string;
  questions: {
    id: number;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
}
