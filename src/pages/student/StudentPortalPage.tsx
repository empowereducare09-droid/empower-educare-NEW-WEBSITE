import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  HardDrive,
  Headphones,
  IndianRupee,
  Layers,
  LifeBuoy,
  Lock,
  PlayCircle,
  Receipt,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  LmsDrmContentTokenDto,
  LmsDrmDeviceSummaryDto,
  LmsLessonContentType,
  LmsStudyMaterialDto,
  StudentCoursePlayerAssignmentDto,
  StudentCoursePlayerDto,
  StudentCoursePlayerLessonDto,
  StudentDashboardCourseCardDto,
  StudentDashboardSummaryDto,
  StudentExamListItemDto,
} from '../../admin/types';
import { SecureContentViewer } from '../../components/lms/SecureContentViewer';
import { StudentAccountPanel } from '../../components/student/StudentAccountPanel';
import {
  StudentAiLearningAssistant,
  type StudentAiCourseContextOption,
} from '../../components/student/StudentAiLearningAssistant';
import { StudentExamsAndCertificatesPanel } from '../../components/student/StudentExamsAndCertificatesPanel';
import { StudentFeeReceiptsPanel } from '../../components/student/StudentFeeReceiptsPanel';
import {
  getClientDeviceLabel,
  getOrCreateClientDeviceFingerprint,
  listEncryptedVaultEntries,
  purgeExpiredVaultEntries,
  readMaterialFromEncryptedVault,
  removeEncryptedVaultEntry,
  saveMaterialToEncryptedVault,
  type OfflineVaultItemSummary,
} from '../../services/encryptedOfflineVault';
import {
  STUDENT_DEV_PREVIEW_BANNER_TEXT,
  StudentPortalApiError,
  studentPortalService,
} from '../../services/studentPortalService';
import {
  validateAttachmentRefClient,
  validateVideoEmbedUrlClient,
} from '../../utils/lmsUrlGuard';

export interface StudentPortalPageProps {
  readonly currentPath: string;
  readonly navigate: (path: string) => void;
}

type PlayerTab = 'lesson' | 'materials' | 'assignments' | 'ai_assistant';
type MaterialCategoryFilter = 'ALL' | 'EBOOKS' | 'PPTS' | 'VIDEOS' | 'AUDIO';
type PortalSection =
  | 'courses'
  | 'exams'
  | 'certificates'
  | 'fees'
  | 'ai_guide'
  | 'account';

const CONTROLLED_DRIVE_PREVIEW_RE =
  /^https:\/\/drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]+\/preview$/;

function isControlledDrivePreviewUrl(url: string | null | undefined): boolean {
  return typeof url === 'string' && CONTROLLED_DRIVE_PREVIEW_RE.test(url.trim());
}

function computeTargetDueDate(
  enrolledAt: string | null | undefined,
  dueDays: number | null
): string | null {
  if (!enrolledAt || dueDays === null || !Number.isFinite(dueDays)) return null;
  const base = new Date(enrolledAt);
  if (Number.isNaN(base.getTime())) return null;
  const target = new Date(base.getTime() + dueDays * 24 * 60 * 60 * 1000);
  return formatDate(target.toISOString());
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getLessonTypeLabel(type: LmsLessonContentType): string {
  switch (type) {
    case 'VIDEO':
      return 'Video Lecture';
    case 'RECORDED_CLASS':
      return 'Recorded Class';
    case 'READING':
      return 'Reading Guide';
    case 'PDF_NOTE':
      return 'PDF Note';
    case 'PRESENTATION':
      return 'Presentation';
    case 'PRACTICE':
      return 'Practical Lab';
    case 'QUIZ':
      return 'Module Quiz';
    default:
      return type;
  }
}

function getResourceTypeLabel(type: LmsStudyMaterialDto['resourceType']): string {
  switch (type) {
    case 'EBOOK':
      return 'View-Only E-Book';
    case 'PDF_NOTES':
      return 'PDF Notes';
    case 'WORKBOOK':
      return 'Practice Workbook';
    case 'SLIDES':
      return 'Lecture Slides (PPT)';
    case 'AUDIO':
      return 'Topic Audio (NotebookLM)';
    default:
      return type;
  }
}

/**
 * Safely renders structured markdown-like reading notes as pure React elements.
 * Zero `dangerouslySetInnerHTML` — prevents any XSS vector from authored text.
 */
function SafeStructuredNotes({ content }: { readonly content: string }) {
  const blocks = useMemo(() => {
    const lines = content.split('\n');
    const result: Array<
      | { kind: 'h2'; text: string }
      | { kind: 'h3'; text: string }
      | { kind: 'ul'; items: string[] }
      | { kind: 'ol'; items: string[] }
      | { kind: 'p'; text: string }
    > = [];

    let ulBuffer: string[] = [];
    let olBuffer: string[] = [];

    const flushLists = () => {
      if (ulBuffer.length > 0) {
        result.push({ kind: 'ul', items: ulBuffer });
        ulBuffer = [];
      }
      if (olBuffer.length > 0) {
        result.push({ kind: 'ol', items: olBuffer });
        olBuffer = [];
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushLists();
        continue;
      }
      if (line.startsWith('### ')) {
        flushLists();
        result.push({ kind: 'h3', text: line.slice(4).trim() });
      } else if (line.startsWith('## ')) {
        flushLists();
        result.push({ kind: 'h2', text: line.slice(3).trim() });
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        if (olBuffer.length > 0) {
          result.push({ kind: 'ol', items: olBuffer });
          olBuffer = [];
        }
        ulBuffer.push(line.slice(2).trim());
      } else if (/^\d+\.\s+/.test(line)) {
        if (ulBuffer.length > 0) {
          result.push({ kind: 'ul', items: ulBuffer });
          ulBuffer = [];
        }
        olBuffer.push(line.replace(/^\d+\.\s+/, '').trim());
      } else {
        flushLists();
        result.push({ kind: 'p', text: line });
      }
    }
    flushLists();
    return result;
  }, [content]);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[#334155]">
      {blocks.map((block, index) => {
        if (block.kind === 'h2') {
          return (
            <h4
              key={index}
              className="pt-2 text-base font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-1.5"
            >
              {block.text}
            </h4>
          );
        }
        if (block.kind === 'h3') {
          return (
            <h5 key={index} className="pt-1 text-sm font-bold text-[#174A85]">
              {block.text}
            </h5>
          );
        }
        if (block.kind === 'ul') {
          return (
            <ul key={index} className="list-disc pl-5 space-y-1.5">
              {block.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'ol') {
          return (
            <ol key={index} className="list-decimal pl-5 space-y-1.5">
              {block.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ol>
          );
        }
        return <p key={index}>{block.text}</p>;
      })}
    </div>
  );
}

export function StudentPortalPage({
  currentPath,
  navigate,
}: StudentPortalPageProps) {
  const isDevPreview = studentPortalService.isDevPreview();

  const [dashboard, setDashboard] = useState<StudentDashboardSummaryDto | null>(
    null
  );
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  // Course Player state
  const [activeCourseId, setActiveCourseId] = useState<string | null>(() => {
    const match = currentPath.match(/^\/student\/courses\/([^/]+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [player, setPlayer] = useState<StudentCoursePlayerDto | null>(null);
  const [courseExams, setCourseExams] = useState<
    readonly StudentExamListItemDto[]
  >([]);
  const [loadingPlayer, setLoadingPlayer] = useState(false);
  const [playerError, setPlayerError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [portalSection, setPortalSection] = useState<PortalSection>('courses');
  const [focusedExamCourseId, setFocusedExamCourseId] = useState<string | null>(
    null
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [playerTab, setPlayerTab] = useState<PlayerTab>('lesson');
  const [updatingProgressId, setUpdatingProgressId] = useState<string | null>(
    null
  );
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Phase 8.0 Dual-Tier DRM & Zero-Forward AES-GCM Encrypted Offline Vault
  const deviceFingerprint = useMemo(
    () => getOrCreateClientDeviceFingerprint(),
    []
  );
  const deviceLabel = useMemo(() => getClientDeviceLabel(), []);
  const [drmDeviceSummary, setDrmDeviceSummary] =
    useState<LmsDrmDeviceSummaryDto | null>(null);
  const [drmDeviceError, setDrmDeviceError] = useState<string | null>(null);
  const [offlineVaultItems, setOfflineVaultItems] = useState<
    readonly OfflineVaultItemSummary[]
  >([]);
  const [savingVaultMaterialId, setSavingVaultMaterialId] = useState<
    string | null
  >(null);

  const [viewerState, setViewerState] = useState<{
    materialId: string;
    materialCode: string;
    title: string;
    courseId: string;
    loading: boolean;
    error: { code: string; message: string } | null;
    drmPayload: LmsDrmContentTokenDto | null;
    openedFromOfflineVault: boolean;
  } | null>(null);

  // Assignment submission drafts keyed by assignmentId
  const [submissionDrafts, setSubmissionDrafts] = useState<
    Record<string, { text: string; attachmentRef: string }>
  >({});
  const [submittingAssignmentId, setSubmittingAssignmentId] = useState<
    string | null
  >(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [materialCategoryFilter, setMaterialCategoryFilter] =
    useState<MaterialCategoryFilter>('ALL');

  const loadDashboard = useCallback(async () => {
    setLoadingDashboard(true);
    setDashboardError(null);
    try {
      const res = await studentPortalService.getDashboard();
      setDashboard(res.dashboard);
    } catch (err) {
      if (err instanceof StudentPortalApiError) {
        setDashboardError({ code: err.code, message: err.message });
      } else {
        setDashboardError({
          code: 'LOAD_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to load Student Learning Portal.',
        });
      }
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  const loadCoursePlayer = useCallback(
    async (courseId: string, preferredLessonId?: string | null) => {
      setLoadingPlayer(true);
      setPlayerError(null);
      setStatusBanner(null);
      try {
        const res = await studentPortalService.getCoursePlayer(courseId);
        setPlayer(res.player);
        try {
          const examsRes = await studentPortalService.listExams();
          setCourseExams(
            examsRes.exams.filter((exam) => exam.courseId === res.player.courseId)
          );
        } catch {
          setCourseExams([]);
        }
        const flatLessons = res.player.modules.flatMap((m) => m.lessons);
        if (
          preferredLessonId &&
          flatLessons.some((l) => l.id === preferredLessonId)
        ) {
          setSelectedLessonId(preferredLessonId);
        } else {
          const firstIncomplete = flatLessons.find(
            (l) => l.progress.status !== 'COMPLETED'
          );
          setSelectedLessonId(
            firstIncomplete?.id ?? flatLessons[0]?.id ?? null
          );
        }
      } catch (err) {
        setPlayer(null);
        setCourseExams([]);
        if (err instanceof StudentPortalApiError) {
          setPlayerError({ code: err.code, message: err.message });
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : 'Unable to open course player.';
          setPlayerError({
            code: msg.includes('ACCESS_EXPIRED')
              ? 'ACCESS_EXPIRED'
              : msg.includes('DIGITAL_ACCESS_LOCKED')
                ? 'DIGITAL_ACCESS_LOCKED'
                : 'PLAYER_ERROR',
            message: msg,
          });
        }
      } finally {
        setLoadingPlayer(false);
      }
    },
    []
  );

  const refreshOfflineVault = useCallback(
    async (dash: StudentDashboardSummaryDto | null) => {
      if (!dash) return;
      const activeCourseIds = new Set(
        dash.enrolledCourses
          .filter(
            (c) => c.digitalAccessGranted && c.digitalAccessStatus === 'ACTIVE'
          )
          .map((c) => c.courseId)
      );
      try {
        const items = await listEncryptedVaultEntries({
          studentId: dash.student.studentId,
          activeCourseIds,
        });
        setOfflineVaultItems(items);
      } catch {
        setOfflineVaultItems([]);
      }
    },
    []
  );

  const refreshDrmDevices = useCallback(async () => {
    setDrmDeviceError(null);
    try {
      await studentPortalService.registerDrmDevice({
        deviceFingerprint,
        deviceLabel,
      });
      const summary = await studentPortalService.listDrmDevices();
      setDrmDeviceSummary(summary);
    } catch (err) {
      if (err instanceof StudentPortalApiError) {
        setDrmDeviceError(err.message);
      } else if (err instanceof Error) {
        setDrmDeviceError(err.message);
      }
    }
  }, [deviceFingerprint, deviceLabel]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!dashboard) return;
    void refreshDrmDevices();
    void refreshOfflineVault(dashboard);
  }, [dashboard, refreshDrmDevices, refreshOfflineVault]);

  const handleOpenSecureMaterial = useCallback(
    async (mat: LmsStudyMaterialDto) => {
      setViewerState({
        materialId: mat.id,
        materialCode: mat.materialCode,
        title: mat.title,
        courseId: mat.courseId,
        loading: true,
        error: null,
        drmPayload: null,
        openedFromOfflineVault: false,
      });
      try {
        const res = await studentPortalService.getDrmContentToken(mat.id, {
          deviceFingerprint,
          deviceLabel,
        });
        setViewerState({
          materialId: mat.id,
          materialCode: mat.materialCode,
          title: mat.title,
          courseId: mat.courseId,
          loading: false,
          error: null,
          drmPayload: res.drm,
          openedFromOfflineVault: false,
        });
        void studentPortalService
          .listDrmDevices()
          .then(setDrmDeviceSummary)
          .catch(() => undefined);
      } catch (err) {
        const code =
          err instanceof StudentPortalApiError ? err.code : 'DRM_ACCESS_ERROR';
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to issue signed DRM content token.';
        setViewerState({
          materialId: mat.id,
          materialCode: mat.materialCode,
          title: mat.title,
          courseId: mat.courseId,
          loading: false,
          error: { code, message },
          drmPayload: null,
          openedFromOfflineVault: false,
        });
      }
    },
    [deviceFingerprint, deviceLabel]
  );

  const handleSaveMaterialToOfflineVault = useCallback(
    async (
      mat: {
        id: string;
        materialCode: string;
        courseId: string;
        title: string;
      },
      existingDrmPayload?: LmsDrmContentTokenDto | null
    ) => {
      if (!dashboard) return;
      setSavingVaultMaterialId(mat.id);
      setStatusBanner(null);
      try {
        const drmPayload =
          existingDrmPayload ??
          (
            await studentPortalService.getDrmContentToken(mat.id, {
              deviceFingerprint,
              deviceLabel,
            })
          ).drm;

        await saveMaterialToEncryptedVault({
          studentId: dashboard.student.studentId,
          courseId: mat.courseId,
          deviceFingerprint,
          drmPayload,
        });
        await studentPortalService.recordOfflineVaultSync(mat.id, {
          deviceFingerprint,
          deviceLabel,
        });
        await refreshOfflineVault(dashboard);
        setStatusBanner(
          `${mat.materialCode} encrypted with AES-GCM-256 and saved to your Zero-Forward Offline Vault.`
        );
      } catch (err) {
        setStatusBanner(
          err instanceof Error
            ? `Offline Vault error: ${err.message}`
            : 'Unable to save material to Offline Vault.'
        );
      } finally {
        setSavingVaultMaterialId(null);
      }
    },
    [dashboard, deviceFingerprint, deviceLabel, refreshOfflineVault]
  );

  const handleOpenFromOfflineVault = useCallback(
    async (item: OfflineVaultItemSummary) => {
      if (!dashboard) return;
      setViewerState({
        materialId: item.materialId,
        materialCode: item.materialCode,
        title: item.title,
        courseId: item.courseId,
        loading: true,
        error: null,
        drmPayload: null,
        openedFromOfflineVault: true,
      });

      const decrypted = await readMaterialFromEncryptedVault({
        materialId: item.materialId,
        studentId: dashboard.student.studentId,
        deviceFingerprint,
      });

      if (!decrypted) {
        await refreshOfflineVault(dashboard);
        setViewerState({
          materialId: item.materialId,
          materialCode: item.materialCode,
          title: item.title,
          courseId: item.courseId,
          loading: false,
          error: {
            code: 'VAULT_EXPIRED_OR_UNBOUND',
            message:
              'This encrypted offline vault item expired or is bound to a different device. Please reconnect and sync again.',
          },
          drmPayload: null,
          openedFromOfflineVault: true,
        });
        return;
      }

      const offlineDrmPayload: LmsDrmContentTokenDto = {
        contentToken: 'offline-aes-gcm-256-vault',
        streamRef: `vault://indexeddb/aes-gcm-256/${item.materialCode}`,
        issuedAt: decrypted.syncedAt,
        expiresAt: decrypted.expiresAt,
        licensePolicy: decrypted.licensePolicy,
        watermark: decrypted.watermark,
        vaultWrapping: {
          algorithm: 'AES-GCM',
          keyLengthBits: 256,
          kdf: 'PBKDF2-SHA256',
          iterations: 120000,
          keyId: `offline_${item.materialCode}`,
          saltBase64: '',
          vaultExpiresAt: decrypted.expiresAt,
        },
        protectedDocument: decrypted.protectedDocument,
      };

      setViewerState({
        materialId: item.materialId,
        materialCode: item.materialCode,
        title: item.title,
        courseId: item.courseId,
        loading: false,
        error: null,
        drmPayload: offlineDrmPayload,
        openedFromOfflineVault: true,
      });
    },
    [dashboard, deviceFingerprint, refreshOfflineVault]
  );

  const handleRemoveFromOfflineVault = useCallback(
    async (materialId: string) => {
      await removeEncryptedVaultEntry(materialId);
      await refreshOfflineVault(dashboard);
    },
    [dashboard, refreshOfflineVault]
  );

  const handlePurgeExpiredVault = useCallback(async () => {
    if (!dashboard) return;
    const purged = await purgeExpiredVaultEntries({
      studentId: dashboard.student.studentId,
    });
    await refreshOfflineVault(dashboard);
    setStatusBanner(
      purged > 0
        ? `Purged ${purged} expired encrypted vault item(s).`
        : 'All items in your Offline Vault are currently valid.'
    );
  }, [dashboard, refreshOfflineVault]);

  // Sync URL `/student/courses/:courseId` with activeCourseId
  useEffect(() => {
    const match = currentPath.match(/^\/student\/courses\/([^/]+)$/);
    const urlCourseId = match ? decodeURIComponent(match[1]) : null;
    if (urlCourseId && urlCourseId !== activeCourseId) {
      setActiveCourseId(urlCourseId);
      setPlayerTab('lesson');
      void loadCoursePlayer(urlCourseId);
    } else if (!urlCourseId && activeCourseId !== null) {
      setActiveCourseId(null);
      setPlayer(null);
    }
  }, [currentPath, activeCourseId, loadCoursePlayer]);

  // Initial deep-link load
  useEffect(() => {
    if (activeCourseId && !player && !loadingPlayer && !playerError) {
      void loadCoursePlayer(activeCourseId);
    }
  }, [activeCourseId, player, loadingPlayer, playerError, loadCoursePlayer]);

  const handleOpenCourse = (
    courseId: string,
    lessonId?: string | null,
    initialTab: PlayerTab = 'lesson'
  ) => {
    setActiveCourseId(courseId);
    setPlayerTab(initialTab);
    navigate(`/student/courses/${encodeURIComponent(courseId)}`);
    void loadCoursePlayer(courseId, lessonId ?? null);
  };

  const handleBackToDashboard = () => {
    setActiveCourseId(null);
    setPlayer(null);
    setPlayerError(null);
    setStatusBanner(null);
    navigate('/student');
    void loadDashboard();
  };

  const flatLessons = useMemo<readonly StudentCoursePlayerLessonDto[]>(() => {
    if (!player) return [];
    return player.modules.flatMap((m) => m.lessons);
  }, [player]);

  const currentLesson = useMemo(() => {
    if (!flatLessons.length) return null;
    return (
      flatLessons.find((l) => l.id === selectedLessonId) ?? flatLessons[0]
    );
  }, [flatLessons, selectedLessonId]);

  const currentLessonIndex = useMemo(() => {
    if (!currentLesson) return -1;
    return flatLessons.findIndex((l) => l.id === currentLesson.id);
  }, [flatLessons, currentLesson]);

  const handleToggleLessonComplete = async (
    lesson: StudentCoursePlayerLessonDto
  ) => {
    if (!player) return;
    const nextStatus =
      lesson.progress.status === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';
    setUpdatingProgressId(lesson.id);
    setStatusBanner(null);
    try {
      const res = await studentPortalService.updateLessonProgress(lesson.id, {
        status: nextStatus,
        watchSeconds:
          nextStatus === 'COMPLETED'
            ? Math.max(lesson.progress.watchSeconds, lesson.durationMinutes * 60)
            : lesson.progress.watchSeconds,
      });

      // Refresh player & dashboard to reflect live completion % everywhere
      await loadCoursePlayer(player.courseId, lesson.id);
      void loadDashboard();

      setStatusBanner(
        nextStatus === 'COMPLETED'
          ? `Lesson marked complete — Course progress updated to ${res.progress.courseCompletionPercent}%.`
          : `Lesson moved back to In Progress — Course progress is ${res.progress.courseCompletionPercent}%.`
      );
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'Unable to update lesson progress.'
      );
    } finally {
      setUpdatingProgressId(null);
    }
  };

  const handleRecordWatchMilestone = async (
    lesson: StudentCoursePlayerLessonDto,
    targetPercent: number
  ) => {
    if (!player) return;
    const totalSeconds = Math.max(60, lesson.durationMinutes * 60);
    const watchSeconds = Math.max(
      lesson.progress.watchSeconds,
      Math.round((totalSeconds * targetPercent) / 100)
    );
    const nextStatus =
      targetPercent >= 80 || lesson.progress.status === 'COMPLETED'
        ? 'COMPLETED'
        : 'IN_PROGRESS';

    setUpdatingProgressId(lesson.id);
    setStatusBanner(null);
    try {
      const res = await studentPortalService.updateLessonProgress(lesson.id, {
        status: nextStatus,
        watchSeconds,
      });
      await loadCoursePlayer(player.courseId, lesson.id);
      void loadDashboard();
      setStatusBanner(
        targetPercent >= 80
          ? `Watch milestone (${targetPercent}%) recorded — 80% threshold met and course progress updated to ${res.progress.courseCompletionPercent}%.`
          : `Watch progress (${targetPercent}%) saved for "${lesson.title}". Reach 80% to auto-complete.`
      );
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'Unable to save video watch progress.'
      );
    } finally {
      setUpdatingProgressId(null);
    }
  };

  const handleSubmitAssignment = async (
    event: FormEvent,
    assignment: StudentCoursePlayerAssignmentDto
  ) => {
    event.preventDefault();
    if (!player) return;
    setAssignmentError(null);
    setStatusBanner(null);

    const draft = submissionDrafts[assignment.id] ?? {
      text: assignment.submission?.submissionText ?? '',
      attachmentRef: assignment.submission?.attachmentRef ?? '',
    };

    if (draft.text.trim().length < 5) {
      setAssignmentError(
        'Please write at least 5 characters explaining your practical solution before submitting.'
      );
      return;
    }

    if (draft.attachmentRef.trim()) {
      const check = validateAttachmentRefClient(draft.attachmentRef);
      if (!check.valid) {
        setAssignmentError(check.reason ?? 'Invalid attachment reference.');
        return;
      }
    }

    setSubmittingAssignmentId(assignment.id);
    try {
      await studentPortalService.submitAssignment(assignment.id, {
        submissionText: draft.text.trim(),
        attachmentRef: draft.attachmentRef.trim() || null,
      });
      await loadCoursePlayer(player.courseId, selectedLessonId);
      void loadDashboard();
      setStatusBanner(
        `Assignment ${assignment.assignmentCode} submitted for faculty evaluation.`
      );
    } catch (err) {
      setAssignmentError(
        err instanceof Error ? err.message : 'Unable to submit assignment.'
      );
    } finally {
      setSubmittingAssignmentId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#102A43] flex flex-col">
      {/* Top Student Learning Portal Header */}
      <header className="sticky top-0 z-30 border-b border-[#1E3A5F] bg-[#0B1F3A] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToDashboard}
              className="flex items-center gap-3 text-left cursor-pointer group"
            >
              <img
                src="/images/empower-educare-logo.png"
                alt="Empower Educare official seal"
                className="h-10 w-10 rounded-full bg-white p-0.5 object-contain shadow-xs ring-2 ring-[#F6A45B]/60"
              />
              <div>
                <p className="text-sm sm:text-base font-bold tracking-tight text-white group-hover:text-[#F6A45B] transition-colors">
                  Empower Educare
                </p>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-300">
                  Student Learning Portal (LMS)
                </p>
              </div>
            </button>
          </div>

          {/* Student Quick Summary & Navigation */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-4">
            {dashboard && (
              <>
                <div className="hidden md:flex items-center gap-4 rounded-lg border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <CalendarCheck
                      className="h-3.5 w-3.5 text-[#F6A45B]"
                      aria-hidden="true"
                    />
                    <span className="text-slate-300">Attendance:</span>
                    <span className="font-bold tabular-nums text-white">
                      {dashboard.kpis.attendancePercent}%
                    </span>
                  </div>
                  <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
                  <div className="flex items-center gap-1.5">
                    <IndianRupee
                      className="h-3.5 w-3.5 text-[#F6A45B]"
                      aria-hidden="true"
                    />
                    <span className="text-slate-300">Fee Balance:</span>
                    <span className="font-bold tabular-nums text-white">
                      {formatInr(dashboard.kpis.totalFeeBalanceDueInr)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#174A85]/70 px-3 py-1.5">
                  <UserCheck
                    className="h-4 w-4 text-[#F6A45B] shrink-0"
                    aria-hidden="true"
                  />
                  <div className="leading-tight">
                    <p className="text-xs font-semibold text-white">
                      {dashboard.student.fullName}
                    </p>
                    <p className="font-mono text-[10px] text-slate-200">
                      {dashboard.student.studentCode}
                    </p>
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Website
            </button>
          </div>
        </div>

        {/* Dev Preview Mode Indicator */}
        {isDevPreview && (
          <div className="border-t border-[#F97316]/30 bg-[#174A85] px-4 py-1.5 text-center text-xs font-medium text-amber-100">
            {STUDENT_DEV_PREVIEW_BANNER_TEXT}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Global Status Toast */}
        {statusBanner && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss message"
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Loading State */}
        {loadingDashboard && !dashboard && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
              Empower Educare Student Portal
            </p>
            <p className="text-sm text-[#475569]">
              Loading your enrolled courses, study materials, and progress…
            </p>
          </div>
        )}

        {/* Production Authentication / Error Guard */}
        {!loadingDashboard && dashboardError && !dashboard && (
          <div
            role="alert"
            className="mx-auto max-w-xl rounded-xl border border-[#CBD5E1] bg-white p-8 text-center shadow-xs space-y-4"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#F6A45B]">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-[#0B1F3A]">
              {dashboardError.code === 'UNAUTHENTICATED'
                ? 'Student Portal Sign-In Required'
                : 'Unable to Open Student Portal'}
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              {dashboardError.message}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void loadDashboard()}
                className="rounded-lg bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                Retry Verification
              </button>
              <button
                type="button"
                onClick={() => navigate('/admissions')}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#F1F5F9] cursor-pointer"
              >
                Admissions Desk
              </button>
            </div>
          </div>
        )}

        {/* ===================================================================
            VIEW A: STUDENT DASHBOARD (MY COURSES & RESUME LEARNING)
           =================================================================== */}
        {dashboard && !activeCourseId && (
          <div className="space-y-7">
            {/* Welcome & KPI Summary Strip */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
                  Enrolled Learner Workspace
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F3A]">
                  Welcome back, {dashboard.student.fullName}
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Access your published modules, view-only study resources, online MCQ examinations, and QR-verifiable certificates.
                </p>
              </div>
              <nav
                aria-label="Student workspace sections"
                className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white p-1 shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setPortalSection('courses')}
                  aria-current={portalSection === 'courses' ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    portalSection === 'courses'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>My Courses &amp; LMS</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFocusedExamCourseId(null);
                    setPortalSection('exams');
                  }}
                  aria-current={portalSection === 'exams' ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    portalSection === 'exams'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Online Exams &amp; Results</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortalSection('certificates')}
                  aria-current={
                    portalSection === 'certificates' ? 'page' : undefined
                  }
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    portalSection === 'certificates'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>My Certificates</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortalSection('fees')}
                  aria-current={portalSection === 'fees' ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    portalSection === 'fees'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Fee Receipts &amp; Invoices</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortalSection('ai_guide')}
                  aria-current={portalSection === 'ai_guide' ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    portalSection === 'ai_guide'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Study Guide</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortalSection('account')}
                  aria-current={portalSection === 'account' ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    portalSection === 'account'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <LifeBuoy className="h-3.5 w-3.5" />
                  <span>Account &amp; Support</span>
                </button>
              </nav>
            </div>

            {portalSection === 'exams' && (
              <StudentExamsAndCertificatesPanel
                mode="exams"
                navigate={navigate}
                dashboard={dashboard}
                focusCourseId={focusedExamCourseId}
                onClearFocusCourse={() => setFocusedExamCourseId(null)}
              />
            )}

            {portalSection === 'certificates' && (
              <StudentExamsAndCertificatesPanel
                mode="certificates"
                navigate={navigate}
                dashboard={dashboard}
                onOpenCourse={(courseId, lessonId, initialTab) =>
                  handleOpenCourse(courseId, lessonId, initialTab)
                }
                onOpenExamsTab={(courseId) => {
                  setFocusedExamCourseId(courseId ?? null);
                  setPortalSection('exams');
                }}
                onOpenFeesTab={() => setPortalSection('fees')}
                onOpenAccountTab={() => setPortalSection('account')}
                onOpenDashboardTab={() => setPortalSection('courses')}
              />
            )}

            {portalSection === 'fees' && (
              <StudentFeeReceiptsPanel navigate={navigate} />
            )}

            {portalSection === 'ai_guide' && (
              <StudentAiLearningAssistant
                contexts={dashboard.enrolledCourses.map((course): StudentAiCourseContextOption => ({
                  courseId: course.courseId,
                  courseTitle: course.courseTitle,
                  activeModuleTitle: course.nextLesson?.moduleTitle ?? null,
                  activeLessonTitle: course.nextLesson?.lessonTitle ?? null,
                  activeLessonNotes: null,
                  progressPct: course.completionPercent,
                  completedLessons: course.completedLessons,
                  totalLessons: course.totalPublishedLessons,
                  pendingAssignmentTitles:
                    course.pendingAssignmentsCount > 0
                      ? [
                          `${course.pendingAssignmentsCount} pending assignment(s) in ${course.courseTitle}`,
                        ]
                      : [],
                  lockedModuleTitles: [],
                  incompleteLessonTitles: course.nextLesson
                    ? [course.nextLesson.lessonTitle]
                    : [],
                }))}
              />
            )}

            {portalSection === 'account' && (
              <StudentAccountPanel
                drmDeviceSummary={drmDeviceSummary}
                onOpenFeesTab={() => setPortalSection('fees')}
                onOpenCourse={(courseId) => handleOpenCourse(courseId)}
                onTicketCreated={() => void loadDashboard()}
              />
            )}

            {portalSection === 'courses' && (
              <>
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Active Enrolled Courses</span>
                  <GraduationCap className="h-4 w-4 text-[#174A85]" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {dashboard.kpis.enrolledActiveCoursesCount}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {dashboard.kpis.completedLessonsCount} of{' '}
                  {dashboard.kpis.totalPublishedLessonsCount} lessons completed
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Overall Course Progress</span>
                  <Sparkles className="h-4 w-4 text-[#F97316]" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {dashboard.kpis.overallCompletionPercent}%
                </p>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-full bg-[#F97316] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, dashboard.kpis.overallCompletionPercent)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Batch Attendance</span>
                  <CalendarCheck className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {dashboard.kpis.attendancePercent}%
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {dashboard.kpis.attendedSessions} /{' '}
                  {dashboard.kpis.totalAttendanceSessions} sessions attended
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Fee Summary</span>
                  <IndianRupee className="h-4 w-4 text-[#174A85]" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {formatInr(dashboard.kpis.totalFeeBalanceDueInr)}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Balance due · Paid {formatInr(dashboard.kpis.totalFeePaidInr)}
                </p>
                <button
                  type="button"
                  onClick={() => setPortalSection('fees')}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#174A85] hover:text-[#EA580C] cursor-pointer"
                >
                  <span>View Fee Receipts &amp; Invoices</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Secondary Actionable Overview Bar: Assessments, Assignments, Certificates & Support */}
            <div
              aria-label="Academic action summary"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <button
                type="button"
                onClick={() => setPortalSection('exams')}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-left hover:border-[#174A85]/40 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Upcoming Assessments
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#0B1F3A]">
                    {dashboard.kpis.upcomingAssessmentsCount ?? 0}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85]">
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetCourse =
                    dashboard.enrolledCourses.find(
                      (c) =>
                        c.pendingAssignmentsCount > 0 &&
                        c.digitalAccessGranted &&
                        c.digitalAccessStatus === 'ACTIVE'
                    ) ??
                    dashboard.enrolledCourses.find(
                      (c) =>
                        c.digitalAccessGranted &&
                        c.digitalAccessStatus === 'ACTIVE'
                    );
                  if (targetCourse) {
                    handleOpenCourse(targetCourse.courseId, null, 'assignments');
                  }
                }}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-left hover:border-[#174A85]/40 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Pending Assignments
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#0B1F3A]">
                    {dashboard.kpis.pendingAssignmentsCount}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85]">
                  <span>Submit</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPortalSection('certificates')}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-left hover:border-[#174A85]/40 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Certificates Issued
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#0B1F3A]">
                    {dashboard.kpis.issuedCertificatesCount ?? 0}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85]">
                  <span>Verify</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPortalSection('account')}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-left hover:border-[#174A85]/40 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Support &amp; Account
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#0B1F3A]">
                    {dashboard.kpis.openSupportTicketsCount ?? 0}{' '}
                    <span className="text-xs font-medium text-[#64748B]">
                      tickets
                    </span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85]">
                  <span>Manage</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>

            {/* Resume Learning Spotlight Card */}
            {dashboard.resumeLearning && (
              <section
                aria-label="Resume Learning"
                className="overflow-hidden rounded-xl border border-[#174A85]/25 bg-gradient-to-r from-[#0B1F3A] via-[#133560] to-[#174A85] p-6 text-white shadow-md"
              >
                <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded bg-[#F97316]/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F6A45B]">
                      <PlayCircle className="h-3.5 w-3.5" />
                      <span>Resume Learning</span>
                    </div>
                    <h2 className="text-xl font-bold text-white">
                      {dashboard.resumeLearning.lessonTitle}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200">
                      {dashboard.resumeLearning.courseTitle} ·{' '}
                      {dashboard.resumeLearning.moduleTitle} (
                      {getLessonTypeLabel(dashboard.resumeLearning.contentType)})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenCourse(
                        dashboard.resumeLearning!.courseId,
                        dashboard.resumeLearning!.lessonId
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F97316] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#EA580C] transition-colors cursor-pointer shrink-0"
                  >
                    <span>Continue Learning</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </section>
            )}

            {/* My Enrolled Courses Grid */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0B1F3A]">
                    My Enrolled Courses
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    All enrolled programs under your permanent Student ID{' '}
                    <span className="font-mono font-semibold text-[#174A85]">
                      {dashboard.student.studentCode}
                    </span>{' '}
                    with independent digital access and progress tracking.
                  </p>
                </div>
                <span className="font-mono text-xs text-[#64748B]">
                  {dashboard.enrolledCourses.length} enrolment
                  {dashboard.enrolledCourses.length === 1 ? '' : 's'}
                </span>
              </div>

              {dashboard.enrolledCourses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center space-y-2">
                  <BookOpen className="mx-auto h-8 w-8 text-[#94A3B8]" />
                  <p className="text-sm font-semibold text-[#0B1F3A]">
                    No active course enrolments found
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Contact the Empower Educare Admissions Desk to activate your digital course access.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {dashboard.enrolledCourses.map(
                    (course: StudentDashboardCourseCardDto) => {
                      const unlocked =
                        course.digitalAccessGranted &&
                        course.digitalAccessStatus === 'ACTIVE';
                      return (
                        <article
                          key={course.enrollmentId}
                          className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs hover:border-[#174A85]/40 transition-colors"
                        >
                          <div className="space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                  <span className="font-mono text-[#174A85]">
                                    {course.courseCode}
                                  </span>
                                  <span className="text-[#CBD5E1]">•</span>
                                  <span className="text-[#475569]">
                                    {course.learningMode}
                                  </span>
                                  {course.batchCode && (
                                    <>
                                      <span className="text-[#CBD5E1]">•</span>
                                      <span className="font-mono text-[#64748B]">
                                        {course.batchCode}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <h3 className="mt-1 text-lg font-bold text-[#0B1F3A]">
                                  {course.courseTitle}
                                </h3>
                              </div>

                              <span
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                                  unlocked
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {unlocked ? (
                                  <ShieldCheck className="h-3 w-3" />
                                ) : (
                                  <Lock className="h-3 w-3" />
                                )}
                                {course.digitalAccessStatus}
                              </span>
                            </div>

                            {/* Course Completion Progress Bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[#475569]">
                                  Completion Progress
                                </span>
                                <span className="font-bold tabular-nums text-[#0B1F3A]">
                                  {course.completionPercent}% (
                                  {course.completedLessons}/
                                  {course.totalPublishedLessons} lessons)
                                </span>
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                <div
                                  className="h-full rounded-full bg-[#174A85] transition-all duration-300"
                                  style={{
                                    width: `${Math.min(100, course.completionPercent)}%`,
                                  }}
                                />
                              </div>
                            </div>

                            {/* Metadata Strip */}
                            <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
                              <span className="inline-flex items-center gap-1">
                                <ClipboardCheck className="h-3.5 w-3.5 text-[#174A85]" />
                                {course.pendingAssignmentsCount} pending ·{' '}
                                {course.gradedAssignmentsCount} graded
                              </span>
                              {course.accessValidUntil && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5 text-[#64748B]" />
                                  Access valid till{' '}
                                  {formatDate(course.accessValidUntil)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-4">
                            <span className="font-mono text-[11px] text-[#64748B]">
                              {course.enrollmentCode}
                            </span>
                            {unlocked ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenCourse(
                                    course.courseId,
                                    course.nextLesson?.lessonId ?? null
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] transition-colors cursor-pointer"
                              >
                                <PlayCircle className="h-4 w-4" />
                                <span>Open Course Player</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                                <Lock className="h-3.5 w-3.5" />
                                Digital Access Locked
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    }
                  )}
                </div>
              )}
            </section>

            {/* Official Academic Notifications & Notices */}
            <section
              aria-label="Official Notifications"
              className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
                    <Bell className="h-5 w-5 text-[#F97316]" />
                    <span>Official Notifications &amp; Notices</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Exam schedules, batch announcements, and institutional updates published for your active enrolments.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPortalSection('account')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <LifeBuoy className="h-3.5 w-3.5" />
                  <span>Raise Support Request</span>
                </button>
              </div>

              {!dashboard.notifications || dashboard.notifications.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  No active institutional notifications right now.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {dashboard.notifications.map((notice) => (
                    <article
                      key={notice.id}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 font-semibold">
                          <span className="font-mono text-[#174A85]">
                            {notice.noticeCode}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-[#334155] border border-[#E2E8F0]">
                            {notice.targetLabel}
                          </span>
                        </div>
                        <span className="text-[#64748B] tabular-nums">
                          {formatDate(notice.publishedAt)}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0B1F3A]">
                        {notice.title}
                      </h3>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        {notice.body}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Phase 8.0 — My Offline Vault & Device Binding Summary */}
            <section
              aria-label="My Offline Vault"
              className="rounded-xl border border-[#CBD5E1] bg-white p-5 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
                      <HardDrive className="h-5 w-5 text-[#174A85]" />
                      <span>My Offline Vault (AES-GCM-256 Encrypted)</span>
                    </h2>
                    {drmDeviceSummary && (
                      <span className="inline-flex items-center gap-1 rounded border border-[#174A85]/25 bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#174A85]">
                        <Smartphone className="h-3 w-3" />
                        {drmDeviceSummary.activeDeviceCount}/
                        {drmDeviceSummary.maxDevices} Registered Devices
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Zero-Forward encrypted IndexedDB study vault. Materials stay encrypted inside this browser with zero raw PDF/PPT downloads in your device file manager and auto-expire when access ends.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePurgeExpiredVault()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer shrink-0"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#174A85]" />
                  Verify &amp; Purge Expired
                </button>
              </div>

              {drmDeviceError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800 flex items-center gap-2"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{drmDeviceError}</span>
                </div>
              )}

              {offlineVaultItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-1.5">
                  <Lock className="mx-auto h-6 w-6 text-[#94A3B8]" />
                  <p className="text-sm font-semibold text-[#0B1F3A]">
                    Your Encrypted Offline Vault is empty
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Open any enrolled course’s View-Only Materials tab and click “Save to Offline Vault” to study securely offline.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {offlineVaultItems.map((item) => (
                    <div
                      key={item.materialId}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          <span className="font-mono text-[#174A85]">
                            {item.materialCode}
                          </span>
                          <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-800">
                            AES-GCM-256
                          </span>
                          <span className="text-[#64748B]">
                            {item.versionLabel}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#0B1F3A]">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {item.courseTitle} · Expires {formatDate(item.expiresAt)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
                        <button
                          type="button"
                          onClick={() => void handleOpenFromOfflineVault(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Open Offline</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveFromOfflineVault(item.materialId)
                          }
                          aria-label={`Remove ${item.title} from Offline Vault`}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
              </>
            )}
          </div>
        )}

        {/* ===================================================================
            VIEW B: INTERACTIVE COURSE PLAYER
           =================================================================== */}
        {activeCourseId && (
          <div className="space-y-5">
            {/* Player Top Navigation & Progress Header */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={handleBackToDashboard}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174A85] hover:text-[#0B1F3A] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to My Courses
                  </button>
                  {player && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                        {player.courseTitle}
                      </h1>
                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#174A85]">
                        {player.courseCode}
                      </span>
                      {player.batchCode && (
                        <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-xs text-[#475569]">
                          {player.batchCode}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {player && (
                  <div className="w-full md:w-72 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#475569]">
                        Course Completion
                      </span>
                      <span
                        data-testid="course-completion-percent"
                        className="font-bold tabular-nums text-[#0B1F3A]"
                      >
                        {player.completionPercent}% ({player.completedLessons}/
                        {player.totalPublishedLessons})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                      <div
                        className="h-full rounded-full bg-[#F97316] transition-all duration-300"
                        style={{
                          width: `${Math.min(100, player.completionPercent)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {dashboard && dashboard.enrolledCourses.length > 1 && (
                <div
                  aria-label="Enrolled course switcher"
                  className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-3"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mr-1">
                    Switch Course:
                  </span>
                  {dashboard.enrolledCourses.map((c) => {
                    const isCurrent = c.courseId === activeCourseId;
                    const unlocked =
                      c.digitalAccessGranted && c.digitalAccessStatus === 'ACTIVE';
                    return (
                      <button
                        key={c.enrollmentId}
                        type="button"
                        disabled={!unlocked || isCurrent}
                        onClick={() =>
                          handleOpenCourse(c.courseId, c.nextLesson?.lessonId ?? null)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isCurrent
                            ? 'border-[#174A85] bg-[#174A85] text-white'
                            : unlocked
                              ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0B1F3A] hover:border-[#174A85] hover:bg-white cursor-pointer'
                              : 'border-[#E2E8F0] bg-slate-100 text-[#94A3B8] cursor-not-allowed'
                        }`}
                      >
                        {!unlocked && <Lock className="h-3 w-3" aria-hidden="true" />}
                        <span className="truncate max-w-[200px]">{c.courseTitle}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            isCurrent
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-[#475569] border border-[#E2E8F0]'
                          }`}
                        >
                          {c.completionPercent}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {loadingPlayer && !player && (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569]">
                Loading course curriculum and study materials…
              </div>
            )}

            {playerError && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 p-6 space-y-3"
              >
                <div className="flex items-center gap-2 text-amber-900 font-bold">
                  <Lock className="h-5 w-5" />
                  <span>
                    {playerError.code === 'ACCESS_EXPIRED'
                      ? 'Course Access Period Expired'
                      : playerError.code === 'DIGITAL_ACCESS_LOCKED'
                        ? 'Course Digital Access Locked'
                        : 'Unable to Load Course Player'}
                  </span>
                </div>
                <p className="text-sm text-amber-800">{playerError.message}</p>
                <button
                  type="button"
                  onClick={handleBackToDashboard}
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer"
                >
                  Return to My Courses
                </button>
              </div>
            )}

            {player && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* LEFT SIDEBAR: CURRICULUM TREE */}
                <aside
                  aria-label="Course Curriculum"
                  className="lg:col-span-4 space-y-4"
                >
                  <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden shadow-xs">
                    <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-[#174A85]" />
                        <h2 className="text-sm font-bold text-[#0B1F3A]">
                          Course Curriculum
                        </h2>
                      </div>
                      <span className="font-mono text-xs text-[#64748B]">
                        {player.modules.length} modules
                      </span>
                    </div>

                    <div className="divide-y divide-[#E2E8F0]">
                      {player.modules.length === 0 ? (
                        <p className="p-5 text-xs text-[#64748B]">
                          Curriculum modules are being published by faculty.
                        </p>
                      ) : (
                        player.modules.map((mod) => {
                          const isModLocked = Boolean(mod.isLocked);
                          return (
                          <div
                            key={mod.id}
                            data-testid={`course-module-item-${mod.moduleNumber}`}
                            className={`p-3.5 space-y-2 ${isModLocked ? 'bg-slate-50/90' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                                    Module {mod.moduleNumber}
                                  </p>
                                  {isModLocked ? (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                      <Lock className="h-2.5 w-2.5" />
                                      Locked
                                    </span>
                                  ) : mod.practicalSubmitted && mod.moduleTestPassed ? (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                      Stage Complete
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] px-1.5 py-0.5 text-[10px] font-bold text-[#174A85]">
                                      Unlocked
                                    </span>
                                  )}
                                </div>
                                <h3 className="text-xs sm:text-sm font-bold text-[#0B1F3A]">
                                  {mod.title}
                                </h3>
                              </div>
                              <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#475569]">
                                {mod.completedLessons}/{mod.totalLessons}
                              </span>
                            </div>

                            {mod.totalLessons > 0 && (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isModLocked
                                      ? 'bg-slate-400'
                                      : 'bg-[#174A85]'
                                  }`}
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.round(
                                        (mod.completedLessons /
                                          mod.totalLessons) *
                                          100
                                      )
                                    )}%`,
                                  }}
                                />
                              </div>
                            )}

                            {isModLocked && mod.lockReason && (
                              <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                                {mod.lockReason}
                              </p>
                            )}

                            <div className="space-y-1">
                              {mod.lessons.map((les) => {
                                const isActive =
                                  playerTab === 'lesson' &&
                                  currentLesson?.id === les.id;
                                const isDone =
                                  les.progress.status === 'COMPLETED';
                                return (
                                  <button
                                    key={les.id}
                                    type="button"
                                    disabled={isModLocked}
                                    onClick={() => {
                                      if (isModLocked) return;
                                      setSelectedLessonId(les.id);
                                      setPlayerTab('lesson');
                                    }}
                                    className={`w-full flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                                      isModLocked
                                        ? 'opacity-55 cursor-not-allowed text-[#64748B] border border-transparent'
                                        : isActive
                                          ? 'bg-[#EFF6FF] border border-[#174A85]/30 text-[#0B1F3A] cursor-pointer'
                                          : 'hover:bg-[#F8FAFC] text-[#334155] border border-transparent cursor-pointer'
                                    }`}
                                  >
                                    {isModLocked ? (
                                      <Lock
                                        className="mt-0.5 h-4 w-4 text-slate-400 shrink-0"
                                        aria-label="Locked"
                                      />
                                    ) : isDone ? (
                                      <CheckCircle2
                                        className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0"
                                        aria-label="Completed"
                                      />
                                    ) : (
                                      <Circle
                                        className="mt-0.5 h-4 w-4 text-[#94A3B8] shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold leading-snug">
                                        {mod.moduleNumber}.{les.lessonNumber}{' '}
                                        {les.title}
                                      </p>
                                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                                        {getLessonTypeLabel(les.contentType)} ·{' '}
                                        {les.durationMinutes} min
                                      </p>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          );
                        })
                      )}
                    </div>

                    {/* Linked Course Assessments inside Curriculum Hierarchy */}
                    {courseExams.length > 0 && (
                      <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F3A]">
                            Course Assessments
                          </p>
                          <span className="font-mono text-[11px] text-[#64748B]">
                            {courseExams.length}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {courseExams.map((exam) => (
                            <button
                              key={exam.assessmentId}
                              type="button"
                              onClick={() => {
                                setActiveCourseId(null);
                                setPlayer(null);
                                setPortalSection('exams');
                                navigate('/student');
                              }}
                              className="w-full flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-left hover:border-[#174A85]/40 transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#0B1F3A]">
                                  {exam.title}
                                </p>
                                <p className="text-[10px] text-[#64748B] tabular-nums">
                                  {exam.questionCount} Qs · Pass ≥{exam.passingPercentage}%
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  exam.passed
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : exam.isLocked
                                      ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {exam.passed
                                  ? 'Passed'
                                  : exam.isLocked
                                    ? 'Locked'
                                    : 'Open'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </aside>

                {/* RIGHT MAIN STAGE: LESSON / VIEW-ONLY MATERIALS / ASSIGNMENTS */}
                <section className="lg:col-span-8 space-y-4">
                  {/* Player Workspace Tabs */}
                  <div
                    role="tablist"
                    aria-label="Course Learning Sections"
                    className="flex flex-wrap gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xs"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={playerTab === 'lesson'}
                      onClick={() => setPlayerTab('lesson')}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        playerTab === 'lesson'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <Video className="h-4 w-4" />
                      <span>Lesson Player</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={playerTab === 'materials'}
                      onClick={() => setPlayerTab('materials')}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        playerTab === 'materials'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                      <span>
                        View-Only Materials ({player.studyMaterials.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={playerTab === 'assignments'}
                      onClick={() => setPlayerTab('assignments')}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        playerTab === 'assignments'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      <span>Assignments ({player.assignments.length})</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={playerTab === 'ai_assistant'}
                      onClick={() => setPlayerTab('ai_assistant')}
                      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        playerTab === 'ai_assistant'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>AI Study Assistant</span>
                    </button>
                  </div>

                  {/* TAB 1: LESSON VIEWER */}
                  {playerTab === 'lesson' && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs space-y-5">
                      {!currentLesson ? (
                        <p className="text-sm text-[#64748B]">
                          Select a published lesson from the curriculum tree to start learning.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#E2E8F0] pb-4">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#174A85]">
                                <span>
                                  {getLessonTypeLabel(currentLesson.contentType)}
                                </span>
                                <span className="text-[#CBD5E1]">•</span>
                                <span className="inline-flex items-center gap-1 text-[#64748B]">
                                  <Clock className="h-3.5 w-3.5" />
                                  {currentLesson.durationMinutes} min
                                </span>
                              </div>
                              <h2 className="text-xl font-bold text-[#0B1F3A]">
                                {currentLesson.title}
                              </h2>
                            </div>

                            <button
                              type="button"
                              disabled={updatingProgressId === currentLesson.id}
                              onClick={() =>
                                void handleToggleLessonComplete(currentLesson)
                              }
                              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                                currentLesson.progress.status === 'COMPLETED'
                                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'bg-[#F97316] text-white hover:bg-[#EA580C]'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {updatingProgressId === currentLesson.id
                                  ? 'Saving…'
                                  : currentLesson.progress.status === 'COMPLETED'
                                    ? 'Completed (Mark Incomplete)'
                                    : 'Mark Lesson Complete'}
                              </span>
                            </button>
                          </div>

                          {/* Safe HTTPS Video Embed Player */}
                          {currentLesson.videoEmbedUrl && (() => {
                            const check = validateVideoEmbedUrlClient(
                              currentLesson.videoEmbedUrl
                            );
                            if (!check.valid) {
                              return (
                                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800 flex items-center gap-2">
                                  <AlertCircle className="h-4 w-4 shrink-0" />
                                  <span>
                                    Video embed blocked by security policy:{' '}
                                    {check.reason}
                                  </span>
                                </div>
                              );
                            }
                            const watchPercent =
                              currentLesson.progress.watchPercent ??
                              (currentLesson.progress.status === 'COMPLETED'
                                ? 100
                                : Math.min(
                                    100,
                                    Math.round(
                                      (currentLesson.progress.watchSeconds /
                                        Math.max(
                                          60,
                                          currentLesson.durationMinutes * 60
                                        )) *
                                        100
                                    )
                                  ));
                            const thresholdMet =
                              currentLesson.progress.watchThresholdMet ??
                              (watchPercent >= 80 ||
                                currentLesson.progress.status === 'COMPLETED');

                            return (
                              <div className="space-y-2.5">
                                <div className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-[#0B1F3A] aspect-video">
                                  <iframe
                                    src={currentLesson.videoEmbedUrl}
                                    title={currentLesson.title}
                                    className="h-full w-full"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                    sandbox="allow-scripts allow-same-origin allow-presentation"
                                    referrerPolicy="strict-origin-when-cross-origin"
                                  />
                                </div>

                                {/* Hybrid YouTube Unlisted Watch-Threshold Progress Strip */}
                                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-bold text-[#0B1F3A]">
                                        Video Watch Progress
                                      </span>
                                      <span
                                        data-testid="video-watch-percent"
                                        className="font-mono font-bold tabular-nums text-[#174A85]"
                                      >
                                        {watchPercent}%
                                      </span>
                                      <span
                                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                          thresholdMet
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                                        }`}
                                      >
                                        {thresholdMet
                                          ? '80% Watch Threshold Met'
                                          : 'Watch >=80% to Auto-Complete'}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {[
                                        { pct: 25, label: '25%' },
                                        { pct: 50, label: '50%' },
                                        { pct: 80, label: '80% Threshold' },
                                        { pct: 100, label: '100%' },
                                      ].map((step) => (
                                        <button
                                          key={step.pct}
                                          type="button"
                                          disabled={
                                            updatingProgressId ===
                                            currentLesson.id
                                          }
                                          onClick={() =>
                                            void handleRecordWatchMilestone(
                                              currentLesson,
                                              step.pct
                                            )
                                          }
                                          className={`rounded border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                            watchPercent >= step.pct
                                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#174A85] hover:text-[#174A85]'
                                          }`}
                                        >
                                          {step.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        thresholdMet
                                          ? 'bg-emerald-600'
                                          : 'bg-[#174A85]'
                                      }`}
                                      style={{
                                        width: `${Math.min(100, watchPercent)}%`,
                                      }}
                                    />
                                  </div>
                                  <p className="text-[11px] text-[#64748B]">
                                    Delivered via privacy-enhanced YouTube Unlisted embed (youtube-nocookie.com) with enrolled-learner milestone tracking. Access is verified per active enrolment and is not claimed as unbreakable DRM.
                                  </p>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Summary */}
                          {currentLesson.summary && (
                            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                              <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                                Lesson Overview
                              </p>
                              <p className="mt-1.5 text-sm text-[#334155] leading-relaxed">
                                {currentLesson.summary}
                              </p>
                            </div>
                          )}

                          {/* Safely Rendered Structured Reading Notes */}
                          {currentLesson.bodyMarkdown && (
                            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                              <SafeStructuredNotes
                                content={currentLesson.bodyMarkdown}
                              />
                            </div>
                          )}

                          {/* Linked Learning Materials & Assessment for Current Module */}
                          {(() => {
                            const activeMod = player.modules.find((m) =>
                              m.lessons.some((l) => l.id === currentLesson.id)
                            );
                            const linkedMaterials = player.studyMaterials
                              .filter(
                                (m) =>
                                  m.resourceType !== 'AUDIO' &&
                                  (!m.moduleId ||
                                    m.moduleId === activeMod?.id)
                              )
                              .slice(0, 2);
                            const linkedExam =
                              courseExams.find(
                                (e) =>
                                  activeMod &&
                                  e.moduleNumber === activeMod.moduleNumber
                              ) ??
                              courseExams[0] ??
                              null;

                            if (
                              linkedMaterials.length === 0 &&
                              !linkedExam
                            ) {
                              return null;
                            }

                            return (
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-[#E2E8F0] pt-4">
                                {linkedMaterials.length > 0 && (
                                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                                      Linked Study Materials
                                    </p>
                                    <div className="space-y-1.5">
                                      {linkedMaterials.map((mat) => (
                                        <div
                                          key={mat.id}
                                          className="flex items-center justify-between gap-2 rounded bg-white border border-[#E2E8F0] px-2.5 py-2"
                                        >
                                          <div className="min-w-0">
                                            <p className="truncate text-xs font-semibold text-[#0B1F3A]">
                                              {mat.title}
                                            </p>
                                            <p className="font-mono text-[10px] text-[#64748B]">
                                              {mat.materialCode} ·{' '}
                                              {mat.versionLabel}
                                            </p>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleOpenSecureMaterial(mat)
                                            }
                                            className="shrink-0 rounded bg-[#174A85] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                                          >
                                            Read
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {linkedExam && (
                                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex flex-col justify-between gap-2">
                                    <div className="space-y-1">
                                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                                        Module / Course Assessment
                                      </p>
                                      <p className="text-xs font-bold text-[#0B1F3A]">
                                        {linkedExam.title}
                                      </p>
                                      <p className="text-[11px] text-[#475569] tabular-nums">
                                        {linkedExam.questionCount} MCQs ·{' '}
                                        {linkedExam.durationMinutes} min · Pass ≥
                                        {linkedExam.passingPercentage}%
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveCourseId(null);
                                        setPlayer(null);
                                        setPortalSection('exams');
                                        navigate('/student');
                                      }}
                                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer"
                                    >
                                      <ClipboardCheck className="h-3.5 w-3.5" />
                                      <span>
                                        {linkedExam.passed
                                          ? 'View Assessment Result'
                                          : 'Go to Online Assessment'}
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* Prev / Next Lesson Controls */}
                          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-4">
                            <button
                              type="button"
                              disabled={currentLessonIndex <= 0}
                              onClick={() => {
                                const prev = flatLessons[currentLessonIndex - 1];
                                if (prev) setSelectedLessonId(prev.id);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                              Previous Lesson
                            </button>
                            <button
                              type="button"
                              disabled={
                                currentLessonIndex < 0 ||
                                currentLessonIndex >= flatLessons.length - 1
                              }
                              onClick={() => {
                                const next = flatLessons[currentLessonIndex + 1];
                                if (next) setSelectedLessonId(next.id);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-40 cursor-pointer"
                            >
                              Next Lesson
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* TAB 2: VIEW-ONLY STUDY MATERIALS (E-Books, PPTs, Videos & Audio) */}
                  {playerTab === 'materials' && (() => {
                    const ebookMaterials = player.studyMaterials.filter(
                      (m) =>
                        m.resourceType === 'EBOOK' ||
                        m.resourceType === 'PDF_NOTES' ||
                        m.resourceType === 'WORKBOOK'
                    );
                    const pptMaterials = player.studyMaterials.filter(
                      (m) => m.resourceType === 'SLIDES'
                    );
                    const audioMaterials = player.studyMaterials.filter(
                      (m) => m.resourceType === 'AUDIO'
                    );
                    const videoLessons = player.modules.flatMap((mod) =>
                      mod.lessons
                        .filter(
                          (l) =>
                            l.contentType === 'VIDEO' ||
                            l.contentType === 'RECORDED_CLASS'
                        )
                        .map((lesson) => ({
                          ...lesson,
                          moduleTitle: mod.title,
                          moduleNumber: mod.moduleNumber,
                          isLocked: mod.isLocked,
                        }))
                    );
                    const filteredMaterials =
                      materialCategoryFilter === 'EBOOKS'
                        ? ebookMaterials
                        : materialCategoryFilter === 'PPTS'
                          ? pptMaterials
                          : materialCategoryFilter === 'AUDIO'
                            ? audioMaterials
                            : player.studyMaterials;

                    return (
                      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs space-y-4">
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                          <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-bold">
                                Dual-Tier Protected Study Materials &amp; Zero-Forward Offline Vault
                              </p>
                              {drmDeviceSummary && (
                                <span className="inline-flex items-center gap-1 rounded bg-white/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B1F3A] border border-amber-300">
                                  <Smartphone className="h-3 w-3" />
                                  {drmDeviceSummary.activeDeviceCount}/
                                  {drmDeviceSummary.maxDevices} Devices Bound
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-amber-800">
                              Browse course E-Books, PDF notes, PPT presentations, Video lessons, and NotebookLM Topic Audio lessons. Written materials open inside Empower Educare’s watermarked viewer, and NotebookLM audio lessons stream directly below for authenticated learners.
                            </p>
                          </div>
                        </div>

                        {/* Study Material Category Tabs: All | E-Books | PPTs | Videos | Audio */}
                        <div
                          role="tablist"
                          aria-label="Study Material Categories"
                          className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3"
                        >
                          {(
                            [
                              {
                                id: 'ALL' as const,
                                label: `All (${player.studyMaterials.length})`,
                                icon: Layers,
                              },
                              {
                                id: 'EBOOKS' as const,
                                label: `E-Books (${ebookMaterials.length})`,
                                icon: BookOpen,
                              },
                              {
                                id: 'PPTS' as const,
                                label: `PPTs (${pptMaterials.length})`,
                                icon: FileText,
                              },
                              {
                                id: 'VIDEOS' as const,
                                label: `Videos (${videoLessons.length})`,
                                icon: Video,
                              },
                              {
                                id: 'AUDIO' as const,
                                label: `Audio (${audioMaterials.length})`,
                                icon: Headphones,
                              },
                            ] as const
                          ).map((cat) => {
                            const Icon = cat.icon;
                            const active = materialCategoryFilter === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setMaterialCategoryFilter(cat.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#174A85] text-white shadow-xs'
                                    : 'bg-[#F8FAFC] text-[#334155] border border-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#174A85]'
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{cat.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {materialCategoryFilter === 'VIDEOS' ? (
                          videoLessons.length === 0 ? (
                            <p className="py-8 text-center text-sm text-[#64748B]">
                              No recorded video lessons are attached to this course yet.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-3.5">
                              {videoLessons.map((vid) => (
                                <div
                                  key={vid.id}
                                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-[#E2E8F0] p-4 hover:border-[#174A85]/40 transition-colors"
                                >
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[#174A85]">
                                        Module {vid.moduleNumber} · Video Lecture
                                      </span>
                                      {vid.durationMinutes && (
                                        <span className="inline-flex items-center gap-1 text-[#64748B]">
                                          <Clock className="h-3 w-3" />
                                          {vid.durationMinutes} min
                                        </span>
                                      )}
                                      {vid.progress.status === 'COMPLETED' && (
                                        <span className="text-emerald-700">Completed</span>
                                      )}
                                    </div>
                                    <h3 className="text-sm font-bold text-[#0B1F3A]">
                                      {vid.title}
                                    </h3>
                                    <p className="text-xs text-[#64748B]">
                                      {vid.moduleTitle}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={vid.isLocked}
                                    onClick={() => {
                                      setSelectedLessonId(vid.id);
                                      setPlayerTab('lesson');
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer shrink-0"
                                  >
                                    <PlayCircle className="h-3.5 w-3.5" />
                                    <span>
                                      {vid.isLocked
                                        ? 'Complete Prior Module'
                                        : 'Watch Video Lesson'}
                                    </span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          )
                        ) : filteredMaterials.length === 0 ? (
                          <p className="py-8 text-center text-sm text-[#64748B]">
                            {materialCategoryFilter === 'AUDIO'
                              ? 'No NotebookLM topic audio lessons have been published for this course yet.'
                              : 'No view-only study materials found in this category yet.'}
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 gap-3.5">
                            {filteredMaterials.map((mat) => {
                              const inVault = offlineVaultItems.some(
                                (v) => v.materialId === mat.id
                              );
                              const isPartner =
                                mat.licenseTier === 'FRANCHISEE_PARTNER';
                              const isAudio = mat.resourceType === 'AUDIO';

                              return (
                                <div
                                  key={mat.id}
                                  className={`rounded-lg border p-4 transition-colors ${
                                    isAudio
                                      ? 'border-[#BFDBFE] bg-[#F8FBFF]'
                                      : 'border-[#E2E8F0] hover:border-[#174A85]/40'
                                  }`}
                                >
                                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="space-y-1">
                                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                        <span className="font-mono text-[#174A85]">
                                          {mat.materialCode}
                                        </span>
                                        <span
                                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                                            isAudio
                                              ? 'bg-[#174A85] text-white'
                                              : 'bg-[#F1F5F9] text-[#334155]'
                                          }`}
                                        >
                                          {isAudio && (
                                            <Headphones
                                              className="h-3 w-3"
                                              aria-hidden="true"
                                            />
                                          )}
                                          {getResourceTypeLabel(mat.resourceType)}
                                        </span>
                                        {typeof mat.durationMinutes === 'number' &&
                                          mat.durationMinutes > 0 && (
                                            <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[#334155] border border-[#CBD5E1]">
                                              <Clock className="h-3 w-3" />
                                              {mat.durationMinutes} min
                                            </span>
                                          )}
                                        <span
                                          className={`rounded px-2 py-0.5 ${
                                            isPartner
                                              ? 'bg-blue-50 text-[#174A85] border border-blue-200'
                                              : 'bg-amber-50 text-amber-900 border border-amber-200'
                                          }`}
                                        >
                                          {isPartner
                                            ? 'Franchisee Partner License'
                                            : 'Zero-Forward Student Vault'}
                                        </span>
                                        <span className="text-[#64748B]">
                                          {mat.versionLabel}
                                        </span>
                                        {isControlledDrivePreviewUrl(
                                          mat.viewOnlyUrl
                                        ) && (
                                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-800 border border-emerald-200">
                                            Google Drive View-Only
                                          </span>
                                        )}
                                      </div>
                                      <h3 className="text-sm font-bold text-[#0B1F3A]">
                                        {mat.title}
                                      </h3>
                                      {mat.moduleTitle && (
                                        <p className="text-xs text-[#64748B]">
                                          Module: {mat.moduleTitle}
                                        </p>
                                      )}
                                      {mat.topicNotes && (
                                        <p className="text-xs text-[#475569] leading-relaxed">
                                          {mat.topicNotes}
                                        </p>
                                      )}
                                      {mat.versionNotes && (
                                        <p className="text-[11px] font-medium text-[#174A85]">
                                          Update Notes: {mat.versionNotes}
                                        </p>
                                      )}
                                    </div>

                                    {!isAudio && (
                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {mat.allowOfflineVault && (
                                          <button
                                            type="button"
                                            disabled={savingVaultMaterialId === mat.id}
                                            onClick={() =>
                                              void handleSaveMaterialToOfflineVault(
                                                mat
                                              )
                                            }
                                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                                              inVault
                                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                                : 'border-[#CBD5E1] bg-white text-[#0B1F3A] hover:bg-[#F8FAFC]'
                                            }`}
                                          >
                                            <HardDrive className="h-3.5 w-3.5" />
                                            <span>
                                              {savingVaultMaterialId === mat.id
                                                ? 'Encrypting…'
                                                : inVault
                                                  ? 'Synced in Vault'
                                                  : 'Save to Offline Vault'}
                                            </span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleOpenSecureMaterial(mat)
                                          }
                                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                                        >
                                          <Eye className="h-3.5 w-3.5" />
                                          <span>Open View-Only Reader</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {isAudio && (
                                    <div className="mt-3 rounded-lg border border-[#DBEAFE] bg-white p-3 space-y-2">
                                      <audio
                                        controls
                                        controlsList="nodownload"
                                        preload="none"
                                        src={mat.viewOnlyUrl}
                                        aria-label={`Play audio lesson: ${mat.title}`}
                                        className="w-full h-10"
                                      >
                                        Your browser does not support HTML5 audio playback.
                                      </audio>
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                                        <span>
                                          NotebookLM Course Topic Audio · Stream inside Student Portal
                                        </span>
                                        <span>
                                          Licensed to {dashboard?.student.fullName ?? 'Enrolled Learner'} (Personal Study Only)
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* TAB 3: ASSIGNMENTS & FACULTY FEEDBACK */}
                  {playerTab === 'assignments' && (
                    <div className="space-y-4">
                      {assignmentError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 flex items-center gap-2"
                        >
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>{assignmentError}</span>
                        </div>
                      )}

                      {player.assignments.length === 0 ? (
                        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                          No assignments have been published for this course yet.
                        </div>
                      ) : (
                        player.assignments.map((asn) => {
                          const sub = asn.submission;
                          const isGraded = sub?.status === 'GRADED';
                          const parentMod = asn.moduleId
                            ? player.modules.find((m) => m.id === asn.moduleId)
                            : null;
                          const isAsnModuleLocked = Boolean(parentMod?.isLocked);
                          const draft = submissionDrafts[asn.id] ?? {
                            text: sub?.submissionText ?? '',
                            attachmentRef: sub?.attachmentRef ?? '',
                          };

                          return (
                            <article
                              key={asn.id}
                              className={`rounded-xl border p-5 shadow-xs space-y-4 ${
                                isAsnModuleLocked
                                  ? 'border-amber-200 bg-amber-50/30'
                                  : 'border-[#E2E8F0] bg-white'
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                    <span className="font-mono text-[#174A85]">
                                      {asn.assignmentCode}
                                    </span>
                                    <span className="text-[#CBD5E1]">•</span>
                                    <span className="text-[#475569]">
                                      Max Marks: {asn.maxMarks} (Pass:{' '}
                                      {asn.passingMarks})
                                    </span>
                                    {asn.dueDaysFromEnrolment !== null && (() => {
                                      const targetDate = computeTargetDueDate(
                                        player.enrolledAt,
                                        asn.dueDaysFromEnrolment
                                      );
                                      return (
                                        <>
                                          <span className="text-[#CBD5E1]">•</span>
                                          <span className="text-[#64748B] tabular-nums">
                                            Target: Day {asn.dueDaysFromEnrolment}
                                            {targetDate ? ` (Due ${targetDate})` : ''}
                                          </span>
                                        </>
                                      );
                                    })()}
                                  </div>
                                  <h3 className="text-base font-bold text-[#0B1F3A]">
                                    {asn.title}
                                  </h3>
                                </div>

                                <span
                                  className={`rounded px-2.5 py-1 text-[11px] font-bold uppercase ${
                                    isAsnModuleLocked
                                      ? 'bg-slate-200 text-slate-800 border border-slate-300'
                                      : sub?.status === 'GRADED'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : sub?.status === 'RESUBMIT_REQUIRED'
                                          ? 'bg-red-50 text-red-700 border border-red-200'
                                          : sub
                                            ? 'bg-blue-50 text-[#174A85] border border-blue-200'
                                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {isAsnModuleLocked
                                    ? 'LOCKED'
                                    : sub
                                      ? sub.status.replace('_', ' ')
                                      : 'PENDING'}
                                </span>
                              </div>

                              {isAsnModuleLocked && parentMod?.lockReason && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2">
                                  <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                                  <span>{parentMod.lockReason}</span>
                                </div>
                              )}

                              <p className="text-sm text-[#334155] leading-relaxed">
                                {asn.instructions}
                              </p>

                              {/* Graded Result & Faculty Feedback */}
                              {sub &&
                                (sub.status === 'GRADED' ||
                                  sub.facultyFeedback) && (
                                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                                        <Award className="h-4 w-4 text-emerald-700" />
                                        <span>Faculty Evaluation</span>
                                      </div>
                                      {sub.marksAwarded !== null && (
                                        <span className="font-mono text-sm font-bold text-emerald-900">
                                          Score: {sub.marksAwarded} /{' '}
                                          {asn.maxMarks}{' '}
                                          {sub.passed ? '(Passed)' : '(Needs Review)'}
                                        </span>
                                      )}
                                    </div>
                                    {sub.facultyFeedback && (
                                      <p className="text-xs text-emerald-900 leading-relaxed">
                                        {sub.facultyFeedback}
                                      </p>
                                    )}
                                    {sub.gradedAt && (
                                      <p className="text-[11px] text-emerald-800/80 tabular-nums">
                                        Reviewed on {formatDate(sub.gradedAt)}
                                      </p>
                                    )}
                                  </div>
                                )}

                              {sub?.status === 'RESUBMIT_REQUIRED' && (
                                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900 flex items-start gap-2">
                                  <AlertCircle className="h-4 w-4 shrink-0 text-red-700 mt-0.5" />
                                  <span>
                                    Faculty requested a revised submission. Review the evaluation remarks above, refine your practical solution below, and submit again.
                                  </span>
                                </div>
                              )}

                              {/* Submission Form (or Read-Only Graded / Locked Summary) */}
                              {isAsnModuleLocked ? (
                                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs font-semibold text-amber-900">
                                  Submission unlocks automatically after you
                                  complete the prerequisite module’s practical
                                  assignment and pass its module test (&ge;33%).
                                </div>
                              ) : isGraded ? (
                                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#475569] space-y-1">
                                  <p className="font-semibold text-[#0B1F3A]">
                                    Your Submitted Solution (
                                    {formatDate(sub.submittedAt)}):
                                  </p>
                                  <p className="leading-relaxed">
                                    {sub.submissionText}
                                  </p>
                                </div>
                              ) : (
                                <form
                                  onSubmit={(e) =>
                                    void handleSubmitAssignment(e, asn)
                                  }
                                  className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                                >
                                  <div>
                                    <label
                                      htmlFor={`asn-text-${asn.id}`}
                                      className="block text-xs font-semibold text-[#0B1F3A]"
                                    >
                                      Your Practical Solution / Answer Summary
                                    </label>
                                    <textarea
                                      id={`asn-text-${asn.id}`}
                                      rows={3}
                                      required
                                      value={draft.text}
                                      onChange={(e) =>
                                        setSubmissionDrafts((prev) => ({
                                          ...prev,
                                          [asn.id]: {
                                            ...draft,
                                            text: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="Enter your structured accounting entries, reconciliation figures, or practical findings..."
                                      className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#174A85] focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label
                                      htmlFor={`asn-ref-${asn.id}`}
                                      className="block text-xs font-semibold text-[#0B1F3A]"
                                    >
                                      Optional Attachment Reference (HTTPS URL or Workbook Ref)
                                    </label>
                                    <input
                                      id={`asn-ref-${asn.id}`}
                                      type="text"
                                      value={draft.attachmentRef}
                                      onChange={(e) =>
                                        setSubmissionDrafts((prev) => ({
                                          ...prev,
                                          [asn.id]: {
                                            ...draft,
                                            attachmentRef: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="https://viewer.empowereducare.com/submissions/my-work.pdf"
                                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
                                    />
                                  </div>

                                  <div className="flex items-center justify-end">
                                    <button
                                      type="submit"
                                      disabled={
                                        submittingAssignmentId === asn.id
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                                    >
                                      <Send className="h-3.5 w-3.5" />
                                      <span>
                                        {submittingAssignmentId === asn.id
                                          ? 'Submitting…'
                                          : sub?.status === 'RESUBMIT_REQUIRED'
                                            ? 'Resubmit Revised Solution'
                                            : sub
                                              ? 'Update Submission'
                                              : 'Submit Assignment'}
                                      </span>
                                    </button>
                                  </div>
                                </form>
                              )}
                            </article>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* TAB 4: COURSE-CONTEXT AI LEARNING & PRACTICE ASSISTANT */}
                  {playerTab === 'ai_assistant' && (() => {
                    const activeModule = player.modules.find((m) =>
                      m.lessons.some((l) => l.id === currentLesson?.id)
                    );
                    const incompleteLessonTitles = player.modules
                      .flatMap((m) => m.lessons)
                      .filter((l) => l.progress.status !== 'COMPLETED')
                      .map((l) => l.title);
                    const pendingAssignmentTitles = player.assignments
                      .filter(
                        (a) =>
                          !a.submission ||
                          a.submission.status === 'RESUBMIT_REQUIRED'
                      )
                      .map((a) => a.title);
                    const lockedModuleTitles = player.modules
                      .filter((m) => Boolean(m.isLocked))
                      .map((m) => `Module ${m.moduleNumber}: ${m.title}`);

                    return (
                      <StudentAiLearningAssistant
                        activeCourseId={player.courseId}
                        contexts={[
                          {
                            courseId: player.courseId,
                            courseTitle: player.courseTitle,
                            activeModuleTitle: activeModule?.title ?? null,
                            activeLessonTitle: currentLesson?.title ?? null,
                            activeLessonNotes:
                              currentLesson?.bodyMarkdown ??
                              currentLesson?.summary ??
                              null,
                            progressPct: player.completionPercent,
                            completedLessons: player.completedLessons,
                            totalLessons: player.totalPublishedLessons,
                            pendingAssignmentTitles,
                            lockedModuleTitles,
                            incompleteLessonTitles,
                          },
                        ]}
                      />
                    );
                  })()}
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Anti-Copy Protected Dual-Tier Study Material Reader */}
      {viewerState && (
        <SecureContentViewer
          drmPayload={viewerState.drmPayload}
          loading={viewerState.loading}
          error={viewerState.error}
          materialTitle={viewerState.title}
          materialCode={viewerState.materialCode}
          openedFromOfflineVault={viewerState.openedFromOfflineVault}
          savingToVault={savingVaultMaterialId === viewerState.materialId}
          savedInVault={offlineVaultItems.some(
            (v) => v.materialId === viewerState.materialId
          )}
          onSaveToOfflineVault={() =>
            void handleSaveMaterialToOfflineVault(
              {
                id: viewerState.materialId,
                materialCode: viewerState.materialCode,
                courseId: viewerState.courseId,
                title: viewerState.title,
              },
              viewerState.drmPayload
            )
          }
          onClose={() => setViewerState(null)}
        />
      )}
    </div>
  );
}
