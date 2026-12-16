import { useEffect, useMemo, useState } from 'react';
import type { SubmissionRecord } from '../types/report';
import {
  getActiveSessionUser,
  getMonthWeekNumber,
  getMonthWeekRanges,
  matchesReportDateRange,
  parseNumericInput,
  resolveEffectiveTodayDate,
  type EyeReportPeriod,
  type ReportDateRange,
} from '../utils/analytics';
import {
  CLOUD_DATA_UPDATED_EVENT,
  syncLocalArrayStoreToCloud,
} from '../utils/cloudSync';

type PettyCashColKey =
  | 'commodity'
  | 'nonCommodity'
  | 'maintenance'
  | 'atk'
  | 'asset'
  | 'casual'
  | 'pettyLain'
  | 'thirdParty';

interface DataPettyCashRecord {
  date: string;
  outlet?: string;
  commodity?: number;
  nonCommodity?: number;
  maintenance?: number;
  atk?: number;
  asset?: number;
  casual?: number;
  pettyLain?: number;
  thirdParty?: number;
  updatedByName?: string;
}

const PETTY_COLS: ReadonlyArray<{ key: PettyCashColKey; head: string }> = [
  { key: 'commodity', head: 'COMMODITY' },
  { key: 'nonCommodity', head: 'NON COMMODITY' },
  { key: 'maintenance', head: 'MAINTENANCE' },
  { key: 'atk', head: 'ATK' },
  { key: 'asset', head: 'ASSET' },
  { key: 'casual', head: 'CASUAL' },
  { key: 'pettyLain', head: 'PETTY CASH LAIN' },
  { key: 'thirdParty', head: 'THIRD PARTY' },
];

function mapPcCategoryToCol(category?: string): PettyCashColKey {
  const norm = (category ?? '').trim().toLowerCase();
  if (norm.includes('non commodity')) return 'nonCommodity';
  if (norm.includes('commodity')) return 'commodity';
  if (norm.includes('maintenance')) return 'maintenance';
  if (norm === 'atk' || norm.includes('atk')) return 'atk';
  if (norm.includes('asset')) return 'asset';
  if (norm.includes('casual')) return 'casual';
  return 'pettyLain';
}

function readDataPettyCash(): DataPettyCashRecord[] {
  try {
    const raw = localStorage.getItem('data_pettyCash');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DataPettyCashRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fmtCurrencyDash(n: number): string {
  return n > 0 ? `Rp ${Math.round(n).toLocaleString('id-ID')}` : '-';
}

interface PettyCashDailyTableBoxProps {
  allRecords: SubmissionRecord[];
  outletFilter: string;
  period?: EyeReportPeriod;
  dateFilter: string;
  dateRange: ReportDateRange | null;
  now: Date;
}

export function PettyCashDailyTableBox({
  allRecords,
  outletFilter,
  period = 'bulanan',
  dateFilter,
  dateRange,
  now,
}: PettyCashDailyTableBoxProps) {
  const [dataVersion, setDataVersion] = useState(0);
  const [editingCell, setEditingCell] = useState<{
    date: string;
    cat: PettyCashColKey;
    head: string;
    value: string;
    formSum: number;
  } | null>(null);

  const effectiveToday = useMemo(
    () => resolveEffectiveTodayDate(now, dateRange, dateFilter),
    [now, dateRange, dateFilter],
  );
  const refDate = effectiveToday;

  const year = refDate.getFullYear();
  const monthIdx = refDate.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const todayISO = `${effectiveToday.getFullYear()}-${String(effectiveToday.getMonth() + 1).padStart(2, '0')}-${String(effectiveToday.getDate()).padStart(2, '0')}`;
  const todayDay = effectiveToday.getDate();

  useEffect(() => {
    const onCloudUpdated = () => setDataVersion((v) => v + 1);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
    return () => window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
  }, []);

  const manualEntries = useMemo(() => {
    void dataVersion;
    return readDataPettyCash();
  }, [dataVersion]);

  const tableData = useMemo(() => {
    // Map v2_data pettyCash & thirdParty records by date -> category & submitters
    const formMap = new Map<string, Record<PettyCashColKey, number>>();
    const formUsersMap = new Map<string, Set<string>>();
    const ensureDateBucket = (dt: string) => {
      let bucket = formMap.get(dt);
      if (!bucket) {
        bucket = {
          commodity: 0,
          nonCommodity: 0,
          maintenance: 0,
          atk: 0,
          asset: 0,
          casual: 0,
          pettyLain: 0,
          thirdParty: 0,
        };
        formMap.set(dt, bucket);
      }
      return bucket;
    };

    for (const r of allRecords) {
      if (!r.date) continue;
      if (outletFilter && r.outlet !== outletFilter) continue;
      if (r.menu === 'pettyCash') {
        const col = mapPcCategoryToCol(r.vals?.[0]);
        const nominal = parseNumericInput(r.vals?.[2]);
        if (nominal > 0) {
          ensureDateBucket(r.date)[col] += nominal;
        }
        if (r.submittedByName?.trim()) {
          const set = formUsersMap.get(r.date) ?? new Set<string>();
          set.add(r.submittedByName.trim());
          formUsersMap.set(r.date, set);
        }
      } else if (r.menu === 'thirdParty') {
        const nominal = parseNumericInput(r.vals?.[2]);
        if (nominal > 0) {
          ensureDateBucket(r.date).thirdParty += nominal;
        }
        if (r.submittedByName?.trim()) {
          const set = formUsersMap.get(r.date) ?? new Set<string>();
          set.add(r.submittedByName.trim());
          formUsersMap.set(r.date, set);
        }
      }
    }

    // Build date list
    const dateList: string[] = [];
    if (dateRange && dateRange.start && dateRange.end) {
      const startDt = new Date(`${dateRange.start}T00:00:00`);
      const endDt = new Date(`${dateRange.end}T00:00:00`);
      if (!Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime())) {
        const cur = new Date(startDt);
        let guard = 0;
        while (cur <= endDt && guard < 93) {
          const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
          if (matchesReportDateRange(iso, dateRange)) {
            dateList.push(iso);
          }
          cur.setDate(cur.getDate() + 1);
          guard++;
        }
      }
    } else if (dateFilter) {
      dateList.push(dateFilter);
    } else {
      const maxDay =
        period === 'harian' &&
        year === now.getFullYear() &&
        monthIdx === now.getMonth()
          ? Math.max(1, todayDay)
          : daysInMonth;
      for (let d = 1; d <= maxDay; d++) {
        dateList.push(
          `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        );
      }
    }

    const tots: Record<PettyCashColKey, number> = {
      commodity: 0,
      nonCommodity: 0,
      maintenance: 0,
      atk: 0,
      asset: 0,
      casual: 0,
      pettyLain: 0,
      thirdParty: 0,
    };
    let grand = 0;

    const rows = dateList.map((dateStr) => {
      const dt = new Date(`${dateStr}T00:00:00`);
      const hari = Number.isNaN(dt.getTime())
        ? '-'
        : dt.toLocaleDateString('id-ID', { weekday: 'short' });

      const matchingManual = manualEntries.filter(
        (x) =>
          x.date === dateStr &&
          (!outletFilter || (x.outlet?.trim() || '') === outletFilter),
      );
      const formBucket = formMap.get(dateStr);

      const vals = {} as Record<PettyCashColKey, number>;
      const manualVals = {} as Record<PettyCashColKey, number>;
      const formVals = {} as Record<PettyCashColKey, number>;
      let rowTotal = 0;

      for (const col of PETTY_COLS) {
        const mSum = matchingManual.reduce(
          (s, item) => s + (Number(item[col.key] ?? 0) || 0),
          0,
        );
        const fSum = formBucket?.[col.key] ?? 0;
        const combined = mSum + fSum;
        manualVals[col.key] = mSum;
        formVals[col.key] = fSum;
        vals[col.key] = combined;
        tots[col.key] += combined;
        rowTotal += combined;
      }

      const users = new Set<string>(formUsersMap.get(dateStr) ?? []);
      for (const mItem of matchingManual) {
        if (mItem.updatedByName?.trim()) {
          users.add(mItem.updatedByName.trim());
        }
      }

      grand += rowTotal;
      return {
        date: dateStr,
        hari,
        weekNum: getMonthWeekNumber(dateStr),
        isToday: dateStr === todayISO,
        vals,
        manualVals,
        formVals,
        rowTotal,
        userLabel: users.size > 0 ? Array.from(users).join(', ') : '-',
      };
    });

    const weekBuckets = getMonthWeekRanges(refDate).map((wk) => {
      const wkRows = rows.filter((r) => r.weekNum === wk.weekNum);
      const wkCols = {} as Record<PettyCashColKey, number>;
      for (const col of PETTY_COLS) {
        wkCols[col.key] = wkRows.reduce((s, r) => s + r.vals[col.key], 0);
      }
      const wkTotal = wkRows.reduce((s, r) => s + r.rowTotal, 0);
      return {
        ...wk,
        cols: wkCols,
        total: wkTotal,
      };
    });

    return { rows, tots, grand, weekBuckets };
  }, [
    allRecords,
    outletFilter,
    period,
    dateRange,
    dateFilter,
    daysInMonth,
    year,
    monthIdx,
    todayISO,
    todayDay,
    now,
    refDate,
    manualEntries,
  ]);

  const handleOpenCellEdit = (
    date: string,
    cat: PettyCashColKey,
    head: string,
    manualVal: number,
    formVal: number,
  ) => {
    setEditingCell({
      date,
      cat,
      head,
      value: String(manualVal || 0),
      formSum: formVal,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    const numericVal = Math.max(0, Number(editingCell.value) || 0);
    try {
      const all = readDataPettyCash();
      const idx = all.findIndex(
        (x) =>
          x.date === editingCell.date &&
          (x.outlet ?? '') === (outletFilter || ''),
      );
      const activeUser = getActiveSessionUser();
      const rec: DataPettyCashRecord =
        idx >= 0
          ? { ...all[idx] }
          : {
              date: editingCell.date,
              ...(outletFilter ? { outlet: outletFilter } : {}),
            };
      rec[editingCell.cat] = numericVal;
      if (activeUser.name) {
        rec.updatedByName = activeUser.name;
      }
      if (idx >= 0) {
        all[idx] = rec;
      } else {
        all.push(rec);
      }
      localStorage.setItem('data_pettyCash', JSON.stringify(all));
      setDataVersion((v) => v + 1);
      void syncLocalArrayStoreToCloud('data_pettyCash', outletFilter);
    } catch {
      // Ignore storage write errors
    }
    setEditingCell(null);
  };

  return (
    <div
      id="pettyCashBox"
      data-page="pettyCash"
      className="overflow-hidden rounded-[14px] bg-[#0f172a] shadow-md"
    >
      {editingCell && (
        <form
          onSubmit={handleSaveEdit}
          className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-700 bg-[#1e293b] px-3.5 py-2.5 text-xs text-white"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-[#fbbf24]">
              Input {editingCell.head}
            </span>
            <span className="font-mono text-slate-300">
              ({editingCell.date})
            </span>
            {editingCell.formSum > 0 && (
              <span className="rounded bg-slate-700 px-2 py-0.5 text-[10px] text-slate-200">
                Dari Form: {fmtCurrencyDash(editingCell.formSum)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              autoFocus
              value={editingCell.value}
              onChange={(e) =>
                setEditingCell((prev) =>
                  prev ? { ...prev, value: e.target.value } : null,
                )
              }
              className="w-36 rounded-lg border border-slate-600 bg-[#0f172a] px-2.5 py-1.5 font-mono text-xs font-bold text-white focus:border-red-500 focus:outline-none"
              placeholder="Nominal (Rp)"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#dc2626] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-red-500"
            >
              SIMPAN
            </button>
            <button
              type="button"
              onClick={() => setEditingCell(null)}
              className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-600"
            >
              BATAL
            </button>
          </div>
        </form>
      )}

      {!dateRange && !dateFilter && period === 'mingguan' && (
        <div className="border-b border-slate-800 bg-[#0b1222] p-3">
          <div className="mb-2 text-[11px] font-extrabold tracking-wide text-[#fbbf24] uppercase">
            REKAP PATTY CASH MINGGUAN (WEEK 1 – WEEK 4)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-center text-[11px] text-[#cbd5e1]">
              <thead>
                <tr className="bg-[#1e293b] font-bold text-white">
                  <th className="px-2.5 py-2 text-left whitespace-nowrap">MINGGU</th>
                  {PETTY_COLS.map((c) => (
                    <th key={`wk-h-${c.key}`} className="px-2 py-2 whitespace-nowrap">
                      {c.head}
                    </th>
                  ))}
                  <th className="px-2.5 py-2 whitespace-nowrap">TOTAL</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {tableData.weekBuckets.map((wk) => (
                  <tr key={wk.label} className="border-t border-slate-800">
                    <td className="px-2.5 py-2 text-left font-sans whitespace-nowrap">
                      <span className="font-extrabold text-white">{wk.label}</span>
                      <span className="ml-1.5 text-[10px] text-slate-400">
                        ({wk.rangeLabel})
                      </span>
                    </td>
                    {PETTY_COLS.map((c) => (
                      <td key={`${wk.label}-${c.key}`} className="px-2 py-2 whitespace-nowrap">
                        {fmtCurrencyDash(wk.cols[c.key])}
                      </td>
                    ))}
                    <td className="px-2.5 py-2 font-extrabold text-[#fbbf24] whitespace-nowrap">
                      {fmtCurrencyDash(wk.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="border-b border-slate-800 bg-[#0b1222] px-3.5 py-2.5">
        <div className="text-[11px] font-extrabold tracking-wide text-[#fbbf24] uppercase">
          {period === 'harian'
            ? `REKAP PATTY CASH HARIAN (TGL 1 s/d ${todayDay} ${refDate.toLocaleString('id-ID', { month: 'short' }).toUpperCase()} ${year})`
            : period === 'mingguan'
              ? `REKAP PATTY CASH HARIAN & MINGGUAN (${refDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase()})`
              : period === 'tahunan'
                ? `DETAIL PATTY CASH BULAN BERJALAN (${refDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase()})`
                : `REKAP PATTY CASH BULANAN (${refDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase()})`}
          {outletFilter ? ` · ${outletFilter}` : ''}
        </div>
      </div>

      <div className="max-h-[600px] overflow-auto">
        <table className="w-full min-w-[1040px] border-collapse text-center text-[11px] text-[#cbd5e1]">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#dc2626] font-extrabold text-white">
              <th className="px-2.5 py-2.5 text-left whitespace-nowrap">
                TGL
              </th>
              <th className="px-2 py-2.5 whitespace-nowrap">HARI</th>
              {PETTY_COLS.map((c) => (
                <th key={c.key} className="px-2 py-2.5 whitespace-nowrap">
                  {c.head}
                </th>
              ))}
              <th className="px-2.5 py-2.5 whitespace-nowrap">TOTAL</th>
              <th className="px-2.5 py-2.5 text-left whitespace-nowrap">DIINPUT OLEH</th>
            </tr>
          </thead>

          <tbody className="font-mono tabular-nums">
            {tableData.rows.map((row) => (
              <tr
                key={row.date}
                className={`border-b border-slate-800/80 transition-colors ${
                  row.isToday
                    ? 'bg-[#312e81] text-white'
                    : 'hover:bg-slate-800/50'
                }`}
              >
                <td className="px-2.5 py-2 text-left whitespace-nowrap">
                  <span>{row.date}</span>
                  {period === 'mingguan' && (
                    <span className="ml-1.5 font-sans text-[10px] font-bold text-[#fbbf24]">
                      W{row.weekNum}
                    </span>
                  )}
                  {row.isToday && (
                    <span className="ml-1.5 inline-block rounded-md bg-[#6366f1] px-1.5 py-0.5 font-sans text-[9px] font-bold text-white">
                      Today
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 font-sans whitespace-nowrap">
                  {row.hari}
                </td>
                {PETTY_COLS.map((c) => (
                  <td
                    key={`${row.date}-${c.key}`}
                    onClick={() =>
                      handleOpenCellEdit(
                        row.date,
                        c.key,
                        c.head,
                        row.manualVals[c.key],
                        row.formVals[c.key],
                      )
                    }
                    title={`Klik untuk input / edit ${c.head} tanggal ${row.date}`}
                    className="cursor-pointer px-2 py-2 whitespace-nowrap transition-colors hover:bg-slate-700/60 hover:text-white"
                  >
                    {fmtCurrencyDash(row.vals[c.key])}
                  </td>
                ))}
                <td className="px-2.5 py-2 font-extrabold text-[#fbbf24] whitespace-nowrap">
                  {fmtCurrencyDash(row.rowTotal)}
                </td>
                <td className="px-2.5 py-2 text-left font-sans text-slate-300 whitespace-nowrap">
                  {row.userLabel}
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot className="sticky bottom-0 z-10 font-mono tabular-nums">
            <tr className="bg-[#dc2626] font-extrabold text-white">
              <td className="px-2.5 py-2.5 text-left font-sans whitespace-nowrap">
                TOTAL
              </td>
              <td className="px-2 py-2.5" />
              {PETTY_COLS.map((c) => (
                <td
                  key={`foot-${c.key}`}
                  className="px-2 py-2.5 whitespace-nowrap"
                >
                  {fmtCurrencyDash(tableData.tots[c.key])}
                </td>
              ))}
              <td className="px-2.5 py-2.5 whitespace-nowrap">
                {fmtCurrencyDash(tableData.grand)}
              </td>
              <td className="px-2.5 py-2.5" />
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="border-t border-slate-800 px-3 py-2.5 text-[11px] text-[#94a3b8]">
        Klik nominal di tabel untuk input / edit. Hari ini: {todayDay}{' '}
        {now.toLocaleString('id-ID', { month: 'long' })} {now.getFullYear()}
      </div>
    </div>
  );
}
