import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import { devPreviewStore } from '../admin/services/devPreviewData';
import type { CmsPageContent } from '../admin/types';

/**
 * EMPOWER EDUCARE — PUBLIC WEBSITE CMS SERVICE (PHASE 2)
 *
 * Fetches explicitly PUBLISHED structured CMS page snapshots from
 * `GET /api/v1/public/cms/pages/:slug` (or the live Dev Preview published
 * snapshot when running in static preview mode).
 *
 * - Never exposes draft or unpublished content.
 * - Gracefully returns `null` when the backend API is not reachable in static
 *   preview environments so public pages render their verified static defaults
 *   without errors.
 */

export interface PublicCmsPageDto {
  readonly slug: string;
  readonly title: string;
  readonly publishedVersionNumber: number | null;
  readonly publishedAt: string | null;
  readonly content: CmsPageContent;
}

const pageCache = new Map<string, PublicCmsPageDto | null>();

function getPublicApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_ADMIN_API_BASE_URL === 'string'
      ? import.meta.env.VITE_ADMIN_API_BASE_URL.trim()
      : '';
  return configured.replace(/\/+$/, '');
}

export function clearPublicCmsCache(): void {
  pageCache.clear();
}

export async function fetchPublishedCmsPage(
  slug: string,
  options?: { readonly signal?: AbortSignal; readonly bypassCache?: boolean }
): Promise<PublicCmsPageDto | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) {
    return null;
  }

  if (!options?.bypassCache && pageCache.has(normalized)) {
    return pageCache.get(normalized) ?? null;
  }

  const base = getPublicApiBaseUrl();
  if (!base && isAdminDevPreviewEnabled()) {
    const published = devPreviewStore.getPublishedCmsPageBySlug(normalized);
    pageCache.set(normalized, published);
    return published;
  }

  try {
    const res = await fetch(
      `${base}/api/v1/public/cms/pages/${encodeURIComponent(normalized)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: options?.signal,
      }
    );

    if (!res.ok) {
      if (res.status === 404) {
        pageCache.set(normalized, null);
      }
      return null;
    }

    const payload = (await res.json()) as { page?: PublicCmsPageDto };
    if (!payload?.page || !payload.page.content) {
      return null;
    }

    pageCache.set(normalized, payload.page);
    return payload.page;
  } catch {
    return null;
  }
}
