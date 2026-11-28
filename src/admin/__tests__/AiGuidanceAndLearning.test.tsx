// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AiCareerCounselorPanel } from '../../components/ai/AiCareerCounselorPanel';
import { StudentAiLearningAssistant } from '../../components/student/StudentAiLearningAssistant';
import {
  AI_CAREER_NON_GUARANTEE_NOTICE,
  AI_LEARNING_INTEGRITY_NOTICE,
  buildCourseComparisonMatrix,
  detectHinglishInput,
  generateCareerCounselorReply,
  generateStudentLearningReply,
  sanitizeAiPrompt,
} from '../../services/aiGuidanceEngine';
import { listPublicCourses } from '../../services/courseService';
import { devPreviewStore } from '../services/devPreviewData';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';

describe('AI Career Guidance & Student Learning Assistance (Controls, Safety & CRM Sync)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('supports English & Hinglish career guidance, pathways, and verified course comparisons without inventing fees', () => {
    const publicCourses = listPublicCourses();
    expect(publicCourses.length).toBeGreaterThan(3);

    expect(
      detectHinglishInput('B.Com ke baad TallyPrime aur GST ke liye kaunsa course best hai?')
    ).toBe(true);
    expect(detectHinglishInput('Which Excel course is best for MIS jobs?')).toBe(false);

    const hinglishReply = generateCareerCounselorReply({
      prompt: 'B.Com ke baad TallyPrime aur GST ke liye kaunsa course best hai?',
      preferredLanguage: 'en',
      publicCourses,
    });
    expect(hinglishReply.detectedLanguage).toBe('hinglish');
    expect(hinglishReply.domainKey).toBe('ACCOUNTING_GST');
    expect(hinglishReply.recommendedCourses.length).toBeGreaterThan(0);
    expect(hinglishReply.careerPathway.length).toBe(3);

    const matrix = buildCourseComparisonMatrix(
      publicCourses.slice(0, 3).map((c) => c.slug),
      publicCourses
    );
    expect(matrix.length).toBe(3);
    for (const item of matrix) {
      expect(item.onlineFeeLabel).toBeTruthy();
      expect(item.durationLabel).toBeTruthy();
    }
  });

  it('rejects sensitive government ID numbers in AI prompts', () => {
    const aadhaarCheck = sanitizeAiPrompt('My Aadhaar is 1234 5678 9012 help me pick a course');
    expect(aadhaarCheck.ok).toBe(false);
    expect(aadhaarCheck.error).toContain('government ID');

    const panCheck = sanitizeAiPrompt('My PAN number ABCDE1234F for admission');
    expect(panCheck.ok).toBe(false);
    expect(panCheck.error).toContain('government ID');
  });

  it('requires explicit consent and attributes AI Career Counselor callbacks to AI_CAREER_COUNSELOR in CRM', () => {
    const rejected = devPreviewStore.captureAiCareerCounselorLead({
      fullName: 'Ananya Tiwari',
      mobile: '9876543211',
      recommendedCourseSlug: 'tallyprime-ultimate',
      recommendedCourseTitle: 'AI Powered TallyPrime Ultimate',
      consentAccepted: false,
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toContain('consent');

    const captured = devPreviewStore.captureAiCareerCounselorLead({
      fullName: 'Ananya Tiwari',
      mobile: '9876543211',
      email: 'ananya@example.com',
      recommendedCourseSlug: 'tallyprime-ultimate',
      recommendedCourseTitle: 'AI Powered TallyPrime Ultimate',
      learningMode: 'Hybrid',
      language: 'hinglish',
      conversationSummary: 'B.Com ke baad TallyPrime GST career roadmap',
      consentAccepted: true,
    });
    expect(captured.ok).toBe(true);
    expect(captured.lead?.source).toBe('AI_CAREER_COUNSELOR');
    expect(captured.enquiryRef).toBeTruthy();

    const crmList = devPreviewStore.listCrmLeads({
      source: 'AI_CAREER_COUNSELOR',
      page: 1,
      pageSize: 20,
    });
    expect(crmList.items.some((l) => l.fullName === 'Ananya Tiwari')).toBe(true);
  });

  it('enforces feature availability toggles, rate limits, zero paid external AI, and JSON backup/restore persistence', () => {
    const initial = devPreviewStore.getAiGuardrailStatus();
    expect(initial.config.allowExternalPaidAi).toBe(false);

    // Lower cap to 2 and test enforcement
    devPreviewStore.updateAiGuardrailConfig({
      maxPublicSessionTurns: 2,
      maxStudentDailyPrompts: 2,
    });

    expect(devPreviewStore.consumeAiQuota('PUBLIC_CAREER').allowed).toBe(true);
    expect(devPreviewStore.consumeAiQuota('PUBLIC_CAREER').allowed).toBe(true);
    const blockedPublic = devPreviewStore.consumeAiQuota('PUBLIC_CAREER');
    expect(blockedPublic.allowed).toBe(false);
    expect(blockedPublic.remaining).toBe(0);

    // Disable student AI assistant and verify block
    devPreviewStore.updateAiGuardrailConfig({
      studentLearningAssistantEnabled: false,
    });
    const pausedStudent = devPreviewStore.consumeAiQuota('STUDENT_LMS');
    expect(pausedStudent.allowed).toBe(false);
    expect(pausedStudent.reason).toContain('paused');

    // JSON Backup & Restore round-trip
    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    expect(devPreviewStore.getAiGuardrailStatus().config.studentLearningAssistantEnabled).toBe(true);

    const restoredSummary = importDevPreviewBackupFromJson(backup.json);
    expect(restoredSummary.coursesCount).toBeGreaterThanOrEqual(0);
    devPreviewStore.reloadFromStorage();

    const afterRestore = devPreviewStore.getAiGuardrailStatus();
    expect(afterRestore.config.studentLearningAssistantEnabled).toBe(false);
    expect(afterRestore.config.maxPublicSessionTurns).toBe(2);
    expect(afterRestore.config.allowExternalPaidAi).toBe(false);
  });

  it('generates Student LMS learning assistance across Explain, Revision, Practice Quiz Draft, and Learning Gaps without altering grades or financial records', () => {
    const receiptsBefore = devPreviewStore.listFeeReceipts({ page: 1, pageSize: 50 }).total;
    const admissionsBefore = devPreviewStore.listAdmissions({ page: 1, pageSize: 50 }).items;
    const firstAdmissionGradeBefore = admissionsBefore[0]?.finalGrade;

    const quizReply = generateStudentLearningReply({
      mode: 'PRACTICE_QUIZ',
      language: 'en',
      courseTitle: 'CAE (Certificate in Accounting Executive)',
      activeModuleTitle: 'TallyPrime + GST Billing',
      activeLessonTitle: 'GST Intra-State & Inter-State Vouchers',
      activeLessonNotes: '## GST Basics\n- CGST + SGST for intra-state\n- IGST for inter-state',
      progressPct: 50,
      completedLessons: 2,
      totalLessons: 4,
      pendingAssignmentTitles: ['Practical GST Invoice Lab'],
      lockedModuleTitles: ['Module 2: Advanced Excel & MIS Reporting'],
      incompleteLessonTitles: ['GSTR-1 Reconciliation Walkthrough'],
    });

    expect(quizReply.practiceQuestions.length).toBe(3);
    expect(quizReply.learningGaps.some((g) => g.includes('GSTR-1'))).toBe(true);
    expect(quizReply.learningGaps.some((g) => g.includes('Practical GST Invoice Lab'))).toBe(true);
    expect(quizReply.integrityReminder).toContain('do not replace official faculty evaluation');

    // Verify official financial and academic records are completely untouched
    const receiptsAfter = devPreviewStore.listFeeReceipts({ page: 1, pageSize: 50 }).total;
    const admissionsAfter = devPreviewStore.listAdmissions({ page: 1, pageSize: 50 }).items;
    expect(receiptsAfter).toBe(receiptsBefore);
    expect(admissionsAfter[0]?.finalGrade).toBe(firstAdmissionGradeBefore);
  });

  it('renders AiCareerCounselorPanel and StudentAiLearningAssistant with notices, interactive practice check, and consent callback', async () => {
    render(
      <AiCareerCounselorPanel
        onSelectCourse={() => undefined}
        onEnquireCourse={() => undefined}
      />
    );

    expect(screen.getByText(AI_CAREER_NON_GUARANTEE_NOTICE)).toBeTruthy();

    // Ask a Hinglish question
    const input = screen.getByLabelText('Ask the AI Career Counselor');
    fireEvent.change(input, {
      target: { value: 'B.Com ke baad TallyPrime aur GST seekhna hai' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ask AI Counselor/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Accounting, TallyPrime/i).length).toBeGreaterThan(0);
    });

    // Switch to Compare Courses tab
    fireEvent.click(screen.getByRole('tab', { name: /Compare Courses/i }));
    expect(screen.getByText(/Online Course Fee/i)).toBeTruthy();

    // Switch to Counselor Callback tab and submit with consent
    fireEvent.click(screen.getByRole('tab', { name: /Counselor Callback/i }));
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'Rohan Srivastava' },
    });
    fireEvent.change(screen.getByLabelText(/10-Digit Mobile/i), {
      target: { value: '9876543219' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(
      screen.getByRole('button', { name: /Request Free Counselor Callback/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Counselor Callback Registered/i)
      ).toBeTruthy();
    });

    cleanup();

    // Render StudentAiLearningAssistant
    render(
      <StudentAiLearningAssistant
        activeCourseId="course-cae"
        contexts={[
          {
            courseId: 'course-cae',
            courseTitle: 'CAE',
            activeModuleTitle: 'TallyPrime + GST Billing',
            activeLessonTitle: 'GST Billing Vouchers',
            activeLessonNotes: '## GST Vouchers\n- Sales Voucher F8\n- CGST & SGST',
            progressPct: 50,
            completedLessons: 1,
            totalLessons: 2,
            pendingAssignmentTitles: ['GST Return Practical'],
            lockedModuleTitles: ['Module 2: Advanced Excel'],
            incompleteLessonTitles: ['Bank Reconciliation'],
          },
        ]}
      />
    );

    expect(screen.getByText(AI_LEARNING_INTEGRITY_NOTICE)).toBeTruthy();

    // Trigger Practice Quiz Draft & check answers
    fireEvent.click(screen.getByRole('button', { name: /Practice Quiz Draft/i }));
    await waitFor(() => {
      expect(screen.getByText(/Self-Practice Only/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sales Voucher \(F8\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Check Practice Answers/i }));
    expect(screen.getByText(/Self-Check Score:/i)).toBeTruthy();
  });
});
