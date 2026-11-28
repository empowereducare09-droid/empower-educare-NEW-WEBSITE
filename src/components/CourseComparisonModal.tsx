import { X } from 'lucide-react';
import { useEffect } from 'react';
import {
  formatClassroomSummary,
  formatDuration,
  formatInr,
  hasVerifiedCombinedFee,
  hasVerifiedCommercialInfo,
  hasVerifiedModuleOutline,
} from '../services/courseService';
import { CourseMasterRecord } from '../types/courseMaster';

interface CourseComparisonModalProps {
  courses: readonly CourseMasterRecord[];
  onClose: () => void;
  onViewCourse: (slug: string) => void;
}

const NOT_ANNOUNCED = 'Not yet announced';

function formatDigitalAccessCell(course: CourseMasterRecord): string {
  const isNinetyDayAccess =
    course.academic.durationLabel === '45 Days' &&
    course.digitalAccess.totalAccessMonths === 3 &&
    course.digitalAccess.additionalAccessMonths === 1.5;
  const total = isNinetyDayAccess
    ? '90 Days'
    : formatDuration(course.digitalAccess.totalAccessMonths);
  if (!total) return NOT_ANNOUNCED;
  const additional = course.digitalAccess.additionalAccessMonths;
  if (typeof additional === 'number' && Number.isFinite(additional) && additional > 0) {
    if (additional === 1.5) {
      return `${total} (incl. 45 Days additional)`;
    }
    const unit = additional === 1 ? 'month' : 'months';
    return `${total} (incl. ${additional} additional ${unit})`;
  }
  return total;
}

export function CourseComparisonModal({
  courses,
  onClose,
  onViewCourse,
}: CourseComparisonModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#102A43]/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto ee-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Course Comparison Table"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-5xl rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden my-auto ee-modal-panel">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              Central Course Master · Verified Information Only (Unavailable Fields Marked Clearly)
            </p>
            <h3 className="text-lg font-bold text-[#174A85]">
              Side-by-Side Course Comparison ({courses.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#102A43] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-x-auto p-6">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[#F6A45B]">
                <th className="py-3 pr-4 text-xs font-semibold text-[#64748B] w-48">Attribute</th>
                {courses.map((c) => (
                  <th key={c.id} className="py-3 px-4 font-bold text-[#102A43] min-w-[220px] align-top">
                    {c.code && (
                      <span className="text-xs font-mono font-semibold text-[#174A85] block">
                        {c.code}
                      </span>
                    )}
                    <span className="block">{c.name}</span>
                    {c.fullForm && (
                      <span className="block text-xs font-normal text-[#64748B] mt-1 leading-snug">
                        {c.fullForm}
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">Information Status</td>
                {courses.map((c) => {
                  const verified = hasVerifiedCommercialInfo(c) || hasVerifiedModuleOutline(c);
                  return (
                    <td key={c.id} className="py-3 px-4 text-xs font-semibold">
                      <span className={verified ? 'text-[#174A85]' : 'text-[#64748B]'}>
                        {verified
                          ? 'Verified Details'
                          : 'Catalogue Listing · Details Being Updated'}
                      </span>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">Academic Duration</td>
                {courses.map((c) => {
                  const duration = formatDuration(c.academic.durationMonths);
                  return (
                    <td
                      key={c.id}
                      className={`py-3 px-4 ${
                        duration
                          ? 'font-mono tabular-nums font-semibold text-[#102A43]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {duration ?? NOT_ANNOUNCED}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">Digital Access Validity</td>
                {courses.map((c) => {
                  const access = formatDigitalAccessCell(c);
                  return (
                    <td
                      key={c.id}
                      className={`py-3 px-4 ${
                        access !== NOT_ANNOUNCED ? 'text-[#102A43]' : 'text-[#64748B]'
                      }`}
                    >
                      {access}
                    </td>
                  );
                })}
              </tr>

              <tr className="bg-[#F6A45B]/12">
                <td className="py-3 pr-4 font-semibold text-[#102A43]">Online Course Fee</td>
                {courses.map((c) => {
                  const onlineFee = formatInr(c.commercial.onlineCourseFeeInr);
                  return (
                    <td
                      key={c.id}
                      className={`py-3 px-4 ${
                        onlineFee
                          ? 'font-mono font-bold tabular-nums text-[#102A43]'
                          : 'text-[#64748B] font-normal'
                      }`}
                    >
                      {onlineFee ?? NOT_ANNOUNCED}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">
                  Optional Classroom Training (Separate)
                </td>
                {courses.map((c) => {
                  const classroom = formatClassroomSummary(c.commercial.optionalClassroom);
                  const notRequired = c.commercial.optionalClassroom?.available === false;
                  return (
                    <td
                      key={c.id}
                      className={`py-3 px-4 text-xs leading-relaxed ${
                        classroom
                          ? 'text-[#174A85] font-semibold'
                          : notRequired
                            ? 'text-[#0B1F3A] font-medium'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {classroom ?? (notRequired ? 'Not Required' : NOT_ANNOUNCED)}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">
                  Combined Fee (Online + Optional Classroom)
                </td>
                {courses.map((c) => {
                  const notRequired = c.commercial.optionalClassroom?.available === false;
                  const combined = hasVerifiedCombinedFee(c)
                    ? formatInr(c.commercial.optionalClassroom?.combinedTotalInr)
                    : null;
                  return (
                    <td
                      key={c.id}
                      className={`py-3 px-4 ${
                        combined
                          ? 'font-mono font-semibold tabular-nums text-[#102A43]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {combined ?? (notRequired ? 'Not Required' : NOT_ANNOUNCED)}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">Curriculum Modules</td>
                {courses.map((c) => {
                  const count = c.academic.moduleCount;
                  const hasModules = typeof count === 'number' && count > 0;
                  return (
                    <td
                      key={c.id}
                      className={`py-3 px-4 ${
                        hasModules ? 'text-[#102A43] font-medium' : 'text-[#64748B]'
                      }`}
                    >
                      {hasModules
                        ? `${count} Modules (${
                            c.verification.syllabusSourceStatus === 'owner_verified'
                              ? 'Full Syllabus Verified'
                              : 'Module Titles Verified'
                          })`
                        : NOT_ANNOUNCED}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">AI-Powered Designation</td>
                {courses.map((c) => (
                  <td
                    key={c.id}
                    className={`py-3 px-4 ${
                      c.aiPowered === true ? 'text-[#102A43]' : 'text-[#64748B]'
                    }`}
                  >
                    {c.aiPowered === true ? 'Designated AI-Powered' : 'Not yet confirmed'}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-[#64748B]">Study Material Policy</td>
                {courses.map((c) => (
                  <td key={c.id} className="py-3 px-4 text-xs text-[#64748B] leading-relaxed">
                    Read-only online viewer for eligible enrolled students via separate
                    authenticated student system (no public downloads).
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-4 pr-4" />
                {courses.map((c) => (
                  <td key={c.id} className="py-4 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onViewCourse(c.slug);
                      }}
                      className="px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-blue"
                    >
                      Open Course Page
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
