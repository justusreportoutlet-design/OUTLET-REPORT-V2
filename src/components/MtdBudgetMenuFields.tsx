import { useState } from 'react';
import { Check, Target, Trash2 } from 'lucide-react';
import {
  getDaysInMtdPeriod,
  type MtdBudgetPeriodData,
} from '../utils/mtdBudgetPeriod';

interface MtdBudgetMenuFieldsProps {
  data: MtdBudgetPeriodData;
  onChangeMtdBudget: (value: string) => void;
  onChangeDailyTarget: (day: number, value: string) => void;
  onApplyAllDaily: (value: string) => void;
  onAutoDistribute: () => void;
  onClearAllDaily: () => void;
}

export function MtdBudgetMenuFields({
  data,
  onChangeMtdBudget,
  onChangeDailyTarget,
  onApplyAllDaily,
  onAutoDistribute,
  onClearAllDaily,
}: MtdBudgetMenuFieldsProps) {
  const [defaultDaily, setDefaultDaily] = useState('');
  const now = new Date();
  const days = getDaysInMtdPeriod(now);
  const todayDay = now.getDate();
  const formattedMtdBudget = (parseFloat(data.mtdBudget || '0') || 0).toLocaleString(
    'id-ID',
  );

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
