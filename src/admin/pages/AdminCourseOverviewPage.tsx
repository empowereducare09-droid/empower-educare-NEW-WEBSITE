import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  FolderTree,
  Globe,
  History,
  Image as ImageIcon,
  IndianRupee,
  PlusSquare,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminApiError } from '../services/adminApi';
import type { CourseOverviewMetrics, MediaStorageStatus } from '../types';

export interface AdminCourseOverviewPageProps {
  readonly navigate: (path: string) => void;
}

export function AdminCourseOverviewPage({
  navigate,
}: AdminCourseOverviewPageProps) {
  const { hasPermission } = useAdminAuth();
  const [metrics, setMetrics] = useState<CourseOverviewMetrics | null>(null);
  const [storageStatus, setStorageStatus] = useState<MediaStorageStatus | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getCourseOverview();
      setMetrics(res.metrics);
      setStorageStatus(res.storageStatus);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load Course Management overview.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-lg border border-[#E2E8F0] bg-white p-5 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-white p-6 space-y-3"
      >
        <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
          <AlertCircle className="h-4 w-4" />
          <span>Failed to load Course Overview</span>
        </div>
        <p className="text-sm text-[#475569]">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#174A85] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#102A43] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Master Courses',
      value: metrics.totalCourses,
      sub: `${metrics.verifiedCourses} verified · ${metrics.incompleteCourses} pending owner input`,
    },
    {
      label: 'Published Live',
      value: metrics.publishedCourses,
      sub: `${metrics.draftCourses} draft · ${metrics.unpublishedCourses} unpublished`,
    },
    {
      label: 'Archived / Discontinued',
      value: metrics.archivedCourses + metrics.discontinuedCourses,
      sub: 'Historical snapshots & pricing preserved',
    },
    {
      label: 'Website CMS Pages',
      value: `${metrics.cmsPagesPublished} / ${metrics.cmsPagesTotal}`,
      sub: `${metrics.categoriesCount} categories · ${metrics.mediaAssetsCount} media records`,
    },
  ];

  const quickModules = [
    {
      title: 'All Courses Catalogue',
      description:
        'Search, filter, inspect, duplicate, publish, or archive courses in the Central Course Master.',
      path: '/admin/courses/list',
      icon: BookOpen,
      allowed: hasPermission('courses.view'),
    },
    {
      title: 'Add New Course (Draft)',
      description:
        'Create a new draft course with strict validation and version tracking before publishing.',
      path: '/admin/courses/new',
      icon: PlusSquare,
      allowed: hasPermission('courses.create'),
    },
    {
      title: 'Course Pricing Manager',
      description:
        'Manage INR online & optional classroom fees separately with immutable price history.',
      path: '/admin/courses/pricing',
      icon: IndianRupee,
      allowed: hasPermission('courses.pricing.view'),
    },
    {
      title: 'Syllabus Manager',
      description:
        'Author structured modules, topics, practicals, projects, AI tools, and preview safely.',
      path: '/admin/courses/syllabus',
      icon: FileText,
      allowed: hasPermission('courses.view'),
    },
    {
      title: 'Course Categories',
      description:
        'Manage owner-approved course categories and public catalogue ordering.',
      path: '/admin/courses/categories',
      icon: FolderTree,
      allowed: hasPermission('courses.view'),
    },
    {
      title: 'Media Library Metadata',
      description:
        'Register public marketing images and restricted read-only study material metadata.',
      path: '/admin/courses/media',
      icon: ImageIcon,
      allowed: hasPermission('courses.view'),
    },
    {
      title: 'Course Version History',
      description:
        'Inspect immutable version snapshots and safely restore prior revisions into a new draft.',
      path: '/admin/courses/history',
      icon: History,
      allowed: hasPermission('courses.history.view'),
    },
    {
      title: 'Website CMS',
      description:
        'Edit and publish structured Homepage, About, Founder, Contact, and Global page copy.',
      path: '/admin/cms',
      icon: Globe,
      allowed: hasPermission('cms.view'),
    },
  ].filter((m) => m.allowed);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#102A43]">
            Central Course Master &amp; CMS Overview
          </h2>
          <p className="text-sm text-[#475569]">
            Single source of truth for Empower Educare public courses, commercial
            fee schedules, syllabi, and structured website content.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          {hasPermission('courses.create') && (
            <button
              type="button"
              onClick={() => navigate('/admin/courses/new')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#F6A45B] px-3.5 py-2 text-xs font-bold text-[#102A43] hover:bg-[#F5943E] cursor-pointer"
            >
              <PlusSquare className="h-3.5 w-3.5" />
              Add New Course
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-1.5"
          >
            <p className="text-xs font-medium text-[#64748B]">{card.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#102A43]">
              {card.value}
            </p>
            <p className="text-xs text-[#475569]">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Storage & Governance Honesty Notice */}
      {storageStatus && (
        <div
          className={`rounded-lg border p-4 text-xs leading-relaxed flex items-start gap-3 ${
            storageStatus.configured
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          {storageStatus.configured ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          )}
          <div>
            <p className="font-semibold">
              Media Storage Status:{' '}
              {storageStatus.configured
                ? `${storageStatus.provider.toUpperCase()} (${storageStatus.bucketName})`
                : 'Unconfigured (Metadata-Only Mode)'}
            </p>
            <p className="mt-0.5">{storageStatus.policyNote}</p>
          </div>
        </div>
      )}

      {/* Module Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.path}
              type="button"
              onClick={() => navigate(mod.path)}
              className="group text-left rounded-lg border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#174A85] transition-colors cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[#174A85]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-[#102A43] group-hover:text-[#174A85]">
                  {mod.title}
                </h3>
                <p className="text-xs text-[#475569] leading-relaxed">
                  {mod.description}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85]">
                Open Module
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
