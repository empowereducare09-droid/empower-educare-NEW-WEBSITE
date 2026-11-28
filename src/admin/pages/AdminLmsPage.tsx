import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  GraduationCap,
  Headphones,
  Layers,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { SecureContentViewer } from '../../components/lms/SecureContentViewer';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi } from '../services/adminApi';
import {
  LMS_ASSIGNMENT_SUBMISSION_STATUSES,
  LMS_LESSON_CONTENT_TYPES,
  LMS_LICENSE_TIERS,
  LMS_STUDY_MATERIAL_RESOURCE_TYPES,
  type AdminLmsCourseCurriculumDto,
  type LmsAssignmentSubmissionDto,
  type LmsAssignmentSubmissionStatus,
  type LmsCourseOverviewItemDto,
  type LmsDrmContentTokenDto,
  type LmsGradingStatus,
  type LmsLessonContentType,
  type LmsLessonDto,
  type LmsLicenseTier,
  type LmsModuleDto,
  type LmsStudyMaterialDto,
  type LmsStudyMaterialResourceType,
} from '../types';
import {
  validateVideoEmbedUrlClient,
  validateViewOnlyMaterialUrlClient,
} from '../../utils/lmsUrlGuard';

import { formatDateTime } from '../utils/formatDateTime';

type StudioTab = 'curriculum' | 'materials' | 'grading';

function buildAdminWatermarkPreviewPayload(
  material: LmsStudyMaterialDto,
  courseTitle: string,
  previewTier: LmsLicenseTier
): LmsDrmContentTokenDto {
  const now = new Date();
  const timestampIst = formatDateTime(now.toISOString());
  const isPartner = previewTier === 'FRANCHISEE_PARTNER';
  const allowAuthorizedPrint = isPartner ? true : false;
  const holderName = isPartner
    ? 'Varanasi Authorized Training Centre (Preview)'
    : 'Aarav Sharma (Student Preview)';
  const holderId = isPartner ? 'FRN-VNS-014' : 'STU-2026-0001';
  const maskedMobile = isPartner ? '+91-XXXXXX8821' : '+91-XXXXXX4510';
  const partnerInstituteName = isPartner
    ? 'Empower Educare Franchisee Partner — Sigra Centre'
    : null;
  const licensedTerritory = isPartner ? 'Varanasi District (UP-East)' : null;
  const noticeText = isPartner
    ? 'AUTHORIZED FRANCHISEE PARTNER COPY — LICENSED FOR CLASSROOM DELIVERY ONLY — NO REDISTRIBUTION'
    : 'STRICTLY FOR PERSONAL USE — DO NOT FORWARD OR SHARE — EMPOWER EDUCARE IP';

  return {
    contentToken: `admin-preview.${material.materialCode}.${previewTier.toLowerCase()}`,
    streamRef: `drm://empower-educare.internal/preview/${material.materialCode}`,
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 15 * 60 * 1000).toISOString(),
    licensePolicy: {
      licenseTier: previewTier,
      allowOfflineVault: material.allowOfflineVault,
      allowAuthorizedPrint,
      maxDevices: material.maxDevices,
      activeDeviceCount: 1,
    },
    watermark: {
      licenseTier: previewTier,
      holderName,
      holderId,
      maskedMobile,
      partnerInstituteName,
      licensedTerritory,
      timestampIst,
      noticeText,
      watermarkLinePrimary: isPartner
        ? `${partnerInstituteName} | ${holderId} | ${licensedTerritory}`
        : `${holderName} | ${holderId} | ${maskedMobile}`,
      watermarkLineSecondary: `${noticeText} • ${timestampIst}`,
    },
    vaultWrapping: {
      algorithm: 'AES-GCM',
      keyLengthBits: 256,
      kdf: 'PBKDF2-SHA256',
      iterations: 120000,
      keyId: `preview-key-${material.materialCode}`,
      saltBase64: 'ZW1wb3dlci1lZHVjYXJlLXByZXZpZXctc2FsdA==',
      vaultExpiresAt: new Date(
        now.getTime() + 30 * 24 * 60 * 60 * 1000
      ).toISOString(),
    },
    protectedDocument: {
      materialId: material.id,
      materialCode: material.materialCode,
      courseTitle,
      moduleTitle: material.moduleTitle,
      title: material.title,
      resourceType: material.resourceType,
      versionLabel: material.versionLabel,
      totalPages: 2,
      pages: [
        {
          pageNumber: 1,
          heading: `${material.title} — Protected Reader Preview`,
          sections: [
            `Course: ${courseTitle}${material.moduleTitle ? ` · ${material.moduleTitle}` : ''}`,
            `Material Code: ${material.materialCode} (${material.resourceType} · ${material.versionLabel})`,
            isPartner
              ? 'Tier 2 Franchisee Partner Mode: Forensic watermark displays Partner Institute Name, Franchisee ID, Territory, and live IST timestamp. Controlled watermarked print is permitted when enabled.'
              : 'Tier 1 Student / Individual Mode: Zero-Forward Read-Only Canvas with live IST forensic watermark. Download, copy, print, and forwarding are strictly blocked.',
            'Raw source storage URLs (including Google Drive or origin file endpoints) are never exposed to client browsers.',
          ],
          keyTakeaway: isPartner
            ? 'Partner Print & Classroom Display are forensically stamped to the licensed institute.'
            : 'Students may study online or inside the AES-GCM-256 Encrypted Offline Vault on up to 2 registered devices.',
        },
        {
          pageNumber: 2,
          heading: 'DRM Policy & Governance Summary',
          sections: [
            `Configured License Tier: ${material.licenseTier === 'FRANCHISEE_PARTNER' ? 'Tier 2 — Franchisee Partner' : 'Tier 1 — Student / Individual'}`,
            `Encrypted Offline Vault (IndexedDB AES-GCM-256): ${material.allowOfflineVault ? 'Enabled (auto-expires & purges on revocation)' : 'Disabled (online stream only)'}`,
            `Authorized Watermarked Print: ${material.allowAuthorizedPrint && material.licenseTier === 'FRANCHISEE_PARTNER' ? 'Enabled for Partner License' : 'Strictly Disabled'}`,
            `Registered Device Binding Cap: Up to ${material.maxDevices} devices per learner account (resettable by Admin upon verified device change).`,
          ],
          keyTakeaway:
            'Toggle between Tier 1 and Tier 2 in the header bar above to inspect how both watermark overlays behave.',
        },
      ],
    },
  };
}

export function AdminLmsPage() {
  const { hasPermission } = useAdminAuth();
  const canManageContent = hasPermission('lms.content.manage');
  const canManageMaterials = hasPermission('materials.manage');
  const canGradeAssignments = hasPermission('lms.assignments.grade');

  const [courses, setCourses] = useState<readonly LmsCourseOverviewItemDto[]>([]);
  const [courseSearch, setCourseSearch] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [curriculum, setCurriculum] =
    useState<AdminLmsCourseCurriculumDto | null>(null);
  const [submissions, setSubmissions] = useState<
    readonly LmsAssignmentSubmissionDto[]
  >([]);
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState<
    LmsAssignmentSubmissionStatus | ''
  >('');
  const [submissionSearch, setSubmissionSearch] = useState('');

  const [activeTab, setActiveTab] = useState<StudioTab>('curriculum');
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingCurriculum, setLoadingCurriculum] = useState(false);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Modals
  const [showCreateModule, setShowCreateModule] = useState(false);
  const [moduleForm, setModuleForm] = useState({
    moduleNumber: '1',
    title: '',
    description: '',
    isPublished: true,
  });

  const [addLessonTargetModule, setAddLessonTargetModule] =
    useState<LmsModuleDto | null>(null);
  const [lessonForm, setLessonForm] = useState({
    lessonNumber: '1',
    title: '',
    contentType: 'VIDEO' as LmsLessonContentType,
    durationMinutes: '20',
    videoEmbedUrl: '',
    summary: '',
    bodyMarkdown: '',
    isPreview: false,
    isPublished: true,
  });

  const [showCreateMaterial, setShowCreateMaterial] = useState(false);
  const [materialCategoryFilter, setMaterialCategoryFilter] = useState<
    'ALL' | 'EBOOKS' | 'PPTS' | 'AUDIO'
  >('ALL');
  const [materialForm, setMaterialForm] = useState({
    moduleId: '',
    title: '',
    resourceType: 'EBOOK' as LmsStudyMaterialResourceType,
    viewOnlyUrl: '',
    versionLabel: 'v1.0',
    durationMinutes: '',
    topicNotes: '',
    licenseTier: 'STUDENT_INDIVIDUAL' as LmsLicenseTier,
    allowOfflineVault: true,
    allowAuthorizedPrint: false,
    maxDevices: '2',
    isActive: true,
  });
  const [materialUrlError, setMaterialUrlError] = useState<string | null>(null);
  const [previewDrmMaterial, setPreviewDrmMaterial] = useState<{
    material: LmsStudyMaterialDto;
    tier: LmsLicenseTier;
  } | null>(null);

  const [showCreateAssignment, setShowCreateAssignment] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({
    moduleId: '',
    title: '',
    instructions: '',
    maxMarks: '100',
    passingMarks: '40',
    dueDaysFromEnrolment: '14',
    isPublished: true,
  });

  const [gradingTarget, setGradingTarget] =
    useState<LmsAssignmentSubmissionDto | null>(null);
  const [gradingForm, setGradingForm] = useState({
    status: 'GRADED' as LmsGradingStatus,
    marksAwarded: '',
    facultyFeedback: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // Edit Modals
  const [editingModule, setEditingModule] = useState<LmsModuleDto | null>(null);
  const [editModuleForm, setEditModuleForm] = useState({
    moduleNumber: '1',
    title: '',
    description: '',
    isPublished: true,
  });

  const [editingLesson, setEditingLesson] = useState<LmsLessonDto | null>(null);
  const [editLessonForm, setEditLessonForm] = useState({
    lessonNumber: '1',
    title: '',
    contentType: 'VIDEO' as LmsLessonContentType,
    durationMinutes: '20',
    videoEmbedUrl: '',
    summary: '',
    bodyMarkdown: '',
    isPreview: false,
    isPublished: true,
  });

  const [editingMaterial, setEditingMaterial] =
    useState<LmsStudyMaterialDto | null>(null);
  const [editMaterialForm, setEditMaterialForm] = useState({
    moduleId: '',
    title: '',
    resourceType: 'EBOOK' as LmsStudyMaterialResourceType,
    viewOnlyUrl: '',
    versionLabel: 'v1.0',
    durationMinutes: '',
    topicNotes: '',
    licenseTier: 'STUDENT_INDIVIDUAL' as LmsLicenseTier,
    allowOfflineVault: true,
    allowAuthorizedPrint: false,
    maxDevices: '2',
    isActive: true,
  });
  const [editMaterialUrlError, setEditMaterialUrlError] = useState<
    string | null
  >(null);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await adminApi.listAdminLmsCourses({
        page: 1,
        pageSize: 50,
      });
      setCourses(res.items);
      setSelectedCourseId((prev) => {
        if (prev && res.items.some((c) => c.courseId === prev)) return prev;
        return (
          res.items.find((c) => c.moduleCount > 0)?.courseId ??
          res.items[0]?.courseId ??
          ''
        );
      });
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to load LMS courses.'
      );
    } finally {
      setLoadingCourses(false);
    }
  }, []);

  const loadCurriculum = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoadingCurriculum(true);
    try {
      const res = await adminApi.getAdminLmsCourseCurriculum(courseId);
      setCurriculum(res.curriculum);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to load course curriculum.'
      );
    } finally {
      setLoadingCurriculum(false);
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoadingSubmissions(true);
    try {
      const res = await adminApi.listLmsSubmissions({
        page: 1,
        pageSize: 50,
        status: submissionStatusFilter || undefined,
        search: submissionSearch.trim() || undefined,
      });
      setSubmissions(res.items);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Failed to load assignment submissions.'
      );
    } finally {
      setLoadingSubmissions(false);
    }
  }, [submissionStatusFilter, submissionSearch]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (selectedCourseId) {
      void loadCurriculum(selectedCourseId);
    }
  }, [selectedCourseId, loadCurriculum]);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.courseTitle.toLowerCase().includes(q) ||
        c.courseCode.toLowerCase().includes(q) ||
        c.courseSlug.toLowerCase().includes(q)
    );
  }, [courses, courseSearch]);

  const totals = useMemo(() => {
    return courses.reduce(
      (acc, c) => ({
        modules: acc.modules + c.moduleCount,
        publishedLessons: acc.publishedLessons + c.publishedLessonCount,
        materials: acc.materials + c.materialCount,
        pendingSubmissions: acc.pendingSubmissions + c.pendingSubmissionsCount,
      }),
      { modules: 0, publishedLessons: 0, materials: 0, pendingSubmissions: 0 }
    );
  }, [courses]);

  const openCreateModuleModal = () => {
    const nextNum =
      curriculum && curriculum.modules.length > 0
        ? Math.max(...curriculum.modules.map((m) => m.moduleNumber)) + 1
        : 1;
    setModuleForm({
      moduleNumber: String(nextNum),
      title: '',
      description: '',
      isPublished: true,
    });
    setShowCreateModule(true);
  };

  const handleCreateModule = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCourseId) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setSubmitting(true);
    try {
      const res = await adminApi.createLmsModule(selectedCourseId, {
        moduleNumber: Number(moduleForm.moduleNumber),
        title: moduleForm.title.trim(),
        description: moduleForm.description.trim() || null,
        isPublished: moduleForm.isPublished,
      });
      setShowCreateModule(false);
      setSuccessBanner(
        `Module ${res.module.moduleNumber}: "${res.module.title}" created successfully.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to create module.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleModulePublish = async (mod: LmsModuleDto) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      await adminApi.updateLmsModule(mod.id, { isPublished: !mod.isPublished });
      setSuccessBanner(
        `Module "${mod.title}" ${!mod.isPublished ? 'published' : 'moved to draft'}.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to update module.'
      );
    }
  };

  const openAddLessonModal = (mod: LmsModuleDto) => {
    const nextNum =
      mod.lessons.length > 0
        ? Math.max(...mod.lessons.map((l) => l.lessonNumber)) + 1
        : 1;
    setLessonForm({
      lessonNumber: String(nextNum),
      title: '',
      contentType: 'READING',
      durationMinutes: '20',
      videoEmbedUrl: '',
      summary: '',
      bodyMarkdown: '',
      isPreview: false,
      isPublished: true,
    });
    setAddLessonTargetModule(mod);
  };

  const handleCreateLesson = async (event: FormEvent) => {
    event.preventDefault();
    if (!addLessonTargetModule) return;
    setErrorBanner(null);
    setSuccessBanner(null);

    if (lessonForm.videoEmbedUrl.trim()) {
      const check = validateVideoEmbedUrlClient(lessonForm.videoEmbedUrl);
      if (!check.valid) {
        setErrorBanner(check.reason ?? 'Invalid video embed URL.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await adminApi.createLmsLesson(addLessonTargetModule.id, {
        lessonNumber: Number(lessonForm.lessonNumber),
        title: lessonForm.title.trim(),
        contentType: lessonForm.contentType,
        durationMinutes: Number(lessonForm.durationMinutes) || 15,
        videoEmbedUrl: lessonForm.videoEmbedUrl.trim() || null,
        summary: lessonForm.summary.trim() || null,
        bodyMarkdown: lessonForm.bodyMarkdown.trim() || null,
        isPreview: lessonForm.isPreview,
        isPublished: lessonForm.isPublished,
      });
      setAddLessonTargetModule(null);
      setSuccessBanner(`Lesson "${res.lesson.title}" added successfully.`);
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to create lesson.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLessonPublish = async (
    lessonId: string,
    currentlyPublished: boolean,
    title: string
  ) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      await adminApi.updateLmsLesson(lessonId, {
        isPublished: !currentlyPublished,
      });
      setSuccessBanner(
        `Lesson "${title}" ${!currentlyPublished ? 'published to Student Portal' : 'unpublished'}.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to update lesson.'
      );
    }
  };

  const handleCreateMaterial = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCourseId) return;
    setMaterialUrlError(null);
    setErrorBanner(null);
    setSuccessBanner(null);

    const urlCheck = validateViewOnlyMaterialUrlClient(
      materialForm.viewOnlyUrl,
      materialForm.resourceType
    );
    if (!urlCheck.valid) {
      setMaterialUrlError(
        urlCheck.reason ?? 'Invalid view-only study material URL.'
      );
      return;
    }

    const parsedDuration = materialForm.durationMinutes.trim()
      ? Number(materialForm.durationMinutes)
      : null;

    setSubmitting(true);
    try {
      const res = await adminApi.createLmsStudyMaterial(selectedCourseId, {
        moduleId: materialForm.moduleId || null,
        title: materialForm.title.trim(),
        resourceType: materialForm.resourceType,
        viewOnlyUrl: materialForm.viewOnlyUrl.trim(),
        versionLabel: materialForm.versionLabel.trim() || 'v1.0',
        durationMinutes:
          parsedDuration && Number.isFinite(parsedDuration) && parsedDuration > 0
            ? Math.round(parsedDuration)
            : null,
        topicNotes: materialForm.topicNotes.trim() || null,
        licenseTier: materialForm.licenseTier,
        allowOfflineVault: materialForm.allowOfflineVault,
        allowAuthorizedPrint:
          materialForm.licenseTier === 'FRANCHISEE_PARTNER'
            ? materialForm.allowAuthorizedPrint
            : false,
        maxDevices: Math.min(
          10,
          Math.max(1, Number(materialForm.maxDevices) || 2)
        ),
        isActive: materialForm.isActive,
      });
      setShowCreateMaterial(false);
      setMaterialForm({
        moduleId: '',
        title: '',
        resourceType: 'EBOOK',
        viewOnlyUrl: '',
        versionLabel: 'v1.0',
        durationMinutes: '',
        topicNotes: '',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: '2',
        isActive: true,
      });
      setSuccessBanner(
        `View-Only Material ${res.material.materialCode} ("${res.material.title}") published.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setMaterialUrlError(
        err instanceof Error ? err.message : 'Unable to create study material.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAudioFileUpload = (
    file: File | null,
    target: 'create' | 'edit'
  ) => {
    if (!file) return;
    const setErr = target === 'create' ? setMaterialUrlError : setEditMaterialUrlError;
    setErr(null);
    if (!file.type.startsWith('audio/')) {
      setErr('Please upload a valid audio file (.mp3, .wav, .m4a, .ogg, .aac).');
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      setErr(
        'Direct browser audio uploads must be under 3.5 MB for local preview storage. For larger NotebookLM audio files, paste an HTTPS or /audio/... stream URL instead.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setErr('Unable to read the selected audio file.');
        return;
      }
      if (target === 'create') {
        setMaterialForm((prev) => ({
          ...prev,
          resourceType: 'AUDIO',
          viewOnlyUrl: dataUrl,
          title:
            prev.title.trim() ||
            file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        }));
      } else {
        setEditMaterialForm((prev) => ({
          ...prev,
          resourceType: 'AUDIO',
          viewOnlyUrl: dataUrl,
        }));
      }
    };
    reader.onerror = () => {
      setErr('Unable to read the selected audio file.');
    };
    reader.readAsDataURL(file);
  };

  const handleToggleMaterialActive = async (
    materialId: string,
    isActive: boolean,
    code: string
  ) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      await adminApi.updateLmsStudyMaterial(materialId, {
        isActive: !isActive,
      });
      setSuccessBanner(
        `Material ${code} ${!isActive ? 'activated' : 'deactivated'}.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to update study material.'
      );
    }
  };

  const handleCreateAssignment = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCourseId) return;
    setErrorBanner(null);
    setSuccessBanner(null);

    const maxMarks = Number(assignmentForm.maxMarks);
    const passingMarks = Number(assignmentForm.passingMarks);
    if (passingMarks > maxMarks) {
      setErrorBanner('Passing marks cannot exceed maximum marks.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.createLmsAssignment(selectedCourseId, {
        moduleId: assignmentForm.moduleId || null,
        title: assignmentForm.title.trim(),
        instructions: assignmentForm.instructions.trim(),
        maxMarks,
        passingMarks,
        dueDaysFromEnrolment: assignmentForm.dueDaysFromEnrolment
          ? Number(assignmentForm.dueDaysFromEnrolment)
          : null,
        isPublished: assignmentForm.isPublished,
      });
      setShowCreateAssignment(false);
      setAssignmentForm({
        moduleId: '',
        title: '',
        instructions: '',
        maxMarks: '100',
        passingMarks: '40',
        dueDaysFromEnrolment: '14',
        isPublished: true,
      });
      setSuccessBanner(
        `Assignment ${res.assignment.assignmentCode} ("${res.assignment.title}") created.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to create assignment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openGradeModal = (sub: LmsAssignmentSubmissionDto) => {
    setGradingTarget(sub);
    setGradingForm({
      status:
        sub.status === 'RESUBMIT_REQUIRED' ? 'RESUBMIT_REQUIRED' : 'GRADED',
      marksAwarded:
        sub.marksAwarded !== null ? String(sub.marksAwarded) : String(sub.passingMarks),
      facultyFeedback: sub.facultyFeedback ?? '',
    });
  };

  const handleGradeSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!gradingTarget) return;
    setErrorBanner(null);
    setSuccessBanner(null);

    const marksNum =
      gradingForm.status === 'GRADED' ? Number(gradingForm.marksAwarded) : null;
    if (
      gradingForm.status === 'GRADED' &&
      (marksNum === null ||
        Number.isNaN(marksNum) ||
        marksNum < 0 ||
        marksNum > gradingTarget.maxMarks)
    ) {
      setErrorBanner(
        `Marks awarded must be between 0 and ${gradingTarget.maxMarks}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.gradeLmsSubmission(gradingTarget.id, {
        status: gradingForm.status,
        marksAwarded: marksNum,
        facultyFeedback: gradingForm.facultyFeedback.trim(),
      });
      setGradingTarget(null);
      setSuccessBanner(
        `Submission by ${res.submission.studentName} (${res.submission.assignmentCode}) updated to ${res.submission.status}.`
      );
      await Promise.all([
        loadSubmissions(),
        loadCourses(),
        selectedCourseId ? loadCurriculum(selectedCourseId) : Promise.resolve(),
      ]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to save evaluation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModuleModal = (mod: LmsModuleDto) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    setEditModuleForm({
      moduleNumber: String(mod.moduleNumber),
      title: mod.title,
      description: mod.description ?? '',
      isPublished: mod.isPublished,
    });
    setEditingModule(mod);
  };

  const handleUpdateModule = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingModule) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setSubmitting(true);
    try {
      const res = await adminApi.updateLmsModule(editingModule.id, {
        moduleNumber: Number(editModuleForm.moduleNumber),
        title: editModuleForm.title.trim(),
        description: editModuleForm.description.trim() || null,
        isPublished: editModuleForm.isPublished,
      });
      setEditingModule(null);
      setSuccessBanner(
        `Module ${res.module.moduleNumber}: "${res.module.title}" updated successfully.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to update module.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditLessonModal = (les: LmsLessonDto) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    setEditLessonForm({
      lessonNumber: String(les.lessonNumber),
      title: les.title,
      contentType: les.contentType,
      durationMinutes: String(les.durationMinutes),
      videoEmbedUrl: les.videoEmbedUrl ?? '',
      summary: les.summary ?? '',
      bodyMarkdown: les.bodyMarkdown ?? '',
      isPreview: les.isPreview,
      isPublished: les.isPublished,
    });
    setEditingLesson(les);
  };

  const handleUpdateLesson = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingLesson) return;
    setErrorBanner(null);
    setSuccessBanner(null);

    if (editLessonForm.videoEmbedUrl.trim()) {
      const check = validateVideoEmbedUrlClient(editLessonForm.videoEmbedUrl);
      if (!check.valid) {
        setErrorBanner(check.reason ?? 'Invalid video embed URL.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await adminApi.updateLmsLesson(editingLesson.id, {
        lessonNumber: Number(editLessonForm.lessonNumber),
        title: editLessonForm.title.trim(),
        contentType: editLessonForm.contentType,
        durationMinutes: Number(editLessonForm.durationMinutes) || 15,
        videoEmbedUrl: editLessonForm.videoEmbedUrl.trim() || null,
        summary: editLessonForm.summary.trim() || null,
        bodyMarkdown: editLessonForm.bodyMarkdown.trim() || null,
        isPreview: editLessonForm.isPreview,
        isPublished: editLessonForm.isPublished,
      });
      setEditingLesson(null);
      setSuccessBanner(`Lesson "${res.lesson.title}" updated successfully.`);
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to update lesson.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditMaterialModal = (mat: LmsStudyMaterialDto) => {
    setEditMaterialUrlError(null);
    setErrorBanner(null);
    setSuccessBanner(null);
    setEditMaterialForm({
      moduleId: mat.moduleId ?? '',
      title: mat.title,
      resourceType: mat.resourceType,
      viewOnlyUrl: mat.viewOnlyUrl,
      versionLabel: mat.versionLabel,
      durationMinutes: mat.durationMinutes ? String(mat.durationMinutes) : '',
      topicNotes: mat.topicNotes ?? '',
      licenseTier: mat.licenseTier ?? 'STUDENT_INDIVIDUAL',
      allowOfflineVault: mat.allowOfflineVault ?? true,
      allowAuthorizedPrint:
        mat.licenseTier === 'FRANCHISEE_PARTNER'
          ? Boolean(mat.allowAuthorizedPrint)
          : false,
      maxDevices: String(mat.maxDevices ?? 2),
      isActive: mat.isActive,
    });
    setEditingMaterial(mat);
  };

  const handleUpdateMaterial = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingMaterial) return;
    setEditMaterialUrlError(null);
    setErrorBanner(null);
    setSuccessBanner(null);

    const urlCheck = validateViewOnlyMaterialUrlClient(
      editMaterialForm.viewOnlyUrl,
      editMaterialForm.resourceType
    );
    if (!urlCheck.valid) {
      setEditMaterialUrlError(
        urlCheck.reason ?? 'Invalid view-only study material URL.'
      );
      return;
    }

    const parsedDuration = editMaterialForm.durationMinutes.trim()
      ? Number(editMaterialForm.durationMinutes)
      : null;

    setSubmitting(true);
    try {
      const res = await adminApi.updateLmsStudyMaterial(editingMaterial.id, {
        moduleId: editMaterialForm.moduleId || null,
        title: editMaterialForm.title.trim(),
        resourceType: editMaterialForm.resourceType,
        viewOnlyUrl: editMaterialForm.viewOnlyUrl.trim(),
        versionLabel: editMaterialForm.versionLabel.trim() || 'v1.0',
        durationMinutes:
          parsedDuration && Number.isFinite(parsedDuration) && parsedDuration > 0
            ? Math.round(parsedDuration)
            : null,
        topicNotes: editMaterialForm.topicNotes.trim() || null,
        licenseTier: editMaterialForm.licenseTier,
        allowOfflineVault: editMaterialForm.allowOfflineVault,
        allowAuthorizedPrint:
          editMaterialForm.licenseTier === 'FRANCHISEE_PARTNER'
            ? editMaterialForm.allowAuthorizedPrint
            : false,
        maxDevices: Math.min(
          10,
          Math.max(1, Number(editMaterialForm.maxDevices) || 2)
        ),
        isActive: editMaterialForm.isActive,
      });
      setEditingMaterial(null);
      setSuccessBanner(
        `View-Only Material ${res.material.materialCode} ("${res.material.title}") updated.`
      );
      await Promise.all([loadCurriculum(selectedCourseId), loadCourses()]);
    } catch (err) {
      setEditMaterialUrlError(
        err instanceof Error ? err.message : 'Unable to update study material.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
            Phase 6.0 · Student LMS & Content Governance
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">
            LMS Content Studio & Faculty Grading Queue
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Author course modules, lessons, view-only study materials (MAT), and evaluate student assignment submissions across all 20 official Empower Educare courses.
          </p>
        </div>
      </div>

      {/* Banners */}
      {successBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            aria-label="Dismiss success banner"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error banner"
            className="text-red-700 hover:text-red-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
            <span>Official LMS Courses</span>
            <GraduationCap className="h-4 w-4 text-[#174A85]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {courses.length}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {totals.modules} authored modules
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
            <span>Published Lessons</span>
            <Video className="h-4 w-4 text-[#F97316]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {totals.publishedLessons}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Visible to actively enrolled learners
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
            <span>View-Only Study Materials</span>
            <Lock className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {totals.materials}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Protected URL policy enforced
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
            <span>Pending Grading Queue</span>
            <ClipboardCheck className="h-4 w-4 text-[#174A85]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1F3A]">
            {totals.pendingSubmissions}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Awaiting faculty evaluation
          </p>
        </div>
      </div>

      {/* Course Selector Bar */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex-1 max-w-md">
            <label
              htmlFor="lms-course-select"
              className="block text-xs font-semibold text-[#0B1F3A]"
            >
              Active Course in LMS Studio ({courses.length} Official Programs)
            </label>
            <select
              id="lms-course-select"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              disabled={loadingCourses}
              className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] focus:border-[#174A85] focus:outline-none"
            >
              {filteredCourses.map((c) => (
                <option key={c.courseId} value={c.courseId}>
                  {c.courseCode} — {c.courseTitle} ({c.moduleCount} modules ·{' '}
                  {c.publishedLessonCount} lessons)
                </option>
              ))}
            </select>
          </div>

          <div className="w-full md:w-64">
            <label
              htmlFor="lms-course-filter"
              className="block text-xs font-semibold text-[#64748B]"
            >
              Filter Courses
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#94A3B8]" />
              <input
                id="lms-course-filter"
                type="text"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Search 20 courses..."
                className="w-full rounded-md border border-[#CBD5E1] bg-white pl-8 pr-3 py-2 text-xs text-[#102A43] focus:border-[#174A85] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Studio Section Tabs */}
        <div
          role="tablist"
          aria-label="LMS Studio Tabs"
          className="flex flex-wrap gap-2 border-t border-[#F1F5F9] pt-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'curriculum'}
            onClick={() => setActiveTab('curriculum')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === 'curriculum'
                ? 'bg-[#0B1F3A] text-white'
                : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>
              Curriculum Builder ({curriculum?.modules.length ?? 0} Modules)
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'materials'}
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === 'materials'
                ? 'bg-[#0B1F3A] text-white'
                : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              View-Only Study Materials (
              {curriculum?.studyMaterials.length ?? 0})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grading'}
            onClick={() => setActiveTab('grading')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === 'grading'
                ? 'bg-[#0B1F3A] text-white'
                : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>
              Assignments & Grading Queue ({submissions.length})
            </span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: CURRICULUM BUILDER (MODULES & LESSONS)
         ===================================================================== */}
      {activeTab === 'curriculum' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0B1F3A]">
                {curriculum
                  ? `${curriculum.courseCode} · ${curriculum.courseTitle}`
                  : 'Select a Course'}
              </h3>
              <p className="text-xs text-[#64748B]">
                Only published modules and lessons appear in the Student Learning Portal.
              </p>
            </div>
            {canManageContent && (
              <button
                type="button"
                onClick={openCreateModuleModal}
                disabled={!selectedCourseId || loadingCurriculum || !curriculum}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>Create Module</span>
              </button>
            )}
          </div>

          {loadingCurriculum ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
              Loading course curriculum…
            </div>
          ) : !curriculum || curriculum.modules.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-10 text-center space-y-2">
              <BookOpen className="mx-auto h-7 w-7 text-[#94A3B8]" />
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No LMS modules authored for this course yet
              </p>
              <p className="text-xs text-[#64748B]">
                Create Module 1 to start structuring video lectures, reading notes, and practical labs.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {curriculum.modules.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#174A85]">
                          MODULE {mod.moduleNumber}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            mod.isPublished
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {mod.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </div>
                      <h4 className="mt-0.5 text-sm font-bold text-[#0B1F3A]">
                        {mod.title}
                      </h4>
                      {mod.description && (
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          {mod.description}
                        </p>
                      )}
                    </div>

                    {canManageContent && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModuleModal(mod)}
                          aria-label={`Edit module ${mod.title}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleModulePublish(mod)}
                          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          {mod.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddLessonModal(mod)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Lesson</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {mod.lessons.length === 0 ? (
                    <p className="p-4 text-xs text-[#64748B]">
                      No lessons in this module yet. Click “Add Lesson” to publish learning content.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F1F5F9]">
                      {mod.lessons.map((les) => (
                        <div
                          key={les.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono font-bold text-[#174A85]">
                                {mod.moduleNumber}.{les.lessonNumber}
                              </span>
                              <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-semibold text-[#174A85]">
                                {les.contentType}
                              </span>
                              <span className="text-[#64748B]">
                                {les.durationMinutes} min
                              </span>
                              {les.isPreview && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 border border-amber-200">
                                  Preview
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-[#0B1F3A]">
                              {les.title}
                            </p>
                            {les.summary && (
                              <p className="text-xs text-[#64748B] line-clamp-1">
                                {les.summary}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                les.isPublished
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {les.isPublished ? 'Published' : 'Draft'}
                            </span>
                            {canManageContent && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditLessonModal(les)}
                                  aria-label={`Edit lesson ${les.title}`}
                                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                                >
                                  <Pencil
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleToggleLessonPublish(
                                      les.id,
                                      les.isPublished,
                                      les.title
                                    )
                                  }
                                  className="rounded border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                                >
                                  {les.isPublished ? 'Unpublish' : 'Publish'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: VIEW-ONLY STUDY MATERIALS (MAT-...)
         ===================================================================== */}
      {activeTab === 'materials' && (() => {
        const allMaterials = curriculum?.studyMaterials ?? [];
        const ebookCount = allMaterials.filter(
          (m) =>
            m.resourceType === 'EBOOK' ||
            m.resourceType === 'PDF_NOTES' ||
            m.resourceType === 'WORKBOOK'
        ).length;
        const pptCount = allMaterials.filter(
          (m) => m.resourceType === 'SLIDES'
        ).length;
        const audioCount = allMaterials.filter(
          (m) => m.resourceType === 'AUDIO'
        ).length;
        const filteredMaterials =
          materialCategoryFilter === 'EBOOKS'
            ? allMaterials.filter(
                (m) =>
                  m.resourceType === 'EBOOK' ||
                  m.resourceType === 'PDF_NOTES' ||
                  m.resourceType === 'WORKBOOK'
              )
            : materialCategoryFilter === 'PPTS'
              ? allMaterials.filter((m) => m.resourceType === 'SLIDES')
              : materialCategoryFilter === 'AUDIO'
                ? allMaterials.filter((m) => m.resourceType === 'AUDIO')
                : allMaterials;

        return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0B1F3A]">
                View-Only Study Materials &amp; NotebookLM Audio ({curriculum?.courseTitle ?? '—'})
              </h3>
              <p className="text-xs text-[#64748B]">
                Manage E-Books, PDFs, PPTs, and NotebookLM Topic Audio lessons. Raw public Google Drive folder links, `export=download` URLs, and unsafe schemes are blocked automatically.
              </p>
            </div>
            {canManageMaterials && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMaterialUrlError(null);
                    setMaterialForm((p) => ({
                      ...p,
                      resourceType: 'AUDIO',
                      versionLabel: 'v1.0',
                    }));
                    setShowCreateMaterial(true);
                  }}
                  disabled={!selectedCourseId}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-50"
                >
                  <Headphones className="h-4 w-4" />
                  <span>Add Audio Lesson</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMaterialUrlError(null);
                    setShowCreateMaterial(true);
                  }}
                  disabled={!selectedCourseId}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add View-Only Material</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL' as const, label: `All (${allMaterials.length})` },
                { id: 'EBOOKS' as const, label: `E-Books & PDFs (${ebookCount})` },
                { id: 'PPTS' as const, label: `PPTs (${pptCount})` },
                { id: 'AUDIO' as const, label: `Audio — NotebookLM (${audioCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMaterialCategoryFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  materialCategoryFilter === tab.id
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              Allowed URLs: internal controlled `/viewer/...`, `/materials/...`, `/audio/...` paths, HTTPS preview/audio streams, direct NotebookLM audio uploads (`.mp3`/`.wav`/`.m4a`/`.ogg`), or single-file `https://drive.google.com/file/d/&lt;id&gt;/preview` links.
            </span>
          </div>

          {!curriculum || filteredMaterials.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-10 text-center text-sm text-[#64748B]">
              No study materials found in this category yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                <thead className="bg-[#F8FAFC] font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Material Title & Module</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">DRM Policy &amp; Vault</th>
                    <th className="px-4 py-3">Endpoint / Audio</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredMaterials.map((mat) => {
                    const isPartner = mat.licenseTier === 'FRANCHISEE_PARTNER';
                    const isAudio = mat.resourceType === 'AUDIO';
                    return (
                      <tr key={mat.id}>
                        <td className="px-4 py-3 font-mono font-bold text-[#174A85]">
                          {mat.materialCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1F3A]">
                            {mat.title}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {mat.moduleTitle ?? 'Course-wide resource'} ·{' '}
                            {mat.versionLabel}
                            {mat.durationMinutes ? ` · ${mat.durationMinutes} min` : ''}
                          </p>
                          {mat.topicNotes && (
                            <p className="mt-0.5 text-[11px] text-[#475569] line-clamp-2">
                              {mat.topicNotes}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#334155]">
                          {isAudio ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 text-[11px] font-bold text-[#174A85]">
                              <Headphones className="h-3 w-3" />
                              AUDIO
                            </span>
                          ) : (
                            mat.resourceType
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                isPartner
                                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                                  : 'border-sky-200 bg-sky-50 text-[#174A85]'
                              }`}
                            >
                              {isPartner
                                ? 'Tier 2: Franchisee Partner'
                                : 'Tier 1: Student Zero-Forward'}
                            </span>
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {mat.allowOfflineVault
                                ? 'Offline Vault'
                                : 'Online Only'}
                            </span>
                            {isPartner && mat.allowAuthorizedPrint && (
                              <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Partner Print
                              </span>
                            )}
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                              Max {mat.maxDevices} Dev
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-[#475569] max-w-[200px] truncate">
                          {mat.viewOnlyUrl.startsWith('data:audio/')
                            ? 'Uploaded Audio (NotebookLM)'
                            : mat.viewOnlyUrl}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              mat.isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {mat.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDrmMaterial({
                                  material: mat,
                                  tier: mat.licenseTier ?? 'STUDENT_INDIVIDUAL',
                                })
                              }
                              aria-label={`Preview watermarked reader for ${mat.materialCode}`}
                              className="inline-flex items-center gap-1 rounded border border-[#174A85]/40 bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#174A85] hover:bg-[#174A85] hover:text-white cursor-pointer"
                            >
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>Preview</span>
                            </button>
                            {canManageMaterials && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditMaterialModal(mat)}
                                  aria-label={`Edit material ${mat.materialCode}`}
                                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] cursor-pointer"
                                >
                                  <Pencil
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleToggleMaterialActive(
                                      mat.id,
                                      mat.isActive,
                                      mat.materialCode
                                    )
                                  }
                                  className="rounded border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                                >
                                  {mat.isActive ? 'Deactivate' : 'Activate'}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        );
      })()}

      {/* =====================================================================
          TAB 3: ASSIGNMENTS & SUBMISSIONS GRADING QUEUE
         ===================================================================== */}
      {activeTab === 'grading' && (
        <div className="space-y-6">
          {/* Course Assignments Header */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Course Assignments ({curriculum?.courseTitle ?? '—'})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Publish graded assignments (`ASN-...`) for actively enrolled learners.
                </p>
              </div>
              {canManageContent && (
                <button
                  type="button"
                  onClick={() => setShowCreateAssignment(true)}
                  disabled={!selectedCourseId}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Assignment</span>
                </button>
              )}
            </div>

            {!curriculum || curriculum.assignments.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No assignments configured for this course yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {curriculum.assignments.map((asn) => (
                  <div
                    key={asn.id}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="font-mono text-[#174A85]">
                        {asn.assignmentCode}
                      </span>
                      <span className="text-[#475569]">
                        Max {asn.maxMarks} · Pass {asn.passingMarks}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#0B1F3A]">
                      {asn.title}
                    </p>
                    <p className="text-xs text-[#64748B] line-clamp-2">
                      {asn.instructions}
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569] pt-1">
                      {asn.submissionCount} total · {asn.pendingReviewCount}{' '}
                      pending review
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Faculty Grading Queue */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Assignment Submissions & Grading Queue
                </h3>
                <p className="text-xs text-[#64748B]">
                  Evaluate student work, record marks (enforced ≤ max marks), and send faculty feedback.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter submissions by status"
                  value={submissionStatusFilter}
                  onChange={(e) =>
                    setSubmissionStatusFilter(
                      e.target.value as LmsAssignmentSubmissionStatus | ''
                    )
                  }
                  className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                >
                  <option value="">All Statuses</option>
                  {LMS_ASSIGNMENT_SUBMISSION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Search submissions"
                  value={submissionSearch}
                  onChange={(e) => setSubmissionSearch(e.target.value)}
                  placeholder="Search student or ASN..."
                  className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
            </div>

            {loadingSubmissions ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Loading student submissions…
              </div>
            ) : submissions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                No assignment submissions match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs">
                  <thead className="bg-[#F8FAFC] font-semibold uppercase tracking-wider text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3">Assignment</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Submission Summary</th>
                      <th className="px-4 py-3">Status & Marks</th>
                      <th className="px-4 py-3 text-right">Evaluate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {submissions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="px-4 py-3">
                          <p className="font-mono font-bold text-[#174A85]">
                            {sub.assignmentCode}
                          </p>
                          <p className="font-semibold text-[#0B1F3A]">
                            {sub.assignmentTitle}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {sub.courseTitle}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1F3A]">
                            {sub.studentName}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B]">
                            {sub.studentCode}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {formatDateTime(sub.submittedAt)}
                          </p>
                        </td>
                        <td className="px-4 py-3 max-w-sm">
                          <p className="text-[#334155] line-clamp-2">
                            {sub.submissionText}
                          </p>
                          {sub.facultyFeedback && (
                            <p className="mt-1 text-[11px] text-emerald-700">
                              Feedback: {sub.facultyFeedback}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              sub.status === 'GRADED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : sub.status === 'RESUBMIT_REQUIRED'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {sub.status}
                          </span>
                          {sub.marksAwarded !== null && (
                            <p className="mt-1 font-mono font-bold text-[#0B1F3A]">
                              {sub.marksAwarded} / {sub.maxMarks}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canGradeAssignments && (
                            <button
                              type="button"
                              onClick={() => openGradeModal(sub)}
                              className="rounded-md bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer"
                            >
                              {sub.status === 'GRADED'
                                ? 'Update Grade'
                                : 'Grade Submission'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: CREATE MODULE
         ===================================================================== */}
      {showCreateModule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create LMS Course Module"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleCreateModule(e)}
            className="w-full max-w-lg rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Create Course Module
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModule(false)}
                aria-label="Close create module dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="mod-number"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Module #
                </label>
                <input
                  id="mod-number"
                  type="number"
                  min={1}
                  required
                  value={moduleForm.moduleNumber}
                  onChange={(e) =>
                    setModuleForm((p) => ({ ...p, moduleNumber: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label
                  htmlFor="mod-title"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Module Title
                </label>
                <input
                  id="mod-title"
                  type="text"
                  required
                  value={moduleForm.title}
                  onChange={(e) =>
                    setModuleForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g., TDS Returns & Payroll Compliance"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="mod-desc"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Description
              </label>
              <textarea
                id="mod-desc"
                rows={2}
                value={moduleForm.description}
                onChange={(e) =>
                  setModuleForm((p) => ({ ...p, description: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
              <input
                type="checkbox"
                checked={moduleForm.isPublished}
                onChange={(e) =>
                  setModuleForm((p) => ({
                    ...p,
                    isPublished: e.target.checked,
                  }))
                }
              />
              Publish immediately to Student Portal
            </label>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setShowCreateModule(false)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Module'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: ADD LESSON
         ===================================================================== */}
      {addLessonTargetModule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Lesson to Module"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleCreateLesson(e)}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#174A85]">
                  Module {addLessonTargetModule.moduleNumber} ·{' '}
                  {addLessonTargetModule.title}
                </p>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Add New Lesson
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddLessonTargetModule(null)}
                aria-label="Close add lesson dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="les-num"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Lesson #
                </label>
                <input
                  id="les-num"
                  type="number"
                  min={1}
                  required
                  value={lessonForm.lessonNumber}
                  onChange={(e) =>
                    setLessonForm((p) => ({
                      ...p,
                      lessonNumber: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label
                  htmlFor="les-title"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Lesson Title
                </label>
                <input
                  id="les-title"
                  type="text"
                  required
                  value={lessonForm.title}
                  onChange={(e) =>
                    setLessonForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g., Form 26Q Quarterly TDS Filing Lab"
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="les-type"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Content Type
                </label>
                <select
                  id="les-type"
                  value={lessonForm.contentType}
                  onChange={(e) =>
                    setLessonForm((p) => ({
                      ...p,
                      contentType: e.target.value as LmsLessonContentType,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                >
                  {LMS_LESSON_CONTENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="les-duration"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Duration (Minutes)
                </label>
                <input
                  id="les-duration"
                  type="number"
                  min={1}
                  required
                  value={lessonForm.durationMinutes}
                  onChange={(e) =>
                    setLessonForm((p) => ({
                      ...p,
                      durationMinutes: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="les-video"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                HTTPS Video Embed URL (Required for VIDEO lessons)
              </label>
              <input
                id="les-video"
                type="url"
                value={lessonForm.videoEmbedUrl}
                onChange={(e) =>
                  setLessonForm((p) => ({
                    ...p,
                    videoEmbedUrl: e.target.value,
                  }))
                }
                placeholder="https://www.youtube-nocookie.com/embed/..."
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="les-summary"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Lesson Summary
              </label>
              <input
                id="les-summary"
                type="text"
                value={lessonForm.summary}
                onChange={(e) =>
                  setLessonForm((p) => ({ ...p, summary: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="les-notes"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Structured Reading Notes (Plain Markdown Headings & Lists)
              </label>
              <textarea
                id="les-notes"
                rows={4}
                value={lessonForm.bodyMarkdown}
                onChange={(e) =>
                  setLessonForm((p) => ({ ...p, bodyMarkdown: e.target.value }))
                }
                placeholder="## Key Concepts&#10;- Point 1&#10;- Point 2"
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                <input
                  type="checkbox"
                  checked={lessonForm.isPublished}
                  onChange={(e) =>
                    setLessonForm((p) => ({
                      ...p,
                      isPublished: e.target.checked,
                    }))
                  }
                />
                Publish lesson
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                <input
                  type="checkbox"
                  checked={lessonForm.isPreview}
                  onChange={(e) =>
                    setLessonForm((p) => ({
                      ...p,
                      isPreview: e.target.checked,
                    }))
                  }
                />
                Mark as sample preview lesson
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setAddLessonTargetModule(null)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Add Lesson'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: ADD VIEW-ONLY STUDY MATERIAL
         ===================================================================== */}
      {showCreateMaterial && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add View-Only Study Material"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleCreateMaterial(e)}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Publish View-Only Study Material
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateMaterial(false)}
                aria-label="Close material dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {materialUrlError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800"
              >
                {materialUrlError}
              </div>
            )}

            <div>
              <label
                htmlFor="mat-title"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Material Title
              </label>
              <input
                id="mat-title"
                type="text"
                required
                value={materialForm.title}
                onChange={(e) =>
                  setMaterialForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g., GST E-Way Bill Reference Manual"
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="mat-type"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Resource Type
                </label>
                <select
                  id="mat-type"
                  value={materialForm.resourceType}
                  onChange={(e) =>
                    setMaterialForm((p) => ({
                      ...p,
                      resourceType: e.target
                        .value as LmsStudyMaterialResourceType,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                >
                  {LMS_STUDY_MATERIAL_RESOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="mat-version"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Version Label
                </label>
                <input
                  id="mat-version"
                  type="text"
                  value={materialForm.versionLabel}
                  onChange={(e) =>
                    setMaterialForm((p) => ({
                      ...p,
                      versionLabel: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="mat-module"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Link to Module (Optional)
              </label>
              <select
                id="mat-module"
                value={materialForm.moduleId}
                onChange={(e) =>
                  setMaterialForm((p) => ({ ...p, moduleId: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
              >
                <option value="">Course-wide Study Material</option>
                {curriculum?.modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    Module {m.moduleNumber}: {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mat-url"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                {materialForm.resourceType === 'AUDIO'
                  ? 'Audio Stream URL or Uploaded Audio Data'
                  : 'Protected View-Only URL'}
              </label>
              <input
                id="mat-url"
                type="text"
                required
                value={materialForm.viewOnlyUrl}
                onChange={(e) => {
                  setMaterialUrlError(null);
                  setMaterialForm((p) => ({
                    ...p,
                    viewOnlyUrl: e.target.value,
                  }));
                }}
                placeholder={
                  materialForm.resourceType === 'AUDIO'
                    ? '/audio/topic-notebooklm.mp3 or https://cdn.empowereducare.com/audio/...'
                    : '/viewer/gst-eway-bill-manual-v1 or https://viewer.empowereducare.com/...'
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>

            {materialForm.resourceType === 'AUDIO' && (
              <div className="rounded-lg border border-[#BFDBFE] bg-[#F8FBFF] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#174A85]">
                    <Headphones className="h-4 w-4" />
                    <span>NotebookLM Topic Audio Metadata &amp; Upload</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#EFF6FF] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Audio (.mp3 / .wav / .m4a)</span>
                    <input
                      type="file"
                      accept="audio/*"
                      aria-label="Upload NotebookLM audio file"
                      onChange={(e) =>
                        handleAudioFileUpload(
                          e.target.files?.[0] ?? null,
                          'create'
                        )
                      }
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="mat-duration"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Duration (Minutes)
                    </label>
                    <input
                      id="mat-duration"
                      type="number"
                      min={1}
                      max={600}
                      value={materialForm.durationMinutes}
                      onChange={(e) =>
                        setMaterialForm((p) => ({
                          ...p,
                          durationMinutes: e.target.value,
                        }))
                      }
                      placeholder="e.g., 14"
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="mat-notes"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Topic Summary / Key Takeaways (Optional)
                    </label>
                    <input
                      id="mat-notes"
                      type="text"
                      value={materialForm.topicNotes}
                      onChange={(e) =>
                        setMaterialForm((p) => ({
                          ...p,
                          topicNotes: e.target.value,
                        }))
                      }
                      placeholder="Key concepts explained in this NotebookLM audio overview"
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>

                {materialForm.viewOnlyUrl.trim() && (
                  <audio
                    controls
                    controlsList="nodownload"
                    preload="none"
                    src={materialForm.viewOnlyUrl.trim()}
                    className="w-full h-9"
                  />
                )}
              </div>
            )}

            {/* Dual-Tier DRM & Offline Vault Configuration */}
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A]">
                <ShieldCheck className="h-4 w-4 text-[#174A85]" />
                <span>Dual-Tier DRM &amp; Encrypted Offline Vault Policy</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="mat-license-tier"
                    className="block text-xs font-semibold text-[#0B1F3A]"
                  >
                    License Tier
                  </label>
                  <select
                    id="mat-license-tier"
                    value={materialForm.licenseTier}
                    onChange={(e) => {
                      const nextTier = e.target.value as LmsLicenseTier;
                      setMaterialForm((p) => ({
                        ...p,
                        licenseTier: nextTier,
                        allowAuthorizedPrint:
                          nextTier === 'FRANCHISEE_PARTNER'
                            ? p.allowAuthorizedPrint
                            : false,
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium"
                  >
                    {LMS_LICENSE_TIERS.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier === 'FRANCHISEE_PARTNER'
                          ? 'Tier 2: Franchisee Partner License'
                          : 'Tier 1: Student / Individual (Zero-Forward)'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="mat-max-devices"
                    className="block text-xs font-semibold text-[#0B1F3A]"
                  >
                    Max Devices
                  </label>
                  <input
                    id="mat-max-devices"
                    type="number"
                    min={1}
                    max={10}
                    value={materialForm.maxDevices}
                    onChange={(e) =>
                      setMaterialForm((p) => ({
                        ...p,
                        maxDevices: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-start gap-2 text-xs font-medium text-[#0B1F3A]">
                  <input
                    type="checkbox"
                    checked={materialForm.allowOfflineVault}
                    onChange={(e) =>
                      setMaterialForm((p) => ({
                        ...p,
                        allowOfflineVault: e.target.checked,
                      }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    Allow Encrypted Offline Vault (AES-GCM-256 in browser
                    IndexedDB; zero raw PDF/PPT downloads)
                  </span>
                </label>

                <label
                  className={`flex items-start gap-2 text-xs font-medium ${
                    materialForm.licenseTier === 'FRANCHISEE_PARTNER'
                      ? 'text-[#0B1F3A]'
                      : 'text-[#64748B]'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={materialForm.licenseTier !== 'FRANCHISEE_PARTNER'}
                    checked={
                      materialForm.licenseTier === 'FRANCHISEE_PARTNER' &&
                      materialForm.allowAuthorizedPrint
                    }
                    onChange={(e) =>
                      setMaterialForm((p) => ({
                        ...p,
                        allowAuthorizedPrint: e.target.checked,
                      }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    Allow Authorized Watermarked Print (Franchisee Partner Tier
                    only — permanently blocked for Tier 1 Students)
                  </span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setShowCreateMaterial(false)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Publishing…' : 'Publish Material'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: CREATE ASSIGNMENT
         ===================================================================== */}
      {showCreateAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create LMS Assignment"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleCreateAssignment(e)}
            className="w-full max-w-lg rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Create Course Assignment
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateAssignment(false)}
                aria-label="Close assignment dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="asn-title"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Assignment Title
              </label>
              <input
                id="asn-title"
                type="text"
                required
                value={assignmentForm.title}
                onChange={(e) =>
                  setAssignmentForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g., GSTR-3B Annual Reconciliation Practical"
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="asn-inst"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Instructions
              </label>
              <textarea
                id="asn-inst"
                rows={3}
                required
                value={assignmentForm.instructions}
                onChange={(e) =>
                  setAssignmentForm((p) => ({
                    ...p,
                    instructions: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="asn-max"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Max Marks
                </label>
                <input
                  id="asn-max"
                  type="number"
                  min={1}
                  required
                  value={assignmentForm.maxMarks}
                  onChange={(e) =>
                    setAssignmentForm((p) => ({
                      ...p,
                      maxMarks: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="asn-pass"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Passing Marks
                </label>
                <input
                  id="asn-pass"
                  type="number"
                  min={0}
                  required
                  value={assignmentForm.passingMarks}
                  onChange={(e) =>
                    setAssignmentForm((p) => ({
                      ...p,
                      passingMarks: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="asn-due"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Due Days
                </label>
                <input
                  id="asn-due"
                  type="number"
                  min={1}
                  value={assignmentForm.dueDaysFromEnrolment}
                  onChange={(e) =>
                    setAssignmentForm((p) => ({
                      ...p,
                      dueDaysFromEnrolment: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setShowCreateAssignment(false)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Creating…' : 'Create Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: GRADE STUDENT SUBMISSION
         ===================================================================== */}
      {gradingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Grade Assignment Submission"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleGradeSubmit(e)}
            className="w-full max-w-lg rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#174A85]">
                  {gradingTarget.assignmentCode} · {gradingTarget.studentName} (
                  {gradingTarget.studentCode})
                </p>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Evaluate Submission
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGradingTarget(null)}
                aria-label="Close grading dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#334155]">
              <p className="font-semibold text-[#0B1F3A]">Student Answer:</p>
              <p className="mt-1 leading-relaxed">
                {gradingTarget.submissionText}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="grade-status"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Evaluation Outcome
                </label>
                <select
                  id="grade-status"
                  value={gradingForm.status}
                  onChange={(e) =>
                    setGradingForm((p) => ({
                      ...p,
                      status: e.target.value as LmsGradingStatus,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                >
                  <option value="GRADED">GRADED</option>
                  <option value="RESUBMIT_REQUIRED">RESUBMIT_REQUIRED</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="grade-marks"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Marks Awarded (Max {gradingTarget.maxMarks})
                </label>
                <input
                  id="grade-marks"
                  type="number"
                  min={0}
                  max={gradingTarget.maxMarks}
                  disabled={gradingForm.status !== 'GRADED'}
                  required={gradingForm.status === 'GRADED'}
                  value={gradingForm.marksAwarded}
                  onChange={(e) =>
                    setGradingForm((p) => ({
                      ...p,
                      marksAwarded: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="grade-feedback"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Faculty Feedback
              </label>
              <textarea
                id="grade-feedback"
                rows={3}
                required
                value={gradingForm.facultyFeedback}
                onChange={(e) =>
                  setGradingForm((p) => ({
                    ...p,
                    facultyFeedback: e.target.value,
                  }))
                }
                placeholder="Provide constructive practical accounting feedback for the student..."
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-[11px] font-medium text-[#1E3A8A]">
              Saving this evaluation automatically syncs the practical assignment
              status and marks to the student’s <strong>Student 360° / S. No. 119</strong>{' '}
              Module Exam Register (<code className="font-mono">moduleExamRecordsJson</code>)
              and unlocks eligible sequential progression stages.
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setGradingTarget(null)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Evaluation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: EDIT MODULE
         ===================================================================== */}
      {editingModule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit LMS Course Module"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleUpdateModule(e)}
            className="w-full max-w-lg rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Edit Course Module
              </h3>
              <button
                type="button"
                onClick={() => setEditingModule(null)}
                aria-label="Close edit module dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="edit-mod-number"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Module #
                </label>
                <input
                  id="edit-mod-number"
                  type="number"
                  min={1}
                  required
                  value={editModuleForm.moduleNumber}
                  onChange={(e) =>
                    setEditModuleForm((p) => ({
                      ...p,
                      moduleNumber: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label
                  htmlFor="edit-mod-title"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Module Title
                </label>
                <input
                  id="edit-mod-title"
                  type="text"
                  required
                  value={editModuleForm.title}
                  onChange={(e) =>
                    setEditModuleForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-mod-desc"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Description
              </label>
              <textarea
                id="edit-mod-desc"
                rows={2}
                value={editModuleForm.description}
                onChange={(e) =>
                  setEditModuleForm((p) => ({
                    ...p,
                    description: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
              <input
                type="checkbox"
                checked={editModuleForm.isPublished}
                onChange={(e) =>
                  setEditModuleForm((p) => ({
                    ...p,
                    isPublished: e.target.checked,
                  }))
                }
              />
              Published to Student Portal
            </label>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setEditingModule(null)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Module Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: EDIT LESSON
         ===================================================================== */}
      {editingLesson && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit LMS Lesson"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleUpdateLesson(e)}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Edit Lesson
              </h3>
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                aria-label="Close edit lesson dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="edit-les-num"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Lesson #
                </label>
                <input
                  id="edit-les-num"
                  type="number"
                  min={1}
                  required
                  value={editLessonForm.lessonNumber}
                  onChange={(e) =>
                    setEditLessonForm((p) => ({
                      ...p,
                      lessonNumber: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label
                  htmlFor="edit-les-title"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Lesson Title
                </label>
                <input
                  id="edit-les-title"
                  type="text"
                  required
                  value={editLessonForm.title}
                  onChange={(e) =>
                    setEditLessonForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-les-type"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Content Type
                </label>
                <select
                  id="edit-les-type"
                  value={editLessonForm.contentType}
                  onChange={(e) =>
                    setEditLessonForm((p) => ({
                      ...p,
                      contentType: e.target.value as LmsLessonContentType,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                >
                  {LMS_LESSON_CONTENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="edit-les-duration"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Duration (Minutes)
                </label>
                <input
                  id="edit-les-duration"
                  type="number"
                  min={1}
                  required
                  value={editLessonForm.durationMinutes}
                  onChange={(e) =>
                    setEditLessonForm((p) => ({
                      ...p,
                      durationMinutes: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-les-video"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                HTTPS Video Embed URL (Required for VIDEO lessons)
              </label>
              <input
                id="edit-les-video"
                type="url"
                value={editLessonForm.videoEmbedUrl}
                onChange={(e) =>
                  setEditLessonForm((p) => ({
                    ...p,
                    videoEmbedUrl: e.target.value,
                  }))
                }
                placeholder="https://www.youtube-nocookie.com/embed/..."
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="edit-les-summary"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Lesson Summary
              </label>
              <input
                id="edit-les-summary"
                type="text"
                value={editLessonForm.summary}
                onChange={(e) =>
                  setEditLessonForm((p) => ({ ...p, summary: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="edit-les-notes"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Structured Reading Notes (Plain Markdown Headings &amp; Lists)
              </label>
              <textarea
                id="edit-les-notes"
                rows={4}
                value={editLessonForm.bodyMarkdown}
                onChange={(e) =>
                  setEditLessonForm((p) => ({
                    ...p,
                    bodyMarkdown: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                <input
                  type="checkbox"
                  checked={editLessonForm.isPublished}
                  onChange={(e) =>
                    setEditLessonForm((p) => ({
                      ...p,
                      isPublished: e.target.checked,
                    }))
                  }
                />
                Publish lesson
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                <input
                  type="checkbox"
                  checked={editLessonForm.isPreview}
                  onChange={(e) =>
                    setEditLessonForm((p) => ({
                      ...p,
                      isPreview: e.target.checked,
                    }))
                  }
                />
                Mark as sample preview lesson
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Lesson Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: EDIT VIEW-ONLY STUDY MATERIAL
         ===================================================================== */}
      {editingMaterial && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit View-Only Study Material"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleUpdateMaterial(e)}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#174A85]">
                  {editingMaterial.materialCode}
                </p>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Edit View-Only Study Material
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMaterial(null)}
                aria-label="Close edit material dialog"
                className="text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editMaterialUrlError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800"
              >
                {editMaterialUrlError}
              </div>
            )}

            <div>
              <label
                htmlFor="edit-mat-title"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Material Title
              </label>
              <input
                id="edit-mat-title"
                type="text"
                required
                value={editMaterialForm.title}
                onChange={(e) =>
                  setEditMaterialForm((p) => ({ ...p, title: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-mat-type"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Resource Type
                </label>
                <select
                  id="edit-mat-type"
                  value={editMaterialForm.resourceType}
                  onChange={(e) =>
                    setEditMaterialForm((p) => ({
                      ...p,
                      resourceType: e.target
                        .value as LmsStudyMaterialResourceType,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
                >
                  {LMS_STUDY_MATERIAL_RESOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="edit-mat-version"
                  className="block text-xs font-semibold text-[#0B1F3A]"
                >
                  Version Label
                </label>
                <input
                  id="edit-mat-version"
                  type="text"
                  value={editMaterialForm.versionLabel}
                  onChange={(e) =>
                    setEditMaterialForm((p) => ({
                      ...p,
                      versionLabel: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-mat-module"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                Link to Module (Optional)
              </label>
              <select
                id="edit-mat-module"
                value={editMaterialForm.moduleId}
                onChange={(e) =>
                  setEditMaterialForm((p) => ({
                    ...p,
                    moduleId: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
              >
                <option value="">Course-wide Study Material</option>
                {curriculum?.modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    Module {m.moduleNumber}: {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-mat-url"
                className="block text-xs font-semibold text-[#0B1F3A]"
              >
                {editMaterialForm.resourceType === 'AUDIO'
                  ? 'Audio Stream URL or Uploaded Audio Data'
                  : 'Protected View-Only URL'}
              </label>
              <input
                id="edit-mat-url"
                type="text"
                required
                value={editMaterialForm.viewOnlyUrl}
                onChange={(e) => {
                  setEditMaterialUrlError(null);
                  setEditMaterialForm((p) => ({
                    ...p,
                    viewOnlyUrl: e.target.value,
                  }));
                }}
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>

            {editMaterialForm.resourceType === 'AUDIO' && (
              <div className="rounded-lg border border-[#BFDBFE] bg-[#F8FBFF] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#174A85]">
                    <Headphones className="h-4 w-4" />
                    <span>NotebookLM Topic Audio Metadata &amp; Upload</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-[#174A85] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#EFF6FF] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Replace Audio File</span>
                    <input
                      type="file"
                      accept="audio/*"
                      aria-label="Replace NotebookLM audio file"
                      onChange={(e) =>
                        handleAudioFileUpload(
                          e.target.files?.[0] ?? null,
                          'edit'
                        )
                      }
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="edit-mat-duration"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Duration (Minutes)
                    </label>
                    <input
                      id="edit-mat-duration"
                      type="number"
                      min={1}
                      max={600}
                      value={editMaterialForm.durationMinutes}
                      onChange={(e) =>
                        setEditMaterialForm((p) => ({
                          ...p,
                          durationMinutes: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="edit-mat-notes"
                      className="block text-xs font-semibold text-[#0B1F3A]"
                    >
                      Topic Summary / Key Takeaways (Optional)
                    </label>
                    <input
                      id="edit-mat-notes"
                      type="text"
                      value={editMaterialForm.topicNotes}
                      onChange={(e) =>
                        setEditMaterialForm((p) => ({
                          ...p,
                          topicNotes: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>

                {editMaterialForm.viewOnlyUrl.trim() && (
                  <audio
                    controls
                    controlsList="nodownload"
                    preload="none"
                    src={editMaterialForm.viewOnlyUrl.trim()}
                    className="w-full h-9"
                  />
                )}
              </div>
            )}

            {/* Dual-Tier DRM & Offline Vault Configuration */}
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A]">
                <ShieldCheck className="h-4 w-4 text-[#174A85]" />
                <span>Dual-Tier DRM &amp; Encrypted Offline Vault Policy</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-mat-license-tier"
                    className="block text-xs font-semibold text-[#0B1F3A]"
                  >
                    License Tier
                  </label>
                  <select
                    id="edit-mat-license-tier"
                    value={editMaterialForm.licenseTier}
                    onChange={(e) => {
                      const nextTier = e.target.value as LmsLicenseTier;
                      setEditMaterialForm((p) => ({
                        ...p,
                        licenseTier: nextTier,
                        allowAuthorizedPrint:
                          nextTier === 'FRANCHISEE_PARTNER'
                            ? p.allowAuthorizedPrint
                            : false,
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium"
                  >
                    {LMS_LICENSE_TIERS.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier === 'FRANCHISEE_PARTNER'
                          ? 'Tier 2: Franchisee Partner License'
                          : 'Tier 1: Student / Individual (Zero-Forward)'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="edit-mat-max-devices"
                    className="block text-xs font-semibold text-[#0B1F3A]"
                  >
                    Max Devices
                  </label>
                  <input
                    id="edit-mat-max-devices"
                    type="number"
                    min={1}
                    max={10}
                    value={editMaterialForm.maxDevices}
                    onChange={(e) =>
                      setEditMaterialForm((p) => ({
                        ...p,
                        maxDevices: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-start gap-2 text-xs font-medium text-[#0B1F3A]">
                  <input
                    type="checkbox"
                    checked={editMaterialForm.allowOfflineVault}
                    onChange={(e) =>
                      setEditMaterialForm((p) => ({
                        ...p,
                        allowOfflineVault: e.target.checked,
                      }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    Allow Encrypted Offline Vault (AES-GCM-256 in browser
                    IndexedDB; zero raw PDF/PPT downloads)
                  </span>
                </label>

                <label
                  className={`flex items-start gap-2 text-xs font-medium ${
                    editMaterialForm.licenseTier === 'FRANCHISEE_PARTNER'
                      ? 'text-[#0B1F3A]'
                      : 'text-[#64748B]'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={
                      editMaterialForm.licenseTier !== 'FRANCHISEE_PARTNER'
                    }
                    checked={
                      editMaterialForm.licenseTier === 'FRANCHISEE_PARTNER' &&
                      editMaterialForm.allowAuthorizedPrint
                    }
                    onChange={(e) =>
                      setEditMaterialForm((p) => ({
                        ...p,
                        allowAuthorizedPrint: e.target.checked,
                      }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    Allow Authorized Watermarked Print (Franchisee Partner Tier
                    only — permanently blocked for Tier 1 Students)
                  </span>
                </label>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
              <input
                type="checkbox"
                checked={editMaterialForm.isActive}
                onChange={(e) =>
                  setEditMaterialForm((p) => ({
                    ...p,
                    isActive: e.target.checked,
                  }))
                }
              />
              Active for enrolled students
            </label>

            <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setEditingMaterial(null)}
                className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Material Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          ADMIN LIVE WATERMARKED SECURE CONTENT PREVIEW
         ===================================================================== */}
      {previewDrmMaterial && (
        <SecureContentViewer
          drmPayload={buildAdminWatermarkPreviewPayload(
            previewDrmMaterial.material,
            curriculum?.courseTitle ?? 'Empower Educare Course',
            previewDrmMaterial.tier
          )}
          materialTitle={previewDrmMaterial.material.title}
          materialCode={previewDrmMaterial.material.materialCode}
          adminPreviewMode
          onAdminPreviewTierChange={(nextTier) =>
            setPreviewDrmMaterial((prev) =>
              prev ? { ...prev, tier: nextTier } : null
            )
          }
          onClose={() => setPreviewDrmMaterial(null)}
        />
      )}
    </div>
  );
}
