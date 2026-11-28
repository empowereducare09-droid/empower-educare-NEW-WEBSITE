import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  FilePenLine,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { devPreviewStore } from '../services/devPreviewData';
import { listPublicCourses } from '../../services/courseService';
import {
  PROHIBITED_AUTONOMOUS_ACTIONS,
  type AiContentApprovalStatus,
  type AiContentDraftCategory,
  type AiContentDraftRecord,
  type AiUsageFeatureKey,
} from '../../services/aiGovernanceEngine';

type ControlCenterTab = 'content_studio' | 'automation' | 'cost_controls' | 'oversight';

const CATEGORY_OPTIONS: readonly {
  readonly value: AiContentDraftCategory;
  readonly label: string;
}[] = [
  { value: 'COURSE', label: 'Course Overview' },
  { value: 'LESSON', label: 'Lesson Plan' },
  { value: 'QUIZ', label: 'Practice Quiz Draft' },
  { value: 'BLOG', label: 'Blog Article' },
  { value: 'SEO', label: 'SEO Metadata' },
  { value: 'MARKETING', label: 'Marketing / WhatsApp Copy' },
];

const FEATURE_USAGE_LABELS: Record<AiUsageFeatureKey, string> = {
  PUBLIC_CAREER: '6.1 AI Career Counselor (Public)',
  STUDENT_LMS: '6.2 AI Learning Assistant (Student LMS)',
  ASSESSMENT_ASSIST: '6.3 AI Assessment Assistance (Practice Drafts)',
  CONTENT_DRAFT: '6.4 AI Content Assistance (Draft Studio)',
  AUTOMATION_ASSIST: '6.5 AI Advisory Automation (CRM & Support)',
};

function statusTone(status: AiContentApprovalStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'PUBLISHED':
      return 'border-[#174A85]/25 bg-[#EFF6FF] text-[#174A85]';
    case 'REVISION_REQUESTED':
      return 'border-amber-200 bg-amber-50 text-amber-900';
    case 'REJECTED':
      return 'border-red-200 bg-red-50 text-red-800';
    default:
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

function formatIstDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminAiControlCenterPage() {
  const { user } = useAdminAuth();
  const actorLabel = user?.displayName ?? user?.email ?? 'Master Admin';

  const [activeTab, setActiveTab] = useState<ControlCenterTab>('content_studio');
  const [refreshTick, setRefreshTick] = useState(0);
  const [feedback, setFeedback] = useState<{
    readonly tone: 'success' | 'error';
    readonly text: string;
  } | null>(null);

  // 6.4 Content Studio state
  const publicCourses = useMemo(() => listPublicCourses(), []);
  const [draftCategory, setDraftCategory] =
    useState<AiContentDraftCategory>('COURSE');
  const [draftTopic, setDraftTopic] = useState('');
  const [draftCourseSlug, setDraftCourseSlug] = useState('');
  const [draftTone, setDraftTone] = useState<
    'Institutional' | 'Student-Friendly' | 'Hinglish'
  >('Institutional');
  const [draftInstructions, setDraftInstructions] = useState('');
  const [filterCategory, setFilterCategory] = useState<
    AiContentDraftCategory | ''
  >('');
  const [filterStatus, setFilterStatus] = useState<
    AiContentApprovalStatus | ''
  >('');
  const [selectedDraftId, setSelectedDraftId] = useState<string>('');
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  // 6.5 Advisory Automation state
  const [scriptLang, setScriptLang] = useState<'en' | 'hinglish'>('en');
  const [policyCheckResult, setPolicyCheckResult] = useState<string | null>(
    null
  );

  // Live snapshots
  const guardrailSnapshot = useMemo(
    () => devPreviewStore.getAiGuardrailStatus(),
    [refreshTick]
  );
  const drafts = useMemo(
    () =>
      devPreviewStore.listAiContentDrafts({
        category: filterCategory,
        status: filterStatus,
      }),
    [filterCategory, filterStatus, refreshTick]
  );
  const allDrafts = useMemo(
    () => devPreviewStore.listAiContentDrafts(),
    [refreshTick]
  );
  const automationWorkspace = useMemo(
    () => devPreviewStore.getAiAutomationWorkspace(false),
    [refreshTick]
  );
  const crmLeadsOverview = useMemo(() => {
    const all = devPreviewStore.listLeads({ page: 1, pageSize: 250 }).items;
    const counselorLeads = all.filter((l) => l.source === 'AI_CAREER_COUNSELOR');
    const quizLeads = all.filter((l) => l.source === 'CAREER_QUIZ');
    return {
      total: all.length,
      counselorCount: counselorLeads.length,
      quizCount: quizLeads.length,
    };
  }, [refreshTick]);

  // 6.6 Config form state synced from snapshot
  const [configDraft, setConfigDraft] = useState(() => ({
    publicCareerCounselorEnabled:
      guardrailSnapshot.config.publicCareerCounselorEnabled,
    studentLearningAssistantEnabled:
      guardrailSnapshot.config.studentLearningAssistantEnabled,
    aiAssessmentAssistanceEnabled:
      guardrailSnapshot.config.aiAssessmentAssistanceEnabled,
    aiContentAssistanceEnabled:
      guardrailSnapshot.config.aiContentAssistanceEnabled,
    aiAutomationEnabled: guardrailSnapshot.config.aiAutomationEnabled,
    maxPublicSessionTurns: guardrailSnapshot.config.maxPublicSessionTurns,
    maxStudentDailyPrompts: guardrailSnapshot.config.maxStudentDailyPrompts,
    maxAdminDailyDrafts: guardrailSnapshot.config.maxAdminDailyDrafts,
    maxPromptChars: guardrailSnapshot.config.maxPromptChars,
    monthlyTokenQuota: guardrailSnapshot.config.monthlyTokenQuota,
  }));

  const selectedDraft: AiContentDraftRecord | null = useMemo(() => {
    if (selectedDraftId) {
      const hit = allDrafts.find((d) => d.id === selectedDraftId);
      if (hit) return hit;
    }
    return drafts[0] ?? allDrafts[0] ?? null;
  }, [allDrafts, drafts, selectedDraftId]);

  const selectDraftForReview = (draft: AiContentDraftRecord) => {
    setSelectedDraftId(draft.id);
    setEditTitle(draft.title);
    setEditBody(draft.generatedBody);
    setReviewNotes(draft.reviewNotes ?? '');
    setFeedback(null);
  };

  // Sync editor fields when selectedDraft changes initially
  const activeDraftTitle =
    selectedDraft && selectedDraft.id === selectedDraftId
      ? editTitle
      : selectedDraft?.title ?? '';
  const activeDraftBody =
    selectedDraft && selectedDraft.id === selectedDraftId
      ? editBody
      : selectedDraft?.generatedBody ?? '';

  const bump = () => setRefreshTick((t) => t + 1);

  const handleGenerateDraft = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = devPreviewStore.generateAiContentDraft({
      category: draftCategory,
      topic: draftTopic,
      courseSlug: draftCourseSlug || null,
      tone: draftTone,
      extraInstructions: draftInstructions || undefined,
      createdByLabel: actorLabel,
    });
    if (!res.ok || !res.draft) {
      setFeedback({
        tone: 'error',
        text: res.error ?? 'Unable to generate AI content draft.',
      });
      return;
    }
    setDraftTopic('');
    setDraftInstructions('');
    setSelectedDraftId(res.draft.id);
    setEditTitle(res.draft.title);
    setEditBody(res.draft.generatedBody);
    setReviewNotes('');
    setFeedback({
      tone: 'success',
      text: `Draft ${res.draft.draftCode} generated (Pending Human Review). Mandatory human approval is required before publishing live.`,
    });
    bump();
  };

  const handleSaveDraftEdits = () => {
    if (!selectedDraft) return;
    setFeedback(null);
    try {
      const updated = devPreviewStore.updateAiContentDraftBody(
        selectedDraft.id,
        {
          title: activeDraftTitle,
          generatedBody: activeDraftBody,
        }
      );
      setSelectedDraftId(updated.id);
      setEditTitle(updated.title);
      setEditBody(updated.generatedBody);
      setFeedback({
        tone: 'success',
        text: `Saved edits to ${updated.draftCode}. Approval status reset to Pending Review for human verification.`,
      });
      bump();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save draft edits.',
      });
    }
  };

  const handleReviewDraft = (
    decision: 'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED'
  ) => {
    if (!selectedDraft) return;
    setFeedback(null);
    try {
      const updated = devPreviewStore.reviewAiContentDraft(selectedDraft.id, {
        decision,
        reviewNotes,
        reviewerLabel: actorLabel,
      });
      setSelectedDraftId(updated.id);
      setEditTitle(updated.title);
      setEditBody(updated.generatedBody);
      setFeedback({
        tone: 'success',
        text:
          decision === 'APPROVED'
            ? `${updated.draftCode} approved by ${updated.reviewedBy}. Publish gate is now unlocked.`
            : `${updated.draftCode} marked as ${decision.replace(/_/g, ' ')}.`,
      });
      bump();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save review decision.',
      });
    }
  };

  const handlePublishDraft = () => {
    if (!selectedDraft) return;
    setFeedback(null);
    try {
      const published = devPreviewStore.publishAiContentDraft(
        selectedDraft.id,
        actorLabel
      );
      setSelectedDraftId(published.id);
      setFeedback({
        tone: 'success',
        text: `${published.draftCode} published live by ${published.publishedBy} after verified human approval.`,
      });
      bump();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Publish blocked.',
      });
    }
  };

  const handleRunAutomationScan = () => {
    setFeedback(null);
    const res = devPreviewStore.getAiAutomationWorkspace(true);
    if (!res.enabled) {
      setFeedback({
        tone: 'error',
        text: 'AI Advisory Automation (6.5) is currently disabled in Section 6.6 Controls.',
      });
    } else {
      setFeedback({
        tone: 'success',
        text: `Advisory scan refreshed (${res.leadClassificationSuggestions.length} lead suggestions, ${res.followUpReminders.length} follow-up reminders, ${res.supportCategorizationSuggestions.length} support triage suggestions).`,
      });
    }
    bump();
  };

  const handleApplyLeadSuggestion = (
    leadId: string,
    suggestionId: string,
    temperature: 'HOT' | 'WARM' | 'COLD',
    priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW'
  ) => {
    try {
      const updated = devPreviewStore.applyAiLeadClassificationSuggestion({
        leadId,
        suggestionId,
        temperature,
        priority,
      });
      setFeedback({
        tone: 'success',
        text: `Applied human-confirmed classification (${temperature} / ${priority}) to ${updated.leadRef}.`,
      });
      bump();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to update lead classification.',
      });
    }
  };

  const handleApplySupportSuggestion = (
    noteId: string,
    suggestionId: string,
    category: 'ACADEMIC' | 'FEES' | 'LMS_ACCESS' | 'CERTIFICATE' | 'GENERAL',
    priority: 'LOW' | 'MEDIUM' | 'HIGH'
  ) => {
    try {
      devPreviewStore.applyAiSupportCategorySuggestion({
        noteId,
        suggestionId,
        category,
        priority,
      });
      setFeedback({
        tone: 'success',
        text: `Support ticket updated with human-confirmed category (${category}) and priority (${priority}).`,
      });
      bump();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to update support category.',
      });
    }
  };

  const handleDismissSuggestion = (suggestionId: string) => {
    devPreviewStore.dismissAiAutomationSuggestion(suggestionId);
    setFeedback({
      tone: 'success',
      text: 'Advisory suggestion dismissed without modifying underlying records.',
    });
    bump();
  };

  const handleVerifyProhibitedAction = (actionCode: string) => {
    const verdict = devPreviewStore.attemptRestrictedAutonomousAction(actionCode);
    setPolicyCheckResult(verdict.reason);
    bump();
  };

  const handleSaveCostControls = (e: FormEvent) => {
    e.preventDefault();
    const updated = devPreviewStore.updateAiGuardrailConfig(configDraft);
    setConfigDraft({
      publicCareerCounselorEnabled:
        updated.config.publicCareerCounselorEnabled,
      studentLearningAssistantEnabled:
        updated.config.studentLearningAssistantEnabled,
      aiAssessmentAssistanceEnabled:
        updated.config.aiAssessmentAssistanceEnabled,
      aiContentAssistanceEnabled: updated.config.aiContentAssistanceEnabled,
      aiAutomationEnabled: updated.config.aiAutomationEnabled,
      maxPublicSessionTurns: updated.config.maxPublicSessionTurns,
      maxStudentDailyPrompts: updated.config.maxStudentDailyPrompts,
      maxAdminDailyDrafts: updated.config.maxAdminDailyDrafts,
      maxPromptChars: updated.config.maxPromptChars,
      monthlyTokenQuota: updated.config.monthlyTokenQuota,
    });
    setFeedback({
      tone: 'success',
      text: 'AI feature switches, rate limits, and ₹0 external spend budget guardrails saved.',
    });
    bump();
  };

  const handleResetCounters = () => {
    devPreviewStore.resetAiSessionQuota();
    setFeedback({
      tone: 'success',
      text: 'Daily and session AI rate-limit counters reset cleanly.',
    });
    bump();
  };

  const tokenUsagePercent = Math.min(
    100,
    Math.round(
      (guardrailSnapshot.totalEstimatedTokens /
        Math.max(1, guardrailSnapshot.config.monthlyTokenQuota)) *
        100
    )
  );

  const pendingDraftsCount = allDrafts.filter(
    (d) => d.status === 'PENDING_REVIEW' || d.status === 'REVISION_REQUESTED'
  ).length;
  const approvedDraftsCount = allDrafts.filter(
    (d) => d.status === 'APPROVED' || d.status === 'PUBLISHED'
  ).length;

  return (
    <div className="space-y-6" data-testid="admin-ai-control-center">
      {/* Top Executive Header */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174A85]">
              <Sparkles className="h-4 w-4 text-[#F97316]" />
              <span>Section 6 · AI Studio, Governance &amp; Cost Controls</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              Empower Educare AI Control Center
            </h1>
            <p className="text-xs sm:text-sm text-[#475569]">
              Grounded local AI architecture for Empower Educare India Pvt. Ltd.
              (ISO 9001:2015 · IAF · MCA · MSME, Varanasi) — mandatory human
              approval for content, strictly advisory automation, and ₹0
              unapproved external API spend.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
              <p className="text-[11px] font-semibold text-[#64748B]">
                External API Spend
              </p>
              <p className="text-base font-bold font-mono tabular-nums text-[#15803D]">
                ₹{guardrailSnapshot.estimatedExternalCostInr}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
              <p className="text-[11px] font-semibold text-[#64748B]">
                Local Tokens Used
              </p>
              <p className="text-base font-bold font-mono tabular-nums text-[#0B1F3A]">
                {guardrailSnapshot.totalEstimatedTokens.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
              <p className="text-[11px] font-semibold text-[#64748B]">
                Pending Review
              </p>
              <p className="text-base font-bold font-mono tabular-nums text-[#B45309]">
                {pendingDraftsCount}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
              <p className="text-[11px] font-semibold text-[#64748B]">
                Approved / Live
              </p>
              <p className="text-base font-bold font-mono tabular-nums text-[#174A85]">
                {approvedDraftsCount}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="AI Governance Sections"
          className="mt-5 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-4"
        >
          {(
            [
              {
                id: 'content_studio',
                label: '6.4 Content Studio (Approval Gate)',
                icon: FilePenLine,
              },
              {
                id: 'automation',
                label: '6.5 Advisory Automation',
                icon: Bot,
              },
              {
                id: 'cost_controls',
                label: '6.6 Cost, Switches & Quotas',
                icon: Coins,
              },
              {
                id: 'oversight',
                label: '6.1–6.3 Public & LMS Audit',
                icon: ShieldCheck,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#174A85] bg-[#174A85] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: 6.4 AI CONTENT ASSISTANCE (MANDATORY HUMAN APPROVAL GATE)  */}
      {/* ================================================================= */}
      {activeTab === 'content_studio' && (
        <div className="space-y-5">
          {/* Mandatory Human Approval Policy Bar */}
          <div className="rounded-lg border border-amber-300 bg-amber-50/90 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Mandatory Human Approval Gate (Section 6.4):</strong> All
              AI-assisted drafts for Courses, Lessons, Quizzes, Blogs, SEO, and
              Marketing Copy are generated grounded in verified Course Master
              data and remain locked in <strong>Pending Review</strong> until an
              authorized human reviewer explicitly approves them. Editing any
              draft automatically resets approval.
            </p>
          </div>

          {/* Generator Form */}
          <form
            onSubmit={handleGenerateDraft}
            className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  Generate Grounded AI Content Draft
                </h2>
                <p className="text-xs text-[#64748B]">
                  Produces structured, zero-NSDC, non-guarantee institutional
                  drafts at ₹0 external API spend.
                </p>
              </div>
              <span className="font-mono text-[11px] tabular-nums rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[#475569]">
                Daily Admin Drafts Used: {guardrailSnapshot.adminDailyDraftsUsed}/
                {guardrailSnapshot.config.maxAdminDailyDrafts}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="ai-draft-category"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Content Category
                </label>
                <select
                  id="ai-draft-category"
                  value={draftCategory}
                  onChange={(e) =>
                    setDraftCategory(e.target.value as AiContentDraftCategory)
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ai-draft-course"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Link Verified Course (Optional)
                </label>
                <select
                  id="ai-draft-course"
                  value={draftCourseSlug}
                  onChange={(e) => setDraftCourseSlug(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  <option value="">General Empower Educare Topic</option>
                  {publicCourses.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ai-draft-tone"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Editorial Tone
                </label>
                <select
                  id="ai-draft-tone"
                  value={draftTone}
                  onChange={(e) =>
                    setDraftTone(
                      e.target.value as
                        | 'Institutional'
                        | 'Student-Friendly'
                        | 'Hinglish'
                    )
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  <option value="Institutional">Institutional (English)</option>
                  <option value="Student-Friendly">Student-Friendly</option>
                  <option value="Hinglish">Hinglish (Conversational)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ai-draft-instructions"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Reviewer Focus Note (Optional)
                </label>
                <input
                  id="ai-draft-instructions"
                  type="text"
                  value={draftInstructions}
                  onChange={(e) => setDraftInstructions(e.target.value)}
                  placeholder="e.g., Highlight GST filing steps"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="ai-draft-topic"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Topic / Brief
                </label>
                <input
                  id="ai-draft-topic"
                  type="text"
                  value={draftTopic}
                  onChange={(e) => setDraftTopic(e.target.value)}
                  placeholder="Enter topic (e.g., TallyPrime GST Reconciliation & E-Way Bill Practice)..."
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs text-[#0B1F3A]"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={
                    !guardrailSnapshot.config.aiContentAssistanceEnabled ||
                    draftTopic.trim().length < 3
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#F97316]" />
                  <span>Generate Grounded Draft</span>
                </button>
              </div>
            </div>
          </form>

          {/* Draft Queue & Human Review Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Queue */}
            <div className="lg:col-span-5 rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                  Draft Queue ({drafts.length})
                </h3>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Filter drafts by category"
                    value={filterCategory}
                    onChange={(e) =>
                      setFilterCategory(
                        e.target.value as AiContentDraftCategory | ''
                      )
                    }
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#334155]"
                  >
                    <option value="">All Types</option>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter drafts by status"
                    value={filterStatus}
                    onChange={(e) =>
                      setFilterStatus(
                        e.target.value as AiContentApprovalStatus | ''
                      )
                    }
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#334155]"
                  >
                    <option value="">All Statuses</option>
                    <option value="PENDING_REVIEW">Pending Review</option>
                    <option value="REVISION_REQUESTED">Revision Requested</option>
                    <option value="APPROVED">Approved</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>
              </div>

              {drafts.length === 0 ? (
                <p className="text-xs text-[#64748B] py-6 text-center">
                  No drafts match the selected filters.
                </p>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {drafts.map((draft) => {
                    const isSelected = selectedDraft?.id === draft.id;
                    return (
                      <button
                        key={draft.id}
                        type="button"
                        onClick={() => selectDraftForReview(draft)}
                        className={`w-full text-left rounded-lg border p-3 space-y-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#174A85] bg-[#EFF6FF]/60'
                            : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#174A85]">
                            {draft.draftCode} · {draft.category}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold ${statusTone(draft.status)}`}
                          >
                            {draft.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#0B1F3A] line-clamp-2">
                          {draft.title}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {draft.targetCourseTitle ?? 'General Institutional'} ·{' '}
                          <span className="font-mono tabular-nums">
                            ~{draft.estimatedTokens} tokens
                          </span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Human Review & Approval Gate */}
            <div className="lg:col-span-7 rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4">
              {selectedDraft ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#174A85]">
                          {selectedDraft.draftCode}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${statusTone(selectedDraft.status)}`}
                        >
                          {selectedDraft.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Created by {selectedDraft.createdBy} ·{' '}
                        {formatIstDateTime(selectedDraft.createdAt)}
                        {selectedDraft.reviewedBy
                          ? ` · Reviewed by ${selectedDraft.reviewedBy}`
                          : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[#475569]">
                      Est. {selectedDraft.estimatedTokens} local tokens · ₹0
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="ai-review-title"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        Draft Title
                      </label>
                      <input
                        id="ai-review-title"
                        type="text"
                        disabled={selectedDraft.status === 'PUBLISHED'}
                        value={activeDraftTitle}
                        onChange={(e) => {
                          setSelectedDraftId(selectedDraft.id);
                          setEditTitle(e.target.value);
                          setEditBody(activeDraftBody);
                        }}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] disabled:bg-slate-50"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="ai-review-body"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        Draft Body (Editable before Approval)
                      </label>
                      <textarea
                        id="ai-review-body"
                        rows={10}
                        disabled={selectedDraft.status === 'PUBLISHED'}
                        value={activeDraftBody}
                        onChange={(e) => {
                          setSelectedDraftId(selectedDraft.id);
                          setEditTitle(activeDraftTitle);
                          setEditBody(e.target.value);
                        }}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 font-mono text-xs leading-relaxed text-[#1E293B] disabled:bg-slate-50"
                      />
                    </div>

                    {selectedDraft.status !== 'PUBLISHED' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleSaveDraftEdits}
                          className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Save Edits (Resets Approval)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Human Review Controls */}
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                        <ClipboardCheck className="h-4 w-4 text-[#174A85]" />
                        Human Editorial Review &amp; Publish Gate
                      </p>
                      <span className="text-[11px] font-semibold text-[#475569]">
                        {selectedDraft.humanApproved
                          ? 'Human Approved'
                          : 'Awaiting Human Approval'}
                      </span>
                    </div>

                    {selectedDraft.status !== 'PUBLISHED' ? (
                      <>
                        <div className="space-y-1">
                          <label
                            htmlFor="ai-reviewer-notes"
                            className="block text-xs font-semibold text-[#334155]"
                          >
                            Human Reviewer Notes (Required for Audit Trail)
                          </label>
                          <input
                            id="ai-reviewer-notes"
                            type="text"
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                            placeholder="e.g., Verified against Course Master fee & duration; zero NSDC claims."
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleReviewDraft('APPROVED')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve Draft (Human Review)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleReviewDraft('REVISION_REQUESTED')
                            }
                            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            Request Revision
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewDraft('REJECTED')}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>

                        <div className="border-t border-[#E2E8F0] pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <p className="text-[11px] text-[#475569]">
                            {selectedDraft.humanApproved &&
                            selectedDraft.status === 'APPROVED'
                              ? `Approved by ${selectedDraft.reviewedBy}. Ready to publish live.`
                              : 'Publish button remains locked until a human reviewer clicks Approve Draft.'}
                          </p>
                          <button
                            type="button"
                            disabled={
                              !selectedDraft.humanApproved ||
                              selectedDraft.status !== 'APPROVED'
                            }
                            onClick={handlePublishDraft}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Publish Approved Draft Live
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950 space-y-1">
                        <p className="font-bold">
                          Published Live on{' '}
                          {formatIstDateTime(selectedDraft.publishedAt)} by{' '}
                          {selectedDraft.publishedBy}
                        </p>
                        <p>
                          Human Approver: {selectedDraft.reviewedBy} — “
                          {selectedDraft.reviewNotes}”
                        </p>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#64748B] py-10 text-center">
                  Select a draft from the queue or generate a new draft above.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: 6.5 ADVISORY AUTOMATION & PROHIBITED ACTIONS POLICY GUARD  */}
      {/* ================================================================= */}
      {activeTab === 'automation' && (
        <div className="space-y-5">
          {/* Advisory Guardrail Banner */}
          <div className="rounded-lg border border-blue-200 bg-[#EFF6FF] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#0B1F3A]">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-[#174A85] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Strictly Advisory Automation (Section 6.5):</strong> AI
                only suggests lead classifications, follow-up reminders, enquiry
                report summaries, and support ticket categories. Every change
                requires explicit human click confirmation. Autonomous payments,
                refunds, certificates, finance ledger edits, and role changes
                are permanently blocked.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunAutomationScan}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Advisory Analysis
            </button>
          </div>

          {!automationWorkspace.enabled ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-950">
              AI Advisory Automation (6.5) is currently toggled OFF in Section
              6.6 Cost &amp; Feature Controls. Enable it there to view live lead
              classification and support triage suggestions.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Lead Classification Suggestions */}
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
                <div className="border-b border-[#E2E8F0] pb-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    Lead Classification Suggestions (
                    {automationWorkspace.leadClassificationSuggestions.length})
                  </h2>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    Human Confirm Required
                  </span>
                </div>
                {automationWorkspace.leadClassificationSuggestions.length ===
                0 ? (
                  <p className="text-xs text-[#64748B] py-4">
                    All active CRM leads match suggested temperature and
                    priority levels.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {automationWorkspace.leadClassificationSuggestions.map(
                      (item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#0B1F3A]">
                              {item.fullName}{' '}
                              <span className="font-mono font-normal text-[#64748B]">
                                ({item.leadRef})
                              </span>
                            </p>
                            <span className="font-mono text-[11px] font-semibold text-[#174A85]">
                              {item.currentTemperature}/{item.currentPriority} →{' '}
                              {item.suggestedTemperature}/
                              {item.suggestedPriority}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569]">
                            {item.courseTitle} — {item.rationale}
                          </p>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyLeadSuggestion(
                                  item.leadId,
                                  item.id,
                                  item.suggestedTemperature,
                                  item.suggestedPriority
                                )
                              }
                              className="rounded-md bg-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                            >
                              Apply Suggestion
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissSuggestion(item.id)}
                              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:bg-slate-50 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              {/* Enquiry & Operations Report Summary */}
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
                <div className="border-b border-[#E2E8F0] pb-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    Enquiry &amp; Operations Report Summary
                  </h2>
                  <span className="text-[11px] font-semibold text-[#15803D]">
                    Read-Only Summary
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <p className="text-[10px] text-[#64748B]">Total Leads</p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#0B1F3A]">
                      {automationWorkspace.enquiryReportSummary.totalLeads}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <p className="text-[10px] text-[#64748B]">New</p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#174A85]">
                      {automationWorkspace.enquiryReportSummary.newLeadsCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <p className="text-[10px] text-[#64748B]">Hot</p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#EA580C]">
                      {automationWorkspace.enquiryReportSummary.hotLeadsCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <p className="text-[10px] text-[#64748B]">Overdue</p>
                    <p className="text-base font-bold font-mono tabular-nums text-red-700">
                      {
                        automationWorkspace.enquiryReportSummary
                          .overdueFollowUpsCount
                      }
                    </p>
                  </div>
                </div>

                <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#334155]">
                  {automationWorkspace.enquiryReportSummary.narrativeBullets.map(
                    (bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    )
                  )}
                </ul>

                <p className="text-[11px] text-[#64748B] border-t border-[#E2E8F0] pt-2">
                  {automationWorkspace.enquiryReportSummary.advisoryDisclaimer}
                </p>
              </div>

              {/* Follow-Up Reminders with English / Hinglish Script */}
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
                <div className="border-b border-[#E2E8F0] pb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    Counselor Follow-Up Reminders (
                    {automationWorkspace.followUpReminders.length})
                  </h2>
                  <div className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setScriptLang('en')}
                      className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                        scriptLang === 'en'
                          ? 'bg-[#174A85] text-white'
                          : 'text-[#475569]'
                      }`}
                    >
                      English Script
                    </button>
                    <button
                      type="button"
                      onClick={() => setScriptLang('hinglish')}
                      className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                        scriptLang === 'hinglish'
                          ? 'bg-[#174A85] text-white'
                          : 'text-[#475569]'
                      }`}
                    >
                      Hinglish Script
                    </button>
                  </div>
                </div>
                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {automationWorkspace.followUpReminders.map((rem) => (
                    <div
                      key={rem.id}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          {rem.fullName} ·{' '}
                          <span className="font-mono font-normal text-[#475569]">
                            {rem.mobile}
                          </span>
                        </p>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                            rem.urgency === 'OVERDUE'
                              ? 'border-red-200 bg-red-50 text-red-800'
                              : rem.urgency === 'DUE_TODAY'
                                ? 'border-amber-200 bg-amber-50 text-amber-900'
                                : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {rem.urgency.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#334155] bg-white border border-[#E2E8F0] rounded p-2 leading-relaxed">
                        {scriptLang === 'hinglish'
                          ? rem.suggestedScriptHinglish
                          : rem.suggestedScriptEn}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Support Ticket Categorization Suggestions */}
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
                <div className="border-b border-[#E2E8F0] pb-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    Support Categorization Suggestions (
                    {
                      automationWorkspace.supportCategorizationSuggestions
                        .length
                    }
                    )
                  </h2>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    Human Triage Only
                  </span>
                </div>
                {automationWorkspace.supportCategorizationSuggestions.length ===
                0 ? (
                  <p className="text-xs text-[#64748B] py-4">
                    All open student support tickets are categorized accurately.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                    {automationWorkspace.supportCategorizationSuggestions.map(
                      (sup) => (
                        <div
                          key={sup.id}
                          className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#0B1F3A]">
                              {sup.studentName} — {sup.subject}
                            </p>
                            <span className="font-mono text-[11px] font-semibold text-[#174A85]">
                              {sup.currentCategory} → {sup.suggestedCategory}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569]">
                            {sup.rationale}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleApplySupportSuggestion(
                                  sup.noteId,
                                  sup.id,
                                  sup.suggestedCategory,
                                  sup.suggestedPriority
                                )
                              }
                              className="rounded-md bg-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                            >
                              Apply Category
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissSuggestion(sup.id)}
                              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:bg-slate-50 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Prohibited Autonomous Actions Policy Table */}
          <div className="rounded-xl border border-red-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-100 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-700" />
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  Hard Safety Guardrail: Permanently Prohibited Autonomous
                  Actions
                </h2>
              </div>
              <span className="rounded border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                ZERO Autonomous Sensitive Mutations
              </span>
            </div>

            {policyCheckResult && (
              <div
                role="status"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 font-medium"
              >
                {policyCheckResult}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-3">Action Code</th>
                    <th className="py-2 pr-3">Restricted Operation</th>
                    <th className="py-2 pr-3">Enforcement Rule</th>
                    <th className="py-2 text-right">Guardrail Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {PROHIBITED_AUTONOMOUS_ACTIONS.map((item) => (
                    <tr key={item.code}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] font-bold text-red-800 whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#0B1F3A]">
                        {item.label}
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569]">
                        {item.policyNote}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleVerifyProhibitedAction(item.code)
                          }
                          className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                        >
                          Verify Block
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: 6.6 AI COST MANAGEMENT, PROVIDER & PER-FEATURE SWITCHES    */}
      {/* ================================================================= */}
      {activeTab === 'cost_controls' && (
        <div className="space-y-5">
          {/* Provider & Budget Cap Card */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  AI Provider Configuration &amp; ₹0 External Spend Lock
                </h2>
                <p className="text-xs text-[#64748B]">
                  {guardrailSnapshot.provider.activeProviderLabel}
                </p>
              </div>
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                External Paid APIs: Permanently Disabled (₹0 Spend)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                <p className="text-[11px] text-[#64748B]">Active Provider ID</p>
                <p className="font-mono font-bold text-[#0B1F3A]">
                  {guardrailSnapshot.provider.activeProviderId}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                <p className="text-[11px] text-[#64748B]">
                  Monthly Paid Budget Cap
                </p>
                <p className="font-mono text-base font-bold tabular-nums text-[#15803D]">
                  ₹{guardrailSnapshot.config.monthlyBudgetCapInr}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                <p className="text-[11px] text-[#64748B]">
                  Actual External API Spend
                </p>
                <p className="font-mono text-base font-bold tabular-nums text-[#15803D]">
                  ₹{guardrailSnapshot.estimatedExternalCostInr}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                <p className="text-[11px] text-[#64748B]">
                  Local Token Quota Usage
                </p>
                <p className="font-mono font-bold tabular-nums text-[#0B1F3A]">
                  {guardrailSnapshot.totalEstimatedTokens.toLocaleString(
                    'en-IN'
                  )}{' '}
                  /{' '}
                  {guardrailSnapshot.config.monthlyTokenQuota.toLocaleString(
                    'en-IN'
                  )}{' '}
                  ({tokenUsagePercent}%)
                </p>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#174A85] transition-all"
                style={{ width: `${tokenUsagePercent}%` }}
              />
            </div>
          </div>

          {/* Per-Feature Switches & Rate Limits Form */}
          <form
            onSubmit={handleSaveCostControls}
            className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#174A85]" />
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  Per-Feature Enable / Disable Switches &amp; Rate Limits
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetCounters}
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Reset Daily/Session Counters
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(
                [
                  {
                    key: 'publicCareerCounselorEnabled',
                    title: '6.1 AI Career Counselor (Public)',
                    desc: 'Public English/Hindi/Hinglish guidance widget & course comparison.',
                  },
                  {
                    key: 'studentLearningAssistantEnabled',
                    title: '6.2 AI Learning Assistant (LMS)',
                    desc: 'Concept Q&A, study revision plans, and learning gap pointers.',
                  },
                  {
                    key: 'aiAssessmentAssistanceEnabled',
                    title: '6.3 AI Assessment Assistance',
                    desc: 'Self-check practice quiz drafts (strictly separate from official grades).',
                  },
                  {
                    key: 'aiContentAssistanceEnabled',
                    title: '6.4 AI Content Studio',
                    desc: 'Grounded drafting for courses, lessons, quizzes, blogs, SEO & copy.',
                  },
                  {
                    key: 'aiAutomationEnabled',
                    title: '6.5 AI Advisory Automation',
                    desc: 'Lead classification, follow-up scripts, summaries & support triage.',
                  },
                ] as const
              ).map((toggle) => {
                const checked = configDraft[toggle.key];
                return (
                  <label
                    key={toggle.key}
                    className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          [toggle.key]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#174A85]"
                    />
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#0B1F3A]">
                        {toggle.title}
                      </p>
                      <p className="text-[11px] text-[#64748B] leading-snug">
                        {toggle.desc}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="limit-public-turns"
                  className="block text-[11px] font-semibold text-[#334155]"
                >
                  Public Turns / Session
                </label>
                <input
                  id="limit-public-turns"
                  type="number"
                  min={1}
                  max={100}
                  value={configDraft.maxPublicSessionTurns}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      maxPublicSessionTurns: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono tabular-nums text-[#0B1F3A]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="limit-student-daily"
                  className="block text-[11px] font-semibold text-[#334155]"
                >
                  Student Prompts / Day
                </label>
                <input
                  id="limit-student-daily"
                  type="number"
                  min={1}
                  max={100}
                  value={configDraft.maxStudentDailyPrompts}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      maxStudentDailyPrompts: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono tabular-nums text-[#0B1F3A]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="limit-admin-drafts"
                  className="block text-[11px] font-semibold text-[#334155]"
                >
                  Admin Drafts / Day
                </label>
                <input
                  id="limit-admin-drafts"
                  type="number"
                  min={1}
                  max={200}
                  value={configDraft.maxAdminDailyDrafts}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      maxAdminDailyDrafts: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono tabular-nums text-[#0B1F3A]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="limit-prompt-chars"
                  className="block text-[11px] font-semibold text-[#334155]"
                >
                  Max Prompt Chars
                </label>
                <input
                  id="limit-prompt-chars"
                  type="number"
                  min={120}
                  max={1000}
                  value={configDraft.maxPromptChars}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      maxPromptChars: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono tabular-nums text-[#0B1F3A]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="limit-monthly-tokens"
                  className="block text-[11px] font-semibold text-[#334155]"
                >
                  Monthly Local Token Quota
                </label>
                <input
                  id="limit-monthly-tokens"
                  type="number"
                  min={10000}
                  max={5000000}
                  step={10000}
                  value={configDraft.monthlyTokenQuota}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      monthlyTokenQuota: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono tabular-nums text-[#0B1F3A]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-[#174A85] px-5 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                Save AI Controls
              </button>
            </div>
          </form>

          {/* Feature-wise Usage & Token Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-2">
                Feature-Wise Usage &amp; Token Tracking
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-2">Capability</th>
                    <th className="py-2 px-2 text-right">Calls</th>
                    <th className="py-2 px-2 text-right">Est. Tokens</th>
                    <th className="py-2 pl-2 text-right">External Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {(
                    Object.keys(FEATURE_USAGE_LABELS) as AiUsageFeatureKey[]
                  ).map((key) => (
                    <tr key={key}>
                      <td className="py-2.5 pr-2 font-medium text-[#0B1F3A]">
                        {FEATURE_USAGE_LABELS[key]}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#334155]">
                        {guardrailSnapshot.callsByFeature[key]}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#334155]">
                        {guardrailSnapshot.tokensByFeature[key].toLocaleString(
                          'en-IN'
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                        ₹0
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-2">
                Recent AI Usage Ledger (₹0 Spend Audit)
              </h3>
              {guardrailSnapshot.recentLogs.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4">
                  No AI usage events logged in this session yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {guardrailSnapshot.recentLogs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1F3A] truncate">
                          {log.actionLabel}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {log.actorLabel} · {formatIstDateTime(log.occurredAt)}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                        <p className="text-[#0B1F3A]">
                          {log.estimatedTokens} tok
                        </p>
                        <p className="text-[#15803D] font-bold">
                          ₹{log.externalCostInr}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: 6.1–6.3 PUBLIC & STUDENT LMS COMPLIANCE AUDIT              */}
      {/* ================================================================= */}
      {activeTab === 'oversight' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h2 className="text-sm font-bold text-[#0B1F3A]">
                6.1 AI Career Counselor
              </h2>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                  guardrailSnapshot.config.publicCareerCounselorEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {guardrailSnapshot.config.publicCareerCounselorEnabled
                  ? 'Active'
                  : 'Paused'}
              </span>
            </div>
            <ul className="space-y-2 text-xs text-[#334155]">
              <li>
                <strong>Verified Course Grounding:</strong>{' '}
                <span className="font-mono tabular-nums">
                  {publicCourses.length}
                </span>{' '}
                official courses with verified fees, durations &amp; syllabus
                only.
              </li>
              <li>
                <strong>Languages Verified:</strong> English, Hindi &amp;
                Hinglish dialogue with side-by-side course comparison.
              </li>
              <li>
                <strong>Consent-Based CRM Sync:</strong>{' '}
                <span className="font-mono tabular-nums font-semibold text-[#174A85]">
                  {crmLeadsOverview.counselorCount}
                </span>{' '}
                AI Career Counselor leads ·{' '}
                <span className="font-mono tabular-nums font-semibold text-[#174A85]">
                  {crmLeadsOverview.quizCount}
                </span>{' '}
                Career Quiz leads.
              </li>
              <li>
                <strong>Compliance:</strong> Zero job guarantees, zero
                unapproved fees/durations, strictly zero NSDC references.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h2 className="text-sm font-bold text-[#0B1F3A]">
                6.2 AI Learning Assistant
              </h2>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                  guardrailSnapshot.config.studentLearningAssistantEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {guardrailSnapshot.config.studentLearningAssistantEnabled
                  ? 'Active'
                  : 'Paused'}
              </span>
            </div>
            <ul className="space-y-2 text-xs text-[#334155]">
              <li>
                <strong>LMS Learning Modes:</strong> Concept Q&amp;A, structured
                study &amp; revision plans, and read-only course learning gap
                hints.
              </li>
              <li>
                <strong>Usage Today:</strong>{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {guardrailSnapshot.studentDailyPromptsUsed}/
                  {guardrailSnapshot.config.maxStudentDailyPrompts}
                </span>{' '}
                prompts (IST daily limit).
              </li>
              <li>
                <strong>Academic Integrity Notice:</strong> Permanently visible,
                explicitly confirming AI responses do not replace faculty
                evaluation or guarantee exam scores or career outcomes.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h2 className="text-sm font-bold text-[#0B1F3A]">
                6.3 AI Assessment Assistance
              </h2>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                  guardrailSnapshot.config.studentLearningAssistantEnabled &&
                  guardrailSnapshot.config.aiAssessmentAssistanceEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {guardrailSnapshot.config.studentLearningAssistantEnabled &&
                guardrailSnapshot.config.aiAssessmentAssistanceEnabled
                  ? 'Active'
                  : 'Paused'}
              </span>
            </div>
            <ul className="space-y-2 text-xs text-[#334155]">
              <li>
                <strong>Practice-Only Isolation:</strong> Generates self-check
                practice MCQs and explanations inside the Student LMS without
                ever touching official assessment scores.
              </li>
              <li>
                <strong>Practice Drafts Run:</strong>{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {guardrailSnapshot.assessmentAssistsCount}
                </span>{' '}
                self-check drafts generated.
              </li>
              <li>
                <strong>Strict Separation:</strong> Official exams (&gt;=33%
                passing), assignment grading, and QR certificates remain 100%
                separate from AI practice tools.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
