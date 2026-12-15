import { useEffect, useState } from 'react';
import { Check, Percent, RotateCcw, Target, Trash2 } from 'lucide-react';
import { formatRupiah } from '../utils/analytics';
import {
  getDaysInMtdPeriod,
  type MtdBudgetPeriodData,
} from '../utils/mtdBudgetPeriod';

interface MtdBudgetMenuFieldsProps {
  data: MtdBudgetPeriodData;
  outletName: string;
  currentMtdRevenue: number;
  globalPattyPercent: number | null;
  onChangeMtdBudget: (value: string) => void;
  onSavePattyCashPercent: (value: string) => void;
  onChangeDailyTarget: (day: number, value: string) => void;
  onApplyAllDaily: (value: string) => void;
  onAutoDistribute: () => void;
  onClearAllDaily: () => void;
}

const DEFAULT_PATTY_CASH_BUDGET = 1_500_000;

function parsePercentInput(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  const parsed = Number(raw.trim().replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function MtdBudgetMenuFields({
  data,
  outletName,
  currentMtdRevenue,
  globalPattyPercent,
  onChangeMtdBudget,
  onSavePattyCashPercent,
  onChangeDailyTarget,
  onApplyAllDaily,
  onAutoDistribute,
  onClearAllDaily,
}: MtdBudgetMenuFieldsProps) {
  const [defaultDaily, setDefaultDaily] = useState('');
  const [percentInput, setPercentInput] = useState(data.pattyCashPercent ?? '');

  useEffect(() => {
    setPercentInput(data.pattyCashPercent ?? '');
  }, [data.pattyCashPercent, data.period, outletName]);

  const now = new Date();
  const days = getDaysInMtdPeriod(now);
  const todayDay = now.getDate();
  const formattedMtdBudget = (parseFloat(data.mtdBudget || '0') || 0).toLocaleString(
    'id-ID',
  );

  const savedOwnPercent = parsePercentInput(data.pattyCashPercent);
  const effectiveSavedPercent =
    savedOwnPercent ?? (outletName.trim() ? globalPattyPercent : null);
  const draftPercent = parsePercentInput(percentInput);
  const previewPercent = draftPercent ?? effectiveSavedPercent;
  const previewPattyBudget =
    previewPercent !== null
      ? Math.round(currentMtdRevenue * (previewPercent / 100))
      : DEFAULT_PATTY_CASH_BUDGET;

  const statusText =
    savedOwnPercent !== null
      ? `Aktif: ${savedOwnPercent}% dari MTD Revenue`
      : outletName.trim() && globalPattyPercent !== null
        ? `Mengikuti Global: ${globalPattyPercent}% dari MTD Revenue`
        : 'Default: Rp 1.500.000';

  return (
    <div className="rounded-[18px] border border-slate-200/80 bg-white p-4 text-slate-900 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-[#1E2A8A] uppercase">
            <Target className="h-4 w-4 text-[#3B5BDB]" />
            <span>MTD BUDGET &amp; TARGET HARIAN</span>
          </h4>
          <span className="mt-1.5 inline-block rounded-lg bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] tabular-nums">
            Periode: {data.period}
          </span>
        </div>

        <div className="text-xs font-medium text-slate-500 tabular-nums">
          MTD Budget:{' '}
          <b id="mtdBudgetLabel" className="font-mono font-extrabold text-[#1E2A8A]">
            Rp {formattedMtdBudget}
          </b>
        </div>
      </div>

      <label
        htmlFor="menu_mtdBudget"
        className="mt-3 block text-[10px] font-bold tracking-wider text-slate-500 uppercase"
      >
        MTD BUDGET REVENUE - PERIODE {data.period}
      </label>
      <input
        id="menu_mtdBudget"
        type="number"
        min="0"
        inputMode="numeric"
        value={data.mtdBudget}
        onChange={(e) => onChangeMtdBudget(e.target.value)}
        placeholder="Rp 0"
        className="mt-1.5 w-full rounded-[10px] border border-slate-200 bg-[#F4F5F9] px-3.5 py-3 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300 transition-colors focus:border-[#6C3BFF] focus:bg-white"
      />

      {/* Budget Patty Cash (% dari MTD Revenue) */}
      <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-[#F4F5F9]/75 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="menu_pattyCashPercent"
            className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-600 uppercase"
          >
            <Percent className="h-3.5 w-3.5 text-[#6C3BFF]" />
            <span>BUDGET PATTY CASH (% DARI MTD REVENUE)</span>
          </label>
          <span className="font-mono text-[11px] font-bold text-[#1E2A8A] tabular-nums">
            {statusText}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="relative min-w-[140px] flex-1">
            <input
              id="menu_pattyCashPercent"
              type="number"
              min="0"
              max="100"
              step="0.1"
              inputMode="decimal"
              value={percentInput}
              onChange={(e) => setPercentInput(e.target.value)}
              placeholder={
                outletName.trim() && globalPattyPercent !== null
                  ? String(globalPattyPercent)
                  : 'Contoh: 1.5'
              }
              className="w-full rounded-[10px] border border-slate-200 bg-white py-2.5 pr-9 pl-3.5 font-mono text-sm font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300 transition-colors focus:border-[#6C3BFF]"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs font-extrabold text-slate-500">
              %
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSavePattyCashPercent(percentInput)}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] bg-[#6C3BFF] px-4 py-2.5 text-xs font-extrabold tracking-wide text-white transition-all hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Check className="h-3.5 w-3.5" />
            TERAPKAN %
          </button>

          {(savedOwnPercent !== null || percentInput.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                setPercentInput('');
                onSavePattyCashPercent('');
              }}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-extrabold tracking-wide text-[#991B1B] transition-all hover:brightness-95 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              RESET DEFAULT
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-600">
          <span className="tabular-nums">
            MTD Revenue ({outletName.trim() || 'Semua Outlet'}):{' '}
            <b className="font-mono font-bold text-slate-900">
              {formatRupiah(currentMtdRevenue)}
            </b>
          </span>
          <span className="font-mono font-bold text-[#1E2A8A] tabular-nums">
            {previewPercent !== null
              ? `Budget Patty Cash: ${previewPercent}% × ${formatRupiah(currentMtdRevenue)} = ${formatRupiah(previewPattyBudget)}`
              : `Budget Patty Cash: ${formatRupiah(previewPattyBudget)}`}
          </span>
        </div>
      </div>

      <div className="my-3.5 flex flex-wrap items-end gap-2">
        <div className="min-w-[140px] flex-1">
          <label
            htmlFor="menu_defaultDaily"
            className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase"
          >
            SET DEFAULT DAILY TARGET
          </label>
          <input
            id="menu_defaultDaily"
            type="number"
            min="0"
            inputMode="numeric"
            value={defaultDaily}
            onChange={(e) => setDefaultDaily(e.target.value)}
            placeholder="0"
            className="mt-1 w-full rounded-[10px] border border-slate-200 bg-[#F4F5F9] px-3 py-2.5 font-mono text-sm font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300 transition-colors focus:border-[#6C3BFF] focus:bg-white"
          />
        </div>

        <button
          type="button"
          onClick={() => onApplyAllDaily(defaultDaily)}
          className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] bg-[#7C5CFF] px-3.5 py-2.5 text-xs font-extrabold tracking-wide text-white transition-all hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          APPLY ALL
        </button>

        <button
          type="button"
          onClick={onAutoDistribute}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] bg-[#DCFCE7] px-3.5 py-2.5 text-xs font-extrabold tracking-wide text-[#166534] transition-all hover:brightness-95 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Check className="h-3.5 w-3.5" />
          AUTO DISTRIBUTE BUDGET
        </button>

        <button
          type="button"
          onClick={() => {
            setDefaultDaily('');
            onClearAllDaily();
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-extrabold tracking-wide text-[#991B1B] transition-all hover:brightness-95 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" />
          CLEAR ALL
        </button>
      </div>

      <p className="mb-2.5 text-[11px] font-medium text-slate-500">
        Isi target per tanggal 1-{days}, Daily Revenue akan auto terisi sesuai tanggal &amp;
        di-block.
      </p>

      <div className="grid grid-cols-3 gap-2 md:grid-cols-7">
        {Array.from({ length: days }, (_, idx) => {
          const day = idx + 1;
          const isToday = day === todayDay;

          return (
            <div
              key={day}
              className={`rounded-xl border p-2 transition-colors focus-within:border-[#6C3BFF] focus-within:bg-white ${
                isToday
                  ? 'border-[#3B5BDB]/40 bg-[#EEF2FF]/70'
                  : 'border-slate-200/80 bg-[#F4F5F9]'
              }`}
            >
              <label
                htmlFor={`mtd-day-${day}`}
                className={`block text-[10px] font-bold tabular-nums ${
                  isToday ? 'text-[#1E2A8A]' : 'text-slate-500'
                }`}
              >
                {day}
              </label>
              <input
                id={`mtd-day-${day}`}
                data-day={day}
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="Rp 0"
                value={data.daily[day] ?? ''}
                onChange={(e) => onChangeDailyTarget(day, e.target.value)}
                className="mt-1 w-full border-0 bg-transparent font-mono text-xs font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-400 sm:text-sm"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
