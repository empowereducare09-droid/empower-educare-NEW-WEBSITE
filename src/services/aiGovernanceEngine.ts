/**
 * Empower Educare — Section 6 AI Governance, Content Assistance (6.4),
 * Advisory Automation (6.5), and Cost/Provider Guardrails (6.6).
 *
 * Non-negotiable Institutional & Safety Rules:
 * - ₹0 unapproved paid external API spend (local grounded deterministic engine only).
 * - Mandatory human approval gate before any AI-drafted content can be published live.
 * - Strictly advisory automation: ZERO autonomous payment, fee refund, certificate
 *   issuance, finance ledger mutation, or RBAC privilege changes.
 * - Authentic Empower Educare India Pvt. Ltd. branding (ISO 9001:2015 / IAF / MCA / MSME)
 *   with strictly zero NSDC references and zero job/exam-score guarantees.
 */

import type { CourseMasterRecord } from '../types/courseMaster';
import type {
  CrmLeadPriority,
  CrmLeadTemperature,
  InternalLead,
  StudentSupportNoteRecord,
} from '../admin/types';
import { formatDuration, formatInr } from './courseService';

export type AiContentDraftCategory =
  | 'COURSE'
  | 'LESSON'
  | 'QUIZ'
  | 'BLOG'
  | 'SEO'
  | 'MARKETING';

export type AiContentApprovalStatus =
  | 'PENDING_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'PUBLISHED';

export interface AiContentDraftRecord {
  readonly id: string;
  readonly draftCode: string;
  readonly category: AiContentDraftCategory;
  readonly title: string;
  readonly targetCourseSlug: string | null;
  readonly targetCourseTitle: string | null;
  readonly tone: 'Institutional' | 'Student-Friendly' | 'Hinglish';
  readonly promptSummary: string;
  readonly generatedBody: string;
  readonly seoMetaTitle?: string;
  readonly seoMetaDescription?: string;
  readonly status: AiContentApprovalStatus;
  readonly requiresHumanApproval: true;
  readonly humanApproved: boolean;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly reviewNotes: string | null;
  readonly publishedAt: string | null;
  readonly publishedBy: string | null;
  readonly estimatedTokens: number;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type AiUsageFeatureKey =
  | 'PUBLIC_CAREER'
  | 'STUDENT_LMS'
  | 'ASSESSMENT_ASSIST'
  | 'CONTENT_DRAFT'
  | 'AUTOMATION_ASSIST';

export interface AiUsageLogEntry {
  readonly id: string;
  readonly feature: AiUsageFeatureKey;
  readonly actionLabel: string;
  readonly actorLabel: string;
  readonly estimatedTokens: number;
  readonly externalCostInr: 0;
  readonly providerId: 'empower-local-grounded-v1';
  readonly occurredAt: string;
}

export interface AiProviderConfig {
  readonly activeProviderId: 'empower-local-grounded-v1';
  readonly activeProviderLabel: string;
  readonly externalPaidProvidersAllowed: false;
  readonly externalProviderStatusLabel: string;
  readonly monthlyBudgetCapInr: 0;
  readonly externalApiSpendInr: 0;
  readonly monthlyTokenQuota: number;
  readonly alertThresholdPercent: number;
}

export const DEFAULT_AI_PROVIDER_CONFIG: AiProviderConfig = {
  activeProviderId: 'empower-local-grounded-v1',
  activeProviderLabel: 'Empower Local Grounded Engine (₹0 External API Cost)',
  externalPaidProvidersAllowed: false,
  externalProviderStatusLabel:
    'External Paid LLM Providers Disabled — ₹0 Spend Policy Active',
  monthlyBudgetCapInr: 0,
  externalApiSpendInr: 0,
  monthlyTokenQuota: 500_000,
  alertThresholdPercent: 80,
};

export type ProhibitedAutonomousAction =
  | 'PAYMENT_EXECUTION'
  | 'FEE_REFUND'
  | 'CERTIFICATE_ISSUANCE'
  | 'FINANCE_LEDGER_MUTATION'
  | 'ROLE_PRIVILEGE_CHANGE';

export const PROHIBITED_AUTONOMOUS_ACTIONS: readonly {
  readonly code: ProhibitedAutonomousAction;
  readonly label: string;
  readonly policyNote: string;
}[] = [
  {
    code: 'PAYMENT_EXECUTION',
    label: 'Autonomous Fee Collection / Payment Settlement',
    policyNote:
      'Blocked — All fee payments and receipt verification require verified payment gateway confirmation or Finance Admin action.',
  },
  {
    code: 'FEE_REFUND',
    label: 'Autonomous Fee Refunds or Discounts',
    policyNote:
      'Blocked — Refunds, concessions, and scholarships require explicit authorized admin approval with audit trail.',
  },
  {
    code: 'CERTIFICATE_ISSUANCE',
    label: 'Autonomous Certificate Issuance or Revocation',
    policyNote:
      'Blocked — Official ISO 9001:2015 / IAF / MCA / MSME certificates require academic evaluation and human administrative sign-off.',
  },
  {
    code: 'FINANCE_LEDGER_MUTATION',
    label: 'Autonomous Expense or Financial Ledger Edits',
    policyNote:
      'Blocked — Financial ledgers are immutable and cannot be modified by AI automation workflows.',
  },
  {
    code: 'ROLE_PRIVILEGE_CHANGE',
    label: 'Autonomous RBAC Role or Privilege Escalation',
    policyNote:
      'Blocked — Admin roles, sessions, and security permissions can only be modified by authorized OWNER / SUPER_ADMIN users.',
  },
];

export function assertAiAutomationActionAllowed(actionCode: string): {
  readonly allowed: boolean;
  readonly reason: string;
} {
  const blocked = PROHIBITED_AUTONOMOUS_ACTIONS.find(
    (item) => item.code === actionCode
  );
  if (blocked) {
    return {
      allowed: false,
      reason: `Policy Guardrail Blocked (${blocked.code}): ${blocked.policyNote}`,
    };
  }
  return {
    allowed: true,
    reason: 'Advisory suggestion permitted (human confirmation required).',
  };
}

export function estimateLocalTokens(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(24, Math.round(words * 1.35));
}

export interface GenerateAiContentDraftInput {
  readonly category: AiContentDraftCategory;
  readonly topic: string;
  readonly course?: CourseMasterRecord | null;
  readonly tone: 'Institutional' | 'Student-Friendly' | 'Hinglish';
  readonly extraInstructions?: string;
}

export interface GeneratedAiContentDraftOutput {
  readonly title: string;
  readonly generatedBody: string;
  readonly seoMetaTitle?: string;
  readonly seoMetaDescription?: string;
  readonly estimatedTokens: number;
}

export function generateGroundedAiContentDraft(
  input: GenerateAiContentDraftInput
): GeneratedAiContentDraftOutput {
  const topic = input.topic.replace(/[<>]/g, '').trim() || 'Practical Career Skills';
  const course = input.course ?? null;
  const courseName = course ? course.name : topic;
  const verifiedFee =
    course && typeof course.commercial.onlineFeeInr === 'number'
      ? formatInr(course.commercial.onlineFeeInr)
      : 'Verified fee as published in official Course Master';
  const verifiedDuration =
    course && course.academic.durationLabel
      ? course.academic.durationLabel
      : course && typeof course.academic.durationMonths === 'number'
        ? formatDuration(course.academic.durationMonths) ?? 'Official scheduled duration'
        : 'Official scheduled duration';
  const verifiedAccess =
    course && typeof course.digitalAccess.totalAccessMonths === 'number'
      ? `${course.digitalAccess.totalAccessMonths} months total digital portal access`
      : 'Verified digital portal access validity';
  const classroomSummary = course?.commercial.optionalClassroom?.available
    ? `Optional Varanasi Classroom Training at Nichibagh campus (${course.commercial.optionalClassroom.campusLocation ?? 'Nichibagh, Varanasi'}) available separately.`
    : 'Structured 100% Online / Digital LMS learning track.';
  const noteSuffix = input.extraInstructions?.trim()
    ? `\nReviewer Focus Note: ${input.extraInstructions.replace(/[<>]/g, '').trim()}`
    : '';

  if (input.category === 'COURSE') {
    const title = `${courseName} — Course Overview & Outcomes Draft`;
    const body = [
      `## ${courseName} (Draft — Pending Human Academic Review)`,
      '',
      `### Institutional Positioning`,
      `Offered by Empower Educare India Pvt. Ltd. (ISO 9001:2015 Certified · IAF · MCA · MSME · Nichibagh, Varanasi), this practical career-oriented program focuses on applied workplace competency around ${topic}.`,
      '',
      `### Verified Program Parameters (Grounded in Course Master)`,
      `- Academic Duration: ${verifiedDuration}`,
      `- Digital LMS Validity: ${verifiedAccess}`,
      `- Verified Online Course Fee: ${verifiedFee}`,
      `- Delivery Mode: ${classroomSummary}`,
      '',
      `### Key Learning Outcomes (Draft)`,
      `1. Build hands-on operational fluency in ${topic} using structured workplace workflows.`,
      `2. Complete practical assignments and module-level self-checks aligned with industry documentation standards.`,
      `3. Prepare for official online assessments (>=33% stage passing criterion) leading to QR-verifiable institutional certification.`,
      '',
      `### Compliance & Truthfulness Check`,
      `- No fabricated fees, durations, or job/salary guarantees.`,
      `- Human academic review required before publishing to the live website or Course Master.${noteSuffix}`,
    ].join('\n');
    return {
      title,
      generatedBody: body,
      estimatedTokens: estimateLocalTokens(body),
    };
  }

  if (input.category === 'LESSON') {
    const title = `Lesson Plan Draft: ${topic} (${courseName})`;
    const body = [
      `## Lesson Blueprint: ${topic}`,
      `Course Context: ${courseName} · Tone: ${input.tone}`,
      '',
      `### 1. Learning Objectives`,
      `- Understand the foundational concepts and practical workflow behind ${topic}.`,
      `- Practice step-by-step guided examples inside the Empower Educare Student Learning Portal.`,
      '',
      `### 2. Structured Lesson Segments (45–60 mins)`,
      `1. Concept Introduction (10 mins): Real-world workplace context & terminology for ${topic}.`,
      `2. Live Demonstration / Video Walkthrough (20 mins): Unlisted video demonstration with structured steps.`,
      `3. Controlled Study Note Review (10 mins): View-only reference sheets & checklists.`,
      `4. Practical Self-Check Activity (15 mins): Short applied exercise before module assignment submission.`,
      '',
      `### 3. Faculty Review Checklist (Mandatory Before Publishing)`,
      `- Verify screenshots, accounting/software version accuracy, and assignment rubric alignment.`,
      `- Confirm lesson links cleanly to module assessments.${noteSuffix}`,
    ].join('\n');
    return {
      title,
      generatedBody: body,
      estimatedTokens: estimateLocalTokens(body),
    };
  }

  if (input.category === 'QUIZ') {
    const title = `Practice Quiz Draft: ${topic} (3 Sample MCQs)`;
    const body = [
      `## Draft MCQ Assessment Bank: ${topic}`,
      `Course Context: ${courseName} · Status: Draft for Faculty Moderation Only`,
      '',
      `Q1. Which primary practice improves accuracy when applying ${topic} in daily operations?`,
      `A) Skipping source verification and entering estimates directly`,
      `B) Following documented step-by-step verification and reconciliation checklists [Draft Key]`,
      `C) Ignoring audit trails during periodic reviews`,
      `D) Deleting historical records before review`,
      `Explanation: Structured verification and reconciliation prevent downstream reporting errors.`,
      '',
      `Q2. Before finalizing any deliverable in ${topic}, what should a learner validate first?`,
      `A) Only visual formatting without checking underlying entries`,
      `B) Completeness, calculation accuracy, and compliance with module guidelines [Draft Key]`,
      `C) Random sample figures from unrelated files`,
      `D) Unverified third-party templates without review`,
      `Explanation: Validating completeness and accuracy ensures audit-ready workplace output.`,
      '',
      `Q3. How do practice quiz drafts relate to official Empower Educare certification?`,
      `A) They automatically award a certificate without exams`,
      `B) They replace faculty assignment evaluation`,
      `C) They support revision only; official exams (>=33% per stage) and fee clearance remain mandatory [Draft Key]`,
      `D) They guarantee job placement`,
      `Explanation: Official certification strictly follows institutional assessment rules.`,
      '',
      `Note: Faculty review and approval required before adding to live LMS Assessments.${noteSuffix}`,
    ].join('\n');
    return {
      title,
      generatedBody: body,
      estimatedTokens: estimateLocalTokens(body),
    };
  }

  if (input.category === 'BLOG') {
    const title =
      input.tone === 'Hinglish'
        ? `${topic} Kaise Seekhein: Practical Career Roadmap (Draft)`
        : `Practical Career Guide to ${topic} — Empower Educare Insights (Draft)`;
    const body = [
      `# ${title}`,
      `Publisher: Empower Educare India Pvt. Ltd. (Nichibagh, Varanasi · ISO 9001:2015 Certified · IAF · MCA · MSME)`,
      '',
      input.tone === 'Hinglish'
        ? `Aaj ke competitive career market mein ${topic} ki practical skill har student aur working professional ke liye strong foundation banati hai.`
        : `Building hands-on proficiency in ${topic} gives students and working professionals a structured advantage across modern office, accounting, and digital operations roles.`,
      '',
      `## Why Structured Practical Training Matters`,
      `- Combines guided video lessons, controlled view-only study resources, and faculty-reviewed assignments.`,
      `- Focuses on real operational scenarios instead of purely theoretical definitions.`,
      course
        ? `- Recommended Verified Program: ${course.name} (${verifiedDuration}, Online Fee: ${verifiedFee}).`
        : `- Explore Empower Educare’s 20 verified career programs to choose a structured learning pathway.`,
      '',
      `## Editorial Compliance Note`,
      `This article draft makes no guaranteed placement or salary claims and requires editorial approval before publishing to the live Website CMS.${noteSuffix}`,
    ].join('\n');
    return {
      title,
      generatedBody: body,
      seoMetaTitle: `${topic} Career Guide | Empower Educare Varanasi`,
      seoMetaDescription: `Explore practical training steps for ${topic} with Empower Educare India Pvt. Ltd. (ISO 9001:2015 · IAF · MCA · MSME). Online & optional Varanasi classroom programs.`,
      estimatedTokens: estimateLocalTokens(body),
    };
  }

  if (input.category === 'SEO') {
    const seoMetaTitle = `${courseName} | Online & Varanasi Training — Empower Educare`;
    const seoMetaDescription = `Learn ${courseName} with Empower Educare India Pvt. Ltd. (ISO 9001:2015 · IAF · MCA · MSME). Verified online fee ${verifiedFee}, duration ${verifiedDuration}, QR-verifiable certificate.`;
    const title = `SEO Metadata & Search Snippet Draft: ${courseName}`;
    const body = [
      `## SEO Metadata Package (Pending Human Review)`,
      `- Target Page / Topic: ${courseName}`,
      `- Meta Title (${seoMetaTitle.length} chars): ${seoMetaTitle}`,
      `- Meta Description (${seoMetaDescription.length} chars): ${seoMetaDescription}`,
      `- Primary Keywords: ${topic.toLowerCase()}, empower educare varanasi, online computer course india, practical skill training`,
      `- Institutional Trust Signals: Empower Educare India Pvt. Ltd., ISO 9001:2015 Certified, IAF, MCA, MSME (Strictly zero NSDC references)`,
      `- Recommended H1: ${courseName} — Practical Career Training`,
      `- Canonical Policy: Public indexable route only; never index private student/admin URLs.${noteSuffix}`,
    ].join('\n');
    return {
      title,
      generatedBody: body,
      seoMetaTitle,
      seoMetaDescription,
      estimatedTokens: estimateLocalTokens(body),
    };
  }

  // MARKETING
  const title = `Campaign & WhatsApp Copy Draft: ${courseName}`;
  const body = [
    `## Ethical Marketing & Campaign Copy Draft (${input.tone})`,
    `Program: ${courseName} · Verified Online Fee: ${verifiedFee} · Duration: ${verifiedDuration}`,
    '',
    `### Headline Option`,
    input.tone === 'Hinglish'
      ? `${courseName} ke saath practical skills strong banayein — Online LMS + Optional Varanasi Classroom`
      : `Build Job-Ready Practical Skills with ${courseName} — Empower Educare`,
    '',
    `### Short WhatsApp / Social Caption`,
    `Empower Educare India Pvt. Ltd. (ISO 9001:2015 Certified · IAF · MCA · MSME, Nichibagh, Varanasi) invites learners to explore ${courseName}. Duration: ${verifiedDuration} | Verified Online Fee: ${verifiedFee}. Includes structured video lessons, view-only study resources, practical assignments, and QR-verifiable institutional certification upon passing assessments (>=33%) and fee clearance.`,
    '',
    `### Compliance Guardrail Check`,
    `- Verified fees & duration match Course Master.`,
    `- Zero placement/salary guarantees and zero NSDC references.`,
    `- Requires Marketing / Content Manager approval before live publication.${noteSuffix}`,
  ].join('\n');
  return {
    title,
    generatedBody: body,
    estimatedTokens: estimateLocalTokens(body),
  };
}

// ============================================================================
// 6.5 ADVISORY AI AUTOMATION (READ-ONLY ANALYSIS + HUMAN-CONFIRMED SUGGESTIONS)
// ============================================================================

export interface AiLeadClassificationSuggestion {
  readonly id: string;
  readonly leadId: string;
  readonly leadRef: string;
  readonly fullName: string;
  readonly courseTitle: string;
  readonly currentTemperature: CrmLeadTemperature;
  readonly suggestedTemperature: CrmLeadTemperature;
  readonly currentPriority: CrmLeadPriority;
  readonly suggestedPriority: CrmLeadPriority;
  readonly rationale: string;
  readonly confidenceLabel: 'High' | 'Medium';
}

export interface AiFollowUpReminderItem {
  readonly id: string;
  readonly leadId: string;
  readonly leadRef: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly courseTitle: string;
  readonly urgency: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING';
  readonly nextFollowUpAt: string | null;
  readonly suggestedScriptEn: string;
  readonly suggestedScriptHinglish: string;
}

export interface AiSupportCategorizationSuggestion {
  readonly id: string;
  readonly noteId: string;
  readonly studentName: string;
  readonly subject: string;
  readonly currentCategory: StudentSupportNoteRecord['category'];
  readonly suggestedCategory: StudentSupportNoteRecord['category'];
  readonly currentPriority: StudentSupportNoteRecord['priority'];
  readonly suggestedPriority: StudentSupportNoteRecord['priority'];
  readonly rationale: string;
}

export interface AiEnquiryReportSummary {
  readonly generatedAt: string;
  readonly totalLeads: number;
  readonly newLeadsCount: number;
  readonly hotLeadsCount: number;
  readonly overdueFollowUpsCount: number;
  readonly topSources: readonly { readonly source: string; readonly count: number }[];
  readonly topRequestedCourses: readonly {
    readonly courseTitle: string;
    readonly count: number;
  }[];
  readonly narrativeBullets: readonly string[];
  readonly advisoryDisclaimer: string;
}

export function buildLeadClassificationSuggestions(
  leads: readonly InternalLead[],
  dismissedIds: ReadonlySet<string>
): readonly AiLeadClassificationSuggestion[] {
  const suggestions: AiLeadClassificationSuggestion[] = [];

  for (const lead of leads) {
    if (
      lead.status === 'ADMITTED' ||
      lead.status === 'LOST' ||
      lead.status === 'NOT_INTERESTED' ||
      lead.status === 'DUPLICATE'
    ) {
      continue;
    }

    const combinedText = `${lead.message ?? ''} ${lead.remarks ?? ''} ${lead.nextAction ?? ''} ${lead.sourceDetail ?? ''}`.toLowerCase();
    let suggestedTemp: CrmLeadTemperature = lead.temperature;
    let suggestedPriority: CrmLeadPriority = lead.priority;
    let rationale = '';

    const mentionsUrgent =
      /\b(immediately|urgent|today|this week|fee|installment|admission|join|batch|demo|enroll|scholarship)\b/i.test(
        combinedText
      );
    const highIntentSource =
      lead.source === 'AI_CAREER_COUNSELOR' ||
      lead.source === 'CAREER_QUIZ' ||
      lead.source === 'COURSE_ENQUIRY' ||
      lead.source === 'WEBSITE_ADMISSION_FORM';

    if (mentionsUrgent || (highIntentSource && lead.status === 'NEW')) {
      suggestedTemp = 'HOT';
      suggestedPriority = mentionsUrgent ? 'URGENT' : 'HIGH';
      rationale = mentionsUrgent
        ? 'Lead text indicates immediate fee, batch, or admission intent — suggest elevating priority for prompt counseling.'
        : `High-intent enquiry captured via ${lead.source.replace(/_/g, ' ')} — suggest HOT follow-up within 2 hours.`;
    } else if (lead.followUps.length >= 2 && lead.status === 'FOLLOW_UP_REQUIRED') {
      suggestedTemp = 'WARM';
      suggestedPriority = 'HIGH';
      rationale =
        'Multiple counselor touchpoints logged without closure — suggest structured batch schedule & fee comparison follow-up.';
    } else if (lead.followUps.length === 0 && lead.status === 'NEW') {
      suggestedTemp = 'WARM';
      suggestedPriority = 'MEDIUM';
      rationale =
        'Fresh enquiry awaiting initial counselor outreach — suggest WARM classification until qualification call.';
    }

    if (
      (suggestedTemp !== lead.temperature ||
        suggestedPriority !== lead.priority) &&
      !dismissedIds.has(`lead-cls:${lead.id}`)
    ) {
      suggestions.push({
        id: `lead-cls:${lead.id}`,
        leadId: lead.id,
        leadRef: lead.leadRef,
        fullName: lead.fullName,
        courseTitle: lead.courseTitle || 'General Counselling',
        currentTemperature: lead.temperature,
        suggestedTemperature: suggestedTemp,
        currentPriority: lead.priority,
        suggestedPriority,
        rationale,
        confidenceLabel: mentionsUrgent ? 'High' : 'Medium',
      });
    }
  }

  return suggestions.slice(0, 12);
}

export function buildFollowUpReminders(
  leads: readonly InternalLead[],
  nowMs: number = Date.now()
): readonly AiFollowUpReminderItem[] {
  const reminders: AiFollowUpReminderItem[] = [];
  const endOfTodayMs = nowMs + 24 * 60 * 60 * 1000;

  for (const lead of leads) {
    if (
      lead.status === 'ADMITTED' ||
      lead.status === 'LOST' ||
      lead.status === 'NOT_INTERESTED' ||
      lead.status === 'DUPLICATE'
    ) {
      continue;
    }

    const followUpMs = lead.nextFollowUpAt
      ? new Date(lead.nextFollowUpAt).getTime()
      : null;

    let urgency: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' = 'UPCOMING';
    if (followUpMs !== null && Number.isFinite(followUpMs)) {
      if (followUpMs < nowMs) {
        urgency = 'OVERDUE';
      } else if (followUpMs <= endOfTodayMs) {
        urgency = 'DUE_TODAY';
      }
    } else if (lead.status === 'NEW') {
      urgency = 'DUE_TODAY';
    }

    const course = lead.courseTitle || 'Empower Educare Course';
    reminders.push({
      id: `followup:${lead.id}`,
      leadId: lead.id,
      leadRef: lead.leadRef,
      fullName: lead.fullName,
      mobile: lead.mobile,
      courseTitle: course,
      urgency,
      nextFollowUpAt: lead.nextFollowUpAt,
      suggestedScriptEn: `Namaste ${lead.fullName}, this is Empower Educare India Pvt. Ltd. (Varanasi) following up on your enquiry (${lead.leadRef}) for ${course}. Would you like us to share the verified syllabus, online/classroom timings, or installment schedule?`,
      suggestedScriptHinglish: `Namaste ${lead.fullName} ji, Empower Educare Varanasi se baat kar rahe hain. Aapki ${course} enquiry (${lead.leadRef}) ke liye syllabus, batch timing aur installment details share kar dein?`,
    });
  }

  const urgencyRank = { OVERDUE: 0, DUE_TODAY: 1, UPCOMING: 2 };
  return reminders
    .sort((a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency])
    .slice(0, 10);
}

export function buildSupportCategorizationSuggestions(
  notes: readonly StudentSupportNoteRecord[],
  dismissedIds: ReadonlySet<string>
): readonly AiSupportCategorizationSuggestion[] {
  const suggestions: AiSupportCategorizationSuggestion[] = [];

  for (const note of notes) {
    if (note.status === 'RESOLVED') continue;
    const text = `${note.subject} ${note.message}`.toLowerCase();
    let suggestedCategory: StudentSupportNoteRecord['category'] = note.category;
    let suggestedPriority: StudentSupportNoteRecord['priority'] = note.priority;
    let rationale = '';

    if (/\b(certificate|marksheet|verify|qr|grade)\b/i.test(text)) {
      suggestedCategory = 'CERTIFICATE';
      suggestedPriority = 'HIGH';
      rationale =
        'Mentions certificate, marksheet, or QR verification — route to Academic & Certification desk.';
    } else if (/\b(fee|receipt|installment|payment|invoice|due|refund)\b/i.test(text)) {
      suggestedCategory = 'FEES';
      suggestedPriority = 'HIGH';
      rationale =
        'Mentions fees, receipts, or installments — route to Fees & Finance desk (human handling only).';
    } else if (/\b(video|drive|ebook|pdf|login|password|access|expired|lms)\b/i.test(text)) {
      suggestedCategory = 'LMS_ACCESS';
      suggestedPriority = 'HIGH';
      rationale =
        'Mentions LMS access, Drive material, or portal login — route to LMS Technical Support.';
    } else if (/\b(gstr|tally|excel|assignment|exam|mcq|doubt|class|batch|syllabus)\b/i.test(text)) {
      suggestedCategory = 'ACADEMIC';
      suggestedPriority = 'MEDIUM';
      rationale =
        'Mentions syllabus, assignment, or exam doubt — route to Faculty Academic Support.';
    }

    if (
      (suggestedCategory !== note.category ||
        suggestedPriority !== note.priority) &&
      !dismissedIds.has(`sup-cat:${note.id}`)
    ) {
      suggestions.push({
        id: `sup-cat:${note.id}`,
        noteId: note.id,
        studentName: note.studentName,
        subject: note.subject,
        currentCategory: note.category,
        suggestedCategory,
        currentPriority: note.priority,
        suggestedPriority,
        rationale,
      });
    }
  }

  return suggestions;
}

export function buildEnquiryReportSummary(
  leads: readonly InternalLead[],
  nowMs: number = Date.now()
): AiEnquiryReportSummary {
  const sourceCounts = new Map<string, number>();
  const courseCounts = new Map<string, number>();
  let newLeadsCount = 0;
  let hotLeadsCount = 0;
  let overdueFollowUpsCount = 0;

  for (const lead of leads) {
    sourceCounts.set(lead.source, (sourceCounts.get(lead.source) ?? 0) + 1);
    const course = lead.courseTitle || 'General Counselling';
    courseCounts.set(course, (courseCounts.get(course) ?? 0) + 1);
    if (lead.status === 'NEW') newLeadsCount += 1;
    if (lead.temperature === 'HOT') hotLeadsCount += 1;
    if (
      lead.nextFollowUpAt &&
      new Date(lead.nextFollowUpAt).getTime() < nowMs &&
      lead.status !== 'ADMITTED' &&
      lead.status !== 'LOST' &&
      lead.status !== 'NOT_INTERESTED'
    ) {
      overdueFollowUpsCount += 1;
    }
  }

  const topSources = [...sourceCounts.entries()]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const topRequestedCourses = [...courseCounts.entries()]
    .map(([courseTitle, count]) => ({ courseTitle, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const leadSourceText = topSources[0]
    ? `${topSources[0].source.replace(/_/g, ' ')} (${topSources[0].count} enquiries)`
    : 'No enquiries logged yet';
  const topCourseText = topRequestedCourses[0]
    ? `${topRequestedCourses[0].courseTitle} (${topRequestedCourses[0].count} enquiries)`
    : 'No course demand recorded yet';

  return {
    generatedAt: new Date(nowMs).toISOString(),
    totalLeads: leads.length,
    newLeadsCount,
    hotLeadsCount,
    overdueFollowUpsCount,
    topSources,
    topRequestedCourses,
    narrativeBullets: [
      `Total tracked CRM enquiries: ${leads.length} (${newLeadsCount} New, ${hotLeadsCount} Hot priority leads).`,
      `Primary inbound channel: ${leadSourceText}.`,
      `Highest demand program: ${topCourseText}.`,
      overdueFollowUpsCount > 0
        ? `Action recommended: ${overdueFollowUpsCount} lead(s) have overdue counselor follow-ups — prioritize callback outreach.`
        : 'Counselor follow-up SLA is healthy with zero overdue reminders.',
    ],
    advisoryDisclaimer:
      'Advisory Summary Only (₹0 External API Cost) — Generated from live local CRM records. No leads, payments, certificates, or permissions are modified automatically.',
  };
}
