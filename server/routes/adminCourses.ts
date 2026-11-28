import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { CourseRepositoryError } from '../courses/courseRepository.js';
import {
  courseCategoryInputSchema,
  courseCategoryUpdateSchema,
  courseCodeSchema,
  createCourseSchema,
  sanitizePlainText,
  slugSchema,
  updateCoursePricingSchema,
  updateCourseSchema,
  updateCourseSyllabusSchema,
  validateCourseBannerImageUrlServer,
  validateOptionalYouTubePreviewUrl,
  validateSafePublicUrlOrPath,
} from '../courses/sanitization.js';

/**
 * EMPOWER EDUCARE — PHASE 2 ADMIN COURSE MANAGEMENT ROUTES
 *
 * Protected endpoints:
 * - GET  /api/v1/admin/courses/overview
 * - GET  /api/v1/admin/courses
 * - POST /api/v1/admin/courses
 * - GET  /api/v1/admin/courses/:courseId
 * - PATCH /api/v1/admin/courses/:courseId
 * - POST /api/v1/admin/courses/:courseId/duplicate
 * - POST /api/v1/admin/courses/:courseId/publish
 * - POST /api/v1/admin/courses/:courseId/unpublish
 * - POST /api/v1/admin/courses/:courseId/archive
 * - GET  /api/v1/admin/courses/:courseId/pricing
 * - PUT  /api/v1/admin/courses/:courseId/pricing
 * - GET  /api/v1/admin/courses/:courseId/pricing/history
 * - GET  /api/v1/admin/courses/:courseId/syllabus
 * - PUT  /api/v1/admin/courses/:courseId/syllabus
 * - GET  /api/v1/admin/courses/:courseId/syllabus/preview
 * - GET  /api/v1/admin/courses/:courseId/versions
 * - GET  /api/v1/admin/courses/:courseId/versions/:versionId
 * - POST /api/v1/admin/courses/:courseId/versions/:versionId/restore
 * - GET  /api/v1/admin/course-categories
 * - POST /api/v1/admin/course-categories
 * - PATCH /api/v1/admin/course-categories/:categoryId
 *
 * SAFETY:
 * - No unrestricted DELETE endpoint is exposed (archive/discontinue workflow only).
 * - Every mutation enforces Origin + CSRF + server-side RBAC + Zod + critical audit logging.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const courseIdParamsSchema = z.object({
  courseId: z.string().trim().regex(UUID_REGEX, 'Invalid course ID.'),
});

const versionIdParamsSchema = z.object({
  courseId: z.string().trim().regex(UUID_REGEX, 'Invalid course ID.'),
  versionId: z.string().trim().regex(UUID_REGEX, 'Invalid version ID.'),
});

const categoryIdParamsSchema = z.object({
  categoryId: z.string().trim().regex(UUID_REGEX, 'Invalid category ID.'),
});

const listCoursesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z
    .enum(['draft', 'published', 'unpublished', 'archived', 'discontinued'])
    .optional(),
  categoryId: z.string().trim().regex(UUID_REGEX).optional(),
  featured: z.enum(['true', 'false']).optional(),
  aiPowered: z.enum(['true', 'false']).optional(),
  completeness: z
    .enum(['owner_verified', 'partial_verified', 'pending_owner_input'])
    .optional(),
  pricingType: z.enum(['paid', 'free', 'enquiry_only']).optional(),
  sortBy: z.enum(['displayOrder', 'name', 'updatedAt', 'status']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

const duplicateCourseBodySchema = z
  .object({
    courseCode: courseCodeSchema,
    slug: slugSchema,
    name: z
      .string()
      .trim()
      .min(2)
      .max(220)
      .transform((v) => sanitizePlainText(v)),
  })
  .strict();

const publishCourseBodySchema = z
  .object({
    changeSummary: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .default('Published verified draft to public website.')
      .transform((v) => sanitizePlainText(v)),
  })
  .strict();

const unpublishCourseBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .transform((v) => sanitizePlainText(v)),
  })
  .strict();

const archiveCourseBodySchema = z
  .object({
    nextStatus: z.enum(['archived', 'discontinued']).default('archived'),
    reason: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .transform((v) => sanitizePlainText(v)),
  })
  .strict();

const restoreVersionBodySchema = z
  .object({
    changeSummary: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .default('Restored previous version into a new draft revision.')
      .transform((v) => sanitizePlainText(v)),
  })
  .strict();

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 403 | 404 | 409 | 503,
  code: string,
  message: string
) {
  setNoStore(reply);
  return reply.code(statusCode).send({
    error: {
      code,
      message,
      requestId: request.id,
    },
  });
}

export async function adminCoursesRoutes(app: FastifyInstance): Promise<void> {
  const requireCriticalAudit = (): boolean =>
    app.audit.isConfigured || app.auth.env.APP_ENV !== 'local';

  // GET /api/v1/admin/courses/overview
  app.get(
    '/api/v1/admin/courses/overview',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }
      const metrics = await repo.getOverviewMetrics();
      return reply.code(200).send({
        metrics,
        storageStatus: app.courseManagement.storage.getStatus(),
      });
    }
  );

  // GET /api/v1/admin/courses
  app.get(
    '/api/v1/admin/courses',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsed = listCoursesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid course filter parameters.'
        );
      }

      const q = parsed.data;
      const result = await repo.listCourses({
        page: q.page,
        pageSize: q.pageSize,
        search: q.search,
        status: q.status,
        categoryId: q.categoryId,
        featured:
          q.featured === undefined ? undefined : q.featured === 'true',
        aiPowered:
          q.aiPowered === undefined ? undefined : q.aiPowered === 'true',
        completeness: q.completeness,
        pricingType: q.pricingType,
        sortBy: q.sortBy,
        sortDir: q.sortDir,
      });

      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/courses (always created as draft)
  app.post(
    '/api/v1/admin/courses',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.create'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsed = createCourseSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid course payload.'
        );
      }

      const now = app.auth.now();
      const body = parsed.data;
      let normalizedYoutubePreviewUrl: string | null = null;
      let normalizedBannerImageUrl: string | null = null;
      let normalizedStudentGuideVideoUrl: string | null = null;
      try {
        normalizedYoutubePreviewUrl = validateOptionalYouTubePreviewUrl(
          body.overviewYoutubeUrl ?? body.promoVideoUrl ?? body.youtubePreviewUrl
        );
        normalizedBannerImageUrl = validateCourseBannerImageUrlServer(
          body.bannerImageUrl
        );
        normalizedStudentGuideVideoUrl = validateOptionalYouTubePreviewUrl(
          body.studentGuideYoutubeUrl ?? body.studentGuideVideoUrl
        );
      } catch (err) {
        return sendError(
          request,
          reply,
          400,
          'UNSAFE_URL',
          err instanceof Error ? err.message : 'Invalid media URL.'
        );
      }
      try {
        const course = await repo.createCourse({
          courseCode: body.courseCode,
          name: body.name,
          fullForm: body.fullForm ?? null,
          slug: body.slug,
          courseType: body.courseType ?? null,
          categoryId: body.categoryId ?? null,
          level: body.level ?? null,
          aiPowered: body.aiPowered ?? null,
          featured: body.featured,
          displayOrder: body.displayOrder ?? 100,
          tagline: body.tagline ?? null,
          shortDescription: body.shortDescription ?? null,
          fullDescription: body.fullDescription ?? null,
          hasFreePreview: body.hasFreePreview,
          hasEbooksPdfs: body.hasEbooksPdfs,
          hasRecordedVideos: body.hasRecordedVideos,
          freePreviewTitle: body.freePreviewTitle ?? null,
          freePreviewContent: body.freePreviewContent ?? null,
          bannerImageUrl: normalizedBannerImageUrl,
          overviewYoutubeUrl: normalizedYoutubePreviewUrl,
          promoVideoUrl: normalizedYoutubePreviewUrl,
          youtubePreviewUrl: normalizedYoutubePreviewUrl,
          studentGuideYoutubeUrl: normalizedStudentGuideVideoUrl,
          studentGuideVideoUrl: normalizedStudentGuideVideoUrl,
          actorUserId: auth.userId,
          now,
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'course.created',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: created.courseCode,
                  slug: created.slug,
                  initialStatus: created.status,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(201).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/courses/:courseId
  app.get(
    '/api/v1/admin/courses/:courseId',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const course = await repo.getCourseById(parsedParams.data.courseId);
      if (!course) {
        return sendError(request, reply, 404, 'COURSE_NOT_FOUND', 'Course not found.');
      }
      return reply.code(200).send({ course });
    }
  );

  // PATCH /api/v1/admin/courses/:courseId
  app.patch(
    '/api/v1/admin/courses/:courseId',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = updateCourseSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid course update payload.'
        );
      }

      const data = parsedBody.data;
      let validatedYoutubePreviewUrl: string | null | undefined = undefined;
      let validatedPromoVideoUrl: string | null | undefined = undefined;
      let validatedOverviewYoutubeUrl: string | null | undefined = undefined;
      let validatedBannerImageUrl: string | null | undefined = undefined;
      let validatedStudentGuideVideoUrl: string | null | undefined = undefined;
      let validatedStudentGuideYoutubeUrl: string | null | undefined = undefined;
      try {
        if (data.youtubePreviewUrl !== undefined) {
          validatedYoutubePreviewUrl = validateOptionalYouTubePreviewUrl(
            data.youtubePreviewUrl
          );
        }
        if (data.promoVideoUrl !== undefined) {
          validatedPromoVideoUrl = validateOptionalYouTubePreviewUrl(
            data.promoVideoUrl
          );
        }
        if (data.overviewYoutubeUrl !== undefined) {
          validatedOverviewYoutubeUrl = validateOptionalYouTubePreviewUrl(
            data.overviewYoutubeUrl
          );
        }
        if (data.bannerImageUrl !== undefined) {
          validatedBannerImageUrl = validateCourseBannerImageUrlServer(
            data.bannerImageUrl
          );
        }
        if (data.studentGuideVideoUrl !== undefined) {
          validatedStudentGuideVideoUrl = validateOptionalYouTubePreviewUrl(
            data.studentGuideVideoUrl
          );
        }
        if (data.studentGuideYoutubeUrl !== undefined) {
          validatedStudentGuideYoutubeUrl = validateOptionalYouTubePreviewUrl(
            data.studentGuideYoutubeUrl
          );
        }
        if (data.media?.promoVideoUrl) {
          validateSafePublicUrlOrPath(data.media.promoVideoUrl, {
            allowRelativePath: false,
            blockGoogleDrive: true,
          });
        }
        if (data.media?.bannerImageUrl) {
          data.media.bannerImageUrl = validateCourseBannerImageUrlServer(
            data.media.bannerImageUrl
          );
        }
        if (data.media?.studentGuideVideoUrl) {
          validateOptionalYouTubePreviewUrl(data.media.studentGuideVideoUrl);
        }
        if (data.seo?.canonicalUrl) {
          validateSafePublicUrlOrPath(data.seo.canonicalUrl, {
            allowRelativePath: true,
            blockGoogleDrive: true,
          });
        }
        if (data.seo?.ogImageUrl) {
          validateSafePublicUrlOrPath(data.seo.ogImageUrl, {
            allowRelativePath: true,
            blockGoogleDrive: true,
          });
        }
      } catch (err) {
        return sendError(
          request,
          reply,
          400,
          'UNSAFE_URL',
          err instanceof Error ? err.message : 'Unsafe URL supplied.'
        );
      }

      const resolvedOverviewVideo =
        validatedOverviewYoutubeUrl !== undefined
          ? validatedOverviewYoutubeUrl
          : validatedPromoVideoUrl !== undefined
            ? validatedPromoVideoUrl
            : validatedYoutubePreviewUrl;

      const resolvedStudentGuideVideo =
        validatedStudentGuideYoutubeUrl !== undefined
          ? validatedStudentGuideYoutubeUrl
          : validatedStudentGuideVideoUrl;

      const storefrontUpdated =
        data.hasFreePreview !== undefined ||
        data.hasEbooksPdfs !== undefined ||
        data.hasRecordedVideos !== undefined ||
        data.freePreviewTitle !== undefined ||
        data.freePreviewContent !== undefined ||
        validatedBannerImageUrl !== undefined ||
        resolvedOverviewVideo !== undefined ||
        resolvedStudentGuideVideo !== undefined;

      const now = app.auth.now();
      try {
        const course = await repo.updateCourseDraft({
          courseId: parsedParams.data.courseId,
          expectedLockVersion: data.expectedLockVersion,
          changeSummary:
            data.changeSummary ?? 'Updated course draft metadata and structured content.',
          patch: {
            name: data.name,
            fullForm: data.fullForm,
            slug: data.slug,
            internalCode: data.internalCode,
            courseType: data.courseType,
            categoryId: data.categoryId,
            level: data.level,
            aiPowered: data.aiPowered,
            featured: data.featured,
            displayOrder: data.displayOrder,
            tagline: data.tagline,
            shortDescription: data.shortDescription,
            fullDescription: data.fullDescription,
            hasFreePreview: data.hasFreePreview,
            hasEbooksPdfs: data.hasEbooksPdfs,
            hasRecordedVideos: data.hasRecordedVideos,
            freePreviewTitle: data.freePreviewTitle,
            freePreviewContent: data.freePreviewContent,
            bannerImageUrl: validatedBannerImageUrl,
            overviewYoutubeUrl: resolvedOverviewVideo,
            promoVideoUrl: resolvedOverviewVideo,
            youtubePreviewUrl: resolvedOverviewVideo,
            studentGuideYoutubeUrl: resolvedStudentGuideVideo,
            studentGuideVideoUrl: resolvedStudentGuideVideo,
            highlights: data.highlights,
            durationMonths: data.durationMonths,
            durationLabel: data.durationLabel,
            digitalAccess: data.digitalAccess
              ? {
                  totalAccessMonths: data.digitalAccess.totalAccessMonths,
                  additionalAccessMonths:
                    data.digitalAccess.additionalAccessMonths,
                  accessPlatform: data.digitalAccess.accessPlatform ?? null,
                  androidAppAvailable:
                    data.digitalAccess.androidAppAvailable ?? null,
                  webAccessAvailable:
                    data.digitalAccess.webAccessAvailable ?? null,
                  accessSummaryNote:
                    data.digitalAccess.accessSummaryNote ?? null,
                }
              : undefined,
            policies: data.policies
              ? {
                  digitalAccessValidityPolicy:
                    data.policies.digitalAccessValidityPolicy ?? null,
                  additionalAccessPolicy:
                    data.policies.additionalAccessPolicy ?? null,
                  classroomTrainingConditions:
                    data.policies.classroomTrainingConditions ?? null,
                  supportAndDoubtClearing:
                    data.policies.supportAndDoubtClearing ?? null,
                  assessmentAndCertificationConditions:
                    data.policies.assessmentAndCertificationConditions ?? null,
                  refundOrCancellationPolicy:
                    data.policies.refundOrCancellationPolicy ?? null,
                }
              : undefined,
            career: data.career
              ? {
                  targetAudience: data.career.targetAudience,
                  eligibility: data.career.eligibility ?? null,
                  potentialCareerRoles: data.career.potentialCareerRoles,
                  careerPreparation: data.career.careerPreparation,
                  placementDisclaimer: data.career.placementDisclaimer ?? null,
                }
              : undefined,
            faqs: data.faqs,
            media: data.media,
            seo: data.seo
              ? {
                  title: data.seo.title ?? null,
                  description: data.seo.description ?? null,
                  canonicalUrl: data.seo.canonicalUrl ?? null,
                  ogImageUrl: data.seo.ogImageUrl ?? null,
                }
              : undefined,
            contentCompleteness: data.contentCompleteness,
            sourceReference: data.sourceReference,
          },
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, meta, tx) => {
            await app.audit.record(
              {
                action: 'course.updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: updated.courseCode,
                  slug: updated.slug,
                  draftVersionNumber: updated.draftVersionNumber,
                  slugChanged: meta.slugChanged,
                  storefrontUpdated,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/courses/:courseId/duplicate
  app.post(
    '/api/v1/admin/courses/:courseId/duplicate',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.create'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = duplicateCourseBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid duplicate payload.'
        );
      }

      const now = app.auth.now();
      try {
        const course = await repo.duplicateCourse({
          sourceCourseId: parsedParams.data.courseId,
          newCourseCode: parsedBody.data.courseCode,
          newSlug: parsedBody.data.slug,
          newName: parsedBody.data.name,
          actorUserId: auth.userId,
          now,
          onAudit: async (duplicated, tx) => {
            await app.audit.record(
              {
                action: 'course.duplicated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course',
                resourceId: duplicated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  sourceCourseId: parsedParams.data.courseId,
                  courseCode: duplicated.courseCode,
                  slug: duplicated.slug,
                  initialStatus: duplicated.status,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(201).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/courses/:courseId/publish
  app.post(
    '/api/v1/admin/courses/:courseId/publish',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.publish'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = publishCourseBodySchema.safeParse(request.body ?? {});
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid publish payload.'
        );
      }

      const now = app.auth.now();
      try {
        const course = await repo.publishCourse({
          courseId: parsedParams.data.courseId,
          changeSummary: parsedBody.data.changeSummary,
          actorUserId: auth.userId,
          now,
          onAudit: async (published, previousStatus, tx) => {
            await app.audit.record(
              {
                action: 'course.published',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course',
                resourceId: published.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: published.courseCode,
                  slug: published.slug,
                  publishedVersionNumber: published.publishedVersionNumber,
                  previousStatus,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/courses/:courseId/unpublish
  app.post(
    '/api/v1/admin/courses/:courseId/unpublish',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.publish'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = unpublishCourseBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'A reason is required to unpublish.'
        );
      }

      const now = app.auth.now();
      try {
        const course = await repo.unpublishCourse({
          courseId: parsedParams.data.courseId,
          reason: parsedBody.data.reason,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, previousStatus, tx) => {
            await app.audit.record(
              {
                action: 'course.unpublished',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: updated.courseCode,
                  slug: updated.slug,
                  previousStatus,
                  nextStatus: updated.status,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/courses/:courseId/archive
  app.post(
    '/api/v1/admin/courses/:courseId/archive',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.archive'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = archiveCourseBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Archive reason is required.'
        );
      }

      const now = app.auth.now();
      try {
        const course = await repo.archiveCourse({
          courseId: parsedParams.data.courseId,
          nextStatus: parsedBody.data.nextStatus,
          reason: parsedBody.data.reason,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, previousStatus, tx) => {
            await app.audit.record(
              {
                action: 'course.archived',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: updated.courseCode,
                  slug: updated.slug,
                  previousStatus,
                  nextStatus: updated.status,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/courses/:courseId/pricing
  app.get(
    '/api/v1/admin/courses/:courseId/pricing',
    { preHandler: [requirePermission('courses.pricing.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const course = await repo.getCourseById(parsedParams.data.courseId);
      if (!course) {
        return sendError(request, reply, 404, 'COURSE_NOT_FOUND', 'Course not found.');
      }

      const history = await repo.listCoursePriceHistory(course.id);
      return reply.code(200).send({
        courseId: course.id,
        courseCode: course.courseCode,
        name: course.name,
        lockVersion: course.lockVersion,
        draftPricing: course.draftData.commercial,
        publishedPricing: course.publishedData?.commercial ?? null,
        feeVerificationStatus: course.draftData.verification.feeVerificationStatus,
        priceHistory: history,
        priceHistoryImmutable: true,
      });
    }
  );

  // GET /api/v1/admin/courses/:courseId/pricing/history
  app.get(
    '/api/v1/admin/courses/:courseId/pricing/history',
    { preHandler: [requirePermission('courses.pricing.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const course = await repo.getCourseById(parsedParams.data.courseId);
      if (!course) {
        return sendError(request, reply, 404, 'COURSE_NOT_FOUND', 'Course not found.');
      }

      const history = await repo.listCoursePriceHistory(course.id);
      return reply.code(200).send({
        courseId: course.id,
        immutable: true,
        items: history,
      });
    }
  );

  // PUT /api/v1/admin/courses/:courseId/pricing
  app.put(
    '/api/v1/admin/courses/:courseId/pricing',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.pricing.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = updateCoursePricingSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid pricing payload.'
        );
      }

      const body = parsedBody.data;
      const now = app.auth.now();
      try {
        const result = await repo.updateCoursePricing({
          courseId: parsedParams.data.courseId,
          expectedLockVersion: body.expectedLockVersion,
          pricingType: body.pricingType,
          onlineCourseFeeInr: body.onlineCourseFeeInr,
          listFeeInr: body.listFeeInr,
          promotionalFeeInr: body.promotionalFeeInr,
          discountLabel: body.discountLabel,
          discountValidFrom: body.discountValidFrom,
          discountValidUntil: body.discountValidUntil,
          effectiveFrom: body.effectiveFrom,
          installmentNote: body.installmentNote,
          paymentTerms: body.paymentTerms,
          optionalClassroom: body.optionalClassroom
            ? {
                ...body.optionalClassroom,
                strictlyOptional: true,
              }
            : null,
          feeVerificationStatus: body.feeVerificationStatus,
          reason: body.reason,
          actorUserId: auth.userId,
          now,
          onAudit: async (course, historyEntry, tx) => {
            await app.audit.record(
              {
                action: 'course.pricing_updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course_pricing',
                resourceId: course.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: course.courseCode,
                  pricingType: historyEntry.pricingType,
                  previousOnlineFeeInr: historyEntry.previousOnlineFeeInr,
                  newOnlineFeeInr: historyEntry.newOnlineFeeInr,
                  previousClassroomFeeInr: historyEntry.previousClassroomFeeInr,
                  newClassroomFeeInr: historyEntry.newClassroomFeeInr,
                  priceHistoryId: historyEntry.id,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send(result);
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/courses/:courseId/syllabus
  app.get(
    '/api/v1/admin/courses/:courseId/syllabus',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const course = await repo.getCourseById(parsedParams.data.courseId);
      if (!course) {
        return sendError(request, reply, 404, 'COURSE_NOT_FOUND', 'Course not found.');
      }

      return reply.code(200).send({
        courseId: course.id,
        courseCode: course.courseCode,
        name: course.name,
        lockVersion: course.lockVersion,
        academic: course.draftData.academic,
        syllabusSourceStatus: course.draftData.verification.syllabusSourceStatus,
      });
    }
  );

  // PUT /api/v1/admin/courses/:courseId/syllabus
  app.put(
    '/api/v1/admin/courses/:courseId/syllabus',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.syllabus.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const parsedBody = updateCourseSyllabusSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid syllabus payload.'
        );
      }

      const body = parsedBody.data;
      const now = app.auth.now();
      try {
        const course = await repo.updateCourseSyllabus({
          courseId: parsedParams.data.courseId,
          expectedLockVersion: body.expectedLockVersion,
          changeSummary: body.changeSummary,
          durationMonths: body.durationMonths,
          durationLabel: body.durationLabel,
          modules: body.modules,
          practicalTraining: body.practicalTraining,
          projects: body.projects,
          aiIntegrationSummary: body.aiIntegrationSummary,
          finalCapstone: body.finalCapstone,
          learningOutcomes: body.learningOutcomes,
          syllabusSourceStatus: body.syllabusSourceStatus,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'course.syllabus_updated',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course_syllabus',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: updated.courseCode,
                  moduleCount: updated.draftData.academic.modules.length,
                  draftVersionNumber: updated.draftVersionNumber,
                  syllabusSourceStatus:
                    updated.draftData.verification.syllabusSourceStatus,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/courses/:courseId/syllabus/preview (non-publishing draft preview)
  app.get(
    '/api/v1/admin/courses/:courseId/syllabus/preview',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const course = await repo.getCourseById(parsedParams.data.courseId);
      if (!course) {
        return sendError(request, reply, 404, 'COURSE_NOT_FOUND', 'Course not found.');
      }

      return reply.code(200).send({
        previewOnly: true,
        isPublishedLive: course.status === 'published',
        draftVersionNumber: course.draftVersionNumber,
        publishedVersionNumber: course.publishedVersionNumber,
        draftSnapshot: course.draftData,
      });
    }
  );

  // GET /api/v1/admin/courses/:courseId/versions
  app.get(
    '/api/v1/admin/courses/:courseId/versions',
    { preHandler: [requirePermission('courses.history.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = courseIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid course ID.');
      }

      const versions = await repo.listCourseVersions(parsedParams.data.courseId);
      return reply.code(200).send({ versions });
    }
  );

  // GET /api/v1/admin/courses/:courseId/versions/:versionId
  app.get(
    '/api/v1/admin/courses/:courseId/versions/:versionId',
    { preHandler: [requirePermission('courses.history.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = versionIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid version ID.');
      }

      const version = await repo.getCourseVersionById(
        parsedParams.data.courseId,
        parsedParams.data.versionId
      );
      if (!version) {
        return sendError(
          request,
          reply,
          404,
          'VERSION_NOT_FOUND',
          'Course version snapshot not found.'
        );
      }
      return reply.code(200).send({ version });
    }
  );

  // POST /api/v1/admin/courses/:courseId/versions/:versionId/restore
  app.post(
    '/api/v1/admin/courses/:courseId/versions/:versionId/restore',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = versionIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid version ID.');
      }

      const parsedBody = restoreVersionBodySchema.safeParse(request.body ?? {});
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid restore payload.'
        );
      }

      const now = app.auth.now();
      try {
        const course = await repo.restoreCourseVersion({
          courseId: parsedParams.data.courseId,
          versionId: parsedParams.data.versionId,
          changeSummary: parsedBody.data.changeSummary,
          actorUserId: auth.userId,
          now,
          onAudit: async (restored, restoredFromVersion, tx) => {
            await app.audit.record(
              {
                action: 'course.version_restored',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course_version',
                resourceId: restored.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  courseCode: restored.courseCode,
                  restoredFromVersion,
                  newDraftVersion: restored.draftVersionNumber,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ course });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/course-categories
  app.get(
    '/api/v1/admin/course-categories',
    { preHandler: [requirePermission('courses.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }
      const categories = await repo.listCategories();
      return reply.code(200).send({ categories });
    }
  );

  // POST /api/v1/admin/course-categories
  app.post(
    '/api/v1/admin/course-categories',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsed = courseCategoryInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid category payload.'
        );
      }

      const now = app.auth.now();
      try {
        const category = await repo.createCategory({
          slug: parsed.data.slug,
          label: parsed.data.label,
          description: parsed.data.description ?? null,
          displayOrder: parsed.data.displayOrder,
          isApproved: parsed.data.isApproved,
          actorUserId: auth.userId,
          now,
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'course.category_modified',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course_category',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  categorySlug: created.slug,
                  operation: 'created',
                  isApproved: created.isApproved,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(201).send({ category });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/course-categories/:categoryId
  app.patch(
    '/api/v1/admin/course-categories/:categoryId',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('courses.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.courseManagement.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course management database is not configured.'
        );
      }

      const parsedParams = categoryIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid category ID.'
        );
      }

      const parsedBody = courseCategoryUpdateSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid category update payload.'
        );
      }

      const now = app.auth.now();
      try {
        const category = await repo.updateCategory({
          categoryId: parsedParams.data.categoryId,
          patch: parsedBody.data,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'course.category_modified',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'course_category',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  categorySlug: updated.slug,
                  operation: 'updated',
                  isApproved: updated.isApproved,
                },
              },
              { tx, critical: requireCriticalAudit() }
            );
          },
        });
        return reply.code(200).send({ category });
      } catch (err) {
        if (err instanceof CourseRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}
