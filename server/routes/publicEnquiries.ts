import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  publicAdmissionApplicationSchema,
  publicCareerQuizLeadSchema,
  publicContactEnquirySchema,
  publicCourseEnquirySchema,
  publicPlacementRequestSchema,
  resolvePublicEnquirySource,
} from '../crm/crmValidation.js';
import { FinanceRepositoryError } from '../finance/financeRepository.js';
import { publicFeePaymentSubmissionSchema } from '../finance/financeValidation.js';

function formatIstTimestamp(isoOrDate: Date | string): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)} IST`;
}

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 429 | 503,
  code: string,
  message: string
) {
  return reply.code(statusCode).send({
    error: { code, message, requestId: request.id },
  });
}

function extractIdempotencyKey(request: FastifyRequest): string | null {
  const raw = request.headers['idempotency-key'];
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  return trimmed;
}

export async function publicEnquiriesRoutes(app: FastifyInstance): Promise<void> {
  const publicRateLimit = {
    max: 15,
    timeWindow: 60_000,
    keyGenerator(request: FastifyRequest): string {
      return `public-enquiry:${request.ip}`;
    },
  };

  // POST /api/v1/public/enquiries (General Contact & Institutional Enquiries)
  app.post(
    '/api/v1/public/enquiries',
    { config: { rateLimit: publicRateLimit } },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Enquiry service is currently unavailable.'
        );
      }

      const parsed = publicContactEnquirySchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid contact enquiry payload.'
        );
      }

      if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
        return sendError(request, reply, 400, 'SPAM_REJECTED', 'Unable to process this enquiry.');
      }

      const now = app.auth.now();
      const idempotencyKey = extractIdempotencyKey(request);
      const resolvedSource = resolvePublicEnquirySource({
        channel: 'contact',
        enquirySource: parsed.data.enquirySource,
        subjectCategory: parsed.data.subjectCategory,
        utmSource: parsed.data.utmSource,
        utmMedium: parsed.data.utmMedium,
        utmCampaign: parsed.data.utmCampaign,
      });

      const { lead, deduplicated } = await repo.createLead(
        {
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
          source: resolvedSource,
          sourceDetail: parsed.data.enquirySource
            ? `${parsed.data.subjectCategory} (${parsed.data.enquirySource})`
            : parsed.data.subjectCategory,
          utmSource: parsed.data.utmSource,
          utmMedium: parsed.data.utmMedium,
          utmCampaign: parsed.data.utmCampaign,
          priority:
            resolvedSource === 'PARTNER' ||
            parsed.data.subjectCategory.includes('White-Label') ||
            parsed.data.subjectCategory.includes('Franchise')
              ? 'HIGH'
              : 'MEDIUM',
          assignedCounselorId: null,
          nextFollowUpAt: null,
          message: parsed.data.message,
          createdByUserId: null,
          now,
        },
        async (created, tx) => {
          await app.audit.record(
            {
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
            },
            { tx, critical: false }
          );
        }
      );

      return reply.code(deduplicated ? 200 : 201).send({
        ok: true,
        enquiryRef: lead.leadRef,
        deduplicated,
        submittedAtIso: lead.createdAt,
      });
    }
  );

  // POST /api/v1/public/course-enquiries (Admissions & Course Enquiries)
  app.post(
    '/api/v1/public/course-enquiries',
    { config: { rateLimit: publicRateLimit } },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Course enquiry service is currently unavailable.'
        );
      }

      const parsed = publicCourseEnquirySchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid course enquiry payload.'
        );
      }

      if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
        return sendError(request, reply, 400, 'SPAM_REJECTED', 'Unable to process this enquiry.');
      }

      const now = app.auth.now();
      const idempotencyKey = extractIdempotencyKey(request);
      const resolvedSource = resolvePublicEnquirySource({
        channel: 'course_enquiry',
        enquirySource: parsed.data.enquirySource,
        courseSlug: parsed.data.courseSlug,
        utmSource: parsed.data.utmSource,
        utmMedium: parsed.data.utmMedium,
        utmCampaign: parsed.data.utmCampaign,
      });

      const { lead, deduplicated } = await repo.createLead(
        {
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
          source: resolvedSource,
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
        },
        async (created, tx) => {
          await app.audit.record(
            {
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
            },
            { tx, critical: false }
          );
        }
      );

      return reply.code(deduplicated ? 200 : 201).send({
        ok: true,
        enquiryRef: lead.leadRef,
        deduplicated,
        submittedAtIso: lead.createdAt,
      });
    }
  );

  // POST /api/v1/public/career-quiz-leads (Career Assessment Recommendations)
  app.post(
    '/api/v1/public/career-quiz-leads',
    { config: { rateLimit: publicRateLimit } },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Career assessment lead service is currently unavailable.'
        );
      }

      const parsed = publicCareerQuizLeadSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid career quiz lead payload.'
        );
      }

      if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
        return sendError(request, reply, 400, 'SPAM_REJECTED', 'Unable to process this request.');
      }

      const now = app.auth.now();
      const idempotencyKey = extractIdempotencyKey(request);
      const resolvedSource = resolvePublicEnquirySource({
        channel: 'career_quiz',
        enquirySource: parsed.data.enquirySource,
        utmSource: parsed.data.utmSource,
        utmMedium: parsed.data.utmMedium,
        utmCampaign: parsed.data.utmCampaign,
      });

      const { lead, deduplicated } = await repo.createLead(
        {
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
          source: resolvedSource,
          sourceDetail:
            resolvedSource === 'AI_CAREER_COUNSELOR'
              ? 'ai-career-counselor'
              : 'career-assessment',
          utmSource: parsed.data.utmSource,
          utmMedium: parsed.data.utmMedium,
          utmCampaign: parsed.data.utmCampaign,
          priority: 'HOT',
          assignedCounselorId: null,
          nextFollowUpAt: null,
          message:
            resolvedSource === 'AI_CAREER_COUNSELOR'
              ? `AI Career Counselor match: ${parsed.data.recommendedCourseTitle}`
              : `Career Assessment match: ${parsed.data.recommendedCourseTitle}`,
          quizPayload: parsed.data.answers ?? null,
          createdByUserId: null,
          now,
        },
        async (created, tx) => {
          await app.audit.record(
            {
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
            },
            { tx, critical: false }
          );
        }
      );

      return reply.code(deduplicated ? 200 : 201).send({
        ok: true,
        enquiryRef: lead.leadRef,
        deduplicated,
        submittedAtIso: lead.createdAt,
      });
    }
  );

  // POST /api/v1/public/fee-payments/submit (Bank UPI QR & Razorpay Verification Queue)
  app.post(
    '/api/v1/public/fee-payments/submit',
    { config: { rateLimit: publicRateLimit } },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Online fee payment submission service is currently unavailable.'
        );
      }

      const parsed = publicFeePaymentSubmissionSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid fee payment submission payload.'
        );
      }

      if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
        return sendError(
          request,
          reply,
          400,
          'SPAM_REJECTED',
          'Unable to process this payment reference.'
        );
      }

      const now = app.auth.now();
      const idempotencyKey = extractIdempotencyKey(request);
      try {
        const { submission, deduplicated } = await repo.submitPublicFeePayment({
          idempotencyKey,
          paymentMethod: parsed.data.paymentMethod,
          studentOrAdmissionId: parsed.data.studentOrAdmissionId ?? null,
          studentName: parsed.data.studentName,
          mobile: parsed.data.mobile,
          courseSlug: parsed.data.courseSlug,
          courseTitle: parsed.data.courseTitle,
          amountInr: parsed.data.amountInr,
          utrOrReference: parsed.data.utrOrReference,
          gatewayOrderId: parsed.data.gatewayOrderId ?? null,
          gatewayPaymentId: parsed.data.gatewayPaymentId ?? null,
          gatewaySignature: parsed.data.gatewaySignature ?? null,
          paymentDate: parsed.data.paymentDate,
          notes: parsed.data.notes ?? null,
          now,
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'fee.online_submission_created',
                resourceType: 'fee_payment_submission',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  submissionRef: created.submissionRef,
                  paymentMethod: created.paymentMethod,
                  courseSlug: created.courseSlug,
                  amountInr: created.amountInr,
                  gatewaySignatureVerified: created.gatewaySignatureVerified,
                },
              },
              { tx, critical: false }
            );
          },
        });

        // SECURITY: Return ONLY opaque submission reference & pending verification status — never student PII.
        return reply.code(deduplicated ? 200 : 201).send({
          ok: true,
          submissionRef: submission.submissionRef,
          status: submission.status,
          gatewaySignatureVerified: submission.gatewaySignatureVerified,
          submittedAtIst: submission.submittedAtIst,
          deduplicated,
        });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, 400, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/public/placement-requests (Offline Classroom & Online Job Assistance Requests)
  app.post(
    '/api/v1/public/placement-requests',
    { config: { rateLimit: publicRateLimit } },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Placement assistance service is currently unavailable.'
        );
      }

      const parsed = publicPlacementRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid placement assistance request.'
        );
      }

      if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
        return sendError(
          request,
          reply,
          400,
          'SPAM_REJECTED',
          'Unable to process this request.'
        );
      }

      const now = app.auth.now();
      const idempotencyKey = extractIdempotencyKey(request);
      const mappedMode: 'Online' | 'Classroom' | 'Hybrid' =
        parsed.data.learningTrack === 'Online Live / Recorded'
          ? 'Online'
          : parsed.data.learningTrack === 'Hybrid'
            ? 'Hybrid'
            : 'Classroom';

      const composedMessage = [
        `Placement Track: ${parsed.data.learningTrack}`,
        `Target Role: ${parsed.data.preferredRole}`,
        parsed.data.studentOrAdmissionCode
          ? `Student/Admission ID: ${parsed.data.studentOrAdmissionCode}`
          : null,
        parsed.data.notes ? `Notes: ${parsed.data.notes}` : null,
      ]
        .filter(Boolean)
        .join(' | ');

      const { lead, deduplicated } = await repo.createLead(
        {
          idempotencyKey,
          fullName: parsed.data.fullName,
          mobile: parsed.data.mobile,
          email: parsed.data.email,
          cityOrArea: parsed.data.cityOrArea,
          qualification: null,
          organizationName: null,
          courseSlug: 'placement-assistance',
          courseTitle: `Placement Cell — ${parsed.data.preferredRole}`,
          learningMode: mappedMode,
          source: 'CAREER_PLACEMENT_CELL',
          sourceDetail: parsed.data.learningTrack,
          utmSource: parsed.data.utmSource,
          utmMedium: parsed.data.utmMedium,
          utmCampaign: parsed.data.utmCampaign,
          priority: 'HIGH',
          assignedCounselorId: null,
          nextFollowUpAt: null,
          message: composedMessage,
          createdByUserId: null,
          now,
        },
        async (created, tx) => {
          await app.audit.record(
            {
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
                channel: 'placement_assistance',
              },
            },
            { tx, critical: false }
          );
        }
      );

      return reply.code(deduplicated ? 200 : 201).send({
        ok: true,
        enquiryRef: lead.leadRef,
        requestRef: lead.leadRef,
        deduplicated,
        submittedAtIso: lead.createdAt,
      });
    }
  );

  // POST /api/v1/public/admissions (Complete Online Admission Form with Private Photo & Academic Docs)
  app.post(
    '/api/v1/public/admissions',
    {
      bodyLimit: 1024 * 1024 * 4,
      config: { rateLimit: publicRateLimit },
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Online admission service is currently unavailable.'
        );
      }

      const parsed = publicAdmissionApplicationSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid online admission application payload.'
        );
      }

      if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
        return sendError(
          request,
          reply,
          400,
          'SPAM_REJECTED',
          'Unable to process this admission application.'
        );
      }

      const now = app.auth.now();
      const idempotencyKey = extractIdempotencyKey(request);

      const { admission, deduplicated } = await repo.submitPublicAdmissionApplication(
        {
          idempotencyKey,
          studentName: parsed.data.studentName,
          dateOfBirth: parsed.data.dateOfBirth,
          gender: parsed.data.gender,
          mobile: parsed.data.mobile,
          email: parsed.data.email,
          residentialAddress: parsed.data.residentialAddress,
          academicQualification: parsed.data.academicQualification,
          guardianName: parsed.data.guardianName,
          guardianContact: parsed.data.guardianContact,
          courseSlug: parsed.data.courseSlug,
          courseTitle: parsed.data.courseTitle,
          learningMode: parsed.data.learningMode,
          preferredBatchTiming: parsed.data.preferredBatchTiming,
          studentPhotoUrl: parsed.data.studentPhotoUrl,
          supportingDocuments: parsed.data.supportingDocuments,
          remarks: parsed.data.remarks,
          now,
        },
        async (created, tx) => {
          await app.audit.record(
            {
              action: 'admission.created',
              resourceType: 'admission',
              resourceId: created.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: now,
              metadata: {
                admissionNumber: created.admissionNumber,
                studentCode: created.studentCode,
                courseSlug: created.courseSlug,
                learningMode: created.learningMode,
              },
            },
            { tx, critical: false }
          );
        }
      );

      if (!deduplicated) {
        const admissionLeadSource = resolvePublicEnquirySource({
          channel: 'admission_form',
          utmSource: parsed.data.utmSource,
          utmMedium: parsed.data.utmMedium,
          utmCampaign: parsed.data.utmCampaign,
        });
        await repo.createLead({
          idempotencyKey: idempotencyKey ? `pubadm-lead-${idempotencyKey}` : null,
          fullName: parsed.data.studentName,
          mobile: parsed.data.mobile,
          email: parsed.data.email,
          cityOrArea: parsed.data.residentialAddress.slice(0, 140),
          qualification: parsed.data.academicQualification,
          organizationName: null,
          courseSlug: parsed.data.courseSlug,
          courseTitle: parsed.data.courseTitle,
          learningMode: parsed.data.learningMode,
          source: admissionLeadSource,
          sourceDetail: `Public Online Admission Form (${admission.admissionNumber})`,
          utmSource: parsed.data.utmSource,
          utmMedium: parsed.data.utmMedium,
          utmCampaign: parsed.data.utmCampaign,
          priority: 'HOT',
          assignedCounselorId: null,
          nextFollowUpAt: null,
          message: `Provisional Admission ${admission.admissionNumber} · Preferred Batch: ${parsed.data.preferredBatchTiming}`,
          createdByUserId: null,
          now,
        });
      }

      // SECURITY: Return ONLY safe confirmation receipt details — NEVER echo private photo/doc blobs or full PII.
      return reply.code(deduplicated ? 200 : 201).send({
        ok: true,
        applicationRef: admission.admissionNumber,
        admissionNumber: admission.admissionNumber,
        studentCode: admission.studentCode,
        admissionStatus: admission.admissionStatus,
        courseTitle: admission.courseTitle,
        learningMode: admission.learningMode,
        preferredBatchTiming: admission.batchTiming ?? parsed.data.preferredBatchTiming,
        photoAttached: Boolean(admission.studentPhotoUrl),
        documentsCount: admission.documentsJson.length,
        deduplicated,
        submittedAtIso: admission.createdAt,
        submittedAtIst: formatIstTimestamp(admission.createdAt),
      });
    }
  );
}
