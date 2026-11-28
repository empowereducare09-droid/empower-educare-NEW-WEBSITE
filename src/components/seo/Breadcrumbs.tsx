import { ChevronRight } from 'lucide-react';
import type { BreadcrumbItem } from '../../services/seoManager';

interface BreadcrumbsProps {
  readonly items: readonly BreadcrumbItem[];
  readonly navigate: (path: string) => void;
}

export function Breadcrumbs({ items, navigate }: BreadcrumbsProps) {
  if (items.length <= 1) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="bg-white border-b border-[#E2E8F0]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
          {items.map((item, idx) => {
            const isLast = idx === items.length - 1;
            return (
              <li key={`${item.path}-${idx}`} className="inline-flex items-center gap-1.5">
                {idx > 0 && (
                  <ChevronRight
                    className="w-3.5 h-3.5 text-[#94A3B8] shrink-0"
                    aria-hidden="true"
                  />
                )}
                {isLast ? (
                  <span
                    aria-current="page"
                    className="font-semibold text-[#0B1F3A] truncate max-w-[280px] sm:max-w-md"
                  >
                    {item.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="hover:text-[#174A85] hover:underline transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
