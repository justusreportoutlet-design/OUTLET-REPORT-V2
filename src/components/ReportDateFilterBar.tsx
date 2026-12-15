import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import {
  formatDateRangeLabelID,
  setReportDateFilter,
  type ReportDateRange,
} from '../utils/analytics';

interface ReportDateFilterBarProps {
  value: ReportDateRange | null;
  onChange: (next: ReportDateRange | null) => void;
}

export function ReportDateFilterBar({
  value,
  onChange,
}: ReportDateFilterBarProps) {
  const [start, setStart] = useState(value?.start ?? '');
  const [end, setEnd] = useState(value?.end ?? '');
  const [error, setError] = useState('');

  useEffect(() => {
    setStart(value?.start ?? '');
    setEnd(value?.end ?? '');
    setError('');
  }, [value?.start, value?.end]);

  const activeLabel = formatDateRangeLabelID(value);

  const handleApply = () => {
    if (!start || !end) {
      setError(
        'Pilih tanggal mulai & tanggal akhir dulu, contoh: 2 Desember to 10 Desember',
      );
      return;
    }
    if (start > end) {
      setError('Tanggal mulai tidak boleh lebih besar dari tanggal akhir');
      return;
    }
    setError('');
    const nextRange: ReportDateRange = { start, end };
    setReportDateFilter(nextRange);
    onChange(nextRange);
  };

  const handleReset = () => {
    setStart('');
    setEnd('');
    setError('');
    setReportDateFilter(null);
    onChange(null);
  };

  return (
    <div className="date-filter-bar my-3 rounded-xl border-2 border-[#1E2A8A] bg-white p-3 text-xs shadow-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-extrabold text-[#1E2A8A]">
          <CalendarDays className="h-4 w-4 shrink-0" />
          Filter Tanggal:
        </span>

        <input
          type="date"
          aria-label="Tanggal mulai filter"
          value={start}
          onChange={(e) => {
            setStart(e.target.value);
            if (error) setError('');
          }}
          className="filter-start min-h-[36px] rounded-lg border border-[#1E2A8A] bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none"
        />

        <span className="font-semibold text-slate-500">to</span>

        <input
          type="date"
          aria-label="Tanggal akhir filter"
          value={end}
          onChange={(e) => {
            setEnd(e.target.value);
            if (error) setError('');
          }}
          className="filter-end min-h-[36px] rounded-lg border border-[#1E2A8A] bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none"
        />

        <button
          type="button"
          onClick={handleApply}
          className="filter-apply min-h-[36px] rounded-lg bg-[#1E2A8A] px-3.5 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#16206B]"
        >
          TAMPILKAN
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="filter-reset min-h-[36px] rounded-lg bg-slate-200 px-3.5 py-1.5 text-xs font-extrabold text-slate-800 transition-colors hover:bg-slate-300"
        >
          RESET
        </button>

        {activeLabel && (
          <span className="filter-label font-semibold text-slate-600">
            Menampilkan: {activeLabel}
          </span>
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>
      )}
    </div>
  );
}
