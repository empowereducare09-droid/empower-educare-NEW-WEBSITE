import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Globe,
  PlayCircle,
  Save,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  parseYouTubePreviewUrl,
  validateCourseBannerImageUrl,
} from '../../utils/courseMedia';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type {
  AdminCourseCategorySummary,
  AdminCourseDetail,
  CourseContentCompleteness,
} from '../types';

export interface AdminCourseEditorPageProps {
  readonly courseId?: string;
  readonly navigate: (path: string) => void;
}

type EditorTab =
  | 'basic'
  | 'description'
  | 'duration'
  | 'policies'
  | 'seo'
  | 'publishing';

function slugifyTitle(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AdminCourseEditorPage({
  courseId,
  navigate,
}: AdminCourseEditorPageProps) {
  const isNewMode = !courseId;
  const { hasPermission } = useAdminAuth();
  const canEdit = isNewMode
    ? hasPermission('courses.create')
    : hasPermission('courses.update');
  const canPublish = hasPermission('courses.publish');

  const [activeTab, setActiveTab] = useState<EditorTab>('basic');
  const [course, setCourse] = useState<AdminCourseDetail | null>(null);
  const [categories, setCategories] = useState<
    readonly AdminCourseCategorySummary[]
  >([]);
  const [loading, setLoading] = useState(!isNewMode);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [publishSummary, setPublishSummary] = useState(
    'Published owner-verified course draft updates.'
  );

  // Form fields
  const [courseCode, setCourseCode] = useState('');
  const [name, setName] = useState('');
  const [fullForm, setFullForm] = useState('');
  const [slug, setSlug] = useState('');
  const [courseType, setCourseType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [level, setLevel] = useState('');
  const [aiPowered, setAiPowered] = useState<'yes' | 'no' | 'unset'>('yes');
  const [featured, setFeatured] = useState(false);
  const [displayOrder, setDisplayOrder] = useState('21');

  const [tagline, setTagline] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [youtubePreviewUrl, setYoutubePreviewUrl] = useState('');
  const [studentGuideVideoUrl, setStudentGuideVideoUrl] = useState('');
  const [hasFreePreview, setHasFreePreview] = useState(true);
  const [hasEbooksPdfs, setHasEbooksPdfs] = useState(true);
  const [hasRecordedVideos, setHasRecordedVideos] = useState(false);
  const [freePreviewTitle, setFreePreviewTitle] = useState('');
  const [freePreviewContent, setFreePreviewContent] = useState('');
  const [highlightsText, setHighlightsText] = useState('');

  const [durationMonths, setDurationMonths] = useState('');
  const [durationLabel, setDurationLabel] = useState('');
  const [totalAccessMonths, setTotalAccessMonths] = useState('');
  const [additionalAccessMonths, setAdditionalAccessMonths] = useState('');
  const [accessSummaryNote, setAccessSummaryNote] = useState('');

  const [eligibility, setEligibility] = useState('');
  const [targetAudienceText, setTargetAudienceText] = useState('');
  const [careerRolesText, setCareerRolesText] = useState('');
  const [digitalAccessPolicy, setDigitalAccessPolicy] = useState('');
  const [classroomPolicy, setClassroomPolicy] = useState('');
  const [refundPolicy, setRefundPolicy] = useState('');

  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [completeness, setCompleteness] =
    useState<CourseContentCompleteness>('pending_owner_input');
  const [sourceReference, setSourceReference] = useState('');
  const [changeSummary, setChangeSummary] = useState(
    'Updated course draft information.'
  );

  const hydrateFromCourse = useCallback((c: AdminCourseDetail) => {
    const d = c.draftData;
    setCourse(c);
    setCourseCode(c.courseCode);
    setName(d.name);
    setFullForm(d.fullForm ?? '');
    setSlug(c.slug);
    setCourseType(d.courseType ?? '');
    setCategoryId(c.categoryId ?? '');
    setLevel(d.level ?? '');
    setAiPowered(
      d.aiPowered === true ? 'yes' : d.aiPowered === false ? 'no' : 'unset'
    );
    setFeatured(c.featured);
    setDisplayOrder(String(c.displayOrder));

    setTagline(d.tagline ?? '');
    setShortDescription(d.shortDescription ?? '');
    setFullDescription(d.fullDescription ?? '');
    setBannerImageUrl(d.bannerImageUrl ?? d.media?.bannerImageUrl ?? '');
    setYoutubePreviewUrl(
      d.overviewYoutubeUrl ??
        d.promoVideoUrl ??
        d.youtubePreviewUrl ??
        d.media?.promoVideoUrl ??
        ''
    );
    setStudentGuideVideoUrl(
      d.studentGuideYoutubeUrl ??
        d.studentGuideVideoUrl ??
        d.media?.studentGuideVideoUrl ??
        ''
    );
    setHasFreePreview(d.hasFreePreview ?? true);
    const defaultEbooks = d.learningPackage.ebooksReadOnly === true;
    setHasEbooksPdfs(d.hasEbooksPdfs ?? defaultEbooks);
    const defaultVideos = d.learningPackage.recordedVideos === true;
    setHasRecordedVideos(d.hasRecordedVideos ?? defaultVideos);
    setFreePreviewTitle(d.freePreviewTitle ?? '');
    setFreePreviewContent(d.freePreviewContent ?? '');
    setHighlightsText(d.highlights.join('\n'));

    setDurationMonths(
      d.academic.durationMonths !== null ? String(d.academic.durationMonths) : ''
    );
    setDurationLabel(d.academic.durationLabel ?? '');
    setTotalAccessMonths(
      d.digitalAccess.totalAccessMonths !== null
        ? String(d.digitalAccess.totalAccessMonths)
        : ''
    );
    setAdditionalAccessMonths(
      d.digitalAccess.additionalAccessMonths !== null
        ? String(d.digitalAccess.additionalAccessMonths)
        : ''
    );
    setAccessSummaryNote(d.digitalAccess.accessSummaryNote ?? '');

    setEligibility(d.career.eligibility ?? '');
    setTargetAudienceText(d.career.targetAudience.join('\n'));
    setCareerRolesText(d.career.potentialCareerRoles.join('\n'));
    setDigitalAccessPolicy(d.policies.digitalAccessValidityPolicy ?? '');
    setClassroomPolicy(d.policies.classroomTrainingConditions ?? '');
    setRefundPolicy(d.policies.refundOrCancellationPolicy ?? '');

    setSeoTitle(d.seo.title ?? '');
    setSeoDescription(d.seo.description ?? '');
    setCanonicalUrl(d.seo.canonicalUrl ?? `/courses/${c.slug}`);
    setCompleteness(c.contentCompleteness);
    setSourceReference(d.verification.sourceReference ?? '');
    setDirty(false);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const catRes = await adminApi.listCourseCategories();
        if (!active) return;
        setCategories(catRes.categories);

        if (courseId) {
          const detailRes = await adminApi.getCourseDetail(courseId);
          if (!active) return;
          hydrateFromCourse(detailRes.course);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof AdminApiError
            ? err.message
            : 'Unable to load course editor data.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [courseId, hydrateFromCourse]);

  // Browser-level unsaved changes warning
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const markDirty = () => {
    if (!dirty) setDirty(true);
    setSuccess(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const trimmedBanner = bannerImageUrl.trim();
      const checkedBanner = validateCourseBannerImageUrl(trimmedBanner);
      if (!checkedBanner.valid) {
        setError(
          checkedBanner.error ??
            'Please enter a valid HTTPS image URL or local /images/... path for the course banner.'
        );
        setSaving(false);
        return;
      }

      const trimmedYoutube = youtubePreviewUrl.trim();
      let validatedYoutubeUrl: string | null = null;
      if (trimmedYoutube) {
        const parsedVideo = parseYouTubePreviewUrl(trimmedYoutube);
        if (!parsedVideo.valid || !parsedVideo.watchUrl) {
          setError(
            parsedVideo.error ??
              'Please enter a valid HTTPS YouTube URL (e.g. https://www.youtube.com/watch?v=...).'
          );
          setSaving(false);
          return;
        }
        validatedYoutubeUrl = parsedVideo.watchUrl;
      }

      const trimmedGuideVideo = studentGuideVideoUrl.trim();
      let validatedGuideVideoUrl: string | null = null;
      if (trimmedGuideVideo) {
        const parsedGuide = parseYouTubePreviewUrl(trimmedGuideVideo);
        if (!parsedGuide.valid || !parsedGuide.watchUrl) {
          setError(
            parsedGuide.error ??
              'Please enter a valid HTTPS YouTube URL for the Student Learning & App Guide video.'
          );
          setSaving(false);
          return;
        }
        validatedGuideVideoUrl = parsedGuide.watchUrl;
      }

      const parsedAi =
        aiPowered === 'yes' ? true : aiPowered === 'no' ? false : null;
      const parsedOrder = Number.parseInt(displayOrder, 10) || 100;

      if (isNewMode) {
        const res = await adminApi.createCourse({
          courseCode: courseCode.trim().toUpperCase(),
          name: name.trim(),
          fullForm: fullForm.trim() || null,
          slug: slug.trim().toLowerCase(),
          courseType: courseType.trim() || null,
          categoryId: categoryId || null,
          level: level.trim() || null,
          aiPowered: parsedAi,
          featured,
          displayOrder: parsedOrder,
          tagline: tagline.trim() || null,
          shortDescription: shortDescription.trim() || null,
          fullDescription: fullDescription.trim() || null,
          bannerImageUrl: checkedBanner.normalizedUrl,
          overviewYoutubeUrl: validatedYoutubeUrl,
          promoVideoUrl: validatedYoutubeUrl,
          youtubePreviewUrl: validatedYoutubeUrl,
          studentGuideYoutubeUrl: validatedGuideVideoUrl,
          studentGuideVideoUrl: validatedGuideVideoUrl,
          hasFreePreview,
          hasEbooksPdfs,
          hasRecordedVideos,
          freePreviewTitle: freePreviewTitle.trim() || null,
          freePreviewContent: freePreviewContent.trim() || null,
        });
        setDirty(false);
        setSuccess(
          `Created draft course "${res.course.name}" (${res.course.courseCode}).`
        );
        navigate(`/admin/courses/edit/${res.course.id}`);
        return;
      }

      if (!course) return;
      const res = await adminApi.updateCourse(course.id, {
        expectedLockVersion: course.lockVersion,
        changeSummary: changeSummary.trim() || 'Updated course draft.',
        name: name.trim(),
        fullForm: fullForm.trim() || null,
        slug: slug.trim().toLowerCase(),
        courseType: courseType.trim() || null,
        categoryId: categoryId || null,
        level: level.trim() || null,
        aiPowered: parsedAi,
        featured,
        displayOrder: parsedOrder,
        tagline: tagline.trim() || null,
        shortDescription: shortDescription.trim() || null,
        fullDescription: fullDescription.trim() || null,
        bannerImageUrl: checkedBanner.normalizedUrl,
        overviewYoutubeUrl: validatedYoutubeUrl,
        promoVideoUrl: validatedYoutubeUrl,
        youtubePreviewUrl: validatedYoutubeUrl,
        studentGuideYoutubeUrl: validatedGuideVideoUrl,
        studentGuideVideoUrl: validatedGuideVideoUrl,
        hasFreePreview,
        hasEbooksPdfs,
        hasRecordedVideos,
        freePreviewTitle: freePreviewTitle.trim() || null,
        freePreviewContent: freePreviewContent.trim() || null,
        highlights: highlightsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        durationMonths: durationMonths.trim()
          ? Number.parseInt(durationMonths, 10)
          : null,
        durationLabel: durationLabel.trim() || null,
        digitalAccess: {
          totalAccessMonths: totalAccessMonths.trim()
            ? Number.parseInt(totalAccessMonths, 10)
            : null,
          additionalAccessMonths: additionalAccessMonths.trim()
            ? Number.parseInt(additionalAccessMonths, 10)
            : null,
          accessPlatform: course.draftData.digitalAccess.accessPlatform,
          androidAppAvailable:
            course.draftData.digitalAccess.androidAppAvailable,
          webAccessAvailable: course.draftData.digitalAccess.webAccessAvailable,
          accessSummaryNote: accessSummaryNote.trim() || null,
        },
        policies: {
          digitalAccessValidityPolicy: digitalAccessPolicy.trim() || null,
          additionalAccessPolicy: course.draftData.policies.additionalAccessPolicy,
          classroomTrainingConditions: classroomPolicy.trim() || null,
          supportAndDoubtClearing:
            course.draftData.policies.supportAndDoubtClearing,
          assessmentAndCertificationConditions:
            course.draftData.policies.assessmentAndCertificationConditions,
          refundOrCancellationPolicy: refundPolicy.trim() || null,
        },
        career: {
          targetAudience: targetAudienceText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          eligibility: eligibility.trim() || null,
          potentialCareerRoles: careerRolesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          careerPreparation: [...course.draftData.career.careerPreparation],
          placementDisclaimer: course.draftData.career.placementDisclaimer,
        },
        seo: {
          title: seoTitle.trim() || null,
          description: seoDescription.trim() || null,
          canonicalUrl: canonicalUrl.trim() || null,
          ogImageUrl: course.draftData.seo.ogImageUrl,
        },
        contentCompleteness: completeness,
        sourceReference: sourceReference.trim() || null,
      });

      hydrateFromCourse(res.course);
      setSuccess(
        `Saved draft v${res.course.draftVersionNumber}. Public website remains unchanged until explicitly published.`
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Failed to save course draft.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (!course || !canPublish) return;
    setSaving(true);
    setError(null);
    try {
      const res = await adminApi.publishCourse(
        course.id,
        publishSummary.trim() || 'Published course draft.'
      );
      hydrateFromCourse(res.course);
      setShowPublishConfirm(false);
      setSuccess(
        `Published v${res.course.publishedVersionNumber} live to the public website.`
      );
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to publish course.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-[#64748B]">
        Loading course record…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/courses/list')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Courses
          </button>
          <div>
            <h2 className="text-lg font-semibold text-[#102A43]">
              {isNewMode
                ? 'Add New Course (Draft)'
                : `${course?.name ?? 'Edit Course'} (${course?.courseCode ?? ''})`}
            </h2>
            {!isNewMode && course && (
              <p className="text-xs text-[#64748B] font-mono">
                Status: {course.status} · Draft v{course.draftVersionNumber} ·
                Published v{course.publishedVersionNumber ?? '—'} · Lock #
                {course.lockVersion}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {dirty && (
            <span className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
              Unsaved changes
            </span>
          )}
          {!isNewMode && course && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              {showPreview ? 'Close Draft Preview' : 'Draft Preview'}
            </button>
          )}
          {!isNewMode && course && canPublish && (
            <button
              type="button"
              disabled={dirty}
              onClick={() => setShowPublishConfirm(true)}
              title={
                dirty
                  ? 'Save your draft changes before publishing'
                  : 'Publish latest saved draft'
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#102A43] disabled:opacity-50 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" />
              Publish Live
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Non-Publishing Draft Preview Panel */}
      {showPreview && course && (
        <div className="rounded-lg border-2 border-[#F6A45B] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#174A85]">
                Draft Preview Only — Not Published Yet
              </p>
              <h3 className="text-xl font-bold text-[#102A43]">{name}</h3>
              {fullForm && (
                <p className="text-sm text-[#475569]">{fullForm}</p>
              )}
            </div>
            <span className="font-mono text-xs text-[#64748B]">
              /courses/{slug}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Academic Duration</p>
              <p className="font-mono font-bold text-[#102A43] mt-1">
                {durationLabel ||
                  (durationMonths ? `${durationMonths} Months` : 'Not announced')}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Total Digital Access</p>
              <p className="font-mono font-bold text-[#102A43] mt-1">
                {totalAccessMonths
                  ? `${totalAccessMonths} Months`
                  : 'Not announced'}
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="text-[#64748B]">Online Fee (Draft)</p>
              <p className="font-mono font-bold text-[#102A43] mt-1">
                {course.draftData.commercial.onlineCourseFeeInr !== null
                  ? `₹${course.draftData.commercial.onlineCourseFeeInr.toLocaleString('en-IN')}`
                  : 'Not announced'}
              </p>
            </div>
          </div>
          {shortDescription && (
            <p className="text-sm text-[#475569] leading-relaxed">
              {shortDescription}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {hasFreePreview && (
              <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                FREE PREVIEW CONTENT
              </span>
            )}
            {hasEbooksPdfs && (
              <span className="inline-flex items-center rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#174A85]">
                E-BOOKS / PDFS
              </span>
            )}
            {hasRecordedVideos && (
              <span className="inline-flex items-center rounded border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800">
                RECORDED VIDEOS
              </span>
            )}
          </div>
          {(() => {
            const parsedPreview = parseYouTubePreviewUrl(youtubePreviewUrl);
            if (!parsedPreview.valid || !parsedPreview.embedUrl) return null;
            return (
              <div className="pt-2 space-y-2">
                <p className="text-xs font-semibold text-[#174A85] flex items-center gap-1.5">
                  <PlayCircle className="w-4 h-4 text-[#F97316]" />
                  <span>Course Overview Video Preview (youtube-nocookie.com)</span>
                </p>
                <div className="max-w-lg aspect-video rounded-lg overflow-hidden border border-[#E2E8F0] bg-black">
                  <iframe
                    src={parsedPreview.embedUrl}
                    title={`${name || 'Course'} Overview Video Preview`}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Multi-Section Tabs */}
      {!isNewMode && (
        <div
          role="tablist"
          className="flex flex-wrap gap-1 border-b border-[#E2E8F0]"
        >
          {(
            [
              ['basic', '1. Basic Info'],
              ['description', '2. Description & Highlights'],
              ['duration', '3. Duration & Digital Access'],
              ['policies', '4. Policies & Career'],
              ['seo', '5. SEO & Verification'],
              ['publishing', '6. Pricing / Syllabus / Publish'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === key
                  ? 'border-[#174A85] text-[#174A85] bg-white'
                  : 'border-transparent text-[#64748B] hover:text-[#102A43]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-6"
      >
        {(isNewMode || activeTab === 'basic') && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="course-code"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Course Code *
              </label>
              <input
                id="course-code"
                type="text"
                required
                disabled={!isNewMode}
                placeholder="e.g. EE-MASTER-21"
                value={courseCode}
                onChange={(e) => {
                  setCourseCode(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono disabled:bg-[#F8FAFC]"
              />
            </div>
            <div>
              <label
                htmlFor="course-slug"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Canonical URL Slug *
              </label>
              <input
                id="course-slug"
                type="text"
                required
                disabled={!canEdit}
                placeholder="e.g. ai-powered-python-basics"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
              {!isNewMode && course && course.slugAliases.length > 0 && (
                <p className="text-[11px] text-[#64748B] mt-1">
                  Preserved redirect aliases: {course.slugAliases.join(', ')}
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="course-name"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Official Course Title *
              </label>
              <input
                id="course-name"
                type="text"
                required
                disabled={!canEdit}
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (isNewMode && !slug) setSlug(slugifyTitle(val));
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#102A43]"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="course-fullform"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Full Form / Subtitle (Leave blank if unverified)
              </label>
              <input
                id="course-fullform"
                type="text"
                disabled={!canEdit}
                value={fullForm}
                onChange={(e) => {
                  setFullForm(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43]"
              />
            </div>

            <div>
              <label
                htmlFor="course-category"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Category
              </label>
              <select
                id="course-category"
                disabled={!canEdit}
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs bg-white"
              >
                <option value="">Unassigned (Pending Owner Taxonomy)</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="course-level"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Level
              </label>
              <input
                id="course-level"
                type="text"
                disabled={!canEdit}
                placeholder="e.g. Beginner to Professional"
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="course-type"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Course Type
              </label>
              <input
                id="course-type"
                type="text"
                disabled={!canEdit}
                placeholder="e.g. Job-Oriented Diploma / Certificate"
                value={courseType}
                onChange={(e) => {
                  setCourseType(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="course-order"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                Catalogue Display Order
              </label>
              <input
                id="course-order"
                type="number"
                min={1}
                disabled={!canEdit}
                value={displayOrder}
                onChange={(e) => {
                  setDisplayOrder(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="course-ai"
                className="block text-xs font-semibold text-[#102A43] mb-1"
              >
                AI-Powered Designation
              </label>
              <select
                id="course-ai"
                disabled={!canEdit}
                value={aiPowered}
                onChange={(e) => {
                  setAiPowered(e.target.value as 'yes' | 'no' | 'unset');
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs bg-white"
              >
                <option value="yes">Yes (AI-Powered)</option>
                <option value="no">No</option>
                <option value="unset">Not Specified</option>
              </select>
            </div>

            <div className="flex items-center gap-2 pt-5">
              <input
                id="course-featured"
                type="checkbox"
                disabled={!canEdit}
                checked={featured}
                onChange={(e) => {
                  setFeatured(e.target.checked);
                  markDirty();
                }}
                className="accent-[#174A85]"
              />
              <label
                htmlFor="course-featured"
                className="text-xs font-semibold text-[#102A43]"
              >
                Feature on Homepage (Owner-approved featured programs)
              </label>
            </div>

            <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0] space-y-4">
              <div>
                <label
                  htmlFor="course-banner-image"
                  className="block text-xs font-semibold text-[#102A43] mb-1"
                >
                  Course Banner / Poster Image URL (Optional)
                </label>
                <input
                  id="course-banner-image"
                  type="text"
                  disabled={!canEdit}
                  placeholder="https://drive.google.com/file/d/... or https://... or /images/course-banner.png"
                  value={bannerImageUrl}
                  onChange={(e) => {
                    setBannerImageUrl(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#102A43]"
                />
                {bannerImageUrl.trim() ? (
                  (() => {
                    const check = validateCourseBannerImageUrl(bannerImageUrl);
                    return check.valid ? (
                      <p className="text-[11px] text-[#15803D] mt-1 font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Valid banner image URL — displayed in the Course Media Gallery and right-hand sticky Enrollment Card.
                        </span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#B91C1C] mt-1 font-medium flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{check.error}</span>
                      </p>
                    );
                  })()
                ) : (
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Supports HTTPS image URLs, single-file Google Drive share links (drive.google.com/file/d/...), or /images/... paths. Leave empty for the branded course poster.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="course-youtube-preview"
                  className="block text-xs font-semibold text-[#102A43] mb-1"
                >
                  Course Overview / Promo Video URL — YouTube (Optional)
                </label>
                <input
                  id="course-youtube-preview"
                  type="url"
                  disabled={!canEdit}
                  placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                  value={youtubePreviewUrl}
                  onChange={(e) => {
                    setYoutubePreviewUrl(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#102A43]"
                />
                {youtubePreviewUrl.trim() ? (
                  (() => {
                    const check = parseYouTubePreviewUrl(youtubePreviewUrl);
                    return check.valid ? (
                      <p className="text-[11px] text-[#15803D] mt-1 font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Valid YouTube video detected (ID: {check.videoId}) — will render via
                          privacy-enhanced youtube-nocookie.com on the public Course Detail page.
                        </span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#B91C1C] mt-1 font-medium flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{check.error}</span>
                      </p>
                    );
                  })()
                ) : (
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Leave empty if no specific course overview video is published yet. The Course Media Gallery will show Empower Educare’s official YouTube channel preview.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="course-student-guide-video"
                  className="block text-xs font-semibold text-[#102A43] mb-1"
                >
                  Student Learning &amp; App Guide Video URL — YouTube (Optional)
                </label>
                <input
                  id="course-student-guide-video"
                  type="url"
                  disabled={!canEdit}
                  placeholder="https://www.youtube.com/watch?v=... (optional app walkthrough video)"
                  value={studentGuideVideoUrl}
                  onChange={(e) => {
                    setStudentGuideVideoUrl(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#102A43]"
                />
                {studentGuideVideoUrl.trim() ? (
                  (() => {
                    const check = parseYouTubePreviewUrl(studentGuideVideoUrl);
                    return check.valid ? (
                      <p className="text-[11px] text-[#15803D] mt-1 font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Valid Student Guide YouTube video detected (ID: {check.videoId}).
                        </span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#B91C1C] mt-1 font-medium flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{check.error}</span>
                      </p>
                    );
                  })()
                ) : (
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Leave empty to open the interactive Student Learning &amp; Android App Guide modal when learners click the 3rd Media Gallery card.
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-[#E2E8F0] pt-4 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#102A43]">
                  Public Storefront Badges &amp; Free Preview Sample
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Control which content badges appear on the public Course Detail page and customize the read-only Free Preview sample shown to prospective students.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-medium text-[#102A43] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={hasFreePreview}
                    onChange={(e) => {
                      setHasFreePreview(e.target.checked);
                      markDirty();
                    }}
                    className="h-4 w-4 rounded border-[#CBD5E1] text-[#174A85]"
                  />
                  <span>FREE PREVIEW CONTENT</span>
                </label>

                <label className="flex items-center gap-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-medium text-[#102A43] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={hasEbooksPdfs}
                    onChange={(e) => {
                      setHasEbooksPdfs(e.target.checked);
                      markDirty();
                    }}
                    className="h-4 w-4 rounded border-[#CBD5E1] text-[#174A85]"
                  />
                  <span>E-BOOKS / PDFS</span>
                </label>

                <label className="flex items-center gap-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-medium text-[#102A43] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={hasRecordedVideos}
                    onChange={(e) => {
                      setHasRecordedVideos(e.target.checked);
                      markDirty();
                    }}
                    className="h-4 w-4 rounded border-[#CBD5E1] text-[#174A85]"
                  />
                  <span>RECORDED VIDEOS</span>
                </label>
              </div>

              <div>
                <label
                  htmlFor="course-free-preview-title"
                  className="block text-xs font-semibold text-[#102A43] mb-1"
                >
                  Free Preview Modal Heading (Optional)
                </label>
                <input
                  id="course-free-preview-title"
                  type="text"
                  disabled={!canEdit}
                  maxLength={180}
                  placeholder="e.g., Module 1 Sample Lesson & Practical Roadmap"
                  value={freePreviewTitle}
                  onChange={(e) => {
                    setFreePreviewTitle(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43]"
                />
              </div>

              <div>
                <label
                  htmlFor="course-free-preview-content"
                  className="block text-xs font-semibold text-[#102A43] mb-1"
                >
                  Free Preview Sample Content (Shown in Read-Only Modal — No PDF/Print Export)
                </label>
                <textarea
                  id="course-free-preview-content"
                  rows={5}
                  disabled={!canEdit}
                  maxLength={4000}
                  placeholder="Enter a short sample lesson, practical exercise walkthrough, or learning preview for prospective students. Leave blank to auto-display Module 1 overview."
                  value={freePreviewContent}
                  onChange={(e) => {
                    setFreePreviewContent(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43]"
                />
              </div>
            </div>
          </div>
        )}

        {!isNewMode && activeTab === 'description' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Tagline
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={tagline}
                onChange={(e) => {
                  setTagline(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Short Description
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={shortDescription}
                onChange={(e) => {
                  setShortDescription(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Full Course Description (Plain text; HTML/scripts are stripped server-side)
              </label>
              <textarea
                rows={5}
                disabled={!canEdit}
                value={fullDescription}
                onChange={(e) => {
                  setFullDescription(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Key Highlights (one per line)
              </label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={highlightsText}
                onChange={(e) => {
                  setHighlightsText(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {!isNewMode && activeTab === 'duration' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Academic Duration (Months)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                disabled={!canEdit}
                value={durationMonths}
                onChange={(e) => {
                  setDurationMonths(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Academic Duration Label
              </label>
              <input
                type="text"
                disabled={!canEdit}
                placeholder="e.g. 8 Months"
                value={durationLabel}
                onChange={(e) => {
                  setDurationLabel(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Total Digital Access (Months)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                disabled={!canEdit}
                value={totalAccessMonths}
                onChange={(e) => {
                  setTotalAccessMonths(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Additional Access Buffer (Months)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                disabled={!canEdit}
                value={additionalAccessMonths}
                onChange={(e) => {
                  setAdditionalAccessMonths(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Digital Access Summary Note
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={accessSummaryNote}
                onChange={(e) => {
                  setAccessSummaryNote(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {!isNewMode && activeTab === 'policies' && (
          <div className="space-y-4">
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
              <strong className="text-[#102A43]">Locked Study Material Policy:</strong>{' '}
              Study materials are strictly read-only for eligible enrolled students
              via the separate authenticated student system. White-label materials
              remain restricted to authorized B2B partners.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Target Audience (one per line)
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={targetAudienceText}
                  onChange={(e) => {
                    setTargetAudienceText(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Potential Career Roles (one per line)
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={careerRolesText}
                  onChange={(e) => {
                    setCareerRolesText(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Eligibility
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={eligibility}
                onChange={(e) => {
                  setEligibility(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Digital Access Validity Policy
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={digitalAccessPolicy}
                onChange={(e) => {
                  setDigitalAccessPolicy(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Optional Classroom Training Conditions
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={classroomPolicy}
                onChange={(e) => {
                  setClassroomPolicy(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Refund / Cancellation Policy (Leave blank if not yet published)
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={refundPolicy}
                onChange={(e) => {
                  setRefundPolicy(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {!isNewMode && activeTab === 'seo' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                SEO Title
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={seoTitle}
                onChange={(e) => {
                  setSeoTitle(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                SEO Meta Description
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={seoDescription}
                onChange={(e) => {
                  setSeoDescription(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Canonical URL Path
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={canonicalUrl}
                onChange={(e) => {
                  setCanonicalUrl(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Content Verification Status
                </label>
                <select
                  disabled={!canEdit}
                  value={completeness}
                  onChange={(e) => {
                    setCompleteness(e.target.value as CourseContentCompleteness);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs bg-white"
                >
                  <option value="pending_owner_input">Pending Owner Input</option>
                  <option value="partial_verified">Partial Verified</option>
                  <option value="owner_verified">Owner Verified (Complete)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Owner Source Reference
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sourceReference}
                  onChange={(e) => {
                    setSourceReference(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {!isNewMode && activeTab === 'publishing' && course && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-[#102A43]">
                Commercial Pricing
              </h3>
              <p className="text-xs text-[#475569]">
                Online Fee:{' '}
                <span className="font-mono font-bold text-[#102A43]">
                  {course.onlineCourseFeeInr !== null
                    ? `₹${course.onlineCourseFeeInr.toLocaleString('en-IN')}`
                    : 'Not set'}
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate(`/admin/courses/pricing?courseId=${encodeURIComponent(course.id)}`)
                }
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Open Pricing Manager →
              </button>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-[#102A43]">
                Structured Syllabus
              </h3>
              <p className="text-xs text-[#475569]">
                Modules configured:{' '}
                <span className="font-mono font-bold text-[#102A43]">
                  {course.draftData.academic.modules.length}
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate(`/admin/courses/syllabus?courseId=${encodeURIComponent(course.id)}`)
                }
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Open Syllabus Manager →
              </button>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-[#102A43]">
                Version History
              </h3>
              <p className="text-xs text-[#475569]">
                Draft v{course.draftVersionNumber} · Published v
                {course.publishedVersionNumber ?? '—'}
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate(`/admin/courses/history?courseId=${encodeURIComponent(course.id)}`)
                }
                className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Inspect Version History →
              </button>
            </div>
          </div>
        )}

        {/* Save Bar */}
        {canEdit && (
          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            {!isNewMode ? (
              <div className="flex-1 min-w-[220px]">
                <label className="sr-only" htmlFor="course-change-summary">
                  Change summary
                </label>
                <input
                  id="course-change-summary"
                  type="text"
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="Describe your draft edit for version history…"
                  className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">
                New courses are created safely as <strong>Draft</strong> and remain
                hidden from the public website until published.
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#F6A45B] px-4 py-2 text-xs font-bold text-[#102A43] hover:bg-[#F5943E] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? 'Saving…'
                : isNewMode
                  ? 'Create Draft Course'
                  : 'Save Draft Changes'}
            </button>
          </div>
        )}
      </form>

      {/* Publish Confirmation Modal */}
      {showPublishConfirm && course && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-confirm-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 px-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xl">
            <h3
              id="publish-confirm-heading"
              className="text-base font-semibold text-[#102A43]"
            >
              Confirm Publish to Public Website
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Publishing <strong>{course.name}</strong> will push Draft v
              {course.draftVersionNumber} live on{' '}
              <span className="font-mono">/courses/{course.slug}</span>.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Publication Summary
              </label>
              <input
                type="text"
                value={publishSummary}
                onChange={(e) => setPublishSummary(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setShowPublishConfirm(false)}
                className="rounded-md border border-[#CBD5E1] px-3.5 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmPublish()}
                className="rounded-md bg-[#174A85] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
              >
                {saving ? 'Publishing…' : 'Confirm Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
