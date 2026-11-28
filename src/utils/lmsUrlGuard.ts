/**
 * EMPOWER EDUCARE — CLIENT-SIDE LMS URL SAFETY GUARD
 *
 * Mirrors `server/lms/lmsValidation.ts` rules on the client so:
 * - Admin LMS Studio gives immediate validation feedback before hitting the API.
 * - Student Course Player NEVER renders an iframe or view-only link with an
 *   unsafe scheme (`javascript:`, `data:`, `vbscript:`, `file:`), private/loopback
 *   host, raw Google Drive folder link, or direct-download URL.
 */

const UNSAFE_SCHEME_RE = /^\s*(javascript|data|vbscript|file):/i;
const PRIVATE_OR_LOOPBACK_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|172\.(1[6-9]|2\d|3[01])\.)/i;
const RAW_DRIVE_FOLDER_OR_DOWNLOAD_RE =
  /drive\.google\.com\/(drive\/folders|drive\/u\/\d+\/folders|uc\?|open\?)/i;
const DIRECT_DOWNLOAD_QUERY_RE =
  /([?&](export=download|dl=1|download=1|download=true)(&|$))|\/download(\/|\?|$)/i;

const ALLOWED_VIDEO_EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'iframe.mediadelivery.net',
  'drive.google.com',
  'docs.google.com',
  'viewer.empowereducare.com',
  'lms.empowereducare.com',
  'cdn.empowereducare.com',
  'empowereducare.com',
]);

export interface ClientUrlValidationResult {
  readonly valid: boolean;
  readonly reason?: string;
}

const SAFE_AUDIO_DATA_URL_RE =
  /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|m4a|webm|aac);base64,[A-Za-z0-9+/=]+$/i;

export function validateViewOnlyMaterialUrlClient(
  rawUrl: string,
  resourceType?: string
): ClientUrlValidationResult {
  const trimmed = rawUrl.trim();
  const isAudio = resourceType === 'AUDIO';

  if (isAudio && SAFE_AUDIO_DATA_URL_RE.test(trimmed)) {
    if (trimmed.length > 7 * 1024 * 1024) {
      return {
        valid: false,
        reason:
          'Uploaded audio preview clip exceeds the 5 MB local storage limit. Use a hosted HTTPS audio URL for larger files.',
      };
    }
    return { valid: true };
  }

  if (!trimmed || trimmed.length > 2048) {
    return {
      valid: false,
      reason: 'Study material URL must be between 1 and 2048 characters.',
    };
  }
  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return {
      valid: false,
      reason: 'Unsafe URL scheme is forbidden for view-only study materials.',
    };
  }

  if (trimmed.startsWith('/')) {
    if (
      trimmed.startsWith('//') ||
      trimmed.includes('..') ||
      trimmed.includes('\\')
    ) {
      return {
        valid: false,
        reason:
          'Relative viewer path must not contain traversal or protocol-relative prefixes.',
      };
    }
    const allowedPrefix =
      trimmed.startsWith('/viewer/') ||
      trimmed.startsWith('/materials/') ||
      (isAudio && trimmed.startsWith('/audio/'));
    if (!allowedPrefix) {
      return {
        valid: false,
        reason: isAudio
          ? 'Relative audio paths must start with /audio/, /viewer/, or /materials/.'
          : 'Relative study material paths must start with /viewer/ or /materials/.',
      };
    }
    if (DIRECT_DOWNLOAD_QUERY_RE.test(trimmed)) {
      return {
        valid: false,
        reason:
          'Direct download links are prohibited for view-only study materials.',
      };
    }
    return { valid: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      reason: 'Study material URL must be a valid HTTPS URL or /viewer/ path.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: 'External view-only study material URLs must use HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_OR_LOOPBACK_HOST_RE.test(host)) {
    return {
      valid: false,
      reason: 'Private or loopback hostnames are not allowed.',
    };
  }

  const normalizedFull = `${host}${parsed.pathname}${parsed.search}`;
  if (RAW_DRIVE_FOLDER_OR_DOWNLOAD_RE.test(normalizedFull)) {
    return {
      valid: false,
      reason:
        'Raw public Google Drive folder or direct download links are prohibited. Use a controlled /preview viewer link.',
    };
  }

  if (DIRECT_DOWNLOAD_QUERY_RE.test(`${parsed.pathname}${parsed.search}`)) {
    return {
      valid: false,
      reason:
        'Direct download query parameters or paths are prohibited for view-only materials.',
    };
  }

  if (host === 'drive.google.com') {
    if (!/^\/file\/d\/[a-zA-Z0-9_-]+\/preview$/i.test(parsed.pathname)) {
      return {
        valid: false,
        reason:
          'Google Drive materials must use a controlled single-file /file/d/<id>/preview viewer URL.',
      };
    }
  }

  return { valid: true };
}

export function validateVideoEmbedUrlClient(
  rawUrl: string
): ClientUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return {
      valid: false,
      reason: 'Video embed URL must be between 1 and 2048 characters.',
    };
  }
  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return {
      valid: false,
      reason: 'Unsafe URL scheme is forbidden for video embeds.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      reason: 'Video embed URL must be a valid HTTPS URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Video embed URL must use HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    PRIVATE_OR_LOOPBACK_HOST_RE.test(host) ||
    !ALLOWED_VIDEO_EMBED_HOSTS.has(host)
  ) {
    return {
      valid: false,
      reason:
        'Video embed host is not on the approved Empower Educare LMS embed allowlist (YouTube, Vimeo, Bunny, Google Drive /preview, or Empower Educare viewer).',
    };
  }

  if (
    host === 'drive.google.com' &&
    !/^\/file\/d\/[a-zA-Z0-9_-]+\/preview$/i.test(parsed.pathname)
  ) {
    return {
      valid: false,
      reason:
        'Google Drive videos must use a controlled /file/d/<id>/preview URL.',
    };
  }

  return { valid: true };
}

export function validateAttachmentRefClient(
  rawRef: string
): ClientUrlValidationResult {
  const trimmed = rawRef.trim();
  if (!trimmed || trimmed.length > 1000) {
    return {
      valid: false,
      reason: 'Attachment reference must be between 1 and 1000 characters.',
    };
  }
  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return {
      valid: false,
      reason: 'Unsafe URL scheme is forbidden in assignment attachments.',
    };
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        return {
          valid: false,
          reason: 'External attachment URLs must use HTTPS.',
        };
      }
      if (PRIVATE_OR_LOOPBACK_HOST_RE.test(parsed.hostname.toLowerCase())) {
        return {
          valid: false,
          reason: 'Private or loopback attachment URLs are not allowed.',
        };
      }
      return { valid: true };
    } catch {
      return {
        valid: false,
        reason: 'Attachment URL is malformed.',
      };
    }
  }
  if (trimmed.includes('..') || trimmed.includes('\\')) {
    return {
      valid: false,
      reason: 'Attachment reference must not contain path traversal characters.',
    };
  }
  return { valid: true };
}
