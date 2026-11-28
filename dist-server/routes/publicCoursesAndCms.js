import { z } from 'zod';
/**
 * EMPOWER EDUCARE — PHASE 2 PUBLIC WEBSITE PUBLISHED-CONTENT APIs
 *
 * Strictly read-only public endpoints:
 * - GET /api/v1/public/courses
 * - GET /api/v1/public/courses/:slug
 * - GET /api/v1/public/cms/pages/:slug
 *
 * SECURITY & CONTENT ISOLATION GUARANTEES:
 * - Returns ONLY explicitly `published` snapshots (`publishedData` / `publishedContent`).
 * - NEVER leaks draft, unpublished, archived, or discontinued courses.
 * - NEVER leaks internal admin metadata, storage object keys, or restricted
 *   enrolled-student / B2B white-label study material links.
 * - Resolves published slug aliases cleanly with `matchedViaAlias` + `canonicalSlug`.
 */
const publicSlugParamsSchema = z.object({
    slug: z
        .string()
        .trim()
        .min(1)
        .max(160)
        .regex(/^[a-z0-9-]+$/i, 'Invalid slug format.'),
});
export async function publicCoursesAndCmsRoutes(app) {
    // GET /api/v1/public/courses
    app.get('/api/v1/public/courses', async (request, reply) => {
        const repo = app.courseManagement.repo;
        if (!repo) {
            reply.header('Cache-Control', 'no-store');
            return reply.code(503).send({
                error: {
                    code: 'SERVICE_UNAVAILABLE',
                    message: 'Public course catalogue service is currently unavailable.',
                    requestId: request.id,
                },
            });
        }
        const courses = await repo.listPublishedPublicCourses();
        reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
        return reply.code(200).send({
            courses,
            total: courses.length,
        });
    });
    // GET /api/v1/public/courses/:slug
    app.get('/api/v1/public/courses/:slug', async (request, reply) => {
        const repo = app.courseManagement.repo;
        if (!repo) {
            reply.header('Cache-Control', 'no-store');
            return reply.code(503).send({
                error: {
                    code: 'SERVICE_UNAVAILABLE',
                    message: 'Public course catalogue service is currently unavailable.',
                    requestId: request.id,
                },
            });
        }
        const parsed = publicSlugParamsSchema.safeParse(request.params);
        if (!parsed.success) {
            reply.header('Cache-Control', 'no-store');
            return reply.code(400).send({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid course slug.',
                    requestId: request.id,
                },
            });
        }
        const resolved = await repo.getPublishedPublicCourseBySlug(parsed.data.slug);
        if (!resolved) {
            reply.header('Cache-Control', 'public, max-age=30');
            return reply.code(404).send({
                error: {
                    code: 'COURSE_NOT_FOUND',
                    message: 'Published course was not found.',
                    requestId: request.id,
                },
            });
        }
        reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
        return reply.code(200).send(resolved);
    });
    // GET /api/v1/public/cms/pages/:slug
    app.get('/api/v1/public/cms/pages/:slug', async (request, reply) => {
        const repo = app.courseManagement.repo;
        if (!repo) {
            reply.header('Cache-Control', 'no-store');
            return reply.code(503).send({
                error: {
                    code: 'SERVICE_UNAVAILABLE',
                    message: 'Public CMS service is currently unavailable.',
                    requestId: request.id,
                },
            });
        }
        const parsed = publicSlugParamsSchema.safeParse(request.params);
        if (!parsed.success) {
            reply.header('Cache-Control', 'no-store');
            return reply.code(400).send({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid CMS page slug.',
                    requestId: request.id,
                },
            });
        }
        const page = await repo.getPublishedPublicCmsPageBySlug(parsed.data.slug);
        if (!page) {
            reply.header('Cache-Control', 'public, max-age=30');
            return reply.code(404).send({
                error: {
                    code: 'CMS_PAGE_NOT_FOUND',
                    message: 'Published CMS page was not found.',
                    requestId: request.id,
                },
            });
        }
        reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
        return reply.code(200).send({ page });
    });
}
//# sourceMappingURL=publicCoursesAndCms.js.map