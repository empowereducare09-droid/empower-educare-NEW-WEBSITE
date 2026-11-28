import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Presentation,
  Printer,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Course } from '../types';
import {
  exportStructuredDocumentPdf,
  triggerIsolatedPrint,
} from '../utils/pdfExport';
import { BrandMark } from './BrandMark';

interface WhiteLabelViewerProps {
  course: Course;
  initialMode?: 'ppt' | 'pdf';
  onClose: () => void;
}

export function WhiteLabelViewer({
  course,
  initialMode = 'ppt',
  onClose,
}: WhiteLabelViewerProps) {
  const [mode, setMode] = useState<'ppt' | 'pdf'>(initialMode);
  const [slideIdx, setSlideIdx] = useState(0);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const slides = course.sampleSlides;
  const activeSlide = slides[slideIdx] ?? slides[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (mode === 'ppt') {
        if (e.key === 'ArrowRight') setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
        if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose, slides.length]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`White-Label Study Material Viewer for ${course.title}`}
    >
      <div className="bg-white w-full max-w-4xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Viewer Toolbar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark className="w-6 h-6 shrink-0" inverted />
            <div className="min-w-0">
              <p className="text-xs text-slate-300 truncate">
                Empower Educare White-Label Study Resource · {course.code}
              </p>
              <h3 className="text-sm font-semibold truncate">
                {mode === 'ppt' ? course.whiteLabelPptTitle : course.whiteLabelPdfTitle}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('ppt')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'ppt' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Presentation className="w-3.5 h-3.5" />
                PPT Deck
              </button>
              <button
                type="button"
                onClick={() => setMode('pdf')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'pdf' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                PDF Notes
              </button>
            </div>

            <button
              type="button"
              onClick={() => triggerIsolatedPrint(contentRef.current)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>

            <button
              type="button"
              onClick={() => {
                void exportStructuredDocumentPdf({
                  fileName: `EmpowerEducare_${course.code}_${mode.toUpperCase()}.pdf`,
                  documentType:
                    mode === 'ppt'
                      ? 'White-Label Academic PPT Deck'
                      : 'White-Label Study Notes',
                  title:
                    mode === 'ppt'
                      ? course.whiteLabelPptTitle
                      : course.whiteLabelPdfTitle,
                  subtitle: `${course.title} (${course.code})`,
                  sections: slides.map((s) => ({
                    heading: `Slide ${s.slideNumber}: ${s.title}`,
                    lines: [
                      ...s.bulletPoints.map((b) => `• ${b}`),
                      ...(s.practicalExample
                        ? [`Practical Example: ${s.practicalExample}`]
                        : []),
                      ...(s.keyTakeaway ? [`Key Takeaway: ${s.keyTakeaway}`] : []),
                    ],
                  })),
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Save PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close white-label preview"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Surface */}
        <div ref={contentRef} className="ee-print-root">
        {mode === 'ppt' && activeSlide ? (
          <div className="p-6 sm:p-8 bg-slate-100">
            {/* 16:9 Slide Frame with Official Empower Educare White-Label Branding */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col justify-between min-h-[400px]">
              {/* Slide White-Label Header */}
              <div className="px-6 py-4 bg-blue-950 text-white flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <BrandMark className="w-6 h-6" inverted />
                  <span className="text-sm font-semibold tracking-tight">EMPOWER EDUCARE</span>
                  <span className="text-xs text-blue-200 hidden sm:inline">
                    · Official Academic Deck · Since 2003
                  </span>
                </div>
                <span className="font-mono text-xs text-blue-200 tabular-nums">
                  Slide {activeSlide.slideNumber} / {slides.length}
                </span>
              </div>

              {/* Slide Body */}
              <div className="p-6 sm:p-8 space-y-6 flex-1">
                <div>
                  <p className="text-xs font-medium text-blue-800">{activeSlide.subtitle}</p>
                  <h4 className="text-2xl font-bold text-slate-900 mt-1">{activeSlide.title}</h4>
                </div>

                <ul className="space-y-3 text-sm sm:text-base text-slate-700 leading-relaxed">
                  {activeSlide.bulletPoints.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="font-mono text-xs font-semibold text-blue-900 pt-1 tabular-nums">
                        0{idx + 1}.
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900">Practical Lab Example</p>
                  <p className="text-sm text-slate-700 font-mono leading-relaxed">
                    {activeSlide.practicalExample}
                  </p>
                </div>
              </div>

              {/* Slide White-Label Footer */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <p className="text-slate-700 font-medium">
                  Key Takeaway: <span className="font-normal text-slate-600">{activeSlide.keyTakeaway}</span>
                </p>
                <span className="font-mono text-slate-500">
                  © Empower Educare · empowereducare.com
                </span>
              </div>
            </div>

            {/* Slide Controls */}
            <div className="mt-4 flex items-center justify-between no-print">
              <p className="text-xs text-slate-600">
                White-labeled PPT preview · Full enrolled deck delivered via Student LMS &amp; Google Drive
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={slideIdx === 0}
                  onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={slideIdx >= slides.length - 1}
                  onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-blue-900 text-white rounded-lg hover:bg-blue-800 disabled:opacity-40 cursor-pointer"
                >
                  Next Slide
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 sm:p-8 bg-slate-100 max-h-[75vh] overflow-y-auto">
            {/* Branded A4 Document Sheet */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-6 shadow-sm">
              {/* Official White-Label PDF Masthead */}
              <div className="pb-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <BrandMark className="w-9 h-9" />
                  <div>
                    <p
                      className="text-base font-bold text-slate-900"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      EMPOWER EDUCARE
                    </p>
                    <p className="text-xs text-slate-500">
                      Education · Technology · Skill Development · Est. 2003, Varanasi
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500 font-mono">
                  <p>Course Code: {course.code}</p>
                  <p>White-Label Study Edition</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-blue-800">Official Course Notes &amp; Syllabus Sheet</p>
                <h4 className="text-xl font-bold text-slate-900 mt-1">{course.whiteLabelPdfTitle}</h4>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{course.introduction}</p>
              </div>

              <div className="space-y-4">
                <h5 className="text-sm font-semibold text-slate-900">Structured Module Outline</h5>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {course.syllabus.map((mod) => (
                    <div key={mod.moduleNumber} className="p-4 space-y-1.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {mod.moduleNumber}: {mod.title}
                      </p>
                      <p className="text-xs text-slate-600">{mod.topics.join(' · ')}</p>
                      <p className="text-xs text-blue-900 font-medium">
                        Practical Lab: {mod.practicalLab}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">
                  Transparent Fee Separation &amp; AI Policy
                </p>
                <p>
                  Online Course Fee: <strong className="font-mono">₹{course.onlineFee.toLocaleString('en-IN')}</strong> ({course.onlineAccessDuration}).
                </p>
                <p>
                  Optional Classroom Fee (Varanasi Campus):{' '}
                  <strong className="font-mono">
                    ₹{course.classroomMonthlyMin.toLocaleString('en-IN')} – ₹
                    {course.classroomMonthlyMax.toLocaleString('en-IN')}/month
                  </strong>{' '}
                  (billed separately; never auto-added to online fee).
                </p>
                <p>AI Integration: {course.aiIntegrationDetail}</p>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>Published by Empower Educare Academic Division · Authored by Ashish Verma &amp; Faculty</span>
                <span className="font-mono">empowereducare.com</span>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
