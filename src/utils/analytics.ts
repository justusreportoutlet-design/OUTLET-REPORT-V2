import {
  GR_COLS,
  GR_ROWS,
  GSI_COLS,
  GSI_ROWS,
  OUTLETS,
} from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import { getGlobalPattyCashPercent, getOutletBudgetSummary } from './mtdBudgetPeriod';
import {
  buildMenuBasePriceLookup,
  getSpecialMenuRecordNominal,
} from './specialMenuPricing';

export interface AnalyticsSummary {
  outlets: string[];
  effectiveTodayISO: string;
  todayRevenue: number;
  todayCover: number;
  todayAvgCheck: number;
  todayDiscount: number;
  todayTarget: number;
  todayVariance: number;
  todayPerformance: number;
  mtdRevenue: number;
  mtdCover: number;
  mtdAvgCheck: number;
  mtdBudget: number;
  mtdVariance: number;
  mtdPerformance: number;
  mtdForecastRevenue: number;
  mtdForecastVariance: number;
  mtdForecastPerformance: number;
  mtdForecastProjection: RevenueForecastProjection;
  mtdPattyCash: number;
  mtdPattyExpenses: number;
  todayPattyExpenses: number;
  budgetPattyCash: number;
  pattyCashPercent: number | null;
  remainingPattyBudget: number;
  gsiTodayScore: number | null;
  gsiTodayResponses: number;
  gsiMtdScore: number | null;
  gsiMtdResponses: number;
  grTodayRating: number | null;
  grTodayCount: number;
  grMtdRating: number | null;
  grMtdCount: number;
  dailySeries: Array<{
    date: string;
    label: string;
    revenue: number;
    target: number;
  }>;
}

const BUDGET_PATTY_CASH = 1_500_000;

export function parseNumericInput(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = new Intl.NumberFormat('id-ID').format(Math.abs(rounded));
  if (rounded < 0) return `- Rp ${absFormatted}`;
  return `Rp ${absFormatted}`;
}

export function formatVarianceRupiah(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return 'Rp 0';
  const absFormatted = new Intl.NumberFormat('id-ID').format(Math.abs(rounded));
  return rounded > 0 ? `+ Rp ${absFormatted}` : `- Rp ${absFormatted}`;
}

export const BACKUP_DISCOUNT_VAL_INDEX = 78;

export const BACKUP_DISCOUNT_OPTIONS = [
  'Discount Grand Opening',
  'Discount Soft Opening',
  'Discount Management',
  'Discount Voucher',
] as const;

export const BACKUP_DISCOUNT_OTHER_OPTION = 'Other';

export interface BackupDiscountEntry {
  id: string;
  name: string;
  category?: string;
  lunch: string;
  closing: string;
}

export interface ComputedBackupDiscountItem {
  id: string;
  name: string;
  lunch: number;
  dinner: number;
  closing: number;
  hasLunch: boolean;
  hasClosing: boolean;
}

export interface BackupDiscountTotals {
  items: ComputedBackupDiscountItem[];
  lunchTotal: number;
  dinnerTotal: number;
  closingTotal: number;
  hasLunchInput: boolean;
  hasClosingInput: boolean;
}

export function normalizeBackupDiscountName(
  rawName: string,
  category?: string,
): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return BACKUP_DISCOUNT_OTHER_OPTION;
  }
  const lower = cleaned.toLowerCase();
  const matchedPreset = BACKUP_DISCOUNT_OPTIONS.find(
    (opt) => opt.toLowerCase() === lower,
  );
  if (matchedPreset) return matchedPreset;
  if (lower === BACKUP_DISCOUNT_OTHER_OPTION.toLowerCase()) {
    return BACKUP_DISCOUNT_OTHER_OPTION;
  }
  if (category === BACKUP_DISCOUNT_OTHER_OPTION && !cleaned) {
    return BACKUP_DISCOUNT_OTHER_OPTION;
  }
  return cleaned;
}

export function parseBackupDiscounts(
  raw: string | undefined,
): BackupDiscountEntry[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id : `bd-${idx}`,
        name: typeof item.name === 'string' ? item.name : '',
        category: typeof item.category === 'string' ? item.category : undefined,
        lunch: typeof item.lunch === 'string' ? item.lunch : String(item.lunch ?? ''),
        closing: typeof item.closing === 'string' ? item.closing : String(item.closing ?? ''),
      }));
  } catch {
    return [];
  }
}

export function computeBackupDiscountTotals(
  raw: string | undefined,
): BackupDiscountTotals {
  const entries = parseBackupDiscounts(raw);
  let lunchTotal = 0;
  let dinnerTotal = 0;
  let closingTotal = 0;
  let hasLunchInput = false;
  let hasClosingInput = false;

  const items: ComputedBackupDiscountItem[] = entries.map((entry) => {
    const hasLunch = entry.lunch.trim() !== '';
    const hasClosing = entry.closing.trim() !== '';
    const lunch = parseNumericInput(entry.lunch);
    const closingRaw = parseNumericInput(entry.closing);
    const closing = hasClosing ? closingRaw : lunch;
    const dinner = hasClosing ? Math.max(0, closingRaw - lunch) : 0;

    if (hasLunch) hasLunchInput = true;
    if (hasClosing) hasClosingInput = true;

    lunchTotal += lunch;
    dinnerTotal += dinner;
    closingTotal += closing;

    return {
      id: entry.id,
      name: normalizeBackupDiscountName(entry.name, entry.category),
      lunch,
      dinner,
      closing,
      hasLunch,
      hasClosing,
    };
  });

  return {
    items,
    lunchTotal,
    dinnerTotal,
    closingTotal,
    hasLunchInput,
    hasClosingInput,
  };
}

export const CEO_RECIPIENT_VAL_INDEX = 79;
export const BANK_DISCOUNT_VAL_INDEX = 80;
export const EXTRA_INVESTOR_DISCOUNT_VAL_INDEX = 81;

export interface ExtraInvestorDiscountEntry {
  id: string;
  name: string;
  revenue: string;
  lunch: string;
  closing: string;
}

export interface ComputedExtraInvestorDiscountItem {
  id: string;
  name: string;
  revenue: number;
  lunch: number;
  dinner: number;
  closing: number;
  hasLunch: boolean;
  hasClosing: boolean;
}

export interface ExtraInvestorDiscountTotals {
  items: ComputedExtraInvestorDiscountItem[];
  lunchTotal: number;
  dinnerTotal: number;
  closingTotal: number;
  hasLunchInput: boolean;
  hasClosingInput: boolean;
}

export function parseExtraInvestorDiscounts(
  raw: string | undefined,
): ExtraInvestorDiscountEntry[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object'),
      )
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id
            : `inv-extra-${idx}`,
        name: typeof item.name === 'string' ? item.name : '',
        revenue:
          typeof item.revenue === 'string'
            ? item.revenue
            : item.revenue !== undefined && item.revenue !== null
              ? String(item.revenue)
              : '',
        lunch:
          typeof item.lunch === 'string'
            ? item.lunch
            : item.lunch !== undefined && item.lunch !== null
              ? String(item.lunch)
              : '',
        closing:
          typeof item.closing === 'string'
            ? item.closing
            : item.closing !== undefined && item.closing !== null
              ? String(item.closing)
              : '',
      }));
  } catch {
    return [];
  }
}

export function computeExtraInvestorDiscountTotals(
  raw: string | undefined,
): ExtraInvestorDiscountTotals {
  const entries = parseExtraInvestorDiscounts(raw);
  let lunchTotal = 0;
  let dinnerTotal = 0;
  let closingTotal = 0;
  let hasLunchInput = false;
  let hasClosingInput = false;

  const items: ComputedExtraInvestorDiscountItem[] = entries.map(
    (entry, idx) => {
      const hasLunch = entry.lunch.trim() !== '';
      const hasClosing = entry.closing.trim() !== '';
      const revenue = parseNumericInput(entry.revenue);
      const lunch = parseNumericInput(entry.lunch);
      const closingRaw = parseNumericInput(entry.closing);
      const closing = hasClosing ? closingRaw : lunch;
      const dinner = hasClosing ? Math.max(0, closingRaw - lunch) : 0;

      if (hasLunch) hasLunchInput = true;
      if (hasClosing) hasClosingInput = true;

      lunchTotal += lunch;
      dinnerTotal += dinner;
      closingTotal += closing;

      return {
        id: entry.id,
        name: entry.name.trim() || `Investor ${4 + idx}`,
        revenue,
        lunch,
        dinner,
        closing,
        hasLunch,
        hasClosing,
      };
    },
  );

  return {
    items,
    lunchTotal,
    dinnerTotal,
    closingTotal,
    hasLunchInput,
    hasClosingInput,
  };
}

export interface CeoRecipientInfo {
  isOther: boolean;
  customName: string;
  displayName: string;
}

export function parseCeoRecipientInfo(raw: string | undefined): CeoRecipientInfo {
  const cleaned = (raw ?? '').trim();
  if (!cleaned) {
    return { isOther: false, customName: '', displayName: 'Pak Yudi' };
  }
  if (cleaned.startsWith('OTHER:')) {
    const customName = cleaned.slice(6).trim();
    return {
      isOther: true,
      customName,
      displayName: customName || 'Rekan / Nama Lain',
    };
  }
  if (cleaned.toLowerCase() === 'pak yudi') {
    return { isOther: false, customName: '', displayName: 'Pak Yudi' };
  }
  return {
    isOther: true,
    customName: cleaned,
    displayName: cleaned,
  };
}

export interface BankDiscountEntry {
  id: string;
  bankName: string;
  coverLunch: string;
  coverClosing: string;
  discLunch: string;
  discClosing: string;
  customDisc?: string;
  promoActive?: boolean;
  promoDesc?: string;
}

export interface ComputedBankDiscountItem {
  id: string;
  bankName: string;
  coverLunch: number;
  coverDinner: number;
  coverClosing: number;
  discLunch: number;
  discDinner: number;
  discClosing: number;
  customDisc: number;
  promoActive: boolean;
  promoDesc: string;
  hasCoverLunch: boolean;
  hasCoverClosing: boolean;
  hasDiscLunch: boolean;
  hasDiscClosing: boolean;
}

export interface BankDiscountTotals {
  items: ComputedBankDiscountItem[];
  coverLunchTotal: number;
  coverDinnerTotal: number;
  coverClosingTotal: number;
  lunchTotal: number;
  dinnerTotal: number;
  closingTotal: number;
  hasLunchInput: boolean;
  hasClosingInput: boolean;
}

export function normalizeBankDiscountName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  return cleaned || 'Discount Bank';
}

export function parseBankDiscounts(
  raw: string | undefined,
): BankDiscountEntry[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id : `bank-${idx}`,
        bankName: typeof item.bankName === 'string' ? item.bankName : '',
        coverLunch:
          typeof item.coverLunch === 'string'
            ? item.coverLunch
            : String(item.coverLunch ?? ''),
        coverClosing:
          typeof item.coverClosing === 'string'
            ? item.coverClosing
            : String(item.coverClosing ?? ''),
        discLunch:
          typeof item.discLunch === 'string'
            ? item.discLunch
            : String(item.discLunch ?? ''),
        discClosing:
          typeof item.discClosing === 'string'
            ? item.discClosing
            : String(item.discClosing ?? ''),
        customDisc:
          typeof item.customDisc === 'string'
            ? item.customDisc
            : item.customDisc !== undefined && item.customDisc !== null
              ? String(item.customDisc)
              : '',
        promoActive:
          typeof item.promoActive === 'boolean' ? item.promoActive : true,
        promoDesc: typeof item.promoDesc === 'string' ? item.promoDesc : '',
      }));
  } catch {
    return [];
  }
}

export function computeBankDiscountTotals(
  raw: string | undefined,
): BankDiscountTotals {
  const entries = parseBankDiscounts(raw);
  let coverLunchTotal = 0;
  let coverDinnerTotal = 0;
  let coverClosingTotal = 0;
  let lunchTotal = 0;
  let dinnerTotal = 0;
  let closingTotal = 0;
  let hasLunchInput = false;
  let hasClosingInput = false;

  const items: ComputedBankDiscountItem[] = entries.map((entry) => {
    const hasCoverLunch = entry.coverLunch.trim() !== '';
    const hasCoverClosing = entry.coverClosing.trim() !== '';
    const coverLunch = parseNumericInput(entry.coverLunch);
    const coverClosingRaw = parseNumericInput(entry.coverClosing);
    const coverClosing = hasCoverClosing ? coverClosingRaw : coverLunch;
    const coverDinner = hasCoverClosing
      ? Math.max(0, coverClosingRaw - coverLunch)
      : 0;

    const customDisc = parseNumericInput(entry.customDisc);
    const hasCustomDisc = (entry.customDisc ?? '').trim() !== '';
    const hasDiscLunch = entry.discLunch.trim() !== '';
    const hasDiscClosing = entry.discClosing.trim() !== '';
    const discBaseLunch = parseNumericInput(entry.discLunch);
    const discClosingRaw = parseNumericInput(entry.discClosing);
    const discLunch = discBaseLunch + customDisc;
    const discClosing =
      (hasDiscClosing ? discClosingRaw : discBaseLunch) + customDisc;
    const discDinner = hasDiscClosing
      ? Math.max(0, discClosingRaw - discBaseLunch)
      : 0;

    if (hasDiscLunch || hasCustomDisc) hasLunchInput = true;
    if (hasDiscClosing || hasCustomDisc) hasClosingInput = true;

    coverLunchTotal += coverLunch;
    coverDinnerTotal += coverDinner;
    coverClosingTotal += coverClosing;
    lunchTotal += discLunch;
    dinnerTotal += discDinner;
    closingTotal += discClosing;

    return {
      id: entry.id,
      bankName: normalizeBankDiscountName(entry.bankName),
      coverLunch,
      coverDinner,
      coverClosing,
      discLunch,
      discDinner,
      discClosing,
      customDisc,
      promoActive: entry.promoActive ?? true,
      promoDesc: (entry.promoDesc ?? '').trim(),
      hasCoverLunch,
      hasCoverClosing,
      hasDiscLunch,
      hasDiscClosing,
    };
  });

  return {
    items,
    coverLunchTotal,
    coverDinnerTotal,
    coverClosingTotal,
    lunchTotal,
    dinnerTotal,
    closingTotal,
    hasLunchInput,
    hasClosingInput,
  };
}

export interface DailyRevenueDiscountBreakdown {
  ceo: number;
  ceoLunch: number;
  ceoDinner: number;
  ceoRecipient: string;
  investor: number;
  investorLunch: number;
  investorDinner: number;
  investorItems: Array<{ name: string; amount: number; lunch: number; closing: number }>;
  justusMember: number;
  justusMemberLunch: number;
  justusMemberDinner: number;
  dbs: number;
  dbsLunch: number;
  dbsDinner: number;
  mega: number;
  megaLunch: number;
  megaDinner: number;
  bankDiscounts: ComputedBankDiscountItem[];
  bankDiscountTotal: number;
  bankDiscountLunch: number;
  bankDiscountDinner: number;
  backupDiscounts: ComputedBackupDiscountItem[];
  backupDiscountTotal: number;
  backupDiscountLunch: number;
  backupDiscountDinner: number;
  satisfaction: number;
  lunchTotal: number;
  dinnerTotal: number;
  total: number;
}

export function extractDailyRevenueDiscountBreakdown(
  rec: SubmissionRecord,
  overrideSatisfaction?: number,
): DailyRevenueDiscountBreakdown {
  const vals = rec.vals ?? [];
  const resolveClosing = (lunch: number, closingRaw: string | undefined) =>
    closingRaw !== undefined && closingRaw.trim() !== ''
      ? parseNumericInput(closingRaw)
      : lunch;

  const ceoLunch = parseNumericInput(vals[27]);
  const ceo = resolveClosing(ceoLunch, vals[29]);
  const ceoDinner =
    (vals[29] ?? '').trim() !== ''
      ? Math.max(0, ceo - ceoLunch)
      : parseNumericInput(vals[28]);
  const ceoRecipient = parseCeoRecipientInfo(
    vals[CEO_RECIPIENT_VAL_INDEX],
  ).displayName;

  const invSlots: Array<[number, number, number, string]> = [
    [30, 32, 34, 'Investor 1'],
    [35, 37, 39, 'Investor 2'],
    [40, 42, 44, 'Investor 3'],
  ];
  const investorItems: Array<{
    name: string;
    amount: number;
    lunch: number;
    closing: number;
  }> = [];
  let investor = 0;
  let investorLunch = 0;
  for (const [nameIdx, lunchIdx, closingIdx, fallbackLabel] of invSlots) {
    const l = parseNumericInput(vals[lunchIdx]);
    const c = resolveClosing(l, vals[closingIdx]);
    if (l > 0 || c > 0) {
      const name = (vals[nameIdx] ?? '').trim() || fallbackLabel;
      investorItems.push({ name, amount: c, lunch: l, closing: c });
    }
    investorLunch += l;
    investor += c;
  }
  const extraInvestorTotals = computeExtraInvestorDiscountTotals(
    vals[EXTRA_INVESTOR_DISCOUNT_VAL_INDEX],
  );
  for (const extraInv of extraInvestorTotals.items) {
    if (extraInv.lunch > 0 || extraInv.closing > 0) {
      investorItems.push({
        name: extraInv.name,
        amount: extraInv.closing,
        lunch: extraInv.lunch,
        closing: extraInv.closing,
      });
    }
    investorLunch += extraInv.lunch;
    investor += extraInv.closing;
  }
  const investorDinner = Math.max(0, investor - investorLunch);

  const justusMemberLunch = parseNumericInput(vals[55]);
  const justusMember = resolveClosing(justusMemberLunch, vals[57]);
  const justusMemberDinner = Math.max(0, justusMember - justusMemberLunch);

  const dbsCustom = parseNumericInput(vals[65]);
  const dbsBaseLunch = parseNumericInput(vals[62]);
  const dbsLunch = dbsBaseLunch + dbsCustom;
  const dbs = resolveClosing(dbsBaseLunch, vals[64]) + dbsCustom;
  const dbsDinner = Math.max(0, dbs - dbsLunch);

  const megaCustom = parseNumericInput(vals[73]);
  const megaBaseLunch = parseNumericInput(vals[70]);
  const megaLunch = megaBaseLunch + megaCustom;
  const mega = resolveClosing(megaBaseLunch, vals[72]) + megaCustom;
  const megaDinner = Math.max(0, mega - megaLunch);

  const bankTotals = computeBankDiscountTotals(vals[BANK_DISCOUNT_VAL_INDEX]);
  const backupTotals = computeBackupDiscountTotals(
    vals[BACKUP_DISCOUNT_VAL_INDEX],
  );
  const satisfaction =
    overrideSatisfaction !== undefined
      ? Math.max(0, overrideSatisfaction)
      : parseNumericInput(vals[51]);

  const computedLunch =
    ceoLunch +
    investorLunch +
    justusMemberLunch +
    dbsLunch +
    megaLunch +
    bankTotals.lunchTotal +
    backupTotals.lunchTotal;
  const computedTotal =
    ceo +
    investor +
    justusMember +
    dbs +
    mega +
    bankTotals.closingTotal +
    backupTotals.closingTotal +
    satisfaction;

  const storedLunch = parseNumericInput(vals[3]);
  const storedDinner = parseNumericInput(vals[6]);
  const storedClosing = parseNumericInput(vals[13]);
  const storedTotal =
    storedClosing > 0 ? storedClosing : storedLunch + storedDinner;

  const total = computedTotal > 0 ? computedTotal : storedTotal;
  const lunchTotal = computedLunch > 0 ? computedLunch : storedLunch;
  const dinnerTotal =
    computedTotal > 0
      ? Math.max(0, computedTotal - computedLunch)
      : storedDinner > 0
        ? storedDinner
        : Math.max(0, total - lunchTotal);

  return {
    ceo,
    ceoLunch,
    ceoDinner,
    ceoRecipient,
    investor,
    investorLunch,
    investorDinner,
    investorItems,
    justusMember,
    justusMemberLunch,
    justusMemberDinner,
    dbs,
    dbsLunch,
    dbsDinner,
    mega,
    megaLunch,
    megaDinner,
    bankDiscounts: bankTotals.items,
    bankDiscountTotal: bankTotals.closingTotal,
    bankDiscountLunch: bankTotals.lunchTotal,
    bankDiscountDinner: bankTotals.dinnerTotal,
    backupDiscounts: backupTotals.items,
    backupDiscountTotal: backupTotals.closingTotal,
    backupDiscountLunch: backupTotals.lunchTotal,
    backupDiscountDinner: backupTotals.dinnerTotal,
    satisfaction,
    lunchTotal,
    dinnerTotal,
    total,
  };
}

export type EyeReportPeriod = 'harian' | 'mingguan' | 'bulanan' | 'tahunan';

export const EYE_REPORT_PERIODS: Array<{ id: EyeReportPeriod; label: string }> = [
  { id: 'harian', label: 'HARIAN' },
  { id: 'mingguan', label: 'MINGGUAN' },
  { id: 'bulanan', label: 'BULANAN' },
  { id: 'tahunan', label: 'TAHUNAN' },
];

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export function getActiveSessionUser(): { name: string; role: string } {
  try {
    const raw = localStorage.getItem('v2_session');
    if (!raw) return { name: '', role: '' };
    const parsed = JSON.parse(raw) as { name?: string; role?: string };
    return {
      name: (parsed.name ?? '').trim(),
      role: (parsed.role ?? '').trim(),
    };
  } catch {
    return { name: '', role: '' };
  }
}

export function getMonthWeekRanges(now: Date = new Date()): Array<{
  weekNum: 1 | 2 | 3 | 4;
  label: string;
  startDay: number;
  endDay: number;
  rangeLabel: string;
}> {
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const mShort = now.toLocaleString('id-ID', { month: 'short' });
  return [
    { weekNum: 1, label: 'Week 1', startDay: 1, endDay: 7, rangeLabel: `1 - 7 ${mShort}` },
    { weekNum: 2, label: 'Week 2', startDay: 8, endDay: 15, rangeLabel: `8 - 15 ${mShort}` },
    { weekNum: 3, label: 'Week 3', startDay: 16, endDay: 22, rangeLabel: `16 - 22 ${mShort}` },
    {
      weekNum: 4,
      label: 'Week 4',
      startDay: 23,
      endDay: daysInMonth,
      rangeLabel: `23 - ${daysInMonth} ${mShort}`,
    },
  ];
}

export function getMonthWeekNumber(dateStr: string | undefined): 1 | 2 | 3 | 4 {
  const day = Number((dateStr ?? '').slice(8, 10));
  if (!Number.isFinite(day) || day <= 7) return 1;
  if (day <= 15) return 2;
  if (day <= 22) return 3;
  return 4;
}

export function getTodayDateISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekStartISO(now: Date = new Date()): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return getTodayDateISO(start);
}

export function matchesReportPeriod(
  dateStr: string | undefined,
  period: EyeReportPeriod,
  now: Date = new Date(),
): boolean {
  if (!dateStr) return false;
  const todayISO = getTodayDateISO(now);
  const monthStartISO = `${todayISO.slice(0, 8)}01`;
  const monthPrefix = todayISO.slice(0, 7);
  if (period === 'harian') {
    return dateStr >= monthStartISO && dateStr <= todayISO;
  }
  if (period === 'mingguan') {
    return dateStr.startsWith(monthPrefix);
  }
  if (period === 'bulanan') {
    return dateStr.startsWith(monthPrefix);
  }
  return dateStr.startsWith(todayISO.slice(0, 4));
}

export interface ReportDateRange {
  start: string;
  end: string;
}

export const REPORT_FILTER_EVENT = 'report-date-filter-changed';

export function matchesReportDateRange(
  dateStr: string | undefined,
  range: ReportDateRange | null | undefined,
): boolean {
  if (!range || !range.start || !range.end) return true;
  const d = (dateStr || '').slice(0, 10);
  if (!d) return false;
  return d >= range.start && d <= range.end;
}

export function formatDateRangeLabelID(
  range: ReportDateRange | null | undefined,
): string {
  if (!range?.start || !range?.end) return '';
  const fmt = (d: string) => {
    const dt = new Date(`${d}T00:00:00`);
    return Number.isNaN(dt.getTime())
      ? d
      : dt.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
  };
  return `${fmt(range.start)} to ${fmt(range.end)}`;
}

export function getReportDateFilter(): ReportDateRange | null {
  try {
    const w =
      typeof window !== 'undefined'
        ? (window as unknown as { _reportFilter?: ReportDateRange | null })
        : null;
    if (w?._reportFilter?.start && w._reportFilter.end) {
      return w._reportFilter;
    }
    const raw = sessionStorage.getItem('v2_report_date_filter');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReportDateRange>;
    if (parsed.start && parsed.end) {
      const range = { start: parsed.start, end: parsed.end };
      if (w) w._reportFilter = range;
      return range;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function setReportDateFilter(range: ReportDateRange | null): void {
  try {
    const w =
      typeof window !== 'undefined'
        ? (window as unknown as { _reportFilter?: ReportDateRange | null })
        : null;
    if (w) {
      w._reportFilter = range;
    }
    if (range?.start && range?.end) {
      sessionStorage.setItem('v2_report_date_filter', JSON.stringify(range));
    } else {
      sessionStorage.removeItem('v2_report_date_filter');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(REPORT_FILTER_EVENT));
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getReportPeriodBadgeText(
  period: EyeReportPeriod,
  now: Date = new Date(),
): string {
  const mShort = now.toLocaleString('id-ID', { month: 'short' });
  const mLong = now.toLocaleString('id-ID', { month: 'long' });
  const year = now.getFullYear();
  if (period === 'harian') return `Harian · 1 s/d ${now.getDate()} ${mShort} ${year}`;
  if (period === 'mingguan') return `Mingguan (Week 1–4) · ${mLong} ${year}`;
  if (period === 'bulanan') return `Bulanan · ${mLong} ${year}`;
  return `Tahunan · Jan – Des ${year}`;
}

export function loadAllSubmissions(): SubmissionRecord[] {
  try {
    const raw = localStorage.getItem('v2_data');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SubmissionRecord[]) : [];
  } catch {
    return [];
  }
}

export function computeGsiScore(records: SubmissionRecord[]): { score: number | null; responses: number } {
  // Columns: EXCELLENT (4 poin), GOOD (3 poin), AVERAGE (2 poin), POOR (1 poin), ABSTAIN (0 poin)
  const weights = [100, 75, 50, 25];
  const pointWeights = [4, 3, 2, 1];
  let weightedSum = 0;
  let totalPoints = 0;
  let rawResponses = 0;

  for (const rec of records) {
    if (!rec.matrix?.values) continue;
    for (const row of rec.matrix.values) {
      for (let ci = 0; ci < 4; ci++) {
        const count = Number(row[ci] ?? 0);
        if (count > 0) {
          weightedSum += count * weights[ci];
          totalPoints += count * pointWeights[ci];
          rawResponses += count;
        }
      }
    }
  }

  if (rawResponses === 0) {
    return { score: null, responses: 0 };
  }
  return {
    score: weightedSum / rawResponses,
    responses: Math.round((totalPoints / 6) * 10) / 10,
  };
}

export function computeGoogleReviewRating(records: SubmissionRecord[]): {
  rating: number | null;
  count: number;
} {
  // Columns: 5★, 4★, 3★, 2★, 1★
  const stars = [5, 4, 3, 2, 1];
  let starSum = 0;
  let totalCount = 0;

  for (const rec of records) {
    if (!rec.matrix?.values) continue;
    for (const row of rec.matrix.values) {
      for (let ci = 0; ci < 5; ci++) {
        const count = Number(row[ci] ?? 0);
        if (count > 0) {
          starSum += count * stars[ci];
          totalCount += count;
        }
      }
    }
  }

  if (totalCount === 0) {
    return { rating: null, count: 0 };
  }
  return {
    rating: starSum / totalCount,
    count: totalCount,
  };
}

export interface RevenueForecastProjection {
  monthLong: string;
  monthShort: string;
  year: number;
  todayDay: number;
  daysInMonth: number;
  lunch: number;
  dinner: number;
  total: number;
  todayLunch: number;
  todayDinner: number;
  todayTotal: number;
  avgLunch: number;
  avgDinner: number;
  avgTotal: number;
  filledCount: number;
  elapsedDays: number;
  weekdayCount: number;
  weekendCount: number;
  monthWeekdayCount: number;
  monthWeekendCount: number;
  avgWeekday: number;
  avgWeekend: number;
  sisaHari: number;
  weekdaySisa: number;
  weekendSisa: number;
  forecastWeekday: number;
  forecastWeekend: number;
  forecastFullWeekday: number;
  forecastFullWeekend: number;
  forecastRemaining: number;
  projected: number;
}

export function resolveEffectiveTodayDate(
  now: Date = new Date(),
  dateRange?: ReportDateRange | null,
  dateFilter?: string,
): Date {
  const nowISO = getTodayDateISO(now);
  if (dateRange?.start && dateRange?.end) {
    if (nowISO >= dateRange.start && nowISO <= dateRange.end) {
      return now;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateRange.end)) {
      return new Date(
        Number(dateRange.end.slice(0, 4)),
        Number(dateRange.end.slice(5, 7)) - 1,
        Number(dateRange.end.slice(8, 10)),
      );
    }
  }
  if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
    return new Date(
      Number(dateFilter.slice(0, 4)),
      Number(dateFilter.slice(5, 7)) - 1,
      Number(dateFilter.slice(8, 10)),
    );
  }
  return now;
}

export function resolveForecastRefDate(
  now: Date = new Date(),
  dateRange?: ReportDateRange | null,
  dateFilter?: string,
): Date {
  const refSource = dateRange?.end || dateFilter;
  if (refSource && /^\d{4}-\d{2}-\d{2}$/.test(refSource)) {
    const parsed = new Date(
      Number(refSource.slice(0, 4)),
      Number(refSource.slice(5, 7)) - 1,
      Number(refSource.slice(8, 10)),
    );
    const sameMonth =
      parsed.getFullYear() === now.getFullYear() &&
      parsed.getMonth() === now.getMonth();
    if (sameMonth && parsed.getDate() >= now.getDate()) {
      return now;
    }
    if (parsed.getTime() > now.getTime()) {
      return now;
    }
    return parsed;
  }
  return now;
}

export function computeRevenueExtraProjection(
  dailyRecords: SubmissionRecord[],
  refDate: Date = new Date(),
  dateRange?: ReportDateRange | null,
  legacyDays?: Array<{ day: number; lunch: number; dinner: number }>,
): RevenueForecastProjection {
  const year = refDate.getFullYear();
  const monthIdx = refDate.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const todayDay = refDate.getDate();
  const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

  const byDay = new Map<number, { lunch: number; dinner: number; total: number }>();

  for (const r of dailyRecords) {
    if (r.menu !== 'dailyRevenue') continue;
    if (dateRange) {
      if (!matchesReportDateRange(r.date, dateRange)) continue;
    } else if (!r.date?.startsWith(monthPrefix)) {
      continue;
    }
    const dayNum = Number((r.date ?? '').slice(8, 10));
    if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > daysInMonth || dayNum > todayDay) continue;
    const vals = r.vals ?? [];
    const lunch = parseNumericInput(vals[1]);
    const closingRev = parseNumericInput(vals[11]);
    const dinner =
      (vals[4] ?? '').trim() !== ''
        ? parseNumericInput(vals[4])
        : closingRev > 0
          ? Math.max(0, closingRev - lunch)
          : 0;
    const dayTotal = closingRev > 0 ? closingRev : lunch + dinner;
    const prev = byDay.get(dayNum) ?? { lunch: 0, dinner: 0, total: 0 };
    byDay.set(dayNum, {
      lunch: prev.lunch + lunch,
      dinner: prev.dinner + dinner,
      total: prev.total + dayTotal,
    });
  }

  if (byDay.size === 0 && legacyDays && legacyDays.length > 0) {
    for (const x of legacyDays) {
      if (x.day >= 1 && x.day <= daysInMonth && x.day <= todayDay) {
        const prev = byDay.get(x.day) ?? { lunch: 0, dinner: 0, total: 0 };
        byDay.set(x.day, {
          lunch: prev.lunch + x.lunch,
          dinner: prev.dinner + x.dinner,
          total: prev.total + x.lunch + x.dinner,
        });
      }
    }
  }

  const allDays = Array.from(byDay.entries()).map(([day, val]) => ({
    day,
    lunch: val.lunch,
    dinner: val.dinner,
    total: val.total,
  }));
  const filledDays = allDays.filter((x) => x.total > 0);

  const lunch = allDays.reduce((s, x) => s + x.lunch, 0);
  const dinner = allDays.reduce((s, x) => s + x.dinner, 0);
  const total = allDays.reduce((s, x) => s + x.total, 0);

  const todayEntry = byDay.get(todayDay);
  const todayLunch = todayEntry?.lunch ?? 0;
  const todayDinner = todayEntry?.dinner ?? 0;
  const todayTotal = todayEntry?.total ?? 0;

  const filledCount = filledDays.length;
  const elapsedDays = Math.max(1, todayDay);
  const avgLunch = lunch / elapsedDays;
  const avgDinner = dinner / elapsedDays;
  const avgTotal = total / elapsedDays;

  let monthWeekdayCount = 0;
  let monthWeekendCount = 0;
  let elapsedWeekdayCount = 0;
  let elapsedWeekendCount = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, monthIdx, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    if (isWeekend) {
      monthWeekendCount++;
      if (d <= todayDay) elapsedWeekendCount++;
    } else {
      monthWeekdayCount++;
      if (d <= todayDay) elapsedWeekdayCount++;
    }
  }

  const sisaHari = Math.max(0, daysInMonth - todayDay);
  let weekdaySisa = 0;
  let weekendSisa = 0;
  for (let d = todayDay + 1; d <= daysInMonth; d++) {
    const dow = new Date(year, monthIdx, d).getDay();
    if (dow === 0 || dow === 6) weekendSisa++;
    else weekdaySisa++;
  }

  const weekdayData = allDays.filter((x) => {
    const dow = new Date(year, monthIdx, x.day).getDay();
    return dow !== 0 && dow !== 6;
  });
  const weekendData = allDays.filter((x) => {
    const dow = new Date(year, monthIdx, x.day).getDay();
    return dow === 0 || dow === 6;
  });

  const avgWeekday =
    elapsedWeekdayCount > 0
      ? weekdayData.reduce((s, x) => s + x.total, 0) / elapsedWeekdayCount
      : avgTotal;
  const avgWeekend =
    elapsedWeekendCount > 0
      ? weekendData.reduce((s, x) => s + x.total, 0) / elapsedWeekendCount
      : avgTotal;

  const forecastWeekday = weekdaySisa * avgWeekday;
  const forecastWeekend = weekendSisa * avgWeekend;
  const forecastFullWeekday = monthWeekdayCount * avgWeekday;
  const forecastFullWeekend = monthWeekendCount * avgWeekend;
  const forecastRemaining = Math.round(forecastWeekday + forecastWeekend);
  const projected = Math.round(total + forecastRemaining);

  return {
    monthLong: refDate.toLocaleString('id-ID', { month: 'long' }),
    monthShort: refDate.toLocaleString('id-ID', { month: 'short' }),
    year,
    todayDay,
    daysInMonth,
    lunch,
    dinner,
    total,
    todayLunch,
    todayDinner,
    todayTotal,
    avgLunch,
    avgDinner,
    avgTotal,
    filledCount,
    elapsedDays,
    weekdayCount: elapsedWeekdayCount,
    weekendCount: elapsedWeekendCount,
    monthWeekdayCount,
    monthWeekendCount,
    avgWeekday,
    avgWeekend,
    sisaHari,
    weekdaySisa,
    weekendSisa,
    forecastWeekday,
    forecastWeekend,
    forecastFullWeekday,
    forecastFullWeekend,
    forecastRemaining,
    projected,
  };
}

export interface DaysRemainingToAchieveResult {
  hasBudget: boolean;
  hasAverage: boolean;
  achieved: boolean;
  gapToBudget: number;
  surplus: number;
  daysNeeded: number | null;
  weekdayNeeded: number;
  weekendNeeded: number;
  sisaHari: number;
  achievableInMonth: boolean;
  dailyTargetRemaining: number;
  avgWeekday: number;
  avgWeekend: number;
  cappedOverYear: boolean;
}

export function computeDaysRemainingToAchieve(params: {
  mtdRev: number;
  mtdBudget: number;
  avgWeekday: number;
  avgWeekend: number;
  refDateISO: string;
  sisaHari: number;
}): DaysRemainingToAchieveResult {
  const { mtdRev, mtdBudget, avgWeekday, avgWeekend, refDateISO, sisaHari } = params;
  const safeAvgWd = Math.max(0, Number.isFinite(avgWeekday) ? avgWeekday : 0);
  const safeAvgWe = Math.max(0, Number.isFinite(avgWeekend) ? avgWeekend : 0);
  const hasBudget = mtdBudget > 0;
  const hasAverage = safeAvgWd > 0 || safeAvgWe > 0;
  const gapToBudget = Math.max(0, mtdBudget - mtdRev);
  const surplus = Math.max(0, mtdRev - mtdBudget);
  const achieved = hasBudget && gapToBudget === 0;
  const dailyTargetRemaining =
    sisaHari > 0 && gapToBudget > 0 ? Math.ceil(gapToBudget / sisaHari) : 0;

  if (!hasBudget) {
    return {
      hasBudget: false,
      hasAverage,
      achieved: false,
      gapToBudget: 0,
      surplus: 0,
      daysNeeded: null,
      weekdayNeeded: 0,
      weekendNeeded: 0,
      sisaHari,
      achievableInMonth: false,
      dailyTargetRemaining: 0,
      avgWeekday: safeAvgWd,
      avgWeekend: safeAvgWe,
      cappedOverYear: false,
    };
  }

  if (achieved) {
    return {
      hasBudget: true,
      hasAverage,
      achieved: true,
      gapToBudget: 0,
      surplus,
      daysNeeded: 0,
      weekdayNeeded: 0,
      weekendNeeded: 0,
      sisaHari,
      achievableInMonth: true,
      dailyTargetRemaining: 0,
      avgWeekday: safeAvgWd,
      avgWeekend: safeAvgWe,
      cappedOverYear: false,
    };
  }

  if (!hasAverage) {
    return {
      hasBudget: true,
      hasAverage: false,
      achieved: false,
      gapToBudget,
      surplus: 0,
      daysNeeded: null,
      weekdayNeeded: 0,
      weekendNeeded: 0,
      sisaHari,
      achievableInMonth: false,
      dailyTargetRemaining,
      avgWeekday: safeAvgWd,
      avgWeekend: safeAvgWe,
      cappedOverYear: false,
    };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((refDateISO ?? '').trim());
  const baseDate = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();

  let accumulated = 0;
  let daysNeeded = 0;
  let weekdayNeeded = 0;
  let weekendNeeded = 0;
  const maxDays = 365;

  while (accumulated < gapToBudget && daysNeeded < maxDays) {
    daysNeeded += 1;
    const nextDt = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate() + daysNeeded,
    );
    const dow = nextDt.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const dailyRev = isWeekend
      ? safeAvgWe > 0
        ? safeAvgWe
        : safeAvgWd
      : safeAvgWd > 0
        ? safeAvgWd
        : safeAvgWe;
    accumulated += dailyRev;
    if (isWeekend) weekendNeeded += 1;
    else weekdayNeeded += 1;
  }

  const cappedOverYear = accumulated < gapToBudget;
  return {
    hasBudget: true,
    hasAverage: true,
    achieved: false,
    gapToBudget,
    surplus: 0,
    daysNeeded,
    weekdayNeeded,
    weekendNeeded,
    sisaHari,
    achievableInMonth: !cappedOverYear && daysNeeded <= sisaHari,
    dailyTargetRemaining,
    avgWeekday: safeAvgWd,
    avgWeekend: safeAvgWe,
    cappedOverYear,
  };
}

export function computeAnalytics(
  allRecords: SubmissionRecord[],
  selectedOutlet: string = 'ALL',
  now: Date = new Date(),
  dateRange?: ReportDateRange | null,
): AnalyticsSummary {
  const effectiveTodayDate = resolveEffectiveTodayDate(now, dateRange);
  const todayISO = getTodayDateISO(effectiveTodayDate);
  const currentMonthPrefix = todayISO.slice(0, 7); // YYYY-MM

  const outletSet = new Set<string>();
  for (const rec of allRecords) {
    const trimmed = rec.outlet?.trim();
    if (trimmed) outletSet.add(trimmed);
  }
  const outlets = Array.from(outletSet).sort((a, b) => a.localeCompare(b));

  const scoped =
    selectedOutlet === 'ALL'
      ? allRecords
      : allRecords.filter((r) => r.outlet?.trim() === selectedOutlet);

  const mtdRecords = dateRange
    ? scoped.filter((r) => matchesReportDateRange(r.date, dateRange))
    : scoped.filter((r) => r.date?.startsWith(currentMonthPrefix));
  const todayRecords = mtdRecords.filter((r) => r.date === todayISO);

  // Daily Revenue calculations
  const todayDaily = todayRecords.filter((r) => r.menu === 'dailyRevenue');
  const mtdDaily = mtdRecords.filter((r) => r.menu === 'dailyRevenue');

  let todayRevenue = 0;
  let todayCover = 0;
  let todayDiscount = 0;
  const submittedTodayTargetByOutlet = new Map<string, number>();

  for (const rec of todayDaily) {
    const vals = rec.vals ?? [];
    const target = parseNumericInput(vals[0]);
    const lunchRev = parseNumericInput(vals[1]);
    const lunchPax = parseNumericInput(vals[2]);
    const dinnerRev = parseNumericInput(vals[4]);
    const dinnerPax = parseNumericInput(vals[5]);
    const closingRev = parseNumericInput(vals[11]);
    const closingPax = parseNumericInput(vals[12]);

    const outletKey = rec.outlet?.trim() || 'DEFAULT';
    submittedTodayTargetByOutlet.set(
      outletKey,
      (submittedTodayTargetByOutlet.get(outletKey) ?? 0) + target,
    );
    todayRevenue += closingRev > 0 ? closingRev : lunchRev + dinnerRev;
    todayCover += closingPax > 0 ? closingPax : lunchPax + dinnerPax;
    todayDiscount += extractDailyRevenueDiscountBreakdown(rec).total;
  }

  let mtdRevenue = 0;
  let mtdCover = 0;
  let mtdTargetSum = 0;
  let mtdPattyCash = 0;
  const mtdRevenueByOutlet = new Map<string, number>();
  const latestOutletMtdBudget = new Map<string, { ts: number; amount: number }>();

  const dailyMap = new Map<string, { revenue: number; target: number }>();

  for (const rec of mtdDaily) {
    const vals = rec.vals ?? [];
    const target = parseNumericInput(vals[0]);
    const lunchRev = parseNumericInput(vals[1]);
    const lunchPax = parseNumericInput(vals[2]);
    const dinnerRev = parseNumericInput(vals[4]);
    const dinnerPax = parseNumericInput(vals[5]);
    const pattyCash = parseNumericInput(vals[7]);
    const explicitMtdBudget = parseNumericInput(vals[10]);
    const closingRev = parseNumericInput(vals[11]);
    const closingPax = parseNumericInput(vals[12]);

    const rev = closingRev > 0 ? closingRev : lunchRev + dinnerRev;
    const pax = closingPax > 0 ? closingPax : lunchPax + dinnerPax;
    mtdTargetSum += target;
    mtdRevenue += rev;
    mtdCover += pax;
    mtdPattyCash += pattyCash;

    const revOutletKey = rec.outlet?.trim() || 'DEFAULT';
    mtdRevenueByOutlet.set(
      revOutletKey,
      (mtdRevenueByOutlet.get(revOutletKey) ?? 0) + rev,
    );

    if (explicitMtdBudget > 0) {
      const outletKey = rec.outlet?.trim() || 'DEFAULT';
      const prev = latestOutletMtdBudget.get(outletKey);
      if (!prev || rec.ts >= prev.ts) {
        latestOutletMtdBudget.set(outletKey, { ts: rec.ts, amount: explicitMtdBudget });
      }
    }

    if (rec.date) {
      const existing = dailyMap.get(rec.date) ?? { revenue: 0, target: 0 };
      dailyMap.set(rec.date, {
        revenue: existing.revenue + rev,
        target: existing.target + target,
      });
    }
  }

  const scopeOutlets =
    selectedOutlet === 'ALL'
      ? Array.from(new Set<string>([...OUTLETS, ...outlets]))
      : [selectedOutlet];

  let todayTarget = 0;
  for (const outletName of scopeOutlets) {
    const configuredTarget = getOutletBudgetSummary(
      outletName,
      effectiveTodayDate,
    ).todayTarget;
    todayTarget +=
      configuredTarget > 0
        ? configuredTarget
        : (submittedTodayTargetByOutlet.get(outletName) ?? 0);
  }
  for (const [outletKey, val] of submittedTodayTargetByOutlet.entries()) {
    if (!scopeOutlets.includes(outletKey)) {
      todayTarget += val;
    }
  }

  let configuredOrSubmittedMtdBudget = 0;
  for (const outletName of scopeOutlets) {
    const configuredBudget = getOutletBudgetSummary(
      outletName,
      effectiveTodayDate,
    ).mtdBudget;
    configuredOrSubmittedMtdBudget +=
      configuredBudget > 0
        ? configuredBudget
        : (latestOutletMtdBudget.get(outletName)?.amount ?? 0);
  }
  for (const [outletKey, entry] of latestOutletMtdBudget.entries()) {
    if (!scopeOutlets.includes(outletKey)) {
      configuredOrSubmittedMtdBudget += entry.amount;
    }
  }

  const mtdBudget =
    configuredOrSubmittedMtdBudget > 0
      ? configuredOrSubmittedMtdBudget
      : mtdTargetSum;

  const todayAvgCheck = todayCover > 0 ? Math.round(todayRevenue / todayCover) : 0;
  const todayVariance = todayRevenue - todayTarget;
  const todayPerformance = todayTarget > 0 ? (todayRevenue / todayTarget) * 100 : 0;

  const mtdAvgCheck = mtdCover > 0 ? Math.round(mtdRevenue / mtdCover) : 0;
  const mtdVariance = mtdRevenue - mtdBudget;
  const mtdPerformance = mtdBudget > 0 ? (mtdRevenue / mtdBudget) * 100 : 0;

  const forecastRefDate = resolveForecastRefDate(now, dateRange);
  const forecastProjection = computeRevenueExtraProjection(
    mtdDaily,
    forecastRefDate,
    dateRange,
  );
  const mtdForecastRevenue = forecastProjection.projected;
  const mtdForecastVariance = mtdForecastRevenue - mtdBudget;
  const mtdForecastPerformance =
    mtdBudget > 0 ? (mtdForecastRevenue / mtdBudget) * 100 : 0;

  // Patty Cash Expenses
  const mtdPattyExpenseRecords = mtdRecords.filter((r) => r.menu === 'pettyCash');
  const todayPattyExpenseRecords = todayRecords.filter((r) => r.menu === 'pettyCash');

  const mtdPattyExpenses = mtdPattyExpenseRecords.reduce(
    (sum, r) => sum + parseNumericInput(r.vals?.[2]),
    0,
  );
  const todayPattyExpenses = todayPattyExpenseRecords.reduce(
    (sum, r) => sum + parseNumericInput(r.vals?.[2]),
    0,
  );

  let budgetPattyCash = BUDGET_PATTY_CASH;
  let pattyCashPercent: number | null = null;
  const globalPattyPercent = getGlobalPattyCashPercent(effectiveTodayDate);
  if (selectedOutlet !== 'ALL') {
    const pct = getOutletBudgetSummary(
      selectedOutlet,
      effectiveTodayDate,
    ).pattyCashPercent;
    pattyCashPercent = pct;
    budgetPattyCash =
      pct !== null ? Math.round(mtdRevenue * (pct / 100)) : BUDGET_PATTY_CASH;
  } else {
    const allScopeKeys = Array.from(
      new Set<string>([...scopeOutlets, ...mtdRevenueByOutlet.keys()]),
    );
    const pctSet = new Set<number | null>();
    let hasConfiguredPercent = globalPattyPercent !== null;
    let sumPercentBudget = 0;
    for (const outletKey of allScopeKeys) {
      const pct =
        outletKey === 'DEFAULT'
          ? globalPattyPercent
          : getOutletBudgetSummary(outletKey, effectiveTodayDate).pattyCashPercent;
      pctSet.add(pct);
      if (pct !== null) {
        hasConfiguredPercent = true;
        const outletRev = mtdRevenueByOutlet.get(outletKey) ?? 0;
        sumPercentBudget += Math.round(outletRev * (pct / 100));
      } else {
        sumPercentBudget += BUDGET_PATTY_CASH;
      }
    }
    if (hasConfiguredPercent) {
      budgetPattyCash = sumPercentBudget;
      const nonNullPcts = Array.from(pctSet).filter((v): v is number => v !== null);
      if (nonNullPcts.length === 1 && !pctSet.has(null)) {
        pattyCashPercent = nonNullPcts[0];
      } else if (globalPattyPercent !== null && pctSet.size <= 1) {
        pattyCashPercent = globalPattyPercent;
      }
    }
  }

  // GSI & Google Review
  const gsiToday = computeGsiScore(todayRecords.filter((r) => r.menu === 'gsi'));
  const gsiMtd = computeGsiScore(mtdRecords.filter((r) => r.menu === 'gsi'));
  const grToday = computeGoogleReviewRating(
    todayRecords.filter((r) => r.menu === 'googleReview'),
  );
  const grMtd = computeGoogleReviewRating(
    mtdRecords.filter((r) => r.menu === 'googleReview'),
  );

  const dailySeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      label: date.slice(8, 10) + '/' + date.slice(5, 7),
      revenue: val.revenue,
      target: val.target,
    }));

  return {
    outlets,
    effectiveTodayISO: todayISO,
    todayRevenue,
    todayCover,
    todayAvgCheck,
    todayDiscount,
    todayTarget,
    todayVariance,
    todayPerformance,
    mtdRevenue,
    mtdCover,
    mtdAvgCheck,
    mtdBudget,
    mtdVariance,
    mtdPerformance,
    mtdForecastRevenue,
    mtdForecastVariance,
    mtdForecastPerformance,
    mtdForecastProjection: forecastProjection,
    mtdPattyCash,
    mtdPattyExpenses,
    todayPattyExpenses,
    budgetPattyCash,
    pattyCashPercent,
    remainingPattyBudget: budgetPattyCash - mtdPattyExpenses,
    gsiTodayScore: gsiToday.score,
    gsiTodayResponses: gsiToday.responses,
    gsiMtdScore: gsiMtd.score,
    gsiMtdResponses: gsiMtd.responses,
    grTodayRating: grToday.rating,
    grTodayCount: grToday.count,
    grMtdRating: grMtd.rating,
    grMtdCount: grMtd.count,
    dailySeries,
  };
}

export function getCustomerSatisfactionBillTotals(
  records: SubmissionRecord[],
  dateStr?: string,
  outlet?: string,
): { todayBill: number; mtdBill: number } {
  const activeDate = dateStr || getTodayDateISO();
  const monthPrefix = activeDate.slice(0, 7);
  const trimmedOutlet = outlet?.trim();

  let todayBill = 0;
  let mtdBill = 0;
  const menuPriceLookup = buildMenuBasePriceLookup();

  for (const r of records) {
    if (r.menu !== 'customerSatisfaction') continue;
    if (trimmedOutlet && r.outlet?.trim() !== trimmedOutlet) continue;
    const harga = getSpecialMenuRecordNominal(r, menuPriceLookup);
    if (r.date === activeDate) todayBill += harga;
    if (r.date?.startsWith(monthPrefix)) mtdBill += harga;
  }

  return { todayBill, mtdBill };
}

export function computeOutletPeriodData(
  records: SubmissionRecord[],
  targetOutlets: string[],
  period: EyeReportPeriod,
  now: Date = new Date(),
  budgetPattyCash: number = BUDGET_PATTY_CASH,
  dateRange?: ReportDateRange | null,
) {
  const effectiveTodayDate = resolveEffectiveTodayDate(now, dateRange);
  const todayISO = getTodayDateISO(effectiveTodayDate);
  const gsiWeights = [100, 75, 50, 25];
  const grStars = [5, 4, 3, 2, 1];

  const forecastRefDate = resolveForecastRefDate(now, dateRange);
  const forecastGlobal = computeRevenueExtraProjection([], forecastRefDate, dateRange);
  const sisaHari = forecastGlobal.sisaHari;

  type OutletAcc = {
    mtdRev: number;
    dailyRecords: SubmissionRecord[];
    lunchCover: number;
    dinnerCover: number;
    totalCover: number;
    discCeo: number;
    discInvestor: number;
    investorByName: Map<string, number>;
    discMega: number;
    discDBS: number;
    discMember: number;
    discSatisfaction: number;
    discBank: number;
    bankByName: Map<string, { amount: number; cover: number }>;
    discBackup: number;
    backupByName: Map<string, number>;
    csBillSum: number;
    grab: number;
    gofood: number;
    takeaway: number;
    pattyCash: number;
    pattyTodayExp: number;
    pattyMtdExp: number;
    grTodayStarSum: number;
    grTodayCount: number;
    grMtdStarSum: number;
    grMtdCount: number;
    gsiTodayWeighted: number;
    gsiTodayResp: number;
    gsiMtdWeighted: number;
    gsiMtdResp: number;
    cityLedgerCount: number;
    cityLedgerToday: number;
    cityLedgerMtd: number;
    complimentaryCount: number;
    complimentaryToday: number;
    complimentaryMtd: number;
  };

  const createEmptyAcc = (): OutletAcc => ({
    mtdRev: 0,
    dailyRecords: [],
    lunchCover: 0,
    dinnerCover: 0,
    totalCover: 0,
    discCeo: 0,
    discInvestor: 0,
    investorByName: new Map<string, number>(),
    discMega: 0,
    discDBS: 0,
    discMember: 0,
    discSatisfaction: 0,
    discBank: 0,
    bankByName: new Map<string, { amount: number; cover: number }>(),
    discBackup: 0,
    backupByName: new Map<string, number>(),
    csBillSum: 0,
    grab: 0,
    gofood: 0,
    takeaway: 0,
    pattyCash: 0,
    pattyTodayExp: 0,
    pattyMtdExp: 0,
    grTodayStarSum: 0,
    grTodayCount: 0,
    grMtdStarSum: 0,
    grMtdCount: 0,
    gsiTodayWeighted: 0,
    gsiTodayResp: 0,
    gsiMtdWeighted: 0,
    gsiMtdResp: 0,
    cityLedgerCount: 0,
    cityLedgerToday: 0,
    cityLedgerMtd: 0,
    complimentaryCount: 0,
    complimentaryToday: 0,
    complimentaryMtd: 0,
  });

  const accByOutlet = new Map<string, OutletAcc>();
  const menuPriceLookup = buildMenuBasePriceLookup();

  for (const rec of records) {
    if (dateRange) {
      if (!matchesReportDateRange(rec.date, dateRange)) continue;
    } else if (!matchesReportPeriod(rec.date, period, now)) {
      continue;
    }
    const outletKey = rec.outlet?.trim();
    if (!outletKey) continue;
    const isToday = rec.date === todayISO;
    const acc = accByOutlet.get(outletKey) ?? createEmptyAcc();

    if (rec.menu === 'dailyRevenue') {
      const vals = rec.vals ?? [];

      const lunchRev = parseNumericInput(vals[1]);
      const lunchCover = parseNumericInput(vals[2]);
      const closingRev = parseNumericInput(vals[11]);
      const closingCover = parseNumericInput(vals[12]);

      const dinnerRev =
        (vals[4] ?? '').trim() !== ''
          ? parseNumericInput(vals[4])
          : closingRev > 0
            ? Math.max(0, closingRev - lunchRev)
            : 0;
      const dinnerCover =
        (vals[5] ?? '').trim() !== ''
          ? parseNumericInput(vals[5])
          : closingCover > 0
            ? Math.max(0, closingCover - lunchCover)
            : 0;

      const rev = closingRev > 0 ? closingRev : lunchRev + dinnerRev;
      const totCover = closingCover > 0 ? closingCover : lunchCover + dinnerCover;

      const discBreakdown = extractDailyRevenueDiscountBreakdown(rec);
      const discSatisfaction = parseNumericInput(vals[51]);

      const grab =
        (vals[74] ?? '').trim() !== ''
          ? parseNumericInput(vals[74])
          : parseNumericInput(vals[14]) + parseNumericInput(vals[17]);
      const gofood =
        (vals[75] ?? '').trim() !== ''
          ? parseNumericInput(vals[75])
          : parseNumericInput(vals[15]) + parseNumericInput(vals[18]);
      const takeaway =
        (vals[76] ?? '').trim() !== ''
          ? parseNumericInput(vals[76])
          : parseNumericInput(vals[16]) + parseNumericInput(vals[19]);

      acc.mtdRev += rev;
      acc.dailyRecords.push(rec);
      acc.lunchCover += lunchCover;
      acc.dinnerCover += dinnerCover;
      acc.totalCover += totCover;
      acc.discCeo += discBreakdown.ceo;
      acc.discInvestor += discBreakdown.investor;
      for (const invItem of discBreakdown.investorItems) {
        if (invItem.amount > 0 || invItem.lunch > 0 || invItem.closing > 0) {
          const normKey = invItem.name.trim().replace(/\s+/g, ' ').toLowerCase();
          const existingKey = Array.from(acc.investorByName.keys()).find(
            (k) => k.trim().replace(/\s+/g, ' ').toLowerCase() === normKey,
          );
          const mapKey = existingKey ?? invItem.name;
          acc.investorByName.set(
            mapKey,
            (acc.investorByName.get(mapKey) ?? 0) + invItem.amount,
          );
        }
      }
      acc.discMega += discBreakdown.mega;
      acc.discDBS += discBreakdown.dbs;
      acc.discMember += discBreakdown.justusMember;
      acc.discSatisfaction += discSatisfaction;
      acc.discBank += discBreakdown.bankDiscountTotal;
      for (const bk of discBreakdown.bankDiscounts) {
        if (bk.discClosing > 0 || bk.coverClosing > 0 || bk.hasDiscLunch || bk.hasDiscClosing) {
          const normKey = bk.bankName.trim().replace(/\s+/g, ' ').toLowerCase();
          const existingKey = Array.from(acc.bankByName.keys()).find(
            (k) => k.trim().replace(/\s+/g, ' ').toLowerCase() === normKey,
          );
          const mapKey = existingKey ?? bk.bankName;
          const prev = acc.bankByName.get(mapKey) ?? { amount: 0, cover: 0 };
          acc.bankByName.set(mapKey, {
            amount: prev.amount + bk.discClosing,
            cover: prev.cover + bk.coverClosing,
          });
        }
      }
      acc.discBackup += discBreakdown.backupDiscountTotal;
      for (const bItem of discBreakdown.backupDiscounts) {
        if (bItem.closing > 0 || bItem.hasLunch || bItem.hasClosing) {
          const normKey = bItem.name.trim().replace(/\s+/g, ' ').toLowerCase();
          const existingKey = Array.from(acc.backupByName.keys()).find(
            (k) => k.trim().replace(/\s+/g, ' ').toLowerCase() === normKey,
          );
          const mapKey = existingKey ?? bItem.name;
          acc.backupByName.set(
            mapKey,
            (acc.backupByName.get(mapKey) ?? 0) + bItem.closing,
          );
        }
      }
      acc.grab += grab;
      acc.gofood += gofood;
      acc.takeaway += takeaway;
      acc.pattyCash += parseNumericInput(vals[7]);
    } else if (rec.menu === 'pettyCash') {
      const nominal = parseNumericInput(rec.vals?.[2]);
      acc.pattyMtdExp += nominal;
      if (isToday) acc.pattyTodayExp += nominal;
    } else if (rec.menu === 'googleReview' && rec.matrix?.values) {
      for (const row of rec.matrix.values) {
        for (let ci = 0; ci < 5; ci++) {
          const count = Number(row[ci] ?? 0);
          if (count > 0) {
            acc.grMtdStarSum += count * grStars[ci];
            acc.grMtdCount += count;
            if (isToday) {
              acc.grTodayStarSum += count * grStars[ci];
              acc.grTodayCount += count;
            }
          }
        }
      }
    } else if (rec.menu === 'gsi' && rec.matrix?.values) {
      for (const row of rec.matrix.values) {
        for (let ci = 0; ci < 4; ci++) {
          const count = Number(row[ci] ?? 0);
          if (count > 0) {
            acc.gsiMtdWeighted += count * gsiWeights[ci];
            acc.gsiMtdResp += count;
            if (isToday) {
              acc.gsiTodayWeighted += count * gsiWeights[ci];
              acc.gsiTodayResp += count;
            }
          }
        }
      }
    } else if (rec.menu === 'cityLedger') {
      const nominal = getSpecialMenuRecordNominal(rec, menuPriceLookup);
      acc.cityLedgerCount += 1;
      acc.cityLedgerMtd += nominal;
      if (isToday) acc.cityLedgerToday += nominal;
    } else if (rec.menu === 'complimentary') {
      const nominal = getSpecialMenuRecordNominal(rec, menuPriceLookup);
      acc.complimentaryCount += 1;
      acc.complimentaryMtd += nominal;
      if (isToday) acc.complimentaryToday += nominal;
    } else if (rec.menu === 'customerSatisfaction') {
      acc.csBillSum += getSpecialMenuRecordNominal(rec, menuPriceLookup);
    }

    accByOutlet.set(outletKey, acc);
  }

  const pattyBudgetCap =
    period === 'tahunan' ? BUDGET_PATTY_CASH * 12 : BUDGET_PATTY_CASH;
  void budgetPattyCash;

  const cards = targetOutlets.map((name) => {
    const budgetInfo = getOutletBudgetSummary(name, effectiveTodayDate);
    const periodBudget =
      period === 'harian'
        ? budgetInfo.todayTarget
        : period === 'mingguan'
          ? budgetInfo.todayTarget * 7
          : period === 'tahunan'
            ? budgetInfo.mtdBudget * 12
            : budgetInfo.mtdBudget;

    const acc = accByOutlet.get(name) ?? createEmptyAcc();
    const perf =
      periodBudget > 0 ? Math.round((acc.mtdRev / periodBudget) * 100) : 0;
    const avgCheck =
      acc.totalCover > 0 ? Math.round(acc.mtdRev / acc.totalCover) : 0;
    const resolvedSatisfaction =
      acc.csBillSum > 0 ? acc.csBillSum : acc.discSatisfaction;
    const discTotal =
      acc.discCeo +
      acc.discInvestor +
      acc.discMega +
      acc.discDBS +
      acc.discMember +
      resolvedSatisfaction +
      acc.discBank +
      acc.discBackup;
    const investorBreakdown = Array.from(acc.investorByName.entries()).map(
      ([label, amount]) => ({ name: label, amount }),
    );
    const bankBreakdown = Array.from(acc.bankByName.entries()).map(
      ([label, info]) => ({ name: label, amount: info.amount, cover: info.cover }),
    );
    const backupBreakdown = Array.from(acc.backupByName.entries()).map(
      ([label, amount]) => ({ name: label, amount }),
    );
    const onlineTotal = acc.grab + acc.gofood + acc.takeaway;
    const outletPattyBudget =
      budgetInfo.pattyCashPercent !== null
        ? Math.round(acc.mtdRev * (budgetInfo.pattyCashPercent / 100))
        : pattyBudgetCap;
    const pattyRemaining = outletPattyBudget - acc.pattyMtdExp;

    const grTodayRating =
      acc.grTodayCount > 0 ? acc.grTodayStarSum / acc.grTodayCount : null;
    const grMtdRating =
      acc.grMtdCount > 0 ? acc.grMtdStarSum / acc.grMtdCount : null;
    const gsiTodayScore =
      acc.gsiTodayResp > 0 ? acc.gsiTodayWeighted / acc.gsiTodayResp : null;
    const gsiMtdScore =
      acc.gsiMtdResp > 0 ? acc.gsiMtdWeighted / acc.gsiMtdResp : null;

    const outletProjection = computeRevenueExtraProjection(
      acc.dailyRecords,
      forecastRefDate,
      dateRange,
    );
    const forecastRemaining = outletProjection.forecastRemaining;
    const forecastProjected = outletProjection.projected;

    return {
      name,
      mtdBudget: budgetInfo.mtdBudget,
      periodBudget,
      todayTarget: budgetInfo.todayTarget,
      mtdRev: acc.mtdRev,
      sisaHari: outletProjection.sisaHari,
      weekdaySisa: outletProjection.weekdaySisa,
      weekendSisa: outletProjection.weekendSisa,
      monthWeekdayCount: outletProjection.monthWeekdayCount,
      monthWeekendCount: outletProjection.monthWeekendCount,
      avgWeekday: outletProjection.avgWeekday,
      avgWeekend: outletProjection.avgWeekend,
      forecastRemaining,
      forecastProjected,
      perf,
      lunchCover: acc.lunchCover,
      dinnerCover: acc.dinnerCover,
      totalCover: acc.totalCover,
      avgCheck,
      discCeo: acc.discCeo,
      discInvestor: acc.discInvestor,
      investorBreakdown,
      discMega: acc.discMega,
      discDBS: acc.discDBS,
      discMember: acc.discMember,
      discSatisfaction: resolvedSatisfaction,
      discBank: acc.discBank,
      bankBreakdown,
      discBackup: acc.discBackup,
      backupBreakdown,
      discTotal,
      grab: acc.grab,
      gofood: acc.gofood,
      takeaway: acc.takeaway,
      onlineTotal,
      pattyCash: acc.pattyCash,
      pattyCashPercent: budgetInfo.pattyCashPercent,
      pattyBudget: outletPattyBudget,
      pattyTodayExp: acc.pattyTodayExp,
      pattyMtdExp: acc.pattyMtdExp,
      pattyRemaining,
      grTodayStarSum: acc.grTodayStarSum,
      grTodayCount: acc.grTodayCount,
      grTodayRating,
      grMtdStarSum: acc.grMtdStarSum,
      grMtdCount: acc.grMtdCount,
      grMtdRating,
      gsiTodayWeighted: acc.gsiTodayWeighted,
      gsiTodayResp: acc.gsiTodayResp,
      gsiTodayScore,
      gsiMtdWeighted: acc.gsiMtdWeighted,
      gsiMtdResp: acc.gsiMtdResp,
      gsiMtdScore,
      cityLedgerCount: acc.cityLedgerCount,
      cityLedgerToday: acc.cityLedgerToday,
      cityLedgerMtd: acc.cityLedgerMtd,
      complimentaryCount: acc.complimentaryCount,
      complimentaryToday: acc.complimentaryToday,
      complimentaryMtd: acc.complimentaryMtd,
    };
  });

  const totalBudget = cards.reduce((s, r) => s + r.periodBudget, 0);
  const totalTarget = cards.reduce((s, r) => s + r.todayTarget, 0);
  const totalRev = cards.reduce((s, r) => s + r.mtdRev, 0);
  const totalForecastRemaining = cards.reduce(
    (s, r) => s + r.forecastRemaining,
    0,
  );
  const totalForecastProjected = cards.reduce(
    (s, r) => s + r.forecastProjected,
    0,
  );
  const totalPerf =
    totalBudget > 0 ? Math.round((totalRev / totalBudget) * 100) : 0;

  const totalLunchCover = cards.reduce((s, r) => s + r.lunchCover, 0);
  const totalDinnerCover = cards.reduce((s, r) => s + r.dinnerCover, 0);
  const totalCover = cards.reduce((s, r) => s + r.totalCover, 0);
  const totalAvgCheck =
    totalCover > 0 ? Math.round(totalRev / totalCover) : 0;

  const totalDiscCeo = cards.reduce((s, r) => s + r.discCeo, 0);
  const totalDiscInvestor = cards.reduce((s, r) => s + r.discInvestor, 0);
  const totalDiscMega = cards.reduce((s, r) => s + r.discMega, 0);
  const totalDiscDBS = cards.reduce((s, r) => s + r.discDBS, 0);
  const totalDiscMember = cards.reduce((s, r) => s + r.discMember, 0);
  const totalDiscSatisfaction = cards.reduce(
    (s, r) => s + r.discSatisfaction,
    0,
  );
  const totalDiscBank = cards.reduce((s, r) => s + r.discBank, 0);
  const totalDiscBackup = cards.reduce((s, r) => s + r.discBackup, 0);
  const totalDiscAll = cards.reduce((s, r) => s + r.discTotal, 0);

  const totalGrab = cards.reduce((s, r) => s + r.grab, 0);
  const totalGofood = cards.reduce((s, r) => s + r.gofood, 0);
  const totalTakeaway = cards.reduce((s, r) => s + r.takeaway, 0);
  const totalOnlineAll = cards.reduce((s, r) => s + r.onlineTotal, 0);

  const totalPattyCash = cards.reduce((s, r) => s + r.pattyCash, 0);
  const totalPattyBudget = cards.reduce((s, r) => s + r.pattyBudget, 0);
  const totalPattyTodayExp = cards.reduce((s, r) => s + r.pattyTodayExp, 0);
  const totalPattyMtdExp = cards.reduce((s, r) => s + r.pattyMtdExp, 0);
  const totalPattyRemaining = totalPattyBudget - totalPattyMtdExp;

  const totalGrTodayStarSum = cards.reduce((s, r) => s + r.grTodayStarSum, 0);
  const totalGrTodayCount = cards.reduce((s, r) => s + r.grTodayCount, 0);
  const totalGrTodayRating =
    totalGrTodayCount > 0 ? totalGrTodayStarSum / totalGrTodayCount : null;
  const totalGrMtdStarSum = cards.reduce((s, r) => s + r.grMtdStarSum, 0);
  const totalGrMtdCount = cards.reduce((s, r) => s + r.grMtdCount, 0);
  const totalGrMtdRating =
    totalGrMtdCount > 0 ? totalGrMtdStarSum / totalGrMtdCount : null;

  const totalGsiTodayWeighted = cards.reduce(
    (s, r) => s + r.gsiTodayWeighted,
    0,
  );
  const totalGsiTodayResp = cards.reduce((s, r) => s + r.gsiTodayResp, 0);
  const totalGsiTodayScore =
    totalGsiTodayResp > 0 ? totalGsiTodayWeighted / totalGsiTodayResp : null;
  const totalGsiMtdWeighted = cards.reduce((s, r) => s + r.gsiMtdWeighted, 0);
  const totalGsiMtdResp = cards.reduce((s, r) => s + r.gsiMtdResp, 0);
  const totalGsiMtdScore =
    totalGsiMtdResp > 0 ? totalGsiMtdWeighted / totalGsiMtdResp : null;

  const totalCityLedgerCount = cards.reduce(
    (s, r) => s + r.cityLedgerCount,
    0,
  );
  const totalCityLedgerToday = cards.reduce(
    (s, r) => s + r.cityLedgerToday,
    0,
  );
  const totalCityLedgerMtd = cards.reduce((s, r) => s + r.cityLedgerMtd, 0);

  const totalComplimentaryCount = cards.reduce(
    (s, r) => s + r.complimentaryCount,
    0,
  );
  const totalComplimentaryToday = cards.reduce(
    (s, r) => s + r.complimentaryToday,
    0,
  );
  const totalComplimentaryMtd = cards.reduce(
    (s, r) => s + r.complimentaryMtd,
    0,
  );

  return {
    cards,
    totals: {
      totalBudget,
      totalTarget,
      totalRev,
      sisaHari,
      totalForecastRemaining,
      totalForecastProjected,
      totalPerf,
      totalLunchCover,
      totalDinnerCover,
      totalCover,
      totalAvgCheck,
      totalDiscCeo,
      totalDiscInvestor,
      totalDiscMega,
      totalDiscDBS,
      totalDiscMember,
      totalDiscSatisfaction,
      totalDiscBank,
      totalDiscBackup,
      totalDiscAll,
      totalGrab,
      totalGofood,
      totalTakeaway,
      totalOnlineAll,
      totalPattyCash,
      totalPattyBudget,
      totalPattyTodayExp,
      totalPattyMtdExp,
      totalPattyRemaining,
      totalGrTodayCount,
      totalGrTodayRating,
      totalGrMtdCount,
      totalGrMtdRating,
      totalGsiTodayResp,
      totalGsiTodayScore,
      totalGsiMtdResp,
      totalGsiMtdScore,
      totalCityLedgerCount,
      totalCityLedgerToday,
      totalCityLedgerMtd,
      totalComplimentaryCount,
      totalComplimentaryToday,
      totalComplimentaryMtd,
    },
  };
}

export function computeRecapSubjectSummary(
  records: SubmissionRecord[],
  selectedOutlet: string,
  period: EyeReportPeriod,
  now: Date = new Date(),
  dateRange?: ReportDateRange | null,
) {
  const grCounts = GR_ROWS.map(() => GR_COLS.map(() => 0));
  const gsiCounts = GSI_ROWS.map(() => GSI_COLS.map(() => 0));
  const grStars = [5, 4, 3, 2, 1];
  const gsiWeights = [100, 75, 50, 25];

  for (const rec of records) {
    if (dateRange) {
      if (!matchesReportDateRange(rec.date, dateRange)) continue;
    } else if (!matchesReportPeriod(rec.date, period, now)) {
      continue;
    }
    if (selectedOutlet !== 'ALL' && rec.outlet?.trim() !== selectedOutlet) {
      continue;
    }
    if (rec.menu === 'googleReview' && rec.matrix?.values) {
      GR_ROWS.forEach((_, ri) => {
        GR_COLS.forEach((__, ci) => {
          const val = Number(rec.matrix!.values[ri]?.[ci] ?? 0);
          if (val > 0) grCounts[ri][ci] += val;
        });
      });
    } else if (rec.menu === 'gsi' && rec.matrix?.values) {
      GSI_ROWS.forEach((_, ri) => {
        GSI_COLS.forEach((__, ci) => {
          const val = Number(rec.matrix!.values[ri]?.[ci] ?? 0);
          if (val > 0) gsiCounts[ri][ci] += val;
        });
      });
    }
  }

  const grRows = GR_ROWS.map((subject, ri) => {
    const cols = grCounts[ri];
    const total = cols.reduce((s, v) => s + v, 0);
    const starSum = cols.reduce((s, v, ci) => s + v * grStars[ci], 0);
    const avg = total > 0 ? starSum / total : null;
    return { subject, cols, total, avg };
  });

  const grColTotals = GR_COLS.map((_, ci) =>
    grRows.reduce((s, r) => s + r.cols[ci], 0),
  );
  const grGrandTotal = grColTotals.reduce((s, v) => s + v, 0);
  const grGrandStarSum = grColTotals.reduce(
    (s, v, ci) => s + v * grStars[ci],
    0,
  );
  const grGrandAvg = grGrandTotal > 0 ? grGrandStarSum / grGrandTotal : null;

  const gsiRows = GSI_ROWS.map((subject, ri) => {
    const cols = gsiCounts[ri];
    const resp = cols.slice(0, 4).reduce((s, v) => s + v, 0);
    const weighted = cols
      .slice(0, 4)
      .reduce((s, v, ci) => s + v * gsiWeights[ci], 0);
    const score = resp > 0 ? weighted / resp : null;
    return { subject, cols, resp, score };
  });

  const gsiColTotals = GSI_COLS.map((_, ci) =>
    gsiRows.reduce((s, r) => s + r.cols[ci], 0),
  );
  const gsiPointWeights = [4, 3, 2, 1];
  const gsiGrandRawResp = gsiColTotals.slice(0, 4).reduce((s, v) => s + v, 0);
  const gsiGrandPoints = gsiColTotals
    .slice(0, 4)
    .reduce((s, v, ci) => s + v * gsiPointWeights[ci], 0);
  const gsiGrandResp =
    gsiGrandRawResp > 0 ? Math.round((gsiGrandPoints / 6) * 10) / 10 : 0;
  const gsiGrandWeighted = gsiColTotals
    .slice(0, 4)
    .reduce((s, v, ci) => s + v * gsiWeights[ci], 0);
  const gsiGrandScore =
    gsiGrandRawResp > 0 ? gsiGrandWeighted / gsiGrandRawResp : null;

  return {
    grRows,
    grColTotals,
    grGrandTotal,
    grGrandAvg,
    gsiRows,
    gsiColTotals,
    gsiGrandResp,
    gsiGrandScore,
  };
}

export interface InvestorTxRecord {
  date: string;
  name: string;
  disc?: number;
  harga?: number;
  outlet?: string;
}

export function getTodayInvestorTx(
  outlet?: string,
  todayISO: string = getTodayDateISO(),
): { name: string; disc: number; date: string } | null {
  try {
    const raw = localStorage.getItem('data_investor');
    if (!raw) return null;
    const arr = JSON.parse(raw) as InvestorTxRecord[];
    if (!Array.isArray(arr)) return null;
    const todayTx = arr.filter((x) => {
      if (!x || x.date !== todayISO) return false;
      const val = Number(x.disc ?? x.harga ?? 0);
      if (!(val > 0)) return false;
      if (outlet && x.outlet && x.outlet !== outlet) return false;
      return true;
    });
    if (todayTx.length === 0) return null;
    const names = Array.from(
      new Set(todayTx.map((x) => (x.name || '').trim()).filter(Boolean)),
    );
    const totalDisc = todayTx.reduce(
      (sum, x) => sum + Number(x.disc ?? x.harga ?? 0),
      0,
    );
    return {
      name: names.join(', '),
      disc: totalDisc,
      date: todayISO,
    };
  } catch {
    return null;
  }
}

export function saveInvestorTx(
  name: string,
  disc: number,
  outlet?: string,
  dateStr?: string,
): void {
  const today = dateStr || getTodayDateISO();
  const trimmedName = (name || '').trim();
  const numericDisc = Number(disc) || 0;
  if (!(numericDisc > 0)) return;
  try {
    const raw = localStorage.getItem('data_investor');
    const arr: InvestorTxRecord[] = raw ? JSON.parse(raw) : [];
    const safeArr = Array.isArray(arr) ? arr : [];
    safeArr.push({
      date: today,
      name: trimmedName,
      disc: numericDisc,
      ...(outlet ? { outlet } : {}),
    });
    localStorage.setItem('data_investor', JSON.stringify(safeArr));
  } catch {
    // Ignore storage write errors
  }
}

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).saveInvestorTx = saveInvestorTx;
}

export interface WaBankDiscountItem {
  bankName: string;
  cover: number;
  discount: number;
  promoDesc?: string;
}

export interface WaLunchData {
  outlet: string;
  dateStr: string;
  revenue: number;
  cover: number;
  avg: number;
  discount: number;
  mtdRevenue: number;
  mtdCover: number;
  mtdAvg: number;
  mtdAvgPerDay: number;
  mtdDiscount: number;
  dineIn: number;
  takeAway: number;
  goFood: number;
  grabFood: number;
  ceoDisc: number;
  investorName: string;
  investorDisc: number;
  investorDate?: string;
  memberCover: number;
  memberDisc: number;
  dbsCover: number;
  dbsRevenue: number;
  megaCover: number;
  megaRevenue: number;
  bankDiscounts?: WaBankDiscountItem[];
  pettyCash: number;
  setor: number;
}

export function formatWaLunchDateStr(dateISO?: string): string {
  const dt =
    dateISO && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)
      ? new Date(
          Number(dateISO.slice(0, 4)),
          Number(dateISO.slice(5, 7)) - 1,
          Number(dateISO.slice(8, 10)),
        )
      : new Date();
  return (
    dt.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }) +
    ' / ' +
    dt.toLocaleDateString('en-GB', { weekday: 'long' })
  );
}

export function buildWaLunchText(d: WaLunchData): string {
  const fmt = (n: number) => 'Rp. ' + Math.round(n || 0).toLocaleString('id-ID');
  const today = getTodayDateISO();
  const hasInvestor =
    d.investorDisc > 0 && (!d.investorDate || d.investorDate === today);
  const investorBlock = hasInvestor
    ? `\n1. INVESTOR\n* Name : ${d.investorName}\n- Disc. 10% / ${fmt(d.investorDisc)}\n`
    : '';
  const activeBankDiscounts = (d.bankDiscounts ?? []).filter(
    (b) => b.discount > 0,
  );
  const bankDiscountBlock = activeBankDiscounts
    .map(
      (b, idx) =>
        `\n${idx + 3}. *${b.bankName}*${b.promoDesc ? ` - ${b.promoDesc}` : ''}\n* *Cover* : ${b.cover}\n* *Revenue* : ${fmt(b.discount)}`,
    )
    .join('\n');

  return `*LUNCH - REVENUE REPORT*

*OUTLET* : ${d.outlet}
*DATE/ DAY* :  ${d.dateStr} 

*TODAY'S REVENUE* 
1. *Revenue* : ${fmt(d.revenue)}
2. *Cover* :  ${d.cover} Pax
3. *Average check* : ${fmt(d.avg)}
4. *Discount* : ${fmt(d.discount)}

*MONTH TO DATE REVENUE*
1. *Revenue*: ${fmt(d.mtdRevenue)}
2. *Cover* :  ${d.mtdCover} Pax
3. *Average Check* : ${fmt(d.mtdAvg)}
4. *Average Revenue Per Day* : ${fmt(d.mtdAvgPerDay)}
5. *Total Discount* : ${fmt(d.mtdDiscount)}

*TODAY'S REVENUE BREAKDOWN*
1. Dine In : ${fmt(d.dineIn)}
2. Take Away : ${fmt(d.takeAway)}
3. Go-Food : ${fmt(d.goFood)}
4. GrabFood : ${fmt(d.grabFood)}

*DISCOUNT ENTITLED*
1. CEO / Pak Yudi
* Disc. 10% / ${fmt(d.ceoDisc)}
${investorBlock}
*JUSTUS MEMBERSHIP PROGRAM*
1. *MEMBERSHIP DISC UP TO 10%* exclude Dessert & Beverage - From Monday - Thursday (max. Disc. Rp. 200.000 with min. Purchase Rp. 500.000 ++) 
* Cover : ${d.memberCover}
* Discount : ${fmt(d.memberDisc)}

*BANK PROGRAM* - T&C Applied
1. *Digibank by DBS* - All F&B - JKT/TGR/BKS Disc Rp.150.000 with Min. Purchase Rp.1.250.000
* *Cover* : ${d.dbsCover}
* *Revenue* : ${fmt(d.dbsRevenue)}

2. *Bank MEGA* - All F&B Disc. 15% Min. Purchase Rp.650.000 (Max. Disc Rp.150.000)
* *Cover* : ${d.megaCover}
* *Revenue* : ${fmt(d.megaRevenue)}${bankDiscountBlock ? `\n${bankDiscountBlock}` : ''}

*CASHIER*
* *Petty Cash* : ${fmt(d.pettyCash)}
* *Setor Tunai Bank BCA* : ${fmt(d.setor)}


*Best Regards & Thank you*`;
}

export interface WaClosingData extends WaLunchData {
  investorDate?: string;
  inputNonFood?: string;
}

export function buildWaClosingText(d: WaClosingData): string {
  const fmt = (n: number) => 'Rp. ' + Math.round(n || 0).toLocaleString('id-ID');
  const today = getTodayDateISO();
  const hasInvestor =
    d.investorDisc > 0 && (!d.investorDate || d.investorDate === today);
  const investorBlock = hasInvestor
    ? `\n1. *INVESTOR*\n* *Name* : ${d.investorName}\n- Disc. 10% / ${fmt(d.investorDisc)}\n`
    : '';
  const activeBankDiscounts = (d.bankDiscounts ?? []).filter(
    (b) => b.discount > 0,
  );
  const bankDiscountBlock = activeBankDiscounts
    .map(
      (b, idx) =>
        `\n${idx + 3}. *${b.bankName}*${b.promoDesc ? ` - ${b.promoDesc}` : ''}\n* *Cover* : ${b.cover}\n* *Revenue* : ${fmt(b.discount)}`,
    )
    .join('\n');

  return `*CLOSING - REVENUE REPORT*

*OUTLET* : ${d.outlet}
*DATE/ DAY*:  ${d.dateStr} 

*TODAY'S REVENUE* 
1. *Revenue* : ${fmt(d.revenue)}
2. *Cover* :  ${d.cover} Pax
3. *Average Check* : ${fmt(d.avg)}
4. *Discount* : ${fmt(d.discount)}

*MONTH TO DATE REVENUE*
1. *Revenue*: ${fmt(d.mtdRevenue)}
2. *Cover* :  ${d.mtdCover} Pax
3. *Average Check* : ${fmt(d.mtdAvg)} 
4. *Average Revenue per Day* : ${fmt(d.mtdAvgPerDay)} 
5. *Total Discount* : ${fmt(d.mtdDiscount)} 

*TODAY'S REVENUE BREAKDOWN*
1. Dine In : ${fmt(d.dineIn)}
2. Take Away : ${fmt(d.takeAway)}
3. Go-Food : ${fmt(d.goFood)}
4. GrabFood : ${fmt(d.grabFood)}

*DISCOUNT ENTITLED*
1. *CEO* / Pak Yudi
* Disc. 10% / ${fmt(d.ceoDisc)}
${investorBlock}
*JUSTUS MEMBERSHIP PROGRAM*
1. *MEMBERSHIP DISC UP TO 10%* exclude Dessert & Beverage - From Monday - Thursday (max. Disc. Rp. 200.000 with min. Purchase Rp. 500.000 ++) 
* Cover : ${d.memberCover}
* Discount : ${fmt(d.memberDisc)}

*BANK PROGRAM* - T&C Applied
1. *Digibank by DBS* - All F&B - JKT/TGR/BKS Disc Rp.150.000 with Min. Purchase Rp.1.250.000
* *Cover* : ${d.dbsCover}
* *Revenue* : ${fmt(d.dbsRevenue)}

2. *Bank MEGA* - All F&B Disc. 15% Min. Purchase Rp.650.000 (Max. Disc Rp.150.000)
* *Cover* : ${d.megaCover}
* *Revenue* : ${fmt(d.megaRevenue)}${bankDiscountBlock ? `\n${bankDiscountBlock}` : ''}

*CASHIER*
* *Petty Cash* : ${fmt(d.pettyCash)}
* *Setor Tunai Bank BCA* : ${fmt(d.setor)}
* *Input Non Food* : ${d.inputNonFood?.trim() || '-'}


*Best Regards & Thank you*`;
}

