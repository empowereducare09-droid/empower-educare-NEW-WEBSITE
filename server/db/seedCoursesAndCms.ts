import { eq } from 'drizzle-orm';
import { loadEnv } from '../config/env.js';
import { createDatabaseClient, type MasterAdminDb } from './client.js';
import {
  cmsPages,
  cmsPageVersions,
  coursePriceHistory,
  courses,
  courseVersions,
} from './schema/courses.js';
import {
  OFFICIAL_20_COURSES_SEED,
  OFFICIAL_CMS_PAGES_SEED,
} from '../courses/officialCourseSeedData.js';

/**
 * EMPOWER EDUCARE — IDEMPOTENT PHASE 2 COURSE & CMS SEEDER
 *
 * SAFETY GUARANTEES:
 * - Preserves all 20 official courses (`EE-MASTER-01` through `EE-MASTER-20`),
 *   canonical slugs, official ordering, and verified CAE & TallyPrime Ultimate data.
 * - Strictly idempotent: checks existence by `courseCode` / `slug` and NEVER
 *   creates duplicates or overwrites admin-edited records.
 * - Produces a structured Course Import Report documenting inserted vs preserved
 *   courses and verified vs incomplete content fields.
 */

export interface CourseImportItemReport {
  readonly courseCode: string;
  readonly slug: string;
  readonly name: string;
  readonly action: 'inserted' | 'preserved_existing';
  readonly contentCompleteness: string;
  readonly hasVerifiedFee: boolean;
  readonly hasVerifiedDuration: boolean;
  readonly hasVerifiedModuleOutline: boolean;
  readonly missingOwnerFields: readonly string[];
}

export interface Phase2SeedReport {
  readonly coursesTotalInRegistry: number;
  readonly coursesInserted: number;
  readonly coursesPreservedExisting: number;
  readonly cmsPagesInserted: number;
  readonly cmsPagesPreservedExisting: number;
  readonly verifiedCoursesCount: number;
  readonly incompleteCoursesCount: number;
  readonly items: readonly CourseImportItemReport[];
}

export function buildCourseCompletenessSummary(
  entry: (typeof OFFICIAL_20_COURSES_SEED)[number]
): Omit<CourseImportItemReport, 'action'> {
  const missing: string[] = [];
  const hasVerifiedFee = entry.content.commercial.onlineCourseFeeInr !== null;
  const hasVerifiedDuration = entry.content.academic.durationMonths !== null;
  const hasVerifiedModuleOutline = entry.content.academic.modules.length > 0;

  if (!hasVerifiedFee) missing.push('online_course_fee');
  if (!hasVerifiedDuration) missing.push('academic_duration');
  if (!hasVerifiedModuleOutline) missing.push('module_outline');
  if (!entry.content.shortDescription && !entry.content.fullDescription) {
    missing.push('course_description');
  }
  const hasDetailedTopics = entry.content.academic.modules.some(
    (m) => m.topics.length > 0 || m.topicGroups.length > 0
  );
  if (!hasDetailedTopics) {
    missing.push('detailed_module_topics');
  }

  return {
    courseCode: entry.courseCode,
    slug: entry.slug,
    name: entry.name,
    contentCompleteness: entry.contentCompleteness,
    hasVerifiedFee,
    hasVerifiedDuration,
    hasVerifiedModuleOutline,
    missingOwnerFields: missing,
  };
}

export async function seedPhase2CoursesAndCms(
  db: MasterAdminDb
): Promise<Phase2SeedReport> {
  let coursesInserted = 0;
  let coursesPreservedExisting = 0;
  let cmsPagesInserted = 0;
  let cmsPagesPreservedExisting = 0;
  const items: CourseImportItemReport[] = [];

  const now = new Date();

  for (const entry of OFFICIAL_20_COURSES_SEED) {
    const summary = buildCourseCompletenessSummary(entry);

    const existing = await db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.courseCode, entry.courseCode))
      .limit(1);

    if (existing.length > 0) {
      coursesPreservedExisting += 1;
      items.push({ ...summary, action: 'preserved_existing' });
      continue;
    }

    await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(courses)
        .values({
          courseCode: entry.courseCode,
          eduOsCourseId: entry.content.eduOsCourseId,
          slug: entry.slug,
          legacySlugs: [...entry.content.legacySlugs],
          name: entry.name,
          fullForm: entry.fullForm,
          courseType: entry.content.courseType,
          categoryId: null,
          level: entry.content.level,
          aiPowered: entry.aiPowered,
          featured: entry.content.featured,
          displayOrder: entry.displayOrder,
          status: entry.status,
          contentCompleteness: entry.contentCompleteness,
          draftVersionNumber: 1,
          publishedVersionNumber: entry.status === 'published' ? 1 : null,
          draftData: entry.content,
          publishedData: entry.status === 'published' ? entry.content : null,
          lockVersion: 1,
          publishedAt: entry.status === 'published' ? now : null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: courses.id });

      if (!inserted) {
        coursesPreservedExisting += 1;
        items.push({ ...summary, action: 'preserved_existing' });
        return;
      }

      await tx.insert(courseVersions).values({
        courseId: inserted.id,
        versionNumber: 1,
        status: entry.status,
        changeSummary:
          'Initial Phase 2 migration from verified Phase 3A/3D Central Course Master registry.',
        snapshot: entry.content,
        createdAt: now,
        publishedAt: entry.status === 'published' ? now : null,
      });

      if (entry.content.commercial.onlineCourseFeeInr !== null) {
        await tx.insert(coursePriceHistory).values({
          courseId: inserted.id,
          pricingType: entry.content.commercial.pricingType,
          currency: entry.content.commercial.currency,
          previousOnlineFeeInr: null,
          newOnlineFeeInr: entry.content.commercial.onlineCourseFeeInr,
          previousClassroomFeeInr: null,
          newClassroomFeeInr:
            entry.content.commercial.optionalClassroom?.totalClassroomFeeInr ??
            null,
          previousPromotionalFeeInr: null,
          newPromotionalFeeInr: entry.content.commercial.promotionalFeeInr,
          previousListFeeInr: null,
          newListFeeInr: entry.content.commercial.listFeeInr,
          discountLabel: entry.content.commercial.discountLabel,
          effectiveAt: now,
          reason:
            'Initial owner-verified commercial fee schedule migrated from Phase 3A/3D Central Course Master.',
          isPublishedSnapshot: entry.status === 'published',
          createdAt: now,
        });
      }

      coursesInserted += 1;
      items.push({ ...summary, action: 'inserted' });
    });
  }

  for (const page of OFFICIAL_CMS_PAGES_SEED) {
    const existing = await db
      .select({ id: cmsPages.id })
      .from(cmsPages)
      .where(eq(cmsPages.slug, page.slug))
      .limit(1);

    if (existing.length > 0) {
      cmsPagesPreservedExisting += 1;
      continue;
    }

    await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(cmsPages)
        .values({
          slug: page.slug,
          title: page.title,
          status: 'published',
          draftContent: page.content,
          publishedContent: page.content,
          publishedVersionNumber: 1,
          lockVersion: 1,
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: cmsPages.id });

      if (!inserted) {
        cmsPagesPreservedExisting += 1;
        return;
      }

      await tx.insert(cmsPageVersions).values({
        pageId: inserted.id,
        versionNumber: 1,
        status: 'published',
        changeSummary:
          'Initial Phase 2 CMS baseline imported from verified public website copy.',
        contentSnapshot: page.content,
        createdAt: now,
        publishedAt: now,
      });

      cmsPagesInserted += 1;
    });
  }

  const verifiedCoursesCount = items.filter(
    (item) => item.hasVerifiedFee || item.hasVerifiedModuleOutline
  ).length;

  return {
    coursesTotalInRegistry: OFFICIAL_20_COURSES_SEED.length,
    coursesInserted,
    coursesPreservedExisting,
    cmsPagesInserted,
    cmsPagesPreservedExisting,
    verifiedCoursesCount,
    incompleteCoursesCount: items.length - verifiedCoursesCount,
    items,
  };
}

// CLI execution when invoked directly via `npm run db:seed:phase2`
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('seedCoursesAndCms.ts');

if (isDirectExecution) {
  const env = loadEnv();
  if (!env.DATABASE_URL) {
    console.error(
      'DATABASE_URL is not configured. Cannot run Phase 2 course & CMS seed.'
    );
    process.exit(1);
  }
  const client = createDatabaseClient(env);

  seedPhase2CoursesAndCms(client.db)
    .then(async (report) => {
      console.log(JSON.stringify(report, null, 2));
      await client.close();
    })
    .catch(async (err) => {
      console.error('Phase 2 seed failed:', err);
      await client.close();
      process.exit(1);
    });
}
