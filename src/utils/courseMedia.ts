/**
 * EMPOWER EDUCARE — COURSE MEDIA VALIDATION & CONTENT BADGE HELPERS
 *
 * Central helpers for validating optional course banner image URLs,
 * privacy-enhanced YouTube video URLs, and accurately deriving content type
 * badges (ensuring courses without recorded videos never claim video lessons).
 */

import type { CourseMasterRecord } from '../types/courseMaster';
import { parseYouTubePreviewUrl } from './youtubeEmbed';

export { parseYouTubePreviewUrl };

export interface ValidatedBannerUrl {
  readonly valid: boolean;
  readonly normalizedUrl: string | null;
  readonly error?: string;
}

const SAFE_LOCAL_IMAGE_PATH_REGEX =
  /^\/(?:images|assets)\/[A-Za-z0-9._/-]+\.(?:png|jpe?g|webp|svg|avif)$/i;

const GOOGLE_DRIVE_FILE_ID_REGEX = /^[A-Za-z0-9_-]{4,128}$/;

/**
 * Extracts and normalizes single-file Google Drive sharing URLs into an
 * embeddable `https://lh3.googleusercontent.com/d/<FILE_ID>` image URL.
 * Rejects Google Drive folders (`drive.google.com/drive/folders/...`) and
 * Google Docs links (`docs.google.com`).
 */
export function normalizeGoogleDriveImageUrl(
  rawUrl: string
): { readonly matched: boolean; readonly valid: boolean; readonly url: string | null; readonly error?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { matched: false, valid: false, url: null };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'docs.google.com') {
    return {
      matched: true,
      valid: false,
      url: null,
      error: 'Google Docs links are not allowed for public course banners.',
    };
  }

  if (host !== 'drive.google.com') {
    return { matched: false, valid: true, url: null };
  }

  if (parsed.protocol !== 'https:') {
    return {
      matched: true,
      valid: false,
      url: null,
      error: 'Google Drive banner URL must use HTTPS.',
    };
  }

  const path = parsed.pathname;
  if (/^\/drive\/(?:u\/\d+\/)?folders\//i.test(path)) {
    return {
      matched: true,
      valid: false,
      url: null,
      error:
        'Google Drive folder links are prohibited. Share a single image file (/file/d/<ID>/view) instead.',
    };
  }

  let fileId: string | null = null;
  const filePathMatch = path.match(/^\/(?:u\/\d+\/)?file\/d\/([^/]+)/i);
  if (filePathMatch?.[1]) {
    fileId = filePathMatch[1];
  } else if (
    path === '/open' ||
    path === '/uc' ||
    path === '/thumbnail'
  ) {
    fileId = parsed.searchParams.get('id');
  }

  if (!fileId || !GOOGLE_DRIVE_FILE_ID_REGEX.test(fileId)) {
    return {
      matched: true,
      valid: false,
      url: null,
      error:
        'Could not extract a valid Google Drive file ID. Use a sharing link like https://drive.google.com/file/d/<FILE_ID>/view.',
    };
  }

  return {
    matched: true,
    valid: true,
    url: `https://lh3.googleusercontent.com/d/${fileId}`,
  };
}

/**
 * Validates an optional course banner / poster image URL.
 * Allows either:
 *  - Empty/null (falls back to the branded Empower Educare course poster),
 *  - Local public paths under `/images/...` or `/assets/...` (no `..` traversal),
 *  - Single-file Google Drive sharing links (auto-normalized to `https://lh3.googleusercontent.com/d/<ID>`), or
 *  - Public `https://` image URLs (blocking `javascript:`, `data:`, `http://`, Drive folders, and Docs links).
 */
export function validateCourseBannerImageUrl(
  rawUrl: string | null | undefined
): ValidatedBannerUrl {
  if (!rawUrl || !rawUrl.trim()) {
    return { valid: true, normalizedUrl: null };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 500) {
    return {
      valid: false,
      normalizedUrl: null,
      error: 'Banner image URL must be 500 characters or fewer.',
    };
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.includes('..') || !SAFE_LOCAL_IMAGE_PATH_REGEX.test(trimmed)) {
      return {
        valid: false,
        normalizedUrl: null,
        error:
          'Local banner path must be under /images/... or /assets/... with a valid image extension (.png, .jpg, .webp, .svg).',
      };
    }
    return { valid: true, normalizedUrl: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      error:
        'Enter a valid HTTPS image URL (https://...), Google Drive file share link, or local /images/... path.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: null,
      error: 'Banner image URL must use https:// (or a local /images/... path).',
    };
  }

  const driveResult = normalizeGoogleDriveImageUrl(trimmed);
  if (driveResult.matched) {
    if (!driveResult.valid || !driveResult.url) {
      return {
        valid: false,
        normalizedUrl: null,
        error: driveResult.error ?? 'Invalid Google Drive banner link.',
      };
    }
    return { valid: true, normalizedUrl: driveResult.url };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

function isIncludedFeatureValue(val: boolean | string | null | undefined): boolean {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  const normalized = val.trim().toLowerCase();
  if (!normalized) return false;
  if (
    normalized.includes('not included') ||
    normalized === 'no' ||
    normalized.startsWith('no ') ||
    normalized.includes('not available') ||
    normalized.includes('none')
  ) {
    return false;
  }
  return true;
}

/**
 * Returns `true` strictly when the course includes recorded video lectures.
 * Self-study courses explicitly marked `recordedVideos: 'Not Included'` return `false`.
 */
export function hasCourseRecordedVideos(
  recordedVideos: boolean | string | null | undefined
): boolean {
  return isIncludedFeatureValue(recordedVideos);
}

/**
 * Returns `true` when the course includes Read-Only E-Books / PDFs.
 */
export function hasCourseEbooks(
  ebooksReadOnly: boolean | string | null | undefined
): boolean {
  return isIncludedFeatureValue(ebooksReadOnly);
}

/**
 * Returns `true` when the course includes Read-Only PPTs / Presentations.
 */
export function hasCoursePpts(
  pptsReadOnly: boolean | string | null | undefined
): boolean {
  return isIncludedFeatureValue(pptsReadOnly);
}

/**
 * Splits a course display name like `AI Powered ADCA (Advanced Diploma in Computer Applications)`
 * into `{ shortTitle, parentheticalSubtitle }` without duplicating `fullForm`.
 */
export function splitCourseDisplayTitle(
  name: string,
  fullForm: string | null | undefined
): { readonly shortTitle: string; readonly parentheticalSubtitle: string | null } {
  const trimmedName = name.trim();
  const match = trimmedName.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (match && match[1] && match[2]) {
    return {
      shortTitle: match[1].trim(),
      parentheticalSubtitle: `(${match[2].trim()})`,
    };
  }
  const trimmedFull = fullForm?.trim();
  return {
    shortTitle: trimmedName,
    parentheticalSubtitle: trimmedFull ? `(${trimmedFull})` : null,
  };
}

/**
 * Resolves the primary promo/overview YouTube video URL for a course,
 * supporting `overviewYoutubeUrl`, `promoVideoUrl`, and legacy `youtubePreviewUrl`.
 */
export function resolveCoursePromoVideoUrl(
  course: Pick<
    CourseMasterRecord,
    'overviewYoutubeUrl' | 'promoVideoUrl' | 'youtubePreviewUrl'
  >
): string | null {
  const candidate =
    course.overviewYoutubeUrl ??
    course.promoVideoUrl ??
    course.youtubePreviewUrl ??
    null;
  if (!candidate) return null;
  const parsed = parseYouTubePreviewUrl(candidate);
  return parsed.valid ? candidate : null;
}

export interface CourseContentBadge {
  readonly id: 'free-preview' | 'ebooks-pdfs' | 'recorded-videos' | 'ebooks-ppts' | 'ai-powered';
  readonly label: string;
  readonly tone: 'amber' | 'sky' | 'emerald' | 'indigo';
}

/**
 * Derives verified public Content Type Badges for a course detail hero.
 * Respects explicit admin storefront toggles (`hasFreePreview`, `hasEbooksPdfs`,
 * `hasRecordedVideos`) and falls back to owner-verified `learningPackage` flags.
 */
export function getCourseContentBadges(
  course: CourseMasterRecord
): readonly CourseContentBadge[] {
  const badges: CourseContentBadge[] = [];

  const freePreviewEnabled = course.hasFreePreview !== false;
  if (freePreviewEnabled) {
    badges.push({
      id: 'free-preview',
      label: 'FREE PREVIEW CONTENT',
      tone: 'amber',
    });
  }

  const hasVideos =
    course.hasRecordedVideos !== undefined
      ? course.hasRecordedVideos
      : hasCourseRecordedVideos(course.learningPackage.recordedVideos);
  const hasEbooks =
    course.hasEbooksPdfs !== undefined
      ? course.hasEbooksPdfs
      : hasCourseEbooks(course.learningPackage.ebooksReadOnly);
  const hasPpts = hasCoursePpts(course.learningPackage.pptsReadOnly);

  if (hasVideos) {
    if (hasEbooks) {
      badges.push({
        id: 'ebooks-pdfs',
        label: 'E-BOOKS / PDFS',
        tone: 'sky',
      });
    }
    badges.push({
      id: 'recorded-videos',
      label: 'RECORDED VIDEOS',
      tone: 'emerald',
    });
  } else {
    if (hasEbooks && hasPpts) {
      badges.push({
        id: 'ebooks-ppts',
        label: 'E-BOOKS & PPTS',
        tone: 'sky',
      });
    } else if (hasEbooks) {
      badges.push({
        id: 'ebooks-pdfs',
        label: 'E-BOOKS / PDFS',
        tone: 'sky',
      });
    }
  }

  if (course.aiPowered === true) {
    badges.push({
      id: 'ai-powered',
      label: 'AI-POWERED',
      tone: 'indigo',
    });
  }

  return badges;
}
