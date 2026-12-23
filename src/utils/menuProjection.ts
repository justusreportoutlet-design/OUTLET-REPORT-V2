import {
  MONTH_NAMES_ID,
  formatRupiah,
  getMonthWeekNumber,
  getTodayDateISO,
  type EyeReportPeriod,
} from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const MENU_PROJECTION_UPDATED_EVENT = 'menuprojection-updated';

export interface ProjectionMenuTarget {
  menuId: string;
  menuName: string;
  category: string;
  price: number;
  targetQty: number;
  actualQty: number;
}

export interface StaffProjectionEntry {
  staffName: string;
  staffRole?: string;
  staffDepartment?: string;
  items: ProjectionMenuTarget[];
}

export interface DailyMenuProjection {
  date: string; // YYYY-MM-DD
  projectionMenuIds: string[];
  staffEntries: StaffProjectionEntry[];
  updatedAt: number;
}

export interface MenuProjectionStorePayload {
  outlet: string;
  defaultProjectionMenuIds: string[];
  byDate: Record<string, DailyMenuProjection>;
  updatedAt: number;
}

export interface FlattenedDailyProjection {
  outlet: string;
  date: string;
  daily: DailyMenuProjection;
}

export interface AchievementStats {
  targetQty: number;
  actualQty: number;
  qtyPct: number;
  targetValue: number;
  actualValue: number;
  valuePct: number;
}

export interface PeriodStaffBucket {
  key: string;
  outlet: string;
  staffName: string;
  staffRole: string;
  staffDepartment: string;
  daysActive: number;
  targetQty: number;
  actualQty: number;
  qtyPct: number;
  targetValue: number;
  actualValue: number;
  menus: Array<{
    menuId: string;
    menuName: string;
    category: string;
    price: number;
    targetQty: number;
    actualQty: number;
    qtyPct: number;
    actualValue: number;
  }>;
}

export interface PeriodProjectionBucket {
  key: string;
  label: string;
  subLabel: string;
  sortKey: string;
  dateCount: number;
  dates: string[];
  outletCount: number;
  staffCount: number;
  menuCount: number;
  targetQty: number;
  actualQty: number;
  qtyPct: number;
  targetValue: number;
  actualValue: number;
  valuePct: number;
  staffBreakdown: PeriodStaffBucket[];
  menuBreakdown: Array<{
    menuId: string;
    menuName: string;
    category: string;
    price: number;
    targetQty: number;
    actualQty: number;
    qtyPct: number;
    targetValue: number;
    actualValue: number;
  }>;
}

function normalizeOutlet(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return '';
  }
  return trimmed;
}

export function getMenuProjectionStorageKey(outlet: string): string {
  return `menuProjection_${outlet.trim()}`;
}

function sanitizeNumber(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function sanitizeDailyProjection(
  dateISO: string,
  raw: Partial<DailyMenuProjection> | undefined,
): DailyMenuProjection {
  const projectionMenuIds = Array.isArray(raw?.projectionMenuIds)
    ? Array.from(
        new Set(
          raw.projectionMenuIds
            .map((id) => String(id || '').trim())
            .filter(Boolean),
        ),
      )
    : [];

  const staffEntries: StaffProjectionEntry[] = Array.isArray(raw?.staffEntries)
    ? raw.staffEntries
        .map((entry): StaffProjectionEntry | null => {
          const staffName = String(entry?.staffName ?? '').trim();
          if (!staffName) return null;
          const items: ProjectionMenuTarget[] = Array.isArray(entry?.items)
            ? entry.items
                .map((it): ProjectionMenuTarget | null => {
                  const menuId = String(it?.menuId ?? '').trim();
                  const menuName = String(it?.menuName ?? '').trim();
                  if (!menuId && !menuName) return null;
                  return {
                    menuId: menuId || menuName,
                    menuName: menuName || menuId,
                    category: String(it?.category ?? '').trim(),
                    price: sanitizeNumber(it?.price),
                    targetQty: sanitizeNumber(it?.targetQty),
                    actualQty: sanitizeNumber(it?.actualQty),
                  };
                })
                .filter((x): x is ProjectionMenuTarget => x !== null)
            : [];
          return {
            staffName,
            staffRole: entry?.staffRole ? String(entry.staffRole).trim() : '',
            staffDepartment: entry?.staffDepartment
              ? String(entry.staffDepartment).trim()
              : '',
            items,
          };
        })
        .filter((x): x is StaffProjectionEntry => x !== null)
    : [];

  return {
    date: dateISO,
    projectionMenuIds,
    staffEntries,
    updatedAt: Number(raw?.updatedAt) || 0,
  };
}

export function loadMenuProjectionStore(
  outlet?: string,
): MenuProjectionStorePayload {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') {
    return {
      outlet: cleanOutlet,
      defaultProjectionMenuIds: [],
      byDate: {},
      updatedAt: 0,
    };
  }
  const key = getMenuProjectionStorageKey(cleanOutlet);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return {
        outlet: cleanOutlet,
        defaultProjectionMenuIds: [],
        byDate: {},
        updatedAt: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<MenuProjectionStorePayload>;
    const byDate: Record<string, DailyMenuProjection> = {};
    if (parsed?.byDate && typeof parsed.byDate === 'object') {
      for (const [dKey, dVal] of Object.entries(parsed.byDate)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dKey)) continue;
        byDate[dKey] = sanitizeDailyProjection(dKey, dVal);
      }
    }
    const defaultProjectionMenuIds = Array.isArray(
      parsed?.defaultProjectionMenuIds,
    )
      ? Array.from(
          new Set(
            parsed.defaultProjectionMenuIds
              .map((id) => String(id || '').trim())
              .filter(Boolean),
          ),
        )
      : [];
    return {
      outlet: cleanOutlet,
      defaultProjectionMenuIds,
      byDate,
      updatedAt: Number(parsed?.updatedAt) || 0,
    };
  } catch {
    return {
      outlet: cleanOutlet,
      defaultProjectionMenuIds: [],
      byDate: {},
      updatedAt: 0,
    };
  }
}

export function saveMenuProjectionStore(
  outlet: string,
  payload: MenuProjectionStorePayload,
): void {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return;
  const key = getMenuProjectionStorageKey(cleanOutlet);
  const next: MenuProjectionStorePayload = {
    outlet: cleanOutlet,
    defaultProjectionMenuIds: Array.from(
      new Set(payload.defaultProjectionMenuIds.filter(Boolean)),
    ),
    byDate: payload.byDate,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event(MENU_PROJECTION_UPDATED_EVENT));
  } catch {
    // Ignore storage quota issues
  }
  void syncLocalObjectStoreToCloud('menuProjection', key, cleanOutlet);
}

export function getDailyProjection(
  outlet: string,
  dateISO: string,
): DailyMenuProjection {
  const store = loadMenuProjectionStore(outlet);
  const existing = store.byDate[dateISO];
  if (existing) {
    return existing;
  }
  return {
    date: dateISO,
    projectionMenuIds: [...store.defaultProjectionMenuIds],
    staffEntries: [],
    updatedAt: 0,
  };
}

export function saveDailyProjection(
  outlet: string,
  dateISO: string,
  daily: DailyMenuProjection,
  saveAsDefaultMenus = false,
): void {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet) return;
  const store = loadMenuProjectionStore(cleanOutlet);
  const sanitized = sanitizeDailyProjection(dateISO, {
    ...daily,
    updatedAt: Date.now(),
  });
  const hasContent =
    sanitized.staffEntries.length > 0 ||
    sanitized.projectionMenuIds.length > 0;
  const nextByDate = { ...store.byDate };
  if (hasContent) {
    nextByDate[dateISO] = sanitized;
  } else {
    delete nextByDate[dateISO];
  }
  const nextDefaults =
    saveAsDefaultMenus ||
    (store.defaultProjectionMenuIds.length === 0 &&
      sanitized.projectionMenuIds.length > 0)
      ? sanitized.projectionMenuIds
      : store.defaultProjectionMenuIds;
  saveMenuProjectionStore(cleanOutlet, {
    ...store,
    defaultProjectionMenuIds: nextDefaults,
    byDate: nextByDate,
    updatedAt: Date.now(),
  });
}

export function deleteDailyProjection(outlet: string, dateISO: string): void {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet) return;
  const store = loadMenuProjectionStore(cleanOutlet);
  if (!store.byDate[dateISO]) return;
  const nextByDate = { ...store.byDate };
  delete nextByDate[dateISO];
  saveMenuProjectionStore(cleanOutlet, {
    ...store,
    byDate: nextByDate,
    updatedAt: Date.now(),
  });
}

export function loadMenuProjectionForOutlets(
  outlets: readonly string[],
): FlattenedDailyProjection[] {
  const result: FlattenedDailyProjection[] = [];
  for (const rawOutlet of outlets) {
    const cleanOutlet = normalizeOutlet(rawOutlet);
    if (!cleanOutlet) continue;
    const store = loadMenuProjectionStore(cleanOutlet);
    for (const [dateISO, daily] of Object.entries(store.byDate)) {
      if (
        daily.staffEntries.length === 0 &&
        daily.projectionMenuIds.length === 0
      ) {
        continue;
      }
      result.push({ outlet: cleanOutlet, date: dateISO, daily });
    }
  }
  result.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || a.outlet.localeCompare(b.outlet),
  );
  return result;
}

export function computeAchievementStats(
  items: readonly ProjectionMenuTarget[],
): AchievementStats {
  let targetQty = 0;
  let actualQty = 0;
  let targetValue = 0;
  let actualValue = 0;
  for (const it of items) {
    targetQty += sanitizeNumber(it.targetQty);
    actualQty += sanitizeNumber(it.actualQty);
    targetValue += sanitizeNumber(it.targetQty) * sanitizeNumber(it.price);
    actualValue += sanitizeNumber(it.actualQty) * sanitizeNumber(it.price);
  }
  return {
    targetQty,
    actualQty,
    qtyPct: targetQty > 0 ? (actualQty / targetQty) * 100 : 0,
    targetValue,
    actualValue,
    valuePct: targetValue > 0 ? (actualValue / targetValue) * 100 : 0,
  };
}

export function computeStaffAchievement(
  entry: StaffProjectionEntry,
): AchievementStats {
  return computeAchievementStats(entry.items);
}

export function formatProjectionDateID(dateISO: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return dateISO || '-';
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) return dateISO;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getWeekRangeText(dateISO: string): {
  weekNo: 1 | 2 | 3 | 4;
  label: string;
  rangeText: string;
} {
  const [y, m] = dateISO.split('-').map(Number);
  const yr = y || new Date().getFullYear();
  const mo = (m || 1) - 1;
  const lastDay = new Date(yr, mo + 1, 0).getDate();
  const monthName = MONTH_NAMES_ID[mo] ?? '';
  const weekNo = getMonthWeekNumber(dateISO);
  const startDay = weekNo === 1 ? 1 : weekNo === 2 ? 8 : weekNo === 3 ? 15 : 22;
  const endDay =
    weekNo === 1 ? 7 : weekNo === 2 ? 14 : weekNo === 3 ? 21 : lastDay;
  return {
    weekNo,
    label: `Week ${weekNo} · ${monthName} ${yr}`,
    rangeText: `${startDay}–${endDay} ${monthName} ${yr}`,
  };
}

function buildStaffBuckets(
  entries: readonly FlattenedDailyProjection[],
): PeriodStaffBucket[] {
  const map = new Map<
    string,
    {
      outlet: string;
      staffName: string;
      staffRole: string;
      staffDepartment: string;
      dates: Set<string>;
      targetQty: number;
      actualQty: number;
      targetValue: number;
      actualValue: number;
      menuMap: Map<
        string,
        {
          menuId: string;
          menuName: string;
          category: string;
          price: number;
          targetQty: number;
          actualQty: number;
          actualValue: number;
        }
      >;
    }
  >();

  for (const row of entries) {
    for (const staff of row.daily.staffEntries) {
      const key = `${row.outlet.toLowerCase()}::${staff.staffName.trim().toLowerCase()}`;
      const existing = map.get(key) ?? {
        outlet: row.outlet,
        staffName: staff.staffName.trim(),
        staffRole: staff.staffRole?.trim() || '',
        staffDepartment: staff.staffDepartment?.trim() || '',
        dates: new Set<string>(),
        targetQty: 0,
        actualQty: 0,
        targetValue: 0,
        actualValue: 0,
        menuMap: new Map(),
      };
      existing.dates.add(row.date);
      if (!existing.staffRole && staff.staffRole) {
        existing.staffRole = staff.staffRole.trim();
      }
      if (!existing.staffDepartment && staff.staffDepartment) {
        existing.staffDepartment = staff.staffDepartment.trim();
      }
      for (const it of staff.items) {
        const tQty = sanitizeNumber(it.targetQty);
        const aQty = sanitizeNumber(it.actualQty);
        const price = sanitizeNumber(it.price);
        existing.targetQty += tQty;
        existing.actualQty += aQty;
        existing.targetValue += tQty * price;
        existing.actualValue += aQty * price;
        const mKey = (it.menuId || it.menuName).toLowerCase();
        const mCur = existing.menuMap.get(mKey) ?? {
          menuId: it.menuId,
          menuName: it.menuName,
          category: it.category,
          price,
          targetQty: 0,
          actualQty: 0,
          actualValue: 0,
        };
        mCur.targetQty += tQty;
        mCur.actualQty += aQty;
        mCur.actualValue += aQty * price;
        if (price > 0) mCur.price = price;
        existing.menuMap.set(mKey, mCur);
      }
      map.set(key, existing);
    }
  }

  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      outlet: v.outlet,
      staffName: v.staffName,
      staffRole: v.staffRole,
      staffDepartment: v.staffDepartment,
      daysActive: v.dates.size,
      targetQty: v.targetQty,
      actualQty: v.actualQty,
      qtyPct: v.targetQty > 0 ? (v.actualQty / v.targetQty) * 100 : 0,
      targetValue: v.targetValue,
      actualValue: v.actualValue,
      menus: Array.from(v.menuMap.values())
        .map((m) => ({
          ...m,
          qtyPct: m.targetQty > 0 ? (m.actualQty / m.targetQty) * 100 : 0,
        }))
        .sort((a, b) => b.actualQty - a.actualQty || b.targetQty - a.targetQty),
    }))
    .sort(
      (a, b) =>
        b.qtyPct - a.qtyPct ||
        b.actualQty - a.actualQty ||
        a.staffName.localeCompare(b.staffName),
    );
}

function buildMenuBuckets(entries: readonly FlattenedDailyProjection[]) {
  const map = new Map<
    string,
    {
      menuId: string;
      menuName: string;
      category: string;
      price: number;
      targetQty: number;
      actualQty: number;
      targetValue: number;
      actualValue: number;
    }
  >();

  for (const row of entries) {
    for (const staff of row.daily.staffEntries) {
      for (const it of staff.items) {
        const key = (it.menuId || it.menuName).toLowerCase();
        const cur = map.get(key) ?? {
          menuId: it.menuId,
          menuName: it.menuName,
          category: it.category,
          price: sanitizeNumber(it.price),
          targetQty: 0,
          actualQty: 0,
          targetValue: 0,
          actualValue: 0,
        };
        const tQty = sanitizeNumber(it.targetQty);
        const aQty = sanitizeNumber(it.actualQty);
        const price = sanitizeNumber(it.price);
        cur.targetQty += tQty;
        cur.actualQty += aQty;
        cur.targetValue += tQty * price;
        cur.actualValue += aQty * price;
        if (price > 0) cur.price = price;
        map.set(key, cur);
      }
    }
  }

  return Array.from(map.values())
    .map((m) => ({
      ...m,
      qtyPct: m.targetQty > 0 ? (m.actualQty / m.targetQty) * 100 : 0,
    }))
    .sort((a, b) => b.actualValue - a.actualValue || b.targetQty - a.targetQty);
}

export function aggregateStaffProjectionRanking(
  entries: readonly FlattenedDailyProjection[],
): PeriodStaffBucket[] {
  return buildStaffBuckets(entries);
}

export function aggregateProjectionsByPeriod(
  entries: readonly FlattenedDailyProjection[],
  period: EyeReportPeriod,
): PeriodProjectionBucket[] {
  const groupMap = new Map<
    string,
    {
      label: string;
      subLabel: string;
      sortKey: string;
      rows: FlattenedDailyProjection[];
    }
  >();

  for (const entry of entries) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) continue;
    let key = entry.date;
    let label = formatProjectionDateID(entry.date);
    let subLabel = entry.date;
    let sortKey = entry.date;

    if (period === 'mingguan') {
      const monthPrefix = entry.date.slice(0, 7);
      const wk = getWeekRangeText(entry.date);
      key = `${monthPrefix}-W${wk.weekNo}`;
      label = wk.label;
      subLabel = wk.rangeText;
      sortKey = `${monthPrefix}-${wk.weekNo}`;
    } else if (period === 'bulanan') {
      const [y, m] = entry.date.split('-').map(Number);
      const monthName = MONTH_NAMES_ID[(m || 1) - 1] ?? entry.date.slice(5, 7);
      key = entry.date.slice(0, 7);
      label = `${monthName} ${y}`;
      subLabel = `Periode ${key}`;
      sortKey = key;
    } else if (period === 'tahunan') {
      const yr = entry.date.slice(0, 4);
      key = yr;
      label = `Tahun ${yr}`;
      subLabel = `1 Jan – 31 Des ${yr}`;
      sortKey = yr;
    }

    const cur = groupMap.get(key) ?? {
      label,
      subLabel,
      sortKey,
      rows: [],
    };
    cur.rows.push(entry);
    groupMap.set(key, cur);
  }

  return Array.from(groupMap.entries())
    .map(([key, g]) => {
      const dates = Array.from(new Set(g.rows.map((r) => r.date))).sort();
      const outlets = new Set(g.rows.map((r) => r.outlet));
      const staffBreakdown = buildStaffBuckets(g.rows);
      const menuBreakdown = buildMenuBuckets(g.rows);
      const targetQty = menuBreakdown.reduce((s, m) => s + m.targetQty, 0);
      const actualQty = menuBreakdown.reduce((s, m) => s + m.actualQty, 0);
      const targetValue = menuBreakdown.reduce((s, m) => s + m.targetValue, 0);
      const actualValue = menuBreakdown.reduce((s, m) => s + m.actualValue, 0);
      return {
        key,
        label: g.label,
        subLabel: g.subLabel,
        sortKey: g.sortKey,
        dateCount: dates.length,
        dates,
        outletCount: outlets.size,
        staffCount: staffBreakdown.length,
        menuCount: menuBreakdown.length,
        targetQty,
        actualQty,
        qtyPct: targetQty > 0 ? (actualQty / targetQty) * 100 : 0,
        targetValue,
        actualValue,
        valuePct: targetValue > 0 ? (actualValue / targetValue) * 100 : 0,
        staffBreakdown,
        menuBreakdown,
      };
    })
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

export function getAchievementToneClasses(pct: number): {
  text: string;
  bar: string;
  badge: string;
} {
  if (pct >= 100) {
    return {
      text: 'text-emerald-700',
      bar: 'bg-emerald-500',
      badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    };
  }
  if (pct >= 70) {
    return {
      text: 'text-amber-700',
      bar: 'bg-amber-500',
      badge: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  return {
    text: 'text-rose-700',
    bar: 'bg-rose-500',
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
  };
}

export function buildMenuProjectionWaText(
  outlet: string,
  dateISO: string,
  daily: DailyMenuProjection,
): string {
  const allItems = daily.staffEntries.flatMap((s) => s.items);
  const total = computeAchievementStats(allItems);
  const lines: string[] = [
    '*MENU PROJECTION HARIAN*',
    `Outlet: *${outlet || '-'}*`,
    `Tanggal: ${formatProjectionDateID(dateISO || getTodayDateISO())}`,
    `Total: *${total.actualQty} / ${total.targetQty} Qty* (${total.qtyPct.toFixed(1)}%)`,
    `Nilai: ${formatRupiah(total.actualValue)} / ${formatRupiah(total.targetValue)}`,
    '',
  ];
  daily.staffEntries.forEach((staff, idx) => {
    const st = computeStaffAchievement(staff);
    const roleTxt = staff.staffRole ? ` (${staff.staffRole})` : '';
    lines.push(
      `${idx + 1}. *${staff.staffName}*${roleTxt} — ${st.actualQty}/${st.targetQty} Qty (*${st.qtyPct.toFixed(1)}%*)`,
    );
    for (const it of staff.items) {
      const pct = it.targetQty > 0 ? (it.actualQty / it.targetQty) * 100 : 0;
      lines.push(
        `   • ${it.menuName}: ${it.actualQty}/${it.targetQty} (${pct.toFixed(0)}%)`,
      );
    }
  });
  return lines.join('\n').trim();
}
