import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Eye,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCourseListItem,
  CourseContentCompleteness,
  CourseModuleDoc,
  CourseStructuredContent,
} from '../types';

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function arrayToLines(arr: readonly string[]): string {
  return arr.join('\n');
}

interface EditableModule {
  moduleNumber: number;
  title: string;
  description: string;
  durationNote: string;
  practicalFocus: string;
  topicsText: string;
  practicalTrainingText: string;
  projectsText: string;
  aiIntegrationText: string;
  learningOutcomesText: string;
}

function toEditableModules(
  modules: readonly CourseModuleDoc[]
): EditableModule[] {
  return modules.map((m, index) => ({
    moduleNumber: index + 1,
    title: m.title,
    description: m.description ?? '',
    durationNote: m.durationNote ?? '',
    practicalFocus: m.practicalFocus ?? '',
    topicsText: arrayToLines(m.topics),
    practicalTrainingText: arrayToLines(m.practicalTraining),
    projectsText: arrayToLines(m.projectsAndAssignments),
    aiIntegrationText: arrayToLines(m.aiIntegration),
    learningOutcomesText: arrayToLines(m.learningOutcomes),
  }));
}

function toCourseModuleDocs(modules: readonly EditableModule[]): CourseModuleDoc[] {
  return modules.map((m, idx) => ({
    moduleNumber: idx + 1,
    title: m.title.trim() || `Module ${idx + 1}`,
    description: m.description.trim() || null,
    topics: linesToArray(m.topicsText),
    topicGroups: [],
    practicalFocus: m.practicalFocus.trim() || null,
    practicalTraining: linesToArray(m.practicalTrainingText),
    projectsAndAssignments: linesToArray(m.projectsText),
    aiIntegration: linesToArray(m.aiIntegrationText),
    learningOutcomes: linesToArray(m.learningOutcomesText),
    durationNote: m.durationNote.trim() || null,
  }));
}

export interface AdminCourseSyllabusPageProps {
  readonly initialCourseId?: string;
}

export function AdminCourseSyllabusPage({
  initialCourseId,
}: AdminCourseSyllabusPageProps = {}) {
  const { hasPermission } = useAdminAuth();
  const canManageSyllabus = hasPermission('courses.syllabus.manage');

  const requestedCourseId =
    initialCourseId ??
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('courseId') ?? ''
      : '');

  const [courses, setCourses] = useState<readonly AdminCourseListItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState(requestedCourseId);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [lockVersion, setLockVersion] = useState(1);
  const [durationMonths, setDurationMonths] = useState('');
  const [durationLabel, setDurationLabel] = useState('');
  const [syllabusSourceStatus, setSyllabusSourceStatus] =
    useState<CourseContentCompleteness>('pending_owner_input');
  const [modules, setModules] = useState<EditableModule[]>([]);
  const [practicalTrainingText, setPracticalTrainingText] = useState('');
  const [projectsText, setProjectsText] = useState('');
  const [aiSummaryText, setAiSummaryText] = useState('');
  const [finalCapstone, setFinalCapstone] = useState('');
  const [learningOutcomesText, setLearningOutcomesText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  // Non-publishing draft preview state
  const [previewData, setPreviewData] = useState<{
    readonly draftVersionNumber: number;
    readonly publishedVersionNumber: number | null;
    readonly draftSnapshot: CourseStructuredContent;
  } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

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
          : 'Unable to load courses for syllabus management.'
      );
    } finally {
      setLoadingCourses(false);
    }
  }, [requestedCourseId]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const loadSyllabus = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoadingSyllabus(true);
    setError(null);
    setSuccess(null);
    setPreviewData(null);
    try {
      const res = await adminApi.getCourseSyllabus(courseId);
      setLockVersion(res.lockVersion);
      setSyllabusSourceStatus(res.syllabusSourceStatus);
      setDurationMonths(
        res.academic.durationMonths !== null
          ? String(res.academic.durationMonths)
          : ''
      );
      setDurationLabel(res.academic.durationLabel ?? '');
      setModules(toEditableModules(res.academic.modules));
      setPracticalTrainingText(arrayToLines(res.academic.practicalTraining));
      setProjectsText(arrayToLines(res.academic.projects));
      setAiSummaryText(arrayToLines(res.academic.aiIntegrationSummary));
      setFinalCapstone(res.academic.finalCapstone ?? '');
      setLearningOutcomesText(arrayToLines(res.academic.learningOutcomes));
      setChangeSummary('');
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load course syllabus.'
      );
    } finally {
      setLoadingSyllabus(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCourseId) {
      void loadSyllabus(selectedCourseId);
    }
  }, [selectedCourseId, loadSyllabus]);

  const addModule = () => {
    setModules((prev) => [
      ...prev,
      {
        moduleNumber: prev.length + 1,
        title: `Module ${prev.length + 1}`,
        description: '',
        durationNote: '',
        practicalFocus: '',
        topicsText: '',
        practicalTrainingText: '',
        projectsText: '',
        aiIntegrationText: '',
        learningOutcomesText: '',
      },
    ]);
  };

  const removeModule = (index: number) => {
    setModules((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((m, idx) => ({ ...m, moduleNumber: idx + 1 }))
    );
  };

  const moveModule = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= modules.length) return;
    setModules((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next.map((m, idx) => ({ ...m, moduleNumber: idx + 1 }));
    });
  };

  const updateModuleField = (
    index: number,
    field: keyof EditableModule,
    value: string
  ) => {
    setModules((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, [field]: value } : m))
    );
  };

  const handleSaveSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSyllabus || !selectedCourseId) return;
    if (changeSummary.trim().length < 5) {
      setError(
        'Please enter a brief change summary (minimum 5 characters) before saving.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const parsedDuration =
        durationMonths.trim() !== '' && Number(durationMonths) > 0
          ? Math.round(Number(durationMonths))
          : null;
      await adminApi.updateCourseSyllabus(selectedCourseId, {
        expectedLockVersion: lockVersion,
        changeSummary: changeSummary.trim(),
        durationMonths: parsedDuration,
        durationLabel: durationLabel.trim() || null,
        modules: toCourseModuleDocs(modules),
        practicalTraining: linesToArray(practicalTrainingText),
        projects: linesToArray(projectsText),
        aiIntegrationSummary: linesToArray(aiSummaryText),
        finalCapstone: finalCapstone.trim() || null,
        learningOutcomes: linesToArray(learningOutcomesText),
        syllabusSourceStatus,
      });
      await loadSyllabus(selectedCourseId);
      setSuccess(
        'Draft syllabus saved safely. Live public pages remain unchanged until the course is published.'
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to save course syllabus.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPreview = async () => {
    if (!selectedCourseId) return;
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await adminApi.getCourseSyllabusPreview(selectedCourseId);
      setPreviewData({
        draftVersionNumber: res.draftVersionNumber,
        publishedVersionNumber: res.publishedVersionNumber,
        draftSnapshot: res.draftSnapshot,
      });
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load syllabus draft preview.'
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Syllabus &amp; Curriculum Manager
          </h2>
          <p className="text-sm text-[#64748B]">
            Structure modules, topics, practical training, AI integration, and
            learning outcomes. Draft changes never publish automatically.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="w-full sm:w-80">
            <label
              htmlFor="syllabus-course-select"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1"
            >
              Select Course
            </label>
            <select
              id="syllabus-course-select"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              disabled={loadingCourses}
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#102A43]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void handleOpenPreview()}
            disabled={!selectedCourseId || loadingPreview}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer"
          >
            <Eye className="h-4 w-4 text-[#174A85]" />
            {loadingPreview ? 'Loading Preview…' : 'Preview Draft Syllabus'}
          </button>
        </div>
      </div>

      {!canManageSyllabus && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs text-[#475569]">
          <Lock className="h-4 w-4 shrink-0 text-[#64748B]" />
          <span>
            Read-only mode: your role does not include{' '}
            <span className="font-mono">courses.syllabus.manage</span>.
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

      {loadingSyllabus ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Loading structured curriculum…
        </div>
      ) : (
        <form onSubmit={handleSaveSyllabus} className="space-y-6">
          {/* Course-level syllabus metadata */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#174A85]" />
                <h3 className="text-sm font-semibold text-[#102A43]">
                  Duration &amp; Verification Metadata
                </h3>
              </div>
              <span className="font-mono text-xs text-[#64748B]">
                {modules.length} module{modules.length === 1 ? '' : 's'} · Lock
                v{lockVersion}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Duration (Months)
                </label>
                <input
                  type="number"
                  min={1}
                  placeholder="Pending"
                  value={durationMonths}
                  disabled={!canManageSyllabus}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Duration Display Label
                </label>
                <input
                  type="text"
                  placeholder="e.g., 12 Months"
                  value={durationLabel}
                  disabled={!canManageSyllabus}
                  onChange={(e) => setDurationLabel(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Syllabus Source Status
                </label>
                <select
                  value={syllabusSourceStatus}
                  disabled={!canManageSyllabus}
                  onChange={(e) =>
                    setSyllabusSourceStatus(
                      e.target.value as CourseContentCompleteness
                    )
                  }
                  className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm disabled:bg-slate-50"
                >
                  <option value="owner_verified">Owner Verified</option>
                  <option value="partial_verified">Partial Verified</option>
                  <option value="pending_owner_input">
                    Pending Owner Input
                  </option>
                </select>
              </div>
            </div>
          </div>

          {/* Modules Builder */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-semibold text-[#102A43]">
                Structured Curriculum Modules
              </h3>
              {canManageSyllabus && (
                <button
                  type="button"
                  onClick={addModule}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85] px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Module
                </button>
              )}
            </div>

            {modules.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                No syllabus modules added yet. Official syllabus remains marked
                pending until verified modules are authored here.
              </div>
            ) : (
              <div className="space-y-4">
                {modules.map((mod, idx) => (
                  <div
                    key={idx}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#174A85]">
                        MODULE {idx + 1}
                      </span>
                      {canManageSyllabus && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveModule(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move module ${idx + 1} up`}
                            className="rounded border border-[#CBD5E1] bg-white p-1 text-[#475569] hover:text-[#102A43] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveModule(idx, 1)}
                            disabled={idx === modules.length - 1}
                            aria-label={`Move module ${idx + 1} down`}
                            className="rounded border border-[#CBD5E1] bg-white p-1 text-[#475569] hover:text-[#102A43] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeModule(idx)}
                            aria-label={`Remove module ${idx + 1}`}
                            className="rounded border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Module Title
                        </label>
                        <input
                          type="text"
                          value={mod.title}
                          disabled={!canManageSyllabus}
                          onChange={(e) =>
                            updateModuleField(idx, 'title', e.target.value)
                          }
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Duration Note (Optional)
                        </label>
                        <input
                          type="text"
                          value={mod.durationNote}
                          disabled={!canManageSyllabus}
                          onChange={(e) =>
                            updateModuleField(
                              idx,
                              'durationNote',
                              e.target.value
                            )
                          }
                          placeholder="e.g., 4 Weeks"
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Module Description
                      </label>
                      <textarea
                        rows={2}
                        value={mod.description}
                        disabled={!canManageSyllabus}
                        onChange={(e) =>
                          updateModuleField(idx, 'description', e.target.value)
                        }
                        className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Topics (one per line)
                        </label>
                        <textarea
                          rows={4}
                          value={mod.topicsText}
                          disabled={!canManageSyllabus}
                          onChange={(e) =>
                            updateModuleField(idx, 'topicsText', e.target.value)
                          }
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Practical Training (one per line)
                        </label>
                        <textarea
                          rows={4}
                          value={mod.practicalTrainingText}
                          disabled={!canManageSyllabus}
                          onChange={(e) =>
                            updateModuleField(
                              idx,
                              'practicalTrainingText',
                              e.target.value
                            )
                          }
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Projects &amp; Assignments (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={mod.projectsText}
                          disabled={!canManageSyllabus}
                          onChange={(e) =>
                            updateModuleField(
                              idx,
                              'projectsText',
                              e.target.value
                            )
                          }
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          AI Integration &amp; Learning Outcomes (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={mod.aiIntegrationText}
                          disabled={!canManageSyllabus}
                          onChange={(e) =>
                            updateModuleField(
                              idx,
                              'aiIntegrationText',
                              e.target.value
                            )
                          }
                          placeholder="AI workflow tools used in this module"
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Course-level outcomes & practicals */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#102A43] border-b border-[#E2E8F0] pb-3">
              Course-Level Outcomes, Projects &amp; Capstone
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Course Learning Outcomes (one per line)
                </label>
                <textarea
                  rows={4}
                  value={learningOutcomesText}
                  disabled={!canManageSyllabus}
                  onChange={(e) => setLearningOutcomesText(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Practical Training Summary (one per line)
                </label>
                <textarea
                  rows={4}
                  value={practicalTrainingText}
                  disabled={!canManageSyllabus}
                  onChange={(e) => setPracticalTrainingText(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Projects &amp; Case Studies (one per line)
                </label>
                <textarea
                  rows={3}
                  value={projectsText}
                  disabled={!canManageSyllabus}
                  onChange={(e) => setProjectsText(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  AI Integration Summary (one per line)
                </label>
                <textarea
                  rows={3}
                  value={aiSummaryText}
                  disabled={!canManageSyllabus}
                  onChange={(e) => setAiSummaryText(e.target.value)}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-slate-50"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Final Capstone Description (Optional)
              </label>
              <input
                type="text"
                value={finalCapstone}
                disabled={!canManageSyllabus}
                onChange={(e) => setFinalCapstone(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            {canManageSyllabus && (
              <div className="flex flex-col gap-3 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="syllabus-change-summary"
                    className="block text-xs font-semibold text-[#334155] mb-1"
                  >
                    Change Summary (Version Audit Note)
                  </label>
                  <input
                    id="syllabus-change-summary"
                    type="text"
                    required
                    minLength={5}
                    placeholder="e.g., Added Module 5 GST reconciliation practicals"
                    value={changeSummary}
                    onChange={(e) => setChangeSummary(e.target.value)}
                    className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving Syllabus Draft…' : 'Save Syllabus Draft'}
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {/* Non-Publishing Draft Preview Modal */}
      {previewData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Draft Syllabus Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 p-4"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-lg border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                  Draft Preview Only — Not Published Live
                </p>
                <h3 className="text-base font-semibold text-[#102A43]">
                  {previewData.draftSnapshot.name} (Draft v
                  {previewData.draftVersionNumber})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                aria-label="Close preview"
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-5 space-y-4">
              <div className="text-xs text-[#64748B]">
                Duration:{' '}
                <strong className="text-[#102A43]">
                  {previewData.draftSnapshot.academic.durationLabel ??
                    'Pending verification'}
                </strong>{' '}
                · Modules:{' '}
                <strong className="text-[#102A43]">
                  {previewData.draftSnapshot.academic.modules.length}
                </strong>
              </div>
              {previewData.draftSnapshot.academic.modules.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No modules saved in this draft snapshot yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {previewData.draftSnapshot.academic.modules.map((m) => (
                    <div
                      key={m.moduleNumber}
                      className="rounded-md border border-[#E2E8F0] p-3.5"
                    >
                      <p className="text-xs font-semibold text-[#174A85]">
                        Module {m.moduleNumber}: {m.title}
                      </p>
                      {m.description && (
                        <p className="mt-1 text-xs text-[#475569]">
                          {m.description}
                        </p>
                      )}
                      {m.topics.length > 0 && (
                        <ul className="mt-2 list-disc pl-5 text-xs text-[#334155] space-y-0.5">
                          {m.topics.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
