/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Compass } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminApp } from './admin/AdminApp';
import { devPreviewStore } from './admin/services/devPreviewData';
import { AiCareerCounselorPanel } from './components/ai/AiCareerCounselorPanel';
import { EmpowerAiCounselorWidget } from './components/ai/EmpowerAiCounselorWidget';
import { CareerQuizModal } from './components/CareerQuizModal';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { Breadcrumbs } from './components/seo/Breadcrumbs';
import { AboutFounderPage } from './pages/AboutFounderPage';
import { AdmissionsPage } from './pages/AdmissionsPage';
import { ContactPage } from './pages/ContactPage';
import { CoursesPage } from './pages/CoursesPage';
import { FounderPage } from './pages/FounderPage';
import { HomePage } from './pages/HomePage';
import { JobsPlacementPage } from './pages/JobsPlacementPage';
import { LoginPortalPage } from './pages/LoginPortalPage';
import { OurBooksPage } from './pages/OurBooksPage';
import { PayNowPage } from './pages/PayNowPage';
import {
  EcosystemGatewaysPage,
  FreeTestsHubPage,
  PartnersFranchisePage,
  PoliciesLegalPage,
  UpdatesNoticesPage,
} from './pages/PublicHubPages';
import { PartnerPortalPage } from './pages/partner/PartnerPortalPage';
import { StudentPortalPage } from './pages/student/StudentPortalPage';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';
import {
  getPublicCourseBySlug,
  getPublicCourseSeoMeta,
  listPublicCourses,
} from './services/courseService';
import {
  applyRouteSeoHead,
  buildRouteBreadcrumbs,
  resolveActiveRedirect,
} from './services/seoManager';

const LIVE_HUB_META: Record<string, { title: string; description: string }> = {
  '/free-tests': {
    title: 'Free Online Practice Tests & E-Learning – Empower Educare',
    description:
      'Attempt free interactive TallyPrime, GST, Excel, and CCC skill readiness tests with instant explanations from Empower Educare.',
  },
  '/e-learning': {
    title: 'Free Online Practice Tests & E-Learning – Empower Educare',
    description:
      'Attempt free interactive TallyPrime, GST, Excel, and CCC skill readiness tests with instant explanations from Empower Educare.',
  },
  '/career-counselor': {
    title: 'AI Career Counselor & Course Comparator – Empower Educare',
    description:
      'Explore verified Empower Educare accounting, Excel, CCC, and career programs with English/Hinglish AI guidance, pathways, and side-by-side comparison.',
  },
  '/pay-now': {
    title: 'Pay Fees Online & Official Receipt Desk – Empower Educare',
    description:
      'Official fee payment guidance, fee separation transparency, and Student Portal receipt access for Empower Educare learners.',
  },
  '/books': {
    title: 'Books & E-Books Store – Empower Educare Publications',
    description:
      'Explore printed and digital accounting, TallyPrime, GST, Excel, CCC, and career books authored by Ashish Verma.',
  },
  '/our-books': {
    title: 'Our e-Books & Publications Store – Empower Educare',
    description:
      'Explore 16 practical accounting, TallyPrime, GST, Excel, CCC, Spoken English, and career books authored by Ashish Verma.',
  },
  '/login': {
    title: 'Portal Login – Admin, Student & Franchisee Partner | Empower Educare',
    description:
      'Choose your Empower Educare role portal: Admin Login, Student Login, or Franchisee Partner Login.',
  },
  '/admin-login': {
    title: 'Admin Login – Master Admin Console | Empower Educare',
    description:
      'Authorized staff and director sign-in gateway for the Empower Educare Master Admin system.',
  },
  '/login/admin': {
    title: 'Admin Login – Master Admin Console | Empower Educare',
    description:
      'Authorized staff and director sign-in gateway for the Empower Educare Master Admin system.',
  },
  '/student-login': {
    title: 'Student Login – LMS, Exams & Certificates | Empower Educare',
    description:
      'Student sign-in gateway for Empower Educare online courses, DRM study materials, exams, and fee receipts.',
  },
  '/login/student': {
    title: 'Student Login – LMS, Exams & Certificates | Empower Educare',
    description:
      'Student sign-in gateway for Empower Educare online courses, DRM study materials, exams, and fee receipts.',
  },
  '/partner-login': {
    title: 'Franchisee Partner Login – Authorized Study Centers | Empower Educare',
    description:
      'Authorized franchisee partner and B2B study center portal sign-in for Empower Educare India Pvt. Ltd.',
  },
  '/login/partner': {
    title: 'Franchisee Partner Login – Authorized Study Centers | Empower Educare',
    description:
      'Authorized franchisee partner and B2B study center portal sign-in for Empower Educare India Pvt. Ltd.',
  },
  '/partner': {
    title: 'Partner Portal – Authorized Study Center Workspace | Empower Educare',
    description:
      'Dedicated partner-scoped workspace for Empower Educare authorized study centers: agreement status, authorized resources, study-material orders, white-label branding, and support.',
  },
  '/jobs': {
    title: 'Jobs, Career Readiness & Placements – Empower Educare',
    description:
      'Browse regional accounting and MIS employer openings and alumni career outcomes supported by Empower Educare.',
  },
  '/careers': {
    title: 'Jobs, Career Readiness & Placements – Empower Educare',
    description:
      'Browse regional accounting and MIS employer openings and alumni career outcomes supported by Empower Educare.',
  },
  '/partners': {
    title: 'Franchise Opportunity & Authorized Partners – Empower Educare',
    description:
      'Launch an authorized Empower Educare skill center or adopt B2B white-labeled accounting and IT study materials.',
  },
  '/updates': {
    title: 'Official Notices, Batches & Offers – Empower Educare',
    description:
      'Latest batch schedules, merit scholarship tests, practical exam notices, and publication updates.',
  },
  '/ecosystem': {
    title: 'Unified Digital Ecosystem Gateways – Empower Educare',
    description:
      'Access the Empower Educare public portal, Student LMS, Certificate Verification, and EDU-OS ecosystem.',
  },
  '/policies': {
    title: 'Legal, Privacy & Fee Separation Policies – Empower Educare',
    description:
      'Official privacy, terms, fee separation, and legacy certificate preservation commitments of Empower Educare India Pvt. Ltd.',
  },
};

function normalizePathname(rawPathname: string): string {
  const clean = rawPathname || '/';
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean;
}

function parseLocation(rawUrl: string): {
  pathname: string;
  search: string;
  hash: string;
  searchParams: URLSearchParams;
  fullUrl: string;
} {
  const parsed = new URL(rawUrl || '/', 'http://localhost');
  const pathname = normalizePathname(parsed.pathname);
  const search = parsed.search;
  const hash = parsed.hash;
  return {
    pathname,
    search,
    hash,
    searchParams: new URLSearchParams(search),
    fullUrl: `${pathname}${search}${hash}`,
  };
}

function scrollToHashTarget(hash: string): boolean {
  const id = hash.replace(/^#/, '').trim();
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

function extractCareerQuizMode(sourceNote: string): string | null {
  const match = sourceNote.match(/\((Online|Classroom|Hybrid)\)/i);
  if (!match) return null;
  const val = match[1].toLowerCase();
  if (val === 'classroom') return 'Classroom';
  if (val === 'hybrid') return 'Hybrid';
  return 'Online';
}

function getRouteMeta(pathname: string): { title: string; description: string } {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return {
      title: 'Master Admin System – Empower Educare',
      description:
        'Protected Empower Educare Master Admin governance console.',
    };
  }
  if (pathname === '/student' || pathname.startsWith('/student/')) {
    return {
      title: 'Student Learning Portal (LMS) – Empower Educare',
      description:
        'Enrolled student learning portal for Empower Educare courses, view-only study materials, and assignments.',
    };
  }
  if (pathname === '/partner' || pathname.startsWith('/partner/')) {
    return {
      title: 'Partner Portal – Authorized Study Center Workspace | Empower Educare',
      description:
        'Dedicated partner-scoped workspace for authorized Empower Educare study centers: agreement status, authorized resources, material orders, branding, and support.',
    };
  }
  if (pathname === '/') {
    return {
      title: 'Empower Educare – Accounting, Computer & Skill Education Since 2003',
      description:
        'Empower Educare (Est. 2003, Varanasi). Explore 20 official accounting, TallyPrime, Excel, computer education, and AI-powered career programs.',
    };
  }
  if (pathname === '/courses') {
    const totalCourses = listPublicCourses().length;
    return {
      title: `All Official Courses (${totalCourses}) – Empower Educare`,
      description: `Browse all ${totalCourses} official courses in Empower Educare’s Central Course Master with transparent separation of Online Course Fees and Optional Classroom Training.`,
    };
  }
  if (pathname.startsWith('/courses/')) {
    const slug = pathname.slice('/courses/'.length);
    const match = getPublicCourseBySlug(slug);
    if (match) {
      return getPublicCourseSeoMeta(match);
    }
    return {
      title: 'Course Not Found – Empower Educare',
      description:
        'The requested course could not be found in the Empower Educare official course catalogue.',
    };
  }
  if (pathname === '/about') {
    return {
      title: 'About Empower Educare (Since 2003, Varanasi) – Empower Educare',
      description:
        'Learn about Empower Educare’s teaching heritage from IFAP Institute (Since 2003) in Nichibagh, Varanasi to a unified digital education ecosystem.',
    };
  }
  if (pathname === '/founder') {
    return {
      title: 'Founder & Director Ashish Verma – Empower Educare',
      description:
        'Authority profile of Ashish Verma, Founder & Director of Empower Educare (Est. 2003) and author of practical accounting and IT study manuals.',
    };
  }
  if (pathname === '/admissions') {
    return {
      title: 'Admission & Course Enquiry – Empower Educare',
      description:
        'Submit a course-specific or general admission enquiry for Empower Educare online, Varanasi classroom, or hybrid programs.',
    };
  }
  if (pathname === '/contact') {
    return {
      title: 'Contact Empower Educare – Varanasi Campus & B2B Enquiries',
      description:
        'Contact Empower Educare in Nichibagh, Varanasi for admissions guidance, campus visits, franchise partner inquiries, or institutional White-Label Study Materials.',
    };
  }
  if (pathname === '/verify' || pathname.startsWith('/verify/')) {
    return {
      title: 'Official Certificate Verification – Empower Educare',
      description:
        'Verify the authenticity and status of Empower Educare QR-coded certificates online.',
    };
  }
  const hubMeta = LIVE_HUB_META[pathname];
  if (hubMeta) {
    return hubMeta;
  }
  return {
    title: 'Page Not Found (404) – Empower Educare',
    description: 'The requested page does not exist on the Empower Educare website.',
  };
}

export default function App() {
  const [locationUrl, setLocationUrl] = useState<string>(
    () => `${window.location.pathname}${window.location.search}${window.location.hash}`
  );
  const [careerQuizOpen, setCareerQuizOpen] = useState(false);

  const { pathname: currentPath, hash: currentHash, searchParams } = useMemo(
    () => parseLocation(locationUrl),
    [locationUrl]
  );

  const navigate = useCallback((targetUrl: string) => {
    const next = parseLocation(targetUrl);
    const current = parseLocation(
      `${window.location.pathname}${window.location.search}${window.location.hash}`
    );
    if (next.fullUrl !== current.fullUrl) {
      window.history.pushState({}, '', next.fullUrl);
    }
    setLocationUrl(next.fullUrl);

    if (next.hash) {
      window.requestAnimationFrame(() => {
        if (!scrollToHashTarget(next.hash)) {
          window.setTimeout(() => {
            scrollToHashTarget(next.hash);
          }, 90);
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Support browser back / forward buttons including query parameters and hashes
  useEffect(() => {
    const handlePopState = () => {
      const nextUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      setLocationUrl(nextUrl);
      if (window.location.hash) {
        window.requestAnimationFrame(() => {
          scrollToHashTarget(window.location.hash);
        });
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Scroll to hash anchor if loaded directly on a hash URL
  useEffect(() => {
    if (!currentHash) return;
    const timer = window.setTimeout(() => {
      scrollToHashTarget(currentHash);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [currentPath, currentHash]);

  const activeCourseMatch = useMemo(() => {
    if (!currentPath.startsWith('/courses/')) return null;
    const slug = currentPath.slice('/courses/'.length);
    return getPublicCourseBySlug(slug) ?? null;
  }, [currentPath]);

  const routeBreadcrumbs = useMemo(
    () => buildRouteBreadcrumbs(currentPath, activeCourseMatch),
    [currentPath, activeCourseMatch]
  );

  // Execute active SEO redirect rules cleanly while preserving query params & hash
  useEffect(() => {
    const redirectRule = resolveActiveRedirect(
      currentPath,
      devPreviewStore.listSeoRedirects()
    );
    if (!redirectRule) return;
    const parsedCurrent = parseLocation(locationUrl);
    const nextUrl = `${redirectRule.toPath}${parsedCurrent.search}${parsedCurrent.hash}`;
    if (nextUrl !== parsedCurrent.fullUrl) {
      window.history.replaceState({}, '', nextUrl);
      setLocationUrl(nextUrl);
    }
  }, [currentPath, locationUrl]);

  // Route-aware Technical SEO head metadata, canonical URL, OG/Twitter tags, robots, and Schema.org JSON-LD
  useEffect(() => {
    const meta = getRouteMeta(currentPath);
    const isNotFound =
      meta.title.includes('404') || meta.title.includes('Course Not Found');
    applyRouteSeoHead({
      pathname: currentPath,
      title: meta.title,
      description: meta.description,
      config: devPreviewStore.getSeoIndexingConfig(),
      breadcrumbs: routeBreadcrumbs,
      courseMatch: activeCourseMatch,
      isNotFound,
    });
  }, [currentPath, routeBreadcrumbs, activeCourseMatch]);

  const handleCareerQuizEnquire = useCallback(
    (slug: string, sourceNote: string) => {
      const params = new URLSearchParams();
      params.set('course', slug);
      const parsedMode = extractCareerQuizMode(sourceNote);
      if (parsedMode) {
        params.set('mode', parsedMode);
      }
      params.set(
        'source',
        /ai\s*career\s*counselor/i.test(sourceNote)
          ? 'ai-career-counselor'
          : 'career-assessment'
      );
      navigate(`/admissions?${params.toString()}`);
    },
    [navigate]
  );

  const renderPage = () => {
    if (currentPath === '/') {
      return (
        <HomePage
          navigate={navigate}
          onOpenCareerQuiz={() => setCareerQuizOpen(true)}
        />
      );
    }

    if (currentPath === '/courses') {
      return (
        <CoursesPage
          navigate={navigate}
          onOpenCareerQuiz={() => setCareerQuizOpen(true)}
        />
      );
    }

    if (currentPath.startsWith('/courses/')) {
      const slug = currentPath.slice('/courses/'.length);
      return (
        <CoursesPage
          selectedSlug={slug}
          navigate={navigate}
          onOpenCareerQuiz={() => setCareerQuizOpen(true)}
        />
      );
    }

    if (currentPath === '/about') {
      return <AboutFounderPage initialTab="about" navigate={navigate} />;
    }

    if (currentPath === '/founder') {
      return <FounderPage navigate={navigate} />;
    }

    if (currentPath === '/admissions') {
      return (
        <AdmissionsPage
          initialCourseSlug={searchParams.get('course') ?? undefined}
          initialMode={searchParams.get('mode') ?? undefined}
          initialSource={searchParams.get('source') ?? undefined}
          utmSource={searchParams.get('utm_source') ?? undefined}
          utmMedium={searchParams.get('utm_medium') ?? undefined}
          utmCampaign={searchParams.get('utm_campaign') ?? undefined}
          navigate={navigate}
          onOpenCareerQuiz={() => setCareerQuizOpen(true)}
        />
      );
    }

    if (currentPath === '/contact') {
      return <ContactPage navigate={navigate} />;
    }

    if (currentPath === '/verify' || currentPath.startsWith('/verify/')) {
      const certCode = currentPath.startsWith('/verify/')
        ? decodeURIComponent(currentPath.slice('/verify/'.length))
        : (searchParams.get('code') ?? '');
      return (
        <VerifyCertificatePage
          initialCertificateNumber={certCode}
          navigate={navigate}
        />
      );
    }

    if (currentPath === '/free-tests' || currentPath === '/e-learning') {
      return (
        <FreeTestsHubPage
          navigate={navigate}
          onOpenCareerQuiz={() => setCareerQuizOpen(true)}
        />
      );
    }

    if (currentPath === '/career-counselor') {
      return (
        <div className="bg-[#F8FAFC] pb-20 ee-reveal">
          <section
            data-surface="dark"
            className="bg-[#0B1F3A] text-white border-b border-[#174A85]"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-3">
              <p className="text-xs font-semibold text-[#F6A45B]">
                Empower Educare Career Guidance Desk · English &amp; Hinglish · Since 2003
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                AI Career Counselor &amp; Verified Course Comparator
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
                Ask career questions in English or Hinglish, explore realistic skill pathways,
                compare official Empower Educare courses side by side, or opt in for a free
                Varanasi academic counselor callback.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setCareerQuizOpen(true)}
                  className="px-4 py-2 text-xs font-bold rounded-lg ee-btn-orange cursor-pointer"
                >
                  Open Quick 4-Step Quiz
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/courses')}
                  className="px-4 py-2 text-xs font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer"
                >
                  Browse Full Course Catalogue
                </button>
              </div>
            </div>
          </section>

          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 sm:p-7 shadow-xs">
              <AiCareerCounselorPanel
                onSelectCourse={(slug) => navigate(`/courses/${slug}`)}
                onEnquireCourse={handleCareerQuizEnquire}
              />
            </div>
          </section>
        </div>
      );
    }

    if (currentPath === '/pay-now') {
      return <PayNowPage navigate={navigate} />;
    }

    if (currentPath === '/books' || currentPath === '/our-books') {
      return <OurBooksPage navigate={navigate} />;
    }

    if (currentPath === '/admin-login' || currentPath === '/login/admin') {
      return <LoginPortalPage role="admin" navigate={navigate} />;
    }

    if (
      currentPath === '/student-login' ||
      currentPath === '/login/student' ||
      currentPath === '/student/login' ||
      currentPath === '/login'
    ) {
      return <LoginPortalPage role="student" navigate={navigate} />;
    }

    if (
      currentPath === '/partner-login' ||
      currentPath === '/login/partner' ||
      currentPath === '/partner/login'
    ) {
      return <LoginPortalPage role="partner" navigate={navigate} />;
    }

    if (currentPath === '/jobs' || currentPath === '/careers') {
      return <JobsPlacementPage navigate={navigate} />;
    }

    if (currentPath === '/partners') {
      return <PartnersFranchisePage navigate={navigate} />;
    }

    if (currentPath === '/updates') {
      return <UpdatesNoticesPage navigate={navigate} />;
    }

    if (currentPath === '/ecosystem') {
      return <EcosystemGatewaysPage navigate={navigate} />;
    }

    if (currentPath === '/policies') {
      return <PoliciesLegalPage navigate={navigate} />;
    }

    // Clean 404 Page for Unknown Routes
    return (
      <section className="bg-[#F8FAFC] py-20 sm:py-28 ee-reveal">
        <div className="max-w-xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#F6A45B]/20 border border-[#F6A45B] text-[#102A43] shadow-xs">
            <Compass className="w-6 h-6" />
          </div>
          <p className="font-mono text-xs font-semibold text-[#174A85]">404 · {currentPath}</p>
          <h1 className="text-3xl font-bold text-[#174A85]">Page Not Found</h1>
          <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
            The page you requested does not exist on the Empower Educare staging website. Use the
            navigation below to return to an active page.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
            >
              Go to Home
            </button>
            <button
              type="button"
              onClick={() => navigate('/courses')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-outline"
            >
              Browse Courses
            </button>
          </div>
        </div>
      </section>
    );
  };

  if (currentPath === '/admin' || currentPath.startsWith('/admin/')) {
    return <AdminApp currentPath={currentPath} navigate={navigate} />;
  }

  if (
    currentPath === '/student' ||
    (currentPath.startsWith('/student/') && currentPath !== '/student/login')
  ) {
    return (
      <StudentPortalPage currentPath={currentPath} navigate={navigate} />
    );
  }

  if (
    currentPath === '/partner' ||
    (currentPath.startsWith('/partner/') && currentPath !== '/partner/login')
  ) {
    return (
      <PartnerPortalPage currentPath={currentPath} navigate={navigate} />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#102A43]">
      <Navbar currentPath={currentPath} navigate={navigate} />

      {currentPath !== '/' && routeBreadcrumbs.length > 1 && (
        <Breadcrumbs items={routeBreadcrumbs} navigate={navigate} />
      )}

      <main className="flex-1">{renderPage()}</main>

      <Footer navigate={navigate} />

      <EmpowerAiCounselorWidget
        navigate={navigate}
        currentPath={currentPath}
      />

      <FloatingWhatsAppButton />

      {careerQuizOpen && (
        <CareerQuizModal
          onClose={() => setCareerQuizOpen(false)}
          onSelectCourse={(slug) => navigate(`/courses/${slug}`)}
          onEnquireCourse={handleCareerQuizEnquire}
        />
      )}
    </div>
  );
}
