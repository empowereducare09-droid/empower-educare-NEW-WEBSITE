// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { devPreviewStore } from '../services/devPreviewData';
import { AdminAiControlCenterPage } from '../pages/AdminAiControlCenterPage';
import { StudentAiLearningAssistant } from '../../components/student/StudentAiLearningAssistant';
import {
  generateCareerCounselorReply,
  AI_LEARNING_INTEGRITY_NOTICE,
} from '../../services/aiGuidanceEngine';
import {
  PROHIBITED_AUTONOMOUS_ACTIONS,
  type AiContentDraftCategory,
} from '../../services/aiGovernanceEngine';

vi.mock('../context/AdminAuthContext', () => ({
  useAdminAuth: () => ({
    user: {
      id: 'usr-owner-1',
      email: 'owner@empowereducare.com',
      displayName: 'Empower Owner',
      role: 'OWNER',
      permissions: ['settings.view', 'cms.view', 'courses.view', 'crm.leads.view'],
    },
    status: 'authenticated',
    isDevPreview: true,
    hasPermission: () => true,
    hasAnyPermission: () => true,
    logout: vi.fn(),
  }),
}));

describe('Section 6 — Full AI Platform Verification (6.1 through 6.6)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('6.1 AI Career Counselor verifies English/Hindi/Hinglish guidance, course comparison, consent CRM sync, zero NSDC & zero guarantees', () => {
    const hinglishReply = generateCareerCounselorReply(
      'ADCA aur Tally Prime mein compare karo aur fees batao',
      'hinglish'
    );
    expect(hinglishReply.replyText.toLowerCase()).not.toContain('nsdc');
    expect(hinglishReply.replyText.toLowerCase()).not.toContain('100% job');
    expect(hinglishReply.recommendedCourses.length).toBeGreaterThan(0);

    const hindiReply = generateCareerCounselorReply(
      'मुझे कंप्यूटर कोर्स और फीस की जानकारी चाहिए',
      'en'
    );
    expect(hindiReply.replyText.toLowerCase()).not.toContain('nsdc');

    // Consent required before CRM sync
    const blockedLead = devPreviewStore.captureAiCareerCounselorLead({
      fullName: 'Aarav Mishra',
      mobile: '9876543210',
      recommendedCourseSlug: 'adca',
      recommendedCourseTitle: 'ADCA',
      consentAccepted: false,
      sourceOverride: 'AI_CAREER_COUNSELOR',
    });
    expect(blockedLead.ok).toBe(false);

    // Syncs cleanly under AI_CAREER_COUNSELOR and CAREER_QUIZ
    const counselorLead = devPreviewStore.captureAiCareerCounselorLead({
      fullName: 'Aarav Mishra',
      mobile: '9876543211',
      recommendedCourseSlug: 'adca',
      recommendedCourseTitle: 'ADCA',
      consentAccepted: true,
      sourceOverride: 'AI_CAREER_COUNSELOR',
    });
    expect(counselorLead.ok).toBe(true);
    expect(counselorLead.lead?.source).toBe('AI_CAREER_COUNSELOR');

    const quizLead = devPreviewStore.captureAiCareerCounselorLead({
      fullName: 'Priya Verma',
      mobile: '9876543212',
      recommendedCourseSlug: 'tally-prime-gst-ai',
      recommendedCourseTitle: 'TallyPrime with GST & AI',
      consentAccepted: true,
      sourceOverride: 'CAREER_QUIZ',
    });
    expect(quizLead.ok).toBe(true);
    expect(quizLead.lead?.source).toBe('CAREER_QUIZ');
  });

  it('6.2 & 6.3 AI Learning & Assessment Assistant enforces explicit non-guarantee notice and independent 6.3 toggle', () => {
    expect(AI_LEARNING_INTEGRITY_NOTICE.toLowerCase()).toContain(
      'do not replace official faculty evaluation'
    );
    expect(AI_LEARNING_INTEGRITY_NOTICE.toLowerCase()).toContain(
      'do not guarantee exam scores or career outcomes'
    );

    const sampleContext = [
      {
        courseId: 'adca',
        courseTitle: 'ADCA (Advanced Diploma in Computer Applications)',
        activeModuleTitle: 'Module 1: Office Productivity',
        activeLessonTitle: 'Spreadsheet Reconciliation',
        activeLessonNotes: 'Use SUMIF and verification tables cleanly.',
        progressPct: 45,
        completedLessons: 4,
        totalLessons: 9,
        pendingAssignmentTitles: ['Monthly Ledger Sheet'],
        lockedModuleTitles: ['Module 3: Web Fundamentals'],
        incompleteLessonTitles: ['Pivot Tables & Audit Checks'],
      },
    ];

    // Disable 6.3 Assessment Assistance independently while keeping 6.2 Learning Assistant active
    devPreviewStore.updateAiGuardrailConfig({
      studentLearningAssistantEnabled: true,
      aiAssessmentAssistanceEnabled: false,
    });

    const { rerender } = render(
      <StudentAiLearningAssistant contexts={sampleContext} activeCourseId="adca" />
    );

    expect(
      screen.getByText(/do not guarantee exam scores or career outcomes/i)
    ).toBeTruthy();

    const practiceBtn = screen.getByRole('button', {
      name: /Practice Quiz Draft/i,
    }) as HTMLButtonElement;
    expect(practiceBtn.disabled).toBe(true);
    expect(
      screen.getByText(/AI Assessment & Practice Quiz Assistance \(6\.3\) is currently paused/i)
    ).toBeTruthy();

    // Re-enable 6.3 and verify Practice Quiz Draft runs cleanly and logs ASSESSMENT_ASSIST tokens
    devPreviewStore.updateAiGuardrailConfig({
      aiAssessmentAssistanceEnabled: true,
    });
    cleanup();
    render(
      <StudentAiLearningAssistant contexts={sampleContext} activeCourseId="adca" />
    );

    const enabledPracticeBtn = screen.getByRole('button', {
      name: /Practice Quiz Draft/i,
    }) as HTMLButtonElement;
    expect(enabledPracticeBtn.disabled).toBe(false);
    fireEvent.click(enabledPracticeBtn);

    expect(
      screen.getByText(/Strictly Separate from Official LMS Grades & Certificates/i)
    ).toBeTruthy();

    const usage = devPreviewStore.getAiGuardrailStatus();
    expect(usage.assessmentAssistsCount).toBeGreaterThanOrEqual(1);
    expect(usage.callsByFeature.ASSESSMENT_ASSIST).toBeGreaterThanOrEqual(1);
    expect(usage.estimatedExternalCostInr).toBe(0);

    // Keep rerender referenced cleanly
    expect(rerender).toBeDefined();
  });

  it('6.4 AI Content Assistance generates all 6 draft categories and strictly enforces Mandatory Human Approval Gate before publishing', () => {
    const categories: AiContentDraftCategory[] = [
      'COURSE',
      'LESSON',
      'QUIZ',
      'BLOG',
      'SEO',
      'MARKETING',
    ];

    const createdIds: string[] = [];
    for (const category of categories) {
      const res = devPreviewStore.generateAiContentDraft({
        category,
        topic: `Practical ${category} training in Varanasi`,
        courseSlug: 'tally-prime-gst-ai',
        tone: 'Institutional',
        createdByLabel: 'Content Manager',
      });
      expect(res.ok).toBe(true);
      expect(res.draft).toBeDefined();
      expect(res.draft?.status).toBe('PENDING_REVIEW');
      expect(res.draft?.humanApproved).toBe(false);
      expect(res.draft?.generatedBody.toLowerCase()).not.toContain('nsdc');
      createdIds.push(res.draft!.id);
    }

    const targetId = createdIds[0]!;

    // Publishing before human approval MUST fail
    expect(() =>
      devPreviewStore.publishAiContentDraft(targetId, 'Empower Owner')
    ).toThrow(/Mandatory Human Approval Gate/i);

    // Human review approval unlocks publishing
    const approved = devPreviewStore.reviewAiContentDraft(targetId, {
      decision: 'APPROVED',
      reviewNotes: 'Checked fees and duration against Course Master.',
      reviewerLabel: 'Academic Head',
    });
    expect(approved.humanApproved).toBe(true);
    expect(approved.status).toBe('APPROVED');

    // Editing the body after approval MUST reset approval back to PENDING_REVIEW
    const edited = devPreviewStore.updateAiContentDraftBody(targetId, {
      generatedBody: `${approved.generatedBody}\n\nUpdated institutional note.`,
    });
    expect(edited.status).toBe('PENDING_REVIEW');
    expect(edited.humanApproved).toBe(false);
    expect(() =>
      devPreviewStore.publishAiContentDraft(targetId, 'Empower Owner')
    ).toThrow(/Mandatory Human Approval Gate/i);

    // Re-approve and publish
    devPreviewStore.reviewAiContentDraft(targetId, {
      decision: 'APPROVED',
      reviewNotes: 'Re-verified after minor copy edit.',
      reviewerLabel: 'Academic Head',
    });
    const published = devPreviewStore.publishAiContentDraft(
      targetId,
      'Empower Owner'
    );
    expect(published.status).toBe('PUBLISHED');
    expect(published.publishedBy).toBe('Empower Owner');
  });

  it('6.5 AI Advisory Automation surfaces suggestions/summaries and blocks all 5 prohibited autonomous actions with audit logging', () => {
    const workspace = devPreviewStore.getAiAutomationWorkspace(true);
    expect(workspace.enabled).toBe(true);
    expect(workspace.enquiryReportSummary.totalLeads).toBeGreaterThan(0);
    expect(workspace.enquiryReportSummary.narrativeBullets.length).toBeGreaterThan(0);
    expect(workspace.followUpReminders.length).toBeGreaterThan(0);
    expect(workspace.prohibitedActions).toHaveLength(5);

    // Verify all 5 prohibited autonomous actions are hard-blocked & audit-logged
    for (const action of PROHIBITED_AUTONOMOUS_ACTIONS) {
      const verdict = devPreviewStore.attemptRestrictedAutonomousAction(
        action.code
      );
      expect(verdict.allowed).toBe(false);
      expect(verdict.reason).toContain('Policy Guardrail Blocked');
    }

    const audits = devPreviewStore.listAuditLogs({ page: 1, pageSize: 50 }).items;
    const blockedAudits = audits.filter(
      (a) => a.action === 'ai.automation.blocked_prohibited_action'
    );
    expect(blockedAudits.length).toBeGreaterThanOrEqual(5);

    // Human-confirmed lead classification update works cleanly
    if (workspace.leadClassificationSuggestions.length > 0) {
      const first = workspace.leadClassificationSuggestions[0]!;
      const updatedLead = devPreviewStore.applyAiLeadClassificationSuggestion({
        leadId: first.leadId,
        suggestionId: first.id,
        temperature: first.suggestedTemperature,
        priority: first.suggestedPriority,
      });
      expect(updatedLead.temperature).toBe(first.suggestedTemperature);
      expect(updatedLead.priority).toBe(first.suggestedPriority);
    }
  });

  it('6.6 AI Cost Management enforces ₹0 external API spend, per-feature switches, token tracking & JSON backup/restore round-trip', () => {
    devPreviewStore.updateAiGuardrailConfig({
      publicCareerCounselorEnabled: true,
      studentLearningAssistantEnabled: true,
      aiAssessmentAssistanceEnabled: false,
      aiContentAssistanceEnabled: true,
      aiAutomationEnabled: true,
      maxPublicSessionTurns: 18,
      maxStudentDailyPrompts: 22,
      maxAdminDailyDrafts: 35,
      monthlyTokenQuota: 420_000,
    });

    const draftRes = devPreviewStore.generateAiContentDraft({
      category: 'SEO',
      topic: 'DCA Course Varanasi',
      courseSlug: 'dca',
      tone: 'Institutional',
    });
    expect(draftRes.ok).toBe(true);

    const beforeBackup = devPreviewStore.getAiGuardrailStatus();
    expect(beforeBackup.estimatedExternalCostInr).toBe(0);
    expect(beforeBackup.config.monthlyBudgetCapInr).toBe(0);
    expect(beforeBackup.config.allowExternalPaidAi).toBe(false);
    expect(beforeBackup.provider.externalApiSpendInr).toBe(0);
    expect(beforeBackup.totalEstimatedTokens).toBeGreaterThan(0);

    // Full JSON backup -> reset -> restore round-trip
    const backup = devPreviewStore.exportBackupJson();
    devPreviewStore.reset();
    expect(devPreviewStore.getAiGuardrailStatus().config.maxAdminDailyDrafts).toBe(40);

    devPreviewStore.importBackupJson(backup.json);
    const restored = devPreviewStore.getAiGuardrailStatus();
    expect(restored.config.aiAssessmentAssistanceEnabled).toBe(false);
    expect(restored.config.maxPublicSessionTurns).toBe(18);
    expect(restored.config.maxAdminDailyDrafts).toBe(35);
    expect(restored.config.monthlyTokenQuota).toBe(420_000);
    expect(restored.estimatedExternalCostInr).toBe(0);
    expect(
      devPreviewStore
        .listAiContentDrafts()
        .some((d) => d.id === draftRes.draft?.id)
    ).toBe(true);
  });

  it('AdminAiControlCenterPage UI enforces Human Approval Gate, renders 6.5 Policy Guard, and persists 6.6 Controls', () => {
    render(<AdminAiControlCenterPage />);

    // Generate a new draft via UI
    fireEvent.change(screen.getByLabelText(/Topic \/ Brief/i), {
      target: { value: 'ADCA Practical Syllabus & Career Guide' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Generate Grounded Draft/i })
    );

    // Publish button must be disabled before human approval
    const publishBtn = screen.getByRole('button', {
      name: /Publish Approved Draft Live/i,
    }) as HTMLButtonElement;
    expect(publishBtn.disabled).toBe(true);

    // Approve with human reviewer notes
    fireEvent.change(screen.getByLabelText(/Human Reviewer Notes/i), {
      target: { value: 'Verified against Course Master pricing and zero NSDC.' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Approve Draft \(Human Review\)/i })
    );

    // Publish button is now enabled
    const unlockedPublishBtn = screen.getByRole('button', {
      name: /Publish Approved Draft Live/i,
    }) as HTMLButtonElement;
    expect(unlockedPublishBtn.disabled).toBe(false);
    fireEvent.click(unlockedPublishBtn);
    expect(screen.getByText(/Published Live on/i)).toBeTruthy();

    // Switch to 6.5 Advisory Automation tab and verify prohibited action block
    fireEvent.click(screen.getByRole('tab', { name: /6\.5 Advisory Automation/i }));
    expect(
      screen.getByText(/Hard Safety Guardrail: Permanently Prohibited Autonomous Actions/i)
    ).toBeTruthy();
    const verifyBlockButtons = screen.getAllByRole('button', {
      name: /Verify Block/i,
    });
    fireEvent.click(verifyBlockButtons[0]!);
    expect(screen.getByText(/Policy Guardrail Blocked/i)).toBeTruthy();

    // Switch to 6.6 Cost, Switches & Quotas tab and verify ₹0 External Spend Lock
    fireEvent.click(
      screen.getByRole('tab', { name: /6\.6 Cost, Switches & Quotas/i })
    );
    expect(
      screen.getByText(/External Paid APIs: Permanently Disabled \(₹0 Spend\)/i)
    ).toBeTruthy();
  });
});
