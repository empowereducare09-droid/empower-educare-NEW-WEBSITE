import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { LEGACY_COURSE_SLUG_ALIASES } from '../../data/courseMaster';
import { auditTwentyCourseCatalogue } from '../../utils/courseCatalogueAudit';

interface AdminCourseCatalogueAuditPanelProps {
  readonly navigate?: (path: string) => void;
}

export function AdminCourseCatalogueAuditPanel({
  navigate,
}: AdminCourseCatalogueAuditPanelProps) {
  const [query, setQuery] = useState('');
  const report = useMemo(() => auditTwentyCourseCatalogue(), []);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return report.rows;
    return report.rows.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q)
    );
  }, [report.rows, query]);

  const legacyAliasCount = Object.keys(LEGACY_COURSE_SLUG_ALIASES).length;

  return (
    <div data-testid="admin-course-catalogue-audit-panel" className="space-y-6">
      {/* Top Verification Banner */}
      <div
        className={`flex flex-col gap-3 rounded-lg border px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
          report.totalIssuesCount === 0 &&
          report.allIdsValid &&
          report.allSlugsUnique &&
          report.allLegacyAliasesResolve &&
          report.zeroNsdcViolations
            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
            : 'border-amber-200 bg-amber-50 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-3">
          {report.totalIssuesCount === 0 ? (
            <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold">
              20-Course Official Catalogue Alignment Verification
            </h3>
            <p className="text-xs opacity-90">
              Read-only audit of <code className="font-mono">EE-MASTER-01</code> through{' '}
              <code className="font-mono">EE-MASTER-20</code>: approved IDs, canonical slugs,
              legacy slug aliases ({legacyAliasCount}), separated Online vs Optional Classroom fees,
              duration &amp; access validity, syllabus modules, outcomes, assessment &amp;
              certification terms, and strict NSDC exclusion.
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-bold shrink-0">
          {report.totalIssuesCount === 0
            ? '20 / 20 PASS · 0 ISSUES'
            : `${report.totalIssuesCount} ISSUE(S) FOUND`}
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Official Courses
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0B1F3A]">
            {report.totalCourses} / {report.expectedCourseCount}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700 font-medium">
            {report.allIdsValid && report.allSlugsUnique
              ? 'All IDs & slugs valid'
              : 'Mismatch detected'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Fee Separation
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0B1F3A]">
            {report.feeSeparationCompliantCount} / {report.totalCourses}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Online &amp; classroom verified
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Verified Modules
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0B1F3A]">
            {report.verifiedModulesCount} / {report.totalCourses}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Module counts match outlines
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Legacy Slug Aliases
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0B1F3A]">
            {legacyAliasCount}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700 font-medium">
            {report.allLegacyAliasesResolve
              ? '100% resolve cleanly'
              : 'Broken alias found'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            NSDC Exclusion
          </p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              report.zeroNsdcViolations ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {report.zeroNsdcViolations ? '0 Mentions' : 'Violation'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            ISO / IAF / MCA / MSME only
          </p>
        </div>
      </div>

      {/* Filterable 20-Course Matrix */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 text-[#174A85]" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#102A43]">
              Central Course Master Alignment Matrix ({filteredRows.length})
            </h4>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by ID, course, or slug…"
              className="w-full rounded-md border border-[#CBD5E1] bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
              <tr>
                <th className="px-3 py-2.5">ID / Order</th>
                <th className="px-3 py-2.5">Course &amp; Canonical Slug</th>
                <th className="px-3 py-2.5">Duration &amp; Access</th>
                <th className="px-3 py-2.5">Online Fee</th>
                <th className="px-3 py-2.5">Optional Classroom</th>
                <th className="px-3 py-2.5">Syllabus &amp; Outcomes</th>
                <th className="px-3 py-2.5">Assessment / Cert</th>
                <th className="px-3 py-2.5">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-[#334155]">
              {filteredRows.map((row) => (
                <tr key={row.id} className="hover:bg-[#F8FAFC]/80">
                  <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                    <span className="font-semibold text-[#0B1F3A]">{row.id}</span>
                    <span className="block text-[#64748B]">
                      #{String(row.catalogOrder).padStart(2, '0')}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 min-w-[200px]">
                    <p className="font-semibold text-[#0B1F3A] leading-snug">{row.name}</p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-[#64748B]">
                        /courses/{row.slug}
                      </span>
                      {navigate && (
                        <button
                          type="button"
                          onClick={() => navigate(`/courses/${row.slug}`)}
                          aria-label={`Open public page for ${row.name}`}
                          className="text-[#174A85] hover:text-[#EA580C] cursor-pointer"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                    <span className="font-semibold text-[#0B1F3A] block">
                      {row.durationLabel}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      Access: {row.onlineAccessLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold tabular-nums text-[#0B1F3A] whitespace-nowrap">
                    {row.onlineFeeLabel}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569] min-w-[160px]">
                    {row.optionalClassroomLabel}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                    <span className="font-semibold text-[#0B1F3A]">
                      {row.modulesCount} modules
                    </span>
                    <span className="block text-[11px] text-[#64748B]">
                      {row.outcomesCount} outcomes
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-[11px]">
                    <span className="block text-emerald-700 font-medium">
                      {row.hasAssessmentTerms ? 'Assessment ✓' : 'Assessment —'}
                    </span>
                    <span className="block text-emerald-700 font-medium">
                      {row.hasCertificationTerms ? 'Certification ✓' : 'Certification —'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {row.issues.length === 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified
                      </span>
                    ) : (
                      <span
                        title={row.issues.join('; ')}
                        className="inline-flex items-center gap-1 font-semibold text-red-700"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {row.issues.length} issue
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
