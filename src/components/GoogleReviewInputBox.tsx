import { useEffect, useMemo } from 'react';
import { getActiveSessionUser, loadAllSubmissions } from '../utils/analytics';

export interface GoogleReviewDailyEntry {
  date: string;
  outlet?: string;
  s5: number;
  s4: number;
  s3: number;
  s2: number;
  s1: number;
  submittedByName?: string;
}

interface GoogleReviewInputBoxProps {
  date: string;
  outlet: string;
  matrixValues: string[][];
  onDateChange: (nextDate: string) => void;
  onUpdateCounts: (counts: {
    s5: number;
    s4: number;
    s3: number;
    s2: number;
    s1: number;
  }) => void;
}

const STORAGE_KEY = 'data_googleReview';

export function loadGoogleReviewEntries(): GoogleReviewDailyEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GoogleReviewDailyEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveGoogleReviewEntry(entry: GoogleReviewDailyEntry): void {
  try {
    const all = loadGoogleReviewEntries();
    const outletKey = entry.outlet?.trim() || '';
    const idx = all.findIndex(
      (x) =>
        x.date === entry.date &&
        ((x.outlet?.trim() || '') === outletKey || (!x.outlet && !outletKey)),
    );
    if (idx >= 0) {
      all[idx] = entry;
    } else {
      all.push(entry);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage write errors
  }
}

export function extractStarCountsFromMatrix(matrixValues: string[][]): {
  s5: number;
  s4: number;
  s3: number;
  s2: number;
  s1: number;
} {
  // Sum across rows (supports both legacy 6-row matrix and row-5 OVERALL)
  let s5 = 0;
  let s4 = 0;
  let s3 = 0;
  let s2 = 0;
  let s1 = 0;
  for (const row of matrixValues) {
    s5 += Number(row?.[0] ?? 0) || 0;
    s4 += Number(row?.[1] ?? 0) || 0;
    s3 += Number(row?.[2] ?? 0) || 0;
    s2 += Number(row?.[3] ?? 0) || 0;
    s1 += Number(row?.[4] ?? 0) || 0;
  }
  return { s5, s4, s3, s2, s1 };
}

export function GoogleReviewInputBox({
  date,
  outlet,
  matrixValues,
  onDateChange,
  onUpdateCounts,
}: GoogleReviewInputBoxProps) {
  const counts = useMemo(
    () => extractStarCountsFromMatrix(matrixValues),
    [matrixValues],
  );

  // Sync from data_googleReview if current matrix has all zeros and stored entry exists
  useEffect(() => {
    const sumCurrent =
      counts.s5 + counts.s4 + counts.s3 + counts.s2 + counts.s1;
    if (sumCurrent > 0) return;
    const all = loadGoogleReviewEntries();
    const trimmedOutlet = outlet.trim();
    const match = all.find(
      (x) =>
        x.date === date &&
        (!trimmedOutlet || !x.outlet || x.outlet.trim() === trimmedOutlet),
    );
    if (match) {
      const mSum =
        (Number(match.s5) || 0) +
        (Number(match.s4) || 0) +
        (Number(match.s3) || 0) +
        (Number(match.s2) || 0) +
        (Number(match.s1) || 0);
      if (mSum > 0) {
        onUpdateCounts({
          s5: Number(match.s5) || 0,
          s4: Number(match.s4) || 0,
          s3: Number(match.s3) || 0,
          s2: Number(match.s2) || 0,
          s1: Number(match.s1) || 0,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, outlet]);

  const { totalMtd, avgMtd } = useMemo(() => {
    const monthPrefix = date.slice(0, 7);
    const trimmedOutlet = outlet.trim();
    const storedEntries = loadGoogleReviewEntries().filter(
      (x) =>
        x.date?.startsWith(monthPrefix) &&
        (!trimmedOutlet || !x.outlet || x.outlet.trim() === trimmedOutlet),
    );

    // Combine stored data_googleReview entries with v2_data googleReview submissions
    const byDateMap = new Map<
      string,
      { s5: number; s4: number; s3: number; s2: number; s1: number }
    >();

    const v2Records = loadAllSubmissions().filter(
      (r) =>
        r.menu === 'googleReview' &&
        r.date?.startsWith(monthPrefix) &&
        (!trimmedOutlet || r.outlet?.trim() === trimmedOutlet),
    );
    for (const r of v2Records) {
      if (!r.matrix?.values) continue;
      let rs5 = 0;
      let rs4 = 0;
      let rs3 = 0;
      let rs2 = 0;
      let rs1 = 0;
      for (const row of r.matrix.values) {
        rs5 += Number(row?.[0] ?? 0) || 0;
        rs4 += Number(row?.[1] ?? 0) || 0;
        rs3 += Number(row?.[2] ?? 0) || 0;
        rs2 += Number(row?.[3] ?? 0) || 0;
        rs1 += Number(row?.[4] ?? 0) || 0;
      }
      const prev = byDateMap.get(r.date) ?? {
        s5: 0,
        s4: 0,
        s3: 0,
        s2: 0,
        s1: 0,
      };
      byDateMap.set(r.date, {
        s5: prev.s5 + rs5,
        s4: prev.s4 + rs4,
        s3: prev.s3 + rs3,
        s2: prev.s2 + rs2,
        s1: prev.s1 + rs1,
      });
    }

    for (const x of storedEntries) {
      if (!byDateMap.has(x.date)) {
        byDateMap.set(x.date, {
          s5: Number(x.s5) || 0,
          s4: Number(x.s4) || 0,
          s3: Number(x.s3) || 0,
          s2: Number(x.s2) || 0,
          s1: Number(x.s1) || 0,
        });
      }
    }

    // Reflect live edits for the active date
    const activeSum = counts.s5 + counts.s4 + counts.s3 + counts.s2 + counts.s1;
    if (activeSum > 0 || byDateMap.has(date)) {
      byDateMap.set(date, counts);
    }

    let tot = 0;
    let pts = 0;
    for (const entry of byDateMap.values()) {
      tot += entry.s5 + entry.s4 + entry.s3 + entry.s2 + entry.s1;
      pts +=
        entry.s5 * 5 +
        entry.s4 * 4 +
        entry.s3 * 3 +
        entry.s2 * 2 +
        entry.s1 * 1;
    }
    return {
      totalMtd: tot,
      avgMtd: tot > 0 ? pts / tot : 0,
    };
  }, [date, outlet, counts]);

  const totalToday =
    counts.s5 + counts.s4 + counts.s3 + counts.s2 + counts.s1;
  const pointsToday =
    counts.s5 * 5 +
    counts.s4 * 4 +
    counts.s3 * 3 +
    counts.s2 * 2 +
    counts.s1 * 1;
  const avgToday = totalToday > 0 ? pointsToday / totalToday : 0;

  const starRows = [
    {
      star: 5,
      label: '5 STARS REVIEW',
      badgeCls: 'bg-[#10B981]',
      key: 's5' as const,
      val: counts.s5,
    },
    {
      star: 4,
      label: '4 STARS REVIEW',
      badgeCls: 'bg-[#3B82F6]',
      key: 's4' as const,
      val: counts.s4,
    },
    {
      star: 3,
      label: '3 STARS REVIEW',
      badgeCls: 'bg-[#F59E0B]',
      key: 's3' as const,
      val: counts.s3,
    },
    {
      star: 2,
      label: '2 STARS REVIEW',
      badgeCls: 'bg-[#F97316]',
      key: 's2' as const,
      val: counts.s2,
    },
    {
      star: 1,
      label: '1 STARS REVIEW',
      badgeCls: 'bg-[#EF4444]',
      key: 's1' as const,
      val: counts.s1,
    },
  ];

  const handleCountChange = (
    key: 's5' | 's4' | 's3' | 's2' | 's1',
    raw: string,
  ) => {
    const parsed = Math.max(0, Math.floor(Number(raw) || 0));
    const next = { ...counts, [key]: parsed };
    onUpdateCounts(next);
    const activeUser = getActiveSessionUser();
    saveGoogleReviewEntry({
      date,
      outlet: outlet.trim() || undefined,
      ...next,
      ...(activeUser.name ? { submittedByName: activeUser.name } : {}),
    });
  };

  const formattedDisplayDate = date.split('-').reverse().join('/');

  return (
    <div
      id="googleReviewBox"
      data-page="googleReview"
      className="rounded-[18px] bg-[#1E293B] p-4 text-white sm:p-5"
    >
      <div id="googleReviewBoxInner">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <b className="block text-base font-extrabold tracking-tight text-white">
              GOOGLE REVIEW MTD ENTRY
            </b>
            <div className="mt-0.5 text-[11px] font-medium text-slate-400">
              INPUT DAILY STAR COUNTS FOR {formattedDisplayDate}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-3 py-1.5 text-xs text-white">
              <span>📅</span>
              <input
                type="date"
                id="gr-date"
                aria-label="Tanggal Google Review"
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                className="bg-transparent font-mono text-xs text-white tabular-nums outline-none"
              />
            </span>
            <span className="rounded-full bg-[#0F172A] px-3 py-1.5 text-xs text-white tabular-nums">
              🎯 AUTO TARGET &nbsp;<b>5.0</b>
            </span>
            <span className="rounded-full bg-[#0F172A] px-3 py-1.5 text-xs text-[#60A5FA] tabular-nums">
              📉 KEKURANGAN &nbsp;<b>{Math.max(0, 5 - avgMtd).toFixed(2)}</b>
            </span>
            <span className="rounded-full bg-[#0F172A] px-3 py-1.5 text-xs text-white tabular-nums">
              ⭐ MTD RATING &nbsp;<b>{avgMtd.toFixed(2)}</b>
            </span>
          </div>
        </div>

        <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-[14px] bg-[#0F172A] p-3.5">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              CUMULATIVE PROGRESS (ALL MONTHS)
            </div>
            <b className="mt-1 block text-base font-extrabold text-[#818CF8] tabular-nums">
              {totalMtd} Total Reviews Counted
            </b>
          </div>

          <div className="rounded-[14px] bg-[#0F172A] p-3.5">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              CUMULATIVE AVG RATING
            </div>
            <b className="mt-1 block font-mono text-base font-extrabold text-white tabular-nums">
              {avgMtd.toFixed(2)}
            </b>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl">
          <table className="w-full border-collapse text-center">
            <thead>
              <tr className="bg-[#0F172A]">
                <th className="px-4 py-3 text-left text-[11px] font-bold tracking-wider text-slate-400">
                  RATING CATEGORY
                </th>
                <th className="px-3 py-3 text-center text-[11px] font-bold tracking-wider text-slate-400">
                  REVIEW COUNT
                </th>
                <th className="px-4 py-3 text-center text-[11px] font-bold tracking-wider text-slate-400">
                  POINTS
                </th>
              </tr>
            </thead>
            <tbody>
              {starRows.map((r) => (
                <tr key={r.key} className="border-b border-slate-700/60">
                  <td className="px-4 py-3.5 text-left">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white ${r.badgeCls}`}
                      >
                        {r.star}
                      </span>
                      <b className="text-[13px] font-extrabold text-white whitespace-nowrap">
                        {r.label}
                      </b>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      id={`gr-${r.key}`}
                      aria-label={r.label}
                      value={r.val === 0 ? '' : r.val}
                      placeholder="0"
                      onChange={(e) => handleCountChange(r.key, e.target.value)}
                      className="w-20 rounded-lg bg-[#0F172A] px-2.5 py-2.5 text-center font-mono text-sm font-extrabold text-white tabular-nums outline-none placeholder-slate-500"
                    />
                  </td>
                  <td className="px-4 py-2.5 font-mono text-sm font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                    {r.val * r.star} Pts
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#0F172A]">
                <td className="px-4 py-3.5 text-left text-[11px] font-bold tracking-wider text-slate-400">
                  DAILY SUMMARY (EXISTING)
                </td>
                <td className="px-3 py-3.5 font-mono text-sm font-extrabold text-[#FBBF24] tabular-nums">
                  {totalToday} Reviews
                </td>
                <td className="px-4 py-3.5 font-mono text-sm font-extrabold text-white tabular-nums">
                  {avgToday.toFixed(1)} / 5.0
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <button
          type="submit"
          className="gr-save-btn mt-3.5 w-full rounded-xl bg-[#6366F1] px-4 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#4F46E5]"
        >
          💾 SIMPAN GOOGLE REVIEW
        </button>
      </div>
    </div>
  );
}
