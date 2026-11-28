import { BRAND_CONTACT } from '../data/brandConfig';
import { COURSE_MASTER_LIST } from '../data/courseMaster';
import { INSTITUTIONAL_FAQS } from '../data/records';
import { hasVerifiedCommercialInfo } from './courseService';
import type { CourseMasterRecord } from '../types/courseMaster';

export interface SeoIndexingConfig {
  readonly allowSearchIndexing: boolean;
  readonly canonicalOrigin: string;
  readonly defaultOgImage: string;
  readonly customNoindexPaths: readonly string[];
  readonly siteName: string;
}

export interface SeoRedirectRule {
  readonly id: string;
  readonly fromPath: string;
  readonly toPath: string;
  readonly statusCode: 301 | 302;
  readonly enabled: boolean;
  readonly notes: string;
  readonly updatedAt: string;
}

export interface BreadcrumbItem {
  readonly label: string;
  readonly path: string;
}

export const DEFAULT_SEO_INDEXING_CONFIG: SeoIndexingConfig = {
  allowSearchIndexing: true,
  canonicalOrigin: 'https://empowereducare.com',
  defaultOgImage: '/images/empower-educare-logo.png',
  customNoindexPaths: ['/admin', '/student', '/partner', '/login', '/verify'],
  siteName: 'Empower Educare',
};

export function createSeededSeoRedirects(): SeoRedirectRule[] {
  const nowIso = '2026-11-25T10:00:00.000Z';
  return [
    {
      id: 'redir-01',
      fromPath: '/books',
      toPath: '/our-books',
      statusCode: 301,
      enabled: true,
      notes: 'Canonical storefront path for Empower Educare e-Books & publications.',
      updatedAt: nowIso,
    },
    {
      id: 'redir-02',
      fromPath: '/careers',
      toPath: '/jobs',
      statusCode: 301,
      enabled: true,
      notes: 'Consolidates legacy /careers link to canonical /jobs placement portal.',
      updatedAt: nowIso,
    },
    {
      id: 'redir-03',
      fromPath: '/free-tests',
      toPath: '/e-learning',
      statusCode: 301,
      enabled: true,
      notes: 'Consolidates /free-tests into canonical /e-learning hub.',
      updatedAt: nowIso,
    },
    {
      id: 'redir-04',
      fromPath: '/courses/cae',
      toPath: '/courses/cae-certified-accounting-executive',
      statusCode: 301,
      enabled: true,
      notes: 'Legacy CAE course slug canonical redirect.',
      updatedAt: nowIso,
    },
  ];
}

export const PUBLIC_INDEXABLE_ROUTES: readonly {
  readonly path: string;
  readonly label: string;
  readonly priority: string;
  readonly changefreq: string;
}[] = [
  { path: '/', label: 'Home', priority: '1.0', changefreq: 'weekly' },
  { path: '/courses', label: 'Courses', priority: '0.95', changefreq: 'weekly' },
  { path: '/about', label: 'About', priority: '0.85', changefreq: 'monthly' },
  { path: '/founder', label: 'Founder', priority: '0.85', changefreq: 'monthly' },
  { path: '/our-books', label: 'Our e-Books', priority: '0.85', changefreq: 'weekly' },
  { path: '/e-learning', label: 'E-Learning & Free Tests', priority: '0.85', changefreq: 'weekly' },
  { path: '/career-counselor', label: 'AI Career Counselor', priority: '0.85', changefreq: 'weekly' },
  { path: '/admissions', label: 'Admissions', priority: '0.90', changefreq: 'weekly' },
  { path: '/jobs', label: 'Jobs & Placements', priority: '0.80', changefreq: 'weekly' },
  { path: '/partners', label: 'Franchisee Partners', priority: '0.80', changefreq: 'monthly' },
  { path: '/updates', label: 'Updates & Notices', priority: '0.80', changefreq: 'weekly' },
  { path: '/ecosystem', label: 'Digital Ecosystem', priority: '0.70', changefreq: 'monthly' },
  { path: '/contact', label: 'Contact', priority: '0.80', changefreq: 'monthly' },
  { path: '/policies', label: 'Policies & Legal', priority: '0.65', changefreq: 'monthly' },
];

export function normalizeSeoPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const withoutTrailing =
    withLeading.length > 1 && withLeading.endsWith('/')
      ? withLeading.slice(0, -1)
      : withLeading;
  return withoutTrailing.toLowerCase();
}

export function resolveActiveRedirect(
  pathname: string,
  rules: readonly SeoRedirectRule[]
): SeoRedirectRule | null {
  const normalized = normalizeSeoPath(pathname);
  const match = rules.find(
    (r) => r.enabled && normalizeSeoPath(r.fromPath) === normalized
  );
  if (!match) return null;
  if (normalizeSeoPath(match.toPath) === normalized) return null;
  return match;
}

export function isRouteNoindex(
  pathname: string,
  config: SeoIndexingConfig,
  isNotFound = false
): boolean {
  if (isNotFound || !config.allowSearchIndexing) return true;
  const normalized = normalizeSeoPath(pathname);
  const alwaysPrivatePrefixes = [
    '/admin',
    '/student',
    '/partner',
    '/login',
    '/admin-login',
    '/student-login',
    '/partner-login',
  ];
  if (
    alwaysPrivatePrefixes.some(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
    )
  ) {
    return true;
  }
  return config.customNoindexPaths.some((rule) => {
    const cleanRule = normalizeSeoPath(rule);
    return normalized === cleanRule || normalized.startsWith(`${cleanRule}/`);
  });
}

export function buildRouteBreadcrumbs(
  pathname: string,
  courseMatch?: CourseMasterRecord | null
): readonly BreadcrumbItem[] {
  const normalized = normalizeSeoPath(pathname);
  if (normalized === '/') return [];

  const home: BreadcrumbItem = { label: 'Home', path: '/' };

  if (normalized === '/courses') {
    return [home, { label: 'Courses', path: '/courses' }];
  }
  if (normalized.startsWith('/courses/')) {
    return [
      home,
      { label: 'Courses', path: '/courses' },
      {
        label: courseMatch ? courseMatch.name : 'Course Details',
        path: normalized,
      },
    ];
  }

  const labelMap: Record<string, string> = {
    '/about': 'About Empower Educare',
    '/founder': 'Founder & Director',
    '/admissions': 'Admissions & Enquiry',
    '/contact': 'Contact & Campus',
    '/our-books': 'Our e-Books',
    '/books': 'Our e-Books',
    '/e-learning': 'E-Learning & Free Tests',
    '/free-tests': 'E-Learning & Free Tests',
    '/career-counselor': 'AI Career Counselor',
    '/pay-now': 'Pay Fees Online',
    '/jobs': 'Jobs & Placements',
    '/careers': 'Jobs & Placements',
    '/partners': 'Franchisee Partners',
    '/updates': 'Latest Updates & Notices',
    '/ecosystem': 'Digital Ecosystem',
    '/policies': 'Policies & Legal',
    '/verify': 'Certificate Verification',
  };

  const direct = labelMap[normalized];
  if (direct) {
    return [home, { label: direct, path: normalized }];
  }
  if (normalized.startsWith('/verify/')) {
    return [
      home,
      { label: 'Certificate Verification', path: '/verify' },
      { label: 'Verification Result', path: normalized },
    ];
  }
  return [home];
}

export function resolveCanonicalOrigin(config: SeoIndexingConfig): string {
  const configured = config.canonicalOrigin.trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(configured)) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://empowereducare.com';
}

export function buildRouteJsonLd(input: {
  readonly pathname: string;
  readonly origin: string;
  readonly breadcrumbs: readonly BreadcrumbItem[];
  readonly courseMatch?: CourseMasterRecord | null;
}): Record<string, unknown> {
  const normalized = normalizeSeoPath(input.pathname);
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'EducationalOrganization',
      '@id': `${input.origin}/#organization`,
      name: 'Empower Educare',
      alternateName: 'IFAP Institute (Est. 2003)',
      url: input.origin,
      logo: `${input.origin}/images/empower-educare-logo.png`,
      foundingDate: '2003',
      telephone: BRAND_CONTACT.primaryWhatsApp.display,
      founder: {
        '@type': 'Person',
        name: 'Ashish Verma',
        jobTitle: 'Founder & Director',
      },
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Nichibagh',
        addressLocality: 'Varanasi',
        addressRegion: 'Uttar Pradesh',
        addressCountry: 'IN',
      },
    },
  ];

  if (input.breadcrumbs.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: input.breadcrumbs.map((crumb, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: crumb.label,
        item: `${input.origin}${crumb.path === '/' ? '' : crumb.path}`,
      })),
    });
  }

  if (input.courseMatch) {
    const course = input.courseMatch;
    const courseNode: Record<string, unknown> = {
      '@type': 'Course',
      '@id': `${input.origin}/courses/${course.slug}#course`,
      name: course.name,
      courseCode: course.id,
      url: `${input.origin}/courses/${course.slug}`,
      description:
        course.shortDescription ??
        course.tagline ??
        `${course.name} offered by Empower Educare (Est. 2003, Varanasi).`,
      provider: {
        '@id': `${input.origin}/#organization`,
      },
      inLanguage: ['en-IN', 'hi-IN'],
    };

    if (
      hasVerifiedCommercialInfo(course) &&
      course.commercial.onlineCourseFeeInr !== null
    ) {
      courseNode.offers = {
        '@type': 'Offer',
        price: String(course.commercial.onlineCourseFeeInr),
        priceCurrency: 'INR',
        category: 'Online Course Fee (Optional Classroom Training Separate)',
        availability: 'https://schema.org/InStock',
      };
    }

    if (course.academic.modules.length > 0) {
      courseNode.syllabusSections = course.academic.modules.map((m) => ({
        '@type': 'Syllabus',
        name: `Module ${m.moduleNumber}: ${m.title}`,
      }));
    }

    graph.push(courseNode);

    if (course.faqs.length > 0) {
      graph.push({
        '@type': 'FAQPage',
        mainEntity: course.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      });
    }
  } else if (normalized === '/policies' || normalized === '/about') {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: INSTITUTIONAL_FAQS.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function upsertMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyRouteSeoHead(input: {
  readonly pathname: string;
  readonly title: string;
  readonly description: string;
  readonly config: SeoIndexingConfig;
  readonly breadcrumbs: readonly BreadcrumbItem[];
  readonly courseMatch?: CourseMasterRecord | null;
  readonly isNotFound?: boolean;
}): void {
  if (typeof document === 'undefined') return;

  const origin = resolveCanonicalOrigin(input.config);
  const canonicalPath = input.courseMatch
    ? `/courses/${input.courseMatch.slug}`
    : normalizeSeoPath(input.pathname);
  const canonicalUrl =
    canonicalPath === '/' ? `${origin}/` : `${origin}${canonicalPath}`;
  const ogImageUrl = input.config.defaultOgImage.startsWith('http')
    ? input.config.defaultOgImage
    : `${origin}${input.config.defaultOgImage.startsWith('/') ? '' : '/'}${input.config.defaultOgImage}`;
  const noindex = isRouteNoindex(
    input.pathname,
    input.config,
    Boolean(input.isNotFound)
  );

  document.title = input.title;
  upsertLinkCanonical(canonicalUrl);
  upsertMetaTag('meta[name="description"]', 'name', 'description', input.description);
  upsertMetaTag(
    'meta[name="robots"]',
    'name',
    'robots',
    noindex ? 'noindex, nofollow' : 'index, follow'
  );
  upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', input.title);
  upsertMetaTag(
    'meta[property="og:description"]',
    'property',
    'og:description',
    input.description
  );
  upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  upsertMetaTag('meta[property="og:type"]', 'property', 'og:type', 'website');
  upsertMetaTag(
    'meta[property="og:site_name"]',
    'property',
    'og:site_name',
    input.config.siteName
  );
  upsertMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImageUrl);
  upsertMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', input.title);
  upsertMetaTag(
    'meta[name="twitter:description"]',
    'name',
    'twitter:description',
    input.description
  );

  const jsonLd = buildRouteJsonLd({
    pathname: canonicalPath,
    origin,
    breadcrumbs: input.breadcrumbs,
    courseMatch: input.courseMatch,
  });

  let scriptEl = document.getElementById('ee-route-jsonld') as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = 'ee-route-jsonld';
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(jsonLd);
}

export function generateXmlSitemap(
  originOrConfig: string | SeoIndexingConfig,
  courses: readonly CourseMasterRecord[] = COURSE_MASTER_LIST,
  lastmod = '2026-11-27'
): string {
  const base =
    typeof originOrConfig === 'string'
      ? originOrConfig.trim().replace(/\/+$/, '') || 'https://empowereducare.com'
      : resolveCanonicalOrigin(originOrConfig);
  const urls: string[] = [];

  for (const route of PUBLIC_INDEXABLE_ROUTES) {
    const loc = route.path === '/' ? `${base}/` : `${base}${route.path}`;
    urls.push(
      `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${route.changefreq}</changefreq>\n    <priority>${route.priority}</priority>\n  </url>`
    );
  }

  for (const course of courses) {
    const loc = `${base}/courses/${course.slug}`;
    urls.push(
      `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${course.verification.lastUpdated || lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.85</priority>\n  </url>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function generateRobotsTxt(config: SeoIndexingConfig): string {
  const base = resolveCanonicalOrigin(config);
  if (!config.allowSearchIndexing) {
    return `User-agent: *\nDisallow: /\n\n# Search indexing is currently paused via Empower Educare SEO Controls\n`;
  }
  const disallowSet = new Set([
    '/admin',
    '/student',
    '/partner',
    '/login',
    '/admin-login',
    '/student-login',
    '/partner-login',
    ...config.customNoindexPaths.map(normalizeSeoPath),
  ]);
  const disallowLines = Array.from(disallowSet)
    .filter((p) => p !== '/')
    .map((p) => `Disallow: ${p}`);
  return `User-agent: *\nAllow: /\n${disallowLines.join('\n')}\n\nSitemap: ${base}/sitemap.xml\n`;
}
