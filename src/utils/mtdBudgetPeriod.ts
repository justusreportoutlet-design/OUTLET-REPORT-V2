import { syncLocalObjectStoreToCloud } from './cloudSync';

export const MTD_BUDGET_STORAGE_KEY = 'mtd_budget_period';

export interface MtdBudgetPeriodData {
  period: string;
  mtdBudget: string;
  todayTarget?: string;
  pattyCashPercent?: string;
  daily: Record<number, string>;
}

export interface OutletBudgetSummary {
  mtdBudget: number;
  todayTarget: number;
  pattyCashPercent: number | null;
}

export function getOutletBudgetStorageKey(outlet?: string): string {
  const trimmed = outlet?.trim();
  return trimmed ? `mtd_budget_${trimmed}` : MTD_BUDGET_STORAGE_KEY;
}

export function getCurrentMtdPeriod(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getDaysInMtdPeriod(now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
}

function parseStoredPeriodData(
  raw: string | null,
  period: string,
): MtdBudgetPeriodData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<MtdBudgetPeriodData> | null;
    if (!parsed || parsed.period !== period) {
      return null;
    }

    const daily: Record<number, string> = {};
    if (parsed.daily && typeof parsed.daily === 'object') {
      for (const [k, v] of Object.entries(parsed.daily)) {
        const dayNum = Number(k);
        if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 31) {
          daily[dayNum] = typeof v === 'string' ? v : String(v ?? '');
        }
      }
    }

    return {
      period,
      mtdBudget:
        typeof parsed.mtdBudget === 'string'
          ? parsed.mtdBudget
          : String(parsed.mtdBudget ?? ''),
      todayTarget:
        typeof parsed.todayTarget === 'string'
          ? parsed.todayTarget
          : parsed.todayTarget !== undefined
            ? String(parsed.todayTarget)
            : undefined,
      pattyCashPercent:
        typeof parsed.pattyCashPercent === 'string'
          ? parsed.pattyCashPercent
          : parsed.pattyCashPercent !== undefined
            ? String(parsed.pattyCashPercent)
            : undefined,
      daily,
    };
  } catch {
    return null;
  }
}

export function loadMtdBudgetPeriod(
  now: Date = new Date(),
  outlet?: string,
): MtdBudgetPeriodData {
  const period = getCurrentMtdPeriod(now);
  const key = getOutletBudgetStorageKey(outlet);
  const parsed = parseStoredPeriodData(localStorage.getItem(key), period);
  if (parsed) return parsed;
  return {
    period,
    mtdBudget: '',
    todayTarget: '',
    pattyCashPercent: '',
    daily: {},
  };
}

export function loadMtdBudgetForDailyRevenue(
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const period = getCurrentMtdPeriod(now);
  const trimmed = outlet?.trim();
  if (trimmed) {
    const outletSpecific = parseStoredPeriodData(
      localStorage.getItem(getOutletBudgetStorageKey(trimmed)),
      period,
    );
    if (outletSpecific) return outletSpecific;
  }
  return loadMtdBudgetPeriod(now);
}

function persistMtdBudgetPeriod(
  data: MtdBudgetPeriodData,
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const todayDay = now.getDate();
  const resolvedTodayTarget =
    data.daily[todayDay] !== undefined
      ? data.daily[todayDay]
      : (data.todayTarget ?? '');
  const payload: MtdBudgetPeriodData = {
    ...data,
    todayTarget: resolvedTodayTarget,
  };
  try {
    const key = getOutletBudgetStorageKey(outlet);
    localStorage.setItem(key, JSON.stringify(payload));
    void syncLocalObjectStoreToCloud('mtd_budget', key, outlet);
  } catch {
    // Ignore storage write errors
  }
  return payload;
}

export function saveMtdBudgetAmount(
  value: string,
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const current = loadMtdBudgetPeriod(now, outlet);
  return persistMtdBudgetPeriod(
    {
      ...current,
      mtdBudget: value,
    },
    outlet,
    now,
  );
}

export function savePattyCashPercent(
  value: string,
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const current = loadMtdBudgetPeriod(now, outlet);
  const cleaned = value.trim().replace(',', '.');
  return persistMtdBudgetPeriod(
    {
      ...current,
      pattyCashPercent: cleaned,
    },
    outlet,
    now,
  );
}

export function saveDailyTarget(
  day: number,
  value: string,
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const current = loadMtdBudgetPeriod(now, outlet);
  return persistMtdBudgetPeriod(
    {
      ...current,
      daily: {
        ...current.daily,
        [day]: value,
      },
    },
    outlet,
    now,
  );
}

export function applyAllDailyTargets(
  value: string,
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const current = loadMtdBudgetPeriod(now, outlet);
  const days = getDaysInMtdPeriod(now);
  const nextDaily: Record<number, string> = {};
  for (let d = 1; d <= days; d++) {
    nextDaily[d] = value;
  }
  return persistMtdBudgetPeriod(
    {
      ...current,
      daily: nextDaily,
    },
    outlet,
    now,
  );
}

export function autoDistributeMtdBudget(
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const current = loadMtdBudgetPeriod(now, outlet);
  const days = getDaysInMtdPeriod(now);
  const total = parseFloat(current.mtdBudget || '0') || 0;
  const per = String(Math.round(total / days));
  const nextDaily: Record<number, string> = {};
  for (let d = 1; d <= days; d++) {
    nextDaily[d] = per;
  }
  return persistMtdBudgetPeriod(
    {
      ...current,
      daily: nextDaily,
    },
    outlet,
    now,
  );
}

export function clearAllDailyTargets(
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  const current = loadMtdBudgetPeriod(now, outlet);
  return persistMtdBudgetPeriod(
    {
      ...current,
      todayTarget: '',
      daily: {},
    },
    outlet,
    now,
  );
}

export function resetMtdBudgetPeriod(
  outlet?: string,
  now: Date = new Date(),
): MtdBudgetPeriodData {
  return persistMtdBudgetPeriod(
    {
      period: getCurrentMtdPeriod(now),
      mtdBudget: '',
      todayTarget: '',
      pattyCashPercent: '',
      daily: {},
    },
    outlet,
    now,
  );
}

export function getDailyTargetForDate(
  data: MtdBudgetPeriodData,
  dateStr?: string,
  now: Date = new Date(),
): string {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    if (dateStr.slice(0, 7) !== data.period) {
      return '';
    }
    const day = Number(dateStr.slice(8, 10));
    if (data.daily[day] !== undefined) {
      return data.daily[day];
    }
    return day === now.getDate() ? (data.todayTarget ?? '') : '';
  }
  const todayDay = now.getDate();
  return data.daily[todayDay] ?? data.todayTarget ?? '';
}

function parsePattyPercentValue(raw?: string): number | null {
  if (!raw || !raw.trim()) return null;
  const parsed = Number(raw.trim().replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function getGlobalPattyCashPercent(now: Date = new Date()): number | null {
  const period = getCurrentMtdPeriod(now);
  const globalParsed = parseStoredPeriodData(
    localStorage.getItem(MTD_BUDGET_STORAGE_KEY),
    period,
  );
  return parsePattyPercentValue(globalParsed?.pattyCashPercent);
}

export function getOutletBudgetSummary(
  outletName: string,
  now: Date = new Date(),
): OutletBudgetSummary {
  const period = getCurrentMtdPeriod(now);
  const parsed = parseStoredPeriodData(
    localStorage.getItem(getOutletBudgetStorageKey(outletName)),
    period,
  );
  const outletPercent = parsePattyPercentValue(parsed?.pattyCashPercent);
  const pattyCashPercent = outletPercent ?? getGlobalPattyCashPercent(now);
  if (!parsed) {
    return { mtdBudget: 0, todayTarget: 0, pattyCashPercent };
  }
  const todayDay = now.getDate();
  const mtdBudget = parseFloat(parsed.mtdBudget || '0') || 0;
  const rawTarget = parsed.daily[todayDay] ?? parsed.todayTarget ?? '0';
  const todayTarget = parseFloat(rawTarget || '0') || 0;
  return { mtdBudget, todayTarget, pattyCashPercent };
}
