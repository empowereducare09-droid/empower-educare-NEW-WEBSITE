// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmpowerAiCounselorWidget } from '../../components/ai/EmpowerAiCounselorWidget';
import {
  AI_WIDGET_BOTTOM_DISCLAIMER,
  COUNSELOR_QUICK_PILLS,
  detectDevanagariInput,
  detectHinglishInput,
  generateCareerCounselorReply,
  recommendCoursesFrom3StepFinder,
} from '../../services/aiGuidanceEngine';
import { listPublicCourses } from '../../services/courseService';
import { devPreviewStore } from '../services/devPreviewData';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
} from '../services/devPreviewPersistence';

describe('Empower AI Career Counselor Widget (20+ Intents, 3-Step Finder, Guardrails & CRM)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    devPreviewStore.reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('covers all 20 quick-question intents with grounded bulleted responses, 2-3 follow-ups, and strictly zero NSDC references', () => {
    const courses = listPublicCourses();
    expect(courses.length).toBe(20);
    expect(COUNSELOR_QUICK_PILLS.length).toBe(20);

    for (const pill of COUNSELOR_QUICK_PILLS) {
      const replyEn = generateCareerCounselorReply({
        prompt: pill.promptEn,
        preferredLanguage: 'en',
        publicCourses: courses,
      });
      expect(replyEn.headline.length).toBeGreaterThan(5);
      expect(replyEn.answerText.length).toBeGreaterThan(20);
      expect(replyEn.bulletPoints.length).toBeGreaterThanOrEqual(2);
      expect(replyEn.suggestedFollowUps.length).toBeGreaterThanOrEqual(2);
      expect(replyEn.suggestedFollowUps.length).toBeLessThanOrEqual(3);

      const combinedText = `${replyEn.headline} ${replyEn.answerText} ${replyEn.bulletPoints.join(' ')}`;
      expect(combinedText).not.toMatch(/\bnsdc\b/i);

      const replyHi = generateCareerCounselorReply({
        prompt: pill.promptHinglish,
        preferredLanguage: 'hinglish',
        publicCourses: courses,
      });
      expect(replyHi.detectedLanguage).toBe('hinglish');
      expect(replyHi.bulletPoints.length).toBeGreaterThanOrEqual(2);
      expect(replyHi.suggestedFollowUps.length).toBeGreaterThanOrEqual(2);
    }

    // Even when a student explicitly asks about NSDC certification, response strictly states ISO/IAF/MCA/MSME with zero NSDC
    const certReply = generateCareerCounselorReply({
      prompt: 'Is this certificate ISO MCA MSME or NSDC recognized?',
      preferredLanguage: 'en',
      publicCourses: courses,
    });
    expect(certReply.intentId).toBe('CERTIFICATION_VALIDITY');
    const certText = `${certReply.headline} ${certReply.answerText} ${certReply.bulletPoints.join(' ')}`;
    expect(certText).toContain('ISO 9001:2015');
    expect(certText).toContain('MCA');
    expect(certText).toContain('MSME');
    expect(certText).not.toMatch(/\bnsdc\b/i);
  });

  it('detects English, Hinglish, and Hindi (Devanagari) questions smoothly', () => {
    const courses = listPublicCourses();

    expect(detectDevanagariInput('वाराणसी सेंटर का पता क्या है?')).toBe(true);
    expect(detectHinglishInput('वाराणसी सेंटर का पता क्या है?')).toBe(true);
    expect(detectHinglishInput('Kya course fees kisht mein pay kar sakte hain?')).toBe(true);
    expect(detectHinglishInput('What is the admission process?')).toBe(false);

    const hindiLocationReply = generateCareerCounselorReply({
      prompt: 'वाराणसी सेंटर का पता क्या है?',
      preferredLanguage: 'en',
      publicCourses: courses,
    });
    expect(hindiLocationReply.detectedLanguage).toBe('hinglish');
    expect(hindiLocationReply.intentId).toBe('CONTACT_VARANASI_LOCATION');
    expect(hindiLocationReply.bulletPoints.join(' ')).toContain('Nichibagh, Varanasi');
  });

  it('opens floating widget, renders 20 quick-pills, follow-up chips, bottom disclaimer, Human Help, and Enroll action', async () => {
    const navigateSpy = vi.fn();
    render(<EmpowerAiCounselorWidget navigate={navigateSpy} />);

    // Closed on arrival (no arrival popup)
    expect(screen.queryByTestId('empower-ai-counselor-widget')).toBeNull();

    // Open via floating launcher
    fireEvent.click(screen.getByTestId('empower-ai-counselor-launcher'));
    const dialog = screen.getByTestId('empower-ai-counselor-widget');
    expect(dialog).toBeTruthy();

    // Verify all 20 quick-question pills exist
    const pillsStrip = within(dialog).getByTestId('counselor-quick-pills');
    expect(within(pillsStrip).getAllByRole('button').length).toBe(20);

    // Click "Installment Facility" pill and verify structured bulleted reply + follow-up chips
    fireEvent.click(within(pillsStrip).getByRole('button', { name: 'Installment Facility' }));
    await waitFor(() => {
      expect(
        within(dialog).getByText(/Flexible Fee Installment Facility/i)
      ).toBeTruthy();
    });

    const followUpContainer = within(dialog).getByTestId('counselor-followup-chips');
    const followUpButtons = within(followUpContainer).getAllByRole('button');
    expect(followUpButtons.length).toBeGreaterThanOrEqual(2);

    // Click first dynamic follow-up chip to continue naturally
    fireEvent.click(followUpButtons[0]!);
    await waitFor(() => {
      expect(
        within(dialog).getByText(/Verified Online Course Fees/i)
      ).toBeTruthy();
    });

    // Verify exact bottom disclaimer, Human Help WhatsApp link, and Enroll CTA
    expect(
      within(dialog).getByTestId('widget-bottom-disclaimer').textContent
    ).toBe(AI_WIDGET_BOTTOM_DISCLAIMER);

    const humanHelpLink = within(dialog).getByRole('link', { name: /Human Help/i });
    expect(humanHelpLink.getAttribute('href')).toContain('wa.me/918081211830');

    const enrollButtons = within(dialog).getAllByRole('button', { name: /^Enroll$/i });
    fireEvent.click(enrollButtons[enrollButtons.length - 1]!);
    expect(navigateSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^\/admissions\?.*source=ai-career-counselor/)
    );
  });

  it('completes interactive 3-step Course Finder and logs opt-in lead under Career Quiz in CRM', async () => {
    const navigateSpy = vi.fn();
    const courses = listPublicCourses();

    // Pure logic check
    const directRec = recommendCoursesFrom3StepFinder({
      goal: 'ACCOUNTING_GST',
      qualification: 'BCOM_GRADUATE',
      mode: 'Classroom',
      language: 'en',
      publicCourses: courses,
    });
    expect(directRec.recommendedCourses.length).toBeGreaterThanOrEqual(2);
    expect(directRec.modeGuidance).toContain('Nichibagh');

    render(<EmpowerAiCounselorWidget navigate={navigateSpy} />);
    fireEvent.click(screen.getByTestId('empower-ai-counselor-launcher'));

    const dialog = screen.getByTestId('empower-ai-counselor-widget');
    fireEvent.click(within(dialog).getByRole('tab', { name: /3-Step Finder/i }));

    // Step 1: Goal
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Accounting, TallyPrime & GST/i })
    );
    // Step 2: Qualification
    fireEvent.click(
      within(dialog).getByRole('button', { name: /B\.Com \/ College \/ Graduate/i })
    );
    // Step 3: Preferred Mode
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Varanasi Classroom/i })
    );

    const results = within(dialog).getByTestId('finder-recommendation-results');
    expect(results.textContent).toContain('Top Verified Matches for Your Profile');
    expect(results.textContent).toContain('Verified Online Fee');

    // Proceed to Callback from Finder -> should attribute to Career Quiz
    fireEvent.click(
      within(results).getByRole('button', {
        name: /Request Free Counseling for These Matches/i,
      })
    );

    fireEvent.change(within(dialog).getByLabelText(/Full Name/i), {
      target: { value: 'Neha Singh' },
    });
    fireEvent.change(within(dialog).getByLabelText(/10-Digit Mobile/i), {
      target: { value: '9876543288' },
    });
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Request Free Counselor Callback/i })
    );

    await waitFor(() => {
      expect(within(dialog).getByTestId('widget-callback-success')).toBeTruthy();
    });
    expect(
      within(dialog).getByTestId('widget-callback-success').textContent
    ).toContain('Career Quiz');

    const quizLeads = devPreviewStore.listCrmLeads({
      source: 'CAREER_QUIZ',
      page: 1,
      pageSize: 20,
    });
    expect(quizLeads.items.some((l) => l.fullName === 'Neha Singh')).toBe(true);
  });

  it('respects Admin AI pause/rate limits, logs Chat callbacks under AI_CAREER_COUNSELOR, and survives JSON backup/restore', async () => {
    // Pause AI Counselor via Admin Settings
    devPreviewStore.updateAiGuardrailConfig({
      publicCareerCounselorEnabled: false,
    });

    render(<EmpowerAiCounselorWidget navigate={() => undefined} />);
    fireEvent.click(screen.getByTestId('empower-ai-counselor-launcher'));
    const dialog = screen.getByTestId('empower-ai-counselor-widget');

    expect(
      within(dialog).getByText(/AI Career Counselor Paused by Admin Settings/i)
    ).toBeTruthy();
    expect(
      (within(dialog).getByLabelText(/Ask Empower AI Career Counselor/i) as HTMLInputElement)
        .disabled
    ).toBe(true);

    // Re-enable and verify chat callback CRM attribution + backup/restore
    devPreviewStore.updateAiGuardrailConfig({
      publicCareerCounselorEnabled: true,
    });
    expect(devPreviewStore.getAiGuardrailStatus().config.allowExternalPaidAi).toBe(false);

    fireEvent.click(within(dialog).getByRole('tab', { name: /Callback/i }));
    fireEvent.change(within(dialog).getByLabelText(/Full Name/i), {
      target: { value: 'Vikram Patel' },
    });
    fireEvent.change(within(dialog).getByLabelText(/10-Digit Mobile/i), {
      target: { value: '9876543277' },
    });
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Request Free Counselor Callback/i })
    );

    await waitFor(() => {
      expect(within(dialog).getByTestId('widget-callback-success')).toBeTruthy();
    });

    const aiLeadsBefore = devPreviewStore.listCrmLeads({
      source: 'AI_CAREER_COUNSELOR',
      page: 1,
      pageSize: 20,
    });
    expect(aiLeadsBefore.items.some((l) => l.fullName === 'Vikram Patel')).toBe(true);

    // JSON Backup & Restore round-trip
    const backup = serializeDevPreviewBackup();
    devPreviewStore.reset();
    importDevPreviewBackupFromJson(backup.json);
    devPreviewStore.reloadFromStorage();

    const aiLeadsAfter = devPreviewStore.listCrmLeads({
      source: 'AI_CAREER_COUNSELOR',
      page: 1,
      pageSize: 20,
    });
    expect(aiLeadsAfter.items.some((l) => l.fullName === 'Vikram Patel')).toBe(true);
  });
});
