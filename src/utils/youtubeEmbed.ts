/**
 * EMPOWER EDUCARE — SAFE YOUTUBE PREVIEW URL PARSER & EMBED RESOLVER
 *
 * Strictly validates YouTube URLs and converts them into privacy-enhanced
 * `https://www.youtube-nocookie.com/embed/<videoId>` URLs.
 * Blocks `javascript:`, `data:`, arbitrary hosts, and malformed IDs.
 */

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set<string>([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export interface ParsedYouTubePreview {
  readonly valid: boolean;
  readonly videoId: string | null;
  readonly embedUrl: string | null;
  readonly watchUrl: string | null;
  readonly error?: string;
}

export function extractYouTubeVideoId(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let candidate: string | null = null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const segments = parsed.pathname.split('/').filter(Boolean);
    candidate = segments[0] ?? null;
  } else {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments[0] === 'watch') {
      candidate = parsed.searchParams.get('v');
    } else if (
      segments[0] === 'embed' ||
      segments[0] === 'shorts' ||
      segments[0] === 'live'
    ) {
      candidate = segments[1] ?? null;
    }
  }

  if (!candidate || !YOUTUBE_VIDEO_ID_REGEX.test(candidate)) {
    return null;
  }

  return candidate;
}

export function parseYouTubePreviewUrl(
  rawUrl: string | null | undefined
): ParsedYouTubePreview {
  if (!rawUrl || !rawUrl.trim()) {
    return {
      valid: false,
      videoId: null,
      embedUrl: null,
      watchUrl: null,
    };
  }

  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    return {
      valid: false,
      videoId: null,
      embedUrl: null,
      watchUrl: null,
      error:
        'Enter a valid HTTPS YouTube link (youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...).',
    };
  }

  return {
    valid: true,
    videoId,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}
