import { FileCode2, FileDown } from 'lucide-react';
import { MENUS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import type { EyeReportPeriod, ReportDateRange } from '../utils/analytics';
import {
  downloadMenuReportHtml,
  downloadMenuReportPdf,
} from '../utils/pdfReport';

interface ReportExportButtonsProps {
  menuId: string;
  records: SubmissionRecord[];
  outletFilter: string;
  effectiveToday: Date;
  period?: EyeReportPeriod;
  dateRange?: ReportDateRange | null;
  includePhone?: boolean;
  compact?: boolean;
  className?: string;
}

export function ReportExportButtons({
  menuId,
  records,
  outletFilter,
  effectiveToday,
  period = 'bulanan',
  dateRange = null,
  includePhone,
  compact = false,
  className = '',
}: ReportExportButtonsProps) {
  const menu = MENUS.find((m) => m.id === menuId);
  if (!menu) return null;

  const baseCtx = {
    menu,
    allRecords: records,
    outletFilter: outletFilter === 'ALL' ? '' : outletFilter,
    effectiveToday,
    period,
    dateRange,
    includePhone,
  };

  const sizeClass = compact
    ? 'px-2.5 py-1 text-[11px] rounded-lg min-h-[30px]'
    : 'px-2.5 py-1.5 text-xs rounded-lg min-h-[34px]';

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          downloadMenuReportPdf(baseCtx);
        }}
        title={`Download PDF ${menu.label}`}
        aria-label={`Download PDF ${menu.label}`}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 border border-rose-200 bg-rose-50 font-bold text-rose-700 transition-colors hover:bg-rose-100 whitespace-nowrap ${sizeClass}`}
      >
        <FileDown className="h-3.5 w-3.5" />
        <span>PDF</span>
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          downloadMenuReportHtml(baseCtx);
        }}
        title={`Download HTML ${menu.label}`}
        aria-label={`Download HTML ${menu.label}`}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 border border-indigo-200 bg-[#EEF2FF] font-bold text-[#1E2A8A] transition-colors hover:bg-indigo-100 whitespace-nowrap ${sizeClass}`}
      >
        <FileCode2 className="h-3.5 w-3.5" />
        <span>HTML</span>
      </button>
    </div>
  );
}
