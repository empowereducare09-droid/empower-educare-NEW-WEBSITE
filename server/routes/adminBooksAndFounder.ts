import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { sanitizePlainText } from '../courses/sanitization.js';

/**
 * EMPOWER EDUCARE — ADMIN & PUBLIC BOOKS STORE + FOUNDER PROFILE CMS ROUTES
 *
 * Protected Admin endpoints (strict RBAC + CSRF + exact admin origin + non-PII audit):
 * - GET    /api/v1/admin/books
 * - POST   /api/v1/admin/books
 * - PATCH  /api/v1/admin/books/:bookId
 * - PUT    /api/v1/admin/books/:bookId/partner-template
 * - DELETE /api/v1/admin/books/:bookId/partner-template
 * - GET    /api/v1/admin/cms/founder-profile
 * - PUT    /api/v1/admin/cms/founder-profile
 *
 * Public endpoints (strictly active/published & zero raw Drive/.docx exposure):
 * - GET    /api/v1/public/books
 * - GET    /api/v1/public/cms/founder-profile
 */

const BOOK_CATEGORIES = [
  'TallyPrime & Taxation',
  'Office & Excel',
  'Computer & Digital',
  'Career, English & Management',
] as const;

const COVER_THEMES = [
  'tally_taxation',
  'excel_office',
  'computer_digital',
  'career_management',
] as const;

const FOUNDER_BOOK_CATEGORIES = [
  'TallyPrime & Taxation',
  'Office & Computer',
  'Career, English & Management',
] as const;

interface ServerPartnerTemplate {
  readonly fileName: string;
  readonly updatedAt: string;
  readonly updatedByPartnerCode: string;
  readonly notes: string | null;
}

interface ServerBookRecord {
  readonly id: string;
  readonly slug: string;
  readonly number: string;
  readonly title: string;
  readonly subtitle: string;
  readonly author: string;
  readonly category: (typeof BOOK_CATEGORIES)[number];
  readonly coverTheme: (typeof COVER_THEMES)[number];
  readonly coverImageUrl: string | null;
  readonly edition: string;
  readonly isbn: string;
  readonly pages: number;
  readonly language: string;
  readonly mrpInr: number;
  readonly offerPriceInr: number;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly tableOfContents: readonly string[];
  readonly sampleExcerpt: readonly string[];
  readonly relatedCourseSlug: string;
  readonly isActive: boolean;
  readonly isFeatured: boolean;
  readonly partnerDocxTemplate: ServerPartnerTemplate | null;
}

interface ServerFounderProfile {
  readonly eyebrow: string;
  readonly headline: string;
  readonly subtitle: string;
  readonly bioHeading: string;
  readonly bioParagraphs: readonly string[];
  readonly varanasiHighlights: readonly string[];
  readonly qualifications: readonly {
    readonly credential: string;
    readonly detail: string;
  }[];
  readonly milestones: readonly {
    readonly period: string;
    readonly organization: string;
    readonly location: string;
    readonly role: string;
    readonly summary: string;
  }[];
  readonly ventures: readonly {
    readonly name: string;
    readonly established: string;
    readonly tagline: string;
    readonly description: string;
  }[];
  readonly featuredBooks: readonly {
    readonly number: string;
    readonly title: string;
    readonly category: (typeof FOUNDER_BOOK_CATEGORIES)[number];
    readonly focus: string;
  }[];
  readonly updatedAt: string;
}

function normalizeSafeCoverImageUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    throw new Error('Unsafe cover image URL protocol blocked.');
  }
  if (trimmed.startsWith('/images/')) {
    if (trimmed.includes('..') || /[\s<>'"`]/.test(trimmed)) {
      throw new Error('Invalid local /images/ cover path.');
    }
    return trimmed;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Cover image URL must be a valid https:// URL or /images/ path.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Cover image URL must use https://.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    if (parsed.pathname.includes('/folders/')) {
      throw new Error(
        'Google Drive folder links cannot be used as a cover image. Share a single image file link.'
      );
    }
    const fileMatch = /\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(parsed.pathname);
    const idParam = parsed.searchParams.get('id');
    const fileId = fileMatch?.[1] ?? (idParam && /^[A-Za-z0-9_-]{10,}$/.test(idParam) ? idParam : null);
    if (!fileId) {
      throw new Error('Unable to extract Google Drive image file ID.');
    }
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }
  return parsed.toString();
}

function validateSafeDocxTemplateName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Partner white-label template filename is required.');
  }
  if (
    /^https?:\/\//i.test(trimmed) ||
    /drive\.google\.com/i.test(trimmed) ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\')
  ) {
    throw new Error(
      'Raw URLs, Google Drive links, and path traversal are blocked. Enter a controlled .docx template filename.'
    );
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._\s-]{2,115}\.docx$/i.test(trimmed)) {
    throw new Error(
      'Template must be a valid .docx filename (letters, numbers, spaces, hyphens, underscores).'
    );
  }
  return trimmed;
}

const bookIdParamsSchema = z.object({
  bookId: z.string().trim().min(2).max(80).regex(/^[A-Za-z0-9_-]+$/),
});

const createBookBodySchema = z
  .object({
    title: z.string().trim().min(2).max(160).transform((v) => sanitizePlainText(v)),
    subtitle: z.string().trim().min(2).max(240).transform((v) => sanitizePlainText(v)),
    author: z.string().trim().min(2).max(120).optional().transform((v) => (v ? sanitizePlainText(v) : 'Ashish Verma')),
    category: z.enum(BOOK_CATEGORIES),
    coverTheme: z.enum(COVER_THEMES).optional(),
    coverImageUrl: z.string().max(600).nullable().optional(),
    edition: z.string().trim().max(80).optional().transform((v) => (v ? sanitizePlainText(v) : '2026 Verified Edition')),
    isbn: z.string().trim().max(40).optional().transform((v) => (v ? sanitizePlainText(v) : 'EE-PUB-2026-NEW')),
    pages: z.number().int().min(16).max(2000).optional().default(180),
    language: z.string().trim().max(80).optional().transform((v) => (v ? sanitizePlainText(v) : 'English (Easy Indian Context)')),
    mrpInr: z.number().int().min(1).max(100000),
    offerPriceInr: z.number().int().min(1).max(100000),
    summary: z.string().trim().min(10).max(1200).transform((v) => sanitizePlainText(v)),
    sampleNote: z.string().trim().max(1500).optional().transform((v) => (v ? sanitizePlainText(v) : undefined)),
    highlights: z.array(z.string().trim().min(2).max(240).transform((v) => sanitizePlainText(v))).max(8).optional(),
    tableOfContents: z.array(z.string().trim().min(2).max(240).transform((v) => sanitizePlainText(v))).max(16).optional(),
    relatedCourseSlug: z.string().trim().max(120).optional(),
    isActive: z.boolean().optional().default(true),
    isFeatured: z.boolean().optional().default(false),
  })
  .strict();

const updateBookBodySchema = createBookBodySchema.partial().strict();

const assignPartnerTemplateSchema = z
  .object({
    fileName: z.string().trim().min(5).max(128),
    partnerCode: z.string().trim().min(3).max(40).default('EE-ADMIN-WL'),
    notes: z.string().trim().max(400).nullable().optional().transform((v) => (v ? sanitizePlainText(v) : null)),
  })
  .strict();

const updateFounderProfileSchema = z
  .object({
    eyebrow: z.string().trim().min(4).max(240).transform((v) => sanitizePlainText(v)),
    headline: z.string().trim().min(4).max(240).transform((v) => sanitizePlainText(v)),
    subtitle: z.string().trim().min(10).max(500).transform((v) => sanitizePlainText(v)),
    bioHeading: z.string().trim().min(3).max(200).transform((v) => sanitizePlainText(v)),
    bioParagraphs: z.array(z.string().trim().min(10).max(1200).transform((v) => sanitizePlainText(v))).min(1).max(8),
    varanasiHighlights: z.array(z.string().trim().min(4).max(240).transform((v) => sanitizePlainText(v))).max(12),
    qualifications: z
      .array(
        z
          .object({
            credential: z.string().trim().min(2).max(120).transform((v) => sanitizePlainText(v)),
            detail: z.string().trim().min(2).max(240).transform((v) => sanitizePlainText(v)),
          })
          .strict()
      )
      .min(1)
      .max(12),
    milestones: z
      .array(
        z
          .object({
            period: z.string().trim().min(2).max(60).transform((v) => sanitizePlainText(v)),
            organization: z.string().trim().min(2).max(180).transform((v) => sanitizePlainText(v)),
            location: z.string().trim().min(2).max(120).transform((v) => sanitizePlainText(v)),
            role: z.string().trim().min(2).max(160).transform((v) => sanitizePlainText(v)),
            summary: z.string().trim().min(10).max(800).transform((v) => sanitizePlainText(v)),
          })
          .strict()
      )
      .min(1)
      .max(12),
    ventures: z
      .array(
        z
          .object({
            name: z.string().trim().min(2).max(140).transform((v) => sanitizePlainText(v)),
            established: z.string().trim().min(2).max(60).transform((v) => sanitizePlainText(v)),
            tagline: z.string().trim().min(2).max(200).transform((v) => sanitizePlainText(v)),
            description: z.string().trim().min(10).max(800).transform((v) => sanitizePlainText(v)),
          })
          .strict()
      )
      .max(8),
    featuredBooks: z
      .array(
        z
          .object({
            number: z.string().trim().min(1).max(8).transform((v) => sanitizePlainText(v)),
            title: z.string().trim().min(2).max(180).transform((v) => sanitizePlainText(v)),
            category: z.enum(FOUNDER_BOOK_CATEGORIES),
            focus: z.string().trim().min(5).max(400).transform((v) => sanitizePlainText(v)),
          })
          .strict()
      )
      .max(32),
  })
  .strict();

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 403 | 404,
  code: string,
  message: string
) {
  setNoStore(reply);
  return reply.code(statusCode).send({
    error: { code, message, requestId: request.id },
  });
}

function toPublicBookProjection(book: ServerBookRecord) {
  const savingsInr = Math.max(0, book.mrpInr - book.offerPriceInr);
  const savingsPercent =
    book.mrpInr > 0 ? Math.round((savingsInr / book.mrpInr) * 100) : 0;
  return {
    id: book.id,
    slug: book.slug,
    number: book.number,
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    category: book.category,
    coverTheme: book.coverTheme,
    coverImageUrl: book.coverImageUrl,
    edition: book.edition,
    isbn: book.isbn,
    pages: book.pages,
    language: book.language,
    mrpInr: book.mrpInr,
    offerPriceInr: book.offerPriceInr,
    savingsInr,
    savingsPercent,
    summary: book.summary,
    highlights: book.highlights,
    tableOfContents: book.tableOfContents,
    sampleExcerpt: book.sampleExcerpt,
    relatedCourseSlug: book.relatedCourseSlug,
    isActive: book.isActive,
    isFeatured: book.isFeatured,
    hasPartnerTemplateConfigured: book.partnerDocxTemplate !== null,
  };
}

function toAdminBookProjection(book: ServerBookRecord) {
  return {
    ...toPublicBookProjection(book),
    partnerDocxTemplate: book.partnerDocxTemplate,
  };
}

export async function adminBooksAndFounderRoutes(
  app: FastifyInstance
): Promise<void> {
  // Runtime catalog store (backed by validated mutations & audit logging)
  const booksStore = new Map<string, ServerBookRecord>();
  let founderProfileState: ServerFounderProfile | null = null;
  let bookSeq = 16;

  // PUBLIC: GET /api/v1/public/books (active books only, zero partner .docx exposure)
  app.get('/api/v1/public/books', async (_request, reply) => {
    setNoStore(reply);
    const items = Array.from(booksStore.values())
      .filter((b) => b.isActive)
      .map(toPublicBookProjection);
    return reply.code(200).send({ books: items, total: items.length });
  });

  // ADMIN: GET /api/v1/admin/books
  app.get(
    '/api/v1/admin/books',
    { preHandler: [requirePermission('courses.view')] },
    async (_request, reply) => {
      setNoStore(reply);
      const items = Array.from(booksStore.values()).map(toAdminBookProjection);
      return reply.code(200).send({ books: items, total: items.length });
    }
  );

  // ADMIN: POST /api/v1/admin/books
  app.post(
    '/api/v1/admin/books',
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
      const auth = request.adminAuth!;
      const parsed = createBookBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid book payload.'
        );
      }
      const data = parsed.data;
      if (data.offerPriceInr > data.mrpInr) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Offer price cannot exceed MRP.'
        );
      }

      let normalizedCoverUrl: string | null = null;
      try {
        normalizedCoverUrl = normalizeSafeCoverImageUrl(data.coverImageUrl);
      } catch (err) {
        return sendError(
          request,
          reply,
          400,
          'INVALID_COVER_URL',
          err instanceof Error ? err.message : 'Invalid cover image URL.'
        );
      }

      bookSeq += 1;
      const num = String(bookSeq).padStart(2, '0');
      const slug = data.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || `book-${num}`;
      const id = `ebook-${num}`;

      const record: ServerBookRecord = {
        id,
        slug,
        number: num,
        title: data.title,
        subtitle: data.subtitle,
        author: data.author ?? 'Ashish Verma',
        category: data.category,
        coverTheme: data.coverTheme ?? 'tally_taxation',
        coverImageUrl: normalizedCoverUrl,
        edition: data.edition ?? '2026 Verified Edition',
        isbn: data.isbn ?? `EE-PUB-2026-${num}`,
        pages: data.pages ?? 180,
        language: data.language ?? 'English (Easy Indian Context)',
        mrpInr: data.mrpInr,
        offerPriceInr: data.offerPriceInr,
        summary: data.summary,
        highlights: data.highlights ?? [],
        tableOfContents: data.tableOfContents ?? [],
        sampleExcerpt: data.sampleNote ? [data.sampleNote] : [data.summary],
        relatedCourseSlug: data.relatedCourseSlug || 'cae-certified-accounting-executive',
        isActive: data.isActive ?? true,
        isFeatured: data.isFeatured ?? false,
        partnerDocxTemplate: null,
      };
      booksStore.set(id, record);

      await app.audit.record({
        action: 'ebook.created',
        actor: {
          userId: auth.userId,
          firebaseUid: auth.firebaseUid,
          roles: auth.roles,
        },
        resourceType: 'ebook',
        resourceId: id,
        outcome: 'success',
        requestId: request.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        occurredAt: app.auth.now(),
        metadata: {
          bookId: id,
          category: record.category,
          isActive: record.isActive,
          isFeatured: record.isFeatured,
        },
      });

      return reply.code(201).send({ book: toAdminBookProjection(record) });
    }
  );

  // ADMIN: PATCH /api/v1/admin/books/:bookId
  app.patch(
    '/api/v1/admin/books/:bookId',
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
      const auth = request.adminAuth!;
      const params = bookIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid book ID.');
      }
      const existing = booksStore.get(params.data.bookId);
      if (!existing) {
        return sendError(request, reply, 404, 'BOOK_NOT_FOUND', 'Book not found.');
      }

      const parsed = updateBookBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid book update payload.'
        );
      }
      const patch = parsed.data;
      const nextMrp = patch.mrpInr ?? existing.mrpInr;
      const nextOffer = patch.offerPriceInr ?? existing.offerPriceInr;
      if (nextOffer > nextMrp) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Offer price cannot exceed MRP.');
      }

      let nextCoverUrl = existing.coverImageUrl;
      if (patch.coverImageUrl !== undefined) {
        try {
          nextCoverUrl = normalizeSafeCoverImageUrl(patch.coverImageUrl);
        } catch (err) {
          return sendError(
            request,
            reply,
            400,
            'INVALID_COVER_URL',
            err instanceof Error ? err.message : 'Invalid cover image URL.'
          );
        }
      }

      const updated: ServerBookRecord = {
        ...existing,
        title: patch.title ?? existing.title,
        subtitle: patch.subtitle ?? existing.subtitle,
        author: patch.author ?? existing.author,
        category: patch.category ?? existing.category,
        coverTheme: patch.coverTheme ?? existing.coverTheme,
        coverImageUrl: nextCoverUrl,
        edition: patch.edition ?? existing.edition,
        isbn: patch.isbn ?? existing.isbn,
        pages: patch.pages ?? existing.pages,
        language: patch.language ?? existing.language,
        mrpInr: nextMrp,
        offerPriceInr: nextOffer,
        summary: patch.summary ?? existing.summary,
        sampleExcerpt:
          patch.sampleNote !== undefined
            ? patch.sampleNote
              ? [patch.sampleNote]
              : existing.sampleExcerpt
            : existing.sampleExcerpt,
        highlights: patch.highlights ?? existing.highlights,
        tableOfContents: patch.tableOfContents ?? existing.tableOfContents,
        relatedCourseSlug: patch.relatedCourseSlug ?? existing.relatedCourseSlug,
        isActive: patch.isActive ?? existing.isActive,
        isFeatured: patch.isFeatured ?? existing.isFeatured,
      };
      booksStore.set(updated.id, updated);

      await app.audit.record({
        action: 'ebook.updated',
        actor: {
          userId: auth.userId,
          firebaseUid: auth.firebaseUid,
          roles: auth.roles,
        },
        resourceType: 'ebook',
        resourceId: updated.id,
        outcome: 'success',
        requestId: request.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        occurredAt: app.auth.now(),
        metadata: {
          bookId: updated.id,
          isActive: updated.isActive,
          isFeatured: updated.isFeatured,
        },
      });

      return reply.code(200).send({ book: toAdminBookProjection(updated) });
    }
  );

  // ADMIN: PUT /api/v1/admin/books/:bookId/partner-template
  app.put(
    '/api/v1/admin/books/:bookId/partner-template',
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
      const auth = request.adminAuth!;
      const params = bookIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid book ID.');
      }
      const existing = booksStore.get(params.data.bookId);
      if (!existing) {
        return sendError(request, reply, 404, 'BOOK_NOT_FOUND', 'Book not found.');
      }
      const parsed = assignPartnerTemplateSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid partner template payload.'
        );
      }

      let safeFileName: string;
      try {
        safeFileName = validateSafeDocxTemplateName(parsed.data.fileName);
      } catch (err) {
        return sendError(
          request,
          reply,
          400,
          'INVALID_TEMPLATE_FILENAME',
          err instanceof Error ? err.message : 'Invalid .docx template filename.'
        );
      }

      const now = app.auth.now();
      const updated: ServerBookRecord = {
        ...existing,
        partnerDocxTemplate: {
          fileName: safeFileName,
          updatedAt: now.toISOString(),
          updatedByPartnerCode: parsed.data.partnerCode.trim().toUpperCase(),
          notes: parsed.data.notes ?? null,
        },
      };
      booksStore.set(updated.id, updated);

      await app.audit.record({
        action: 'ebook.whitelabel_docx.attach',
        actor: {
          userId: auth.userId,
          firebaseUid: auth.firebaseUid,
          roles: auth.roles,
        },
        resourceType: 'ebook',
        resourceId: updated.id,
        outcome: 'success',
        requestId: request.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        occurredAt: now,
        metadata: {
          bookId: updated.id,
          templateFileName: safeFileName,
        },
      });

      return reply.code(200).send({ book: toAdminBookProjection(updated) });
    }
  );

  // ADMIN: DELETE /api/v1/admin/books/:bookId/partner-template
  app.delete(
    '/api/v1/admin/books/:bookId/partner-template',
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
      const auth = request.adminAuth!;
      const params = bookIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid book ID.');
      }
      const existing = booksStore.get(params.data.bookId);
      if (!existing) {
        return sendError(request, reply, 404, 'BOOK_NOT_FOUND', 'Book not found.');
      }
      const updated: ServerBookRecord = {
        ...existing,
        partnerDocxTemplate: null,
      };
      booksStore.set(updated.id, updated);

      await app.audit.record({
        action: 'ebook.whitelabel_docx.removed',
        actor: {
          userId: auth.userId,
          firebaseUid: auth.firebaseUid,
          roles: auth.roles,
        },
        resourceType: 'ebook',
        resourceId: updated.id,
        outcome: 'success',
        requestId: request.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        occurredAt: app.auth.now(),
        metadata: { bookId: updated.id },
      });

      return reply.code(200).send({ book: toAdminBookProjection(updated) });
    }
  );

  // PUBLIC: GET /api/v1/public/cms/founder-profile
  app.get('/api/v1/public/cms/founder-profile', async (_request, reply) => {
    setNoStore(reply);
    return reply.code(200).send({ profile: founderProfileState });
  });

  // ADMIN: GET /api/v1/admin/cms/founder-profile
  app.get(
    '/api/v1/admin/cms/founder-profile',
    { preHandler: [requirePermission('cms.view')] },
    async (_request, reply) => {
      setNoStore(reply);
      return reply.code(200).send({ profile: founderProfileState });
    }
  );

  // ADMIN: PUT /api/v1/admin/cms/founder-profile
  app.put(
    '/api/v1/admin/cms/founder-profile',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('cms.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const auth = request.adminAuth!;
      const parsed = updateFounderProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid Founder profile payload.'
        );
      }

      const now = app.auth.now();
      founderProfileState = {
        ...parsed.data,
        updatedAt: now.toISOString(),
      };

      await app.audit.record({
        action: 'cms.founder_profile_updated',
        actor: {
          userId: auth.userId,
          firebaseUid: auth.firebaseUid,
          roles: auth.roles,
        },
        resourceType: 'cms_founder_profile',
        resourceId: 'founder-ashish-verma',
        outcome: 'success',
        requestId: request.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        occurredAt: now,
        metadata: {
          qualificationsCount: founderProfileState.qualifications.length,
          milestonesCount: founderProfileState.milestones.length,
          venturesCount: founderProfileState.ventures.length,
          featuredBooksCount: founderProfileState.featuredBooks.length,
        },
      });

      return reply.code(200).send({ profile: founderProfileState });
    }
  );
}
