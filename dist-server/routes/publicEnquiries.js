import { publicCareerQuizLeadSchema, publicContactEnquirySchema, publicCourseEnquirySchema, } from '../crm/crmValidation.js';
function setNoStore(reply) {
    reply.header('Cache-Control', 'no-store');
}
function sendError(request, reply, statusCode, code, message) {
    return reply.code(statusCode).send({
        error: { code, message, requestId: request.id },
    });
}
function extractIdempotencyKey(request) {
    const raw = request.headers['idempotency-key'];
    const val = Array.isArray(raw) ? raw[0] : raw;
    if (!val || typeof val !== 'string')
        return null;
    const trimmed = val.trim();
    if (trimmed.length < 8 || trimmed.length > 128)
        return null;
    return trimmed;
}
export async function publicEnquiriesRoutes(app) {
    const publicRateLimit = {
        max: 15,
        timeWindow: 60_000,
        keyGenerator(request) {
            return `public-enquiry:${request.ip}`;
        },
    };
    // POST /api/v1/public/enquiries (General Contact & Institutional Enquiries)
    app.post('/api/v1/public/enquiries', { config: { rateLimit: publicRateLimit } }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.crm.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Enquiry service is currently unavailable.');
        }
        const parsed = publicContactEnquirySchema.safeParse(request.body);
        if (!parsed.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid contact enquiry payload.');
        }
        if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
            return sendError(request, reply, 400, 'SPAM_REJECTED', 'Unable to process this enquiry.');
        }
        const now = app.auth.now();
        const idempotencyKey = extractIdempotencyKey(request);
        const { lead, deduplicated } = await repo.createLead({
            idempotencyKey,
            fullName: parsed.data.fullName,
            mobile: parsed.data.mobile,
            email: parsed.data.email,
            cityOrArea: null,
            qualification: null,
            organizationName: parsed.data.organizationName,
            courseSlug: null,
            courseTitle: parsed.data.subjectCategory,
            learningMode: 'Online',
            source: 'WEBSITE_CONTACT_FORM',
            sourceDetail: parsed.data.subjectCategory,
            utmSource: parsed.data.utmSource,
            utmMedium: parsed.data.utmMedium,
            utmCampaign: parsed.data.utmCampaign,
            priority: parsed.data.subjectCategory.includes('White-Label') ||
                parsed.data.subjectCategory.includes('Franchise')
                ? 'HIGH'
                : 'MEDIUM',
            assignedCounselorId: null,
            nextFollowUpAt: null,
            message: parsed.data.message,
            createdByUserId: null,
            now,
        }, async (created, tx) => {
            await app.audit.record({
                action: 'crm.lead_created',
                resourceType: 'crm_lead',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                    leadRef: created.leadRef,
                    source: created.source,
                    priority: created.priority,
                    channel: 'public_contact',
                },
            }, { tx, critical: false });
        });
        return reply.code(deduplicated ? 200 : 201).send({
            ok: true,
            enquiryRef: lead.leadRef,
            deduplicated,
            submittedAtIso: lead.createdAt,
        });
    });
    // POST /api/v1/public/course-enquiries (Admissions & Course Enquiries)
    app.post('/api/v1/public/course-enquiries', { config: { rateLimit: publicRateLimit } }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.crm.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Course enquiry service is currently unavailable.');
        }
        const parsed = publicCourseEnquirySchema.safeParse(request.body);
        if (!parsed.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid course enquiry payload.');
        }
        if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
            return sendError(request, reply, 400, 'SPAM_REJECTED', 'Unable to process this enquiry.');
        }
        const now = app.auth.now();
        const idempotencyKey = extractIdempotencyKey(request);
        const { lead, deduplicated } = await repo.createLead({
            idempotencyKey,
            fullName: parsed.data.studentName,
            mobile: parsed.data.mobile,
            email: parsed.data.email,
            cityOrArea: parsed.data.cityOrArea,
            qualification: parsed.data.qualification,
            organizationName: null,
            courseSlug: parsed.data.courseSlug,
            courseTitle: parsed.data.courseTitle,
            learningMode: parsed.data.learningMode,
            source: 'WEBSITE_ADMISSION_FORM',
            sourceDetail: parsed.data.enquirySource ?? 'direct',
            utmSource: parsed.data.utmSource,
            utmMedium: parsed.data.utmMedium,
            utmCampaign: parsed.data.utmCampaign,
            priority: parsed.data.courseSlug !== 'general-counselling' ? 'HIGH' : 'MEDIUM',
            assignedCounselorId: null,
            nextFollowUpAt: null,
            message: parsed.data.message,
            createdByUserId: null,
            now,
        }, async (created, tx) => {
            await app.audit.record({
                action: 'crm.lead_created',
                resourceType: 'crm_lead',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                    leadRef: created.leadRef,
                    source: created.source,
                    priority: created.priority,
                    courseSlug: created.courseSlug ?? 'general',
                    channel: 'public_course_enquiry',
                },
            }, { tx, critical: false });
        });
        return reply.code(deduplicated ? 200 : 201).send({
            ok: true,
            enquiryRef: lead.leadRef,
            deduplicated,
            submittedAtIso: lead.createdAt,
        });
    });
    // POST /api/v1/public/career-quiz-leads (Career Assessment Recommendations)
    app.post('/api/v1/public/career-quiz-leads', { config: { rateLimit: publicRateLimit } }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.crm.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Career assessment lead service is currently unavailable.');
        }
        const parsed = publicCareerQuizLeadSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid career quiz lead payload.');
        }
        if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
            return sendError(request, reply, 400, 'SPAM_REJECTED', 'Unable to process this request.');
        }
        const now = app.auth.now();
        const idempotencyKey = extractIdempotencyKey(request);
        const { lead, deduplicated } = await repo.createLead({
            idempotencyKey,
            fullName: parsed.data.fullName,
            mobile: parsed.data.mobile,
            email: parsed.data.email,
            cityOrArea: null,
            qualification: parsed.data.answers?.background ?? null,
            organizationName: null,
            courseSlug: parsed.data.recommendedCourseSlug,
            courseTitle: parsed.data.recommendedCourseTitle,
            learningMode: parsed.data.learningMode,
            source: 'CAREER_QUIZ',
            sourceDetail: 'career-assessment',
            utmSource: parsed.data.utmSource,
            utmMedium: parsed.data.utmMedium,
            utmCampaign: parsed.data.utmCampaign,
            priority: 'HOT',
            assignedCounselorId: null,
            nextFollowUpAt: null,
            message: `Career Assessment match: ${parsed.data.recommendedCourseTitle}`,
            quizPayload: parsed.data.answers ?? null,
            createdByUserId: null,
            now,
        }, async (created, tx) => {
            await app.audit.record({
                action: 'crm.lead_created',
                resourceType: 'crm_lead',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                    leadRef: created.leadRef,
                    source: created.source,
                    priority: created.priority,
                    courseSlug: created.courseSlug ?? 'career-quiz',
                    channel: 'career_quiz',
                },
            }, { tx, critical: false });
        });
        return reply.code(deduplicated ? 200 : 201).send({
            ok: true,
            enquiryRef: lead.leadRef,
            deduplicated,
            submittedAtIso: lead.createdAt,
        });
    });
}
//# sourceMappingURL=publicEnquiries.js.map