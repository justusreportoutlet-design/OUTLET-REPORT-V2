import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  CreditCard,
  FileText,
  Moon,
  Plus,
  Receipt,
  Settings2,
  Smile,
  Sun,
  Tag,
  Trash2,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BACKUP_DISCOUNT_OPTIONS,
  BACKUP_DISCOUNT_OTHER_OPTION,
  BACKUP_DISCOUNT_VAL_INDEX,
  BANK_DISCOUNT_VAL_INDEX,
  CEO_RECIPIENT_VAL_INDEX,
  EXTRA_INVESTOR_DISCOUNT_VAL_INDEX,
  buildWaClosingText,
  buildWaLunchText,
  computeBackupDiscountTotals,
  computeBankDiscountTotals,
  computeExtraInvestorDiscountTotals,
  formatRupiah,
  formatWaLunchDateStr,
  getCustomerSatisfactionBillTotals,
  getTodayDateISO,
  getTodayInvestorTx,
  loadAllSubmissions,
  normalizeBackupDiscountName,
  normalizeBankDiscountName,
  parseBackupDiscounts,
  parseBankDiscounts,
  parseCeoRecipientInfo,
  parseExtraInvestorDiscounts,
  parseNumericInput,
  type BackupDiscountEntry,
  type BankDiscountEntry,
  type ExtraInvestorDiscountEntry,
} from '../utils/analytics';
import {
  getDailyTargetForDate,
  loadMtdBudgetForDailyRevenue,
  type MtdBudgetPeriodData,
} from '../utils/mtdBudgetPeriod';

interface DailyRevenueFormFieldsProps {
  values: string[];
  outlet: string;
  date: string;
  onChange: (idx: number, val: string) => void;
}

interface InvestorNamesCache {
  period: string;
  inv1: string;
  inv2: string;
  inv3: string;
  bank1: string;
  bank2: string;
}

interface PromoControlConfig {
  dbsActive: boolean;
  dbsDesc: string;
  megaActive: boolean;
  megaDesc: string;
  bankActive: boolean;
  bankDesc: string;
}

const DEFAULT_PROMO_CONTROL: PromoControlConfig = {
  dbsActive: true,
  dbsDesc: '30% All Day, Disc Rp 100.000 with Min. Purchase Rp 1.200.000',
  megaActive: true,
  megaDesc: '30% All Day, 30% Disc. Min. Purchase Rp 600.000 Max. Disc Rp 150.000',
  bankActive: true,
  bankDesc: 'All F&B - T&C Applied (Atur di Outlet Control)',
};

function loadPromoControl(): PromoControlConfig {
  try {
    const raw = localStorage.getItem('mb_outlet_control');
    if (!raw) return DEFAULT_PROMO_CONTROL;
    const parsed = JSON.parse(raw) as Partial<PromoControlConfig>;
    return {
      dbsActive: parsed.dbsActive ?? true,
      dbsDesc: parsed.dbsDesc || DEFAULT_PROMO_CONTROL.dbsDesc,
      megaActive: parsed.megaActive ?? true,
      megaDesc: parsed.megaDesc || DEFAULT_PROMO_CONTROL.megaDesc,
      bankActive: parsed.bankActive ?? true,
      bankDesc: parsed.bankDesc || DEFAULT_PROMO_CONTROL.bankDesc,
    };
  } catch {
    return DEFAULT_PROMO_CONTROL;
  }
}

function savePromoControl(config: PromoControlConfig): void {
  try {
    localStorage.setItem('mb_outlet_control', JSON.stringify(config));
  } catch {
    // Ignore storage write errors
  }
}

export function getCurrentInvestorPeriod(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function loadMonthlyInvestorNames(): InvestorNamesCache {
  const period = getCurrentInvestorPeriod();
  const fallback: InvestorNamesCache = {
    period,
    inv1: 'Investor 1',
    inv2: 'Investor 2',
    inv3: 'Investor 3',
    bank1: 'BANK MEGA',
    bank2: 'DIGIBANK BY DBS',
  };
  try {
    const raw =
      sessionStorage.getItem('investor_names_session') ||
      localStorage.getItem('investor_names');
    if (!raw) {
      localStorage.setItem('investor_names', JSON.stringify(fallback));
      sessionStorage.setItem('investor_names_session', JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<InvestorNamesCache>;
    if (!parsed || parsed.period !== period) {
      localStorage.setItem('investor_names', JSON.stringify(fallback));
      sessionStorage.setItem('investor_names_session', JSON.stringify(fallback));
      return fallback;
    }
    const normalized: InvestorNamesCache = {
      period,
      inv1: parsed.inv1 || 'Investor 1',
      inv2: parsed.inv2 || 'Investor 2',
      inv3: parsed.inv3 || 'Investor 3',
      bank1: parsed.bank1 || 'BANK MEGA',
      bank2: parsed.bank2 || 'DIGIBANK BY DBS',
    };
    sessionStorage.setItem('investor_names_session', JSON.stringify(normalized));
    return normalized;
  } catch {
    return fallback;
  }
}

const DEFAULT_INVESTOR_NAMES: Record<'inv1' | 'inv2' | 'inv3', string> = {
  inv1: 'Investor 1',
  inv2: 'Investor 2',
  inv3: 'Investor 3',
};

export function isInvestorNameLocked(key: 'inv1' | 'inv2' | 'inv3'): boolean {
  const current = loadMonthlyInvestorNames();
  const saved = current[key]?.trim();
  return Boolean(saved && saved !== DEFAULT_INVESTOR_NAMES[key]);
}

export function saveMonthlyInvestorName(
  key: 'inv1' | 'inv2' | 'inv3' | 'bank1' | 'bank2',
  val: string,
): void {
  const current = loadMonthlyInvestorNames();
  if (
    (key === 'inv1' || key === 'inv2' || key === 'inv3') &&
    current[key] &&
    current[key] !== DEFAULT_INVESTOR_NAMES[key]
  ) {
    return;
  }
  const trimmed = val.trim();
  if (!trimmed) return;
  const next: InvestorNamesCache = {
    ...current,
    [key]: trimmed,
  };
  try {
    localStorage.setItem('investor_names', JSON.stringify(next));
    sessionStorage.setItem('investor_names_session', JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

export function createInitialDailyRevenueValues(
  count: number,
  dateStr?: string,
  outlet?: string,
): string[] {
  const arr = Array.from({ length: count }, () => '');
  const mtdPeriod = loadMtdBudgetForDailyRevenue(outlet);
  if (count > 0) arr[0] = getDailyTargetForDate(mtdPeriod, dateStr);
  if (count > 7) {
    arr[7] = '1500000'; // Default Patty Cash Rp 1.500.000
  }
  if (count > 10) arr[10] = mtdPeriod.mtdBudget;
  const names = loadMonthlyInvestorNames();
  if (count > 30) arr[30] = names.inv1;
  if (count > 35) arr[35] = names.inv2;
  if (count > 40) arr[40] = names.inv3;
  if (count > 51) {
    const { todayBill } = getCustomerSatisfactionBillTotals(
      loadAllSubmissions(),
      dateStr,
      outlet,
    );
    arr[51] = String(todayBill);
  }
  if (count > 58) arr[58] = names.bank2;
  if (count > 66) arr[66] = names.bank1;
  return arr;
}

export function recomputeDailyRevenueValues(
  next: string[],
  dateStr?: string,
  outlet?: string,
): string[] {
  const updated = [...next];
  const mtdPeriod = loadMtdBudgetForDailyRevenue(outlet);
  if (updated.length > 0) updated[0] = getDailyTargetForDate(mtdPeriod, dateStr);
  if (updated.length > 10) updated[10] = mtdPeriod.mtdBudget;
  if (updated.length > 51) {
    const { todayBill } = getCustomerSatisfactionBillTotals(
      loadAllSubmissions(),
      dateStr,
      outlet,
    );
    updated[51] = String(todayBill);
  }
  const autoDinner = (lunch: number, closing: number) => Math.max(0, closing - lunch);

  // 1. Lunch vs Closing -> Dinner Auto
  const lunchRev = parseNumericInput(updated[1]);
  const closingRev = parseNumericInput(updated[11]);
  const hasClosingRev = (updated[11] ?? '').trim() !== '';
  updated[4] = hasClosingRev ? String(autoDinner(lunchRev, closingRev)) : '';

  const lunchPax = parseNumericInput(updated[2]);
  const closingPax = parseNumericInput(updated[12]);
  const hasClosingPax = (updated[12] ?? '').trim() !== '';
  updated[5] = hasClosingPax ? String(autoDinner(lunchPax, closingPax)) : '';

  // 1b. Online Food & Take Away (Input Lunch + Closing -> Dinner Auto)
  const grabLunch = parseNumericInput(updated[14]);
  const gofoodLunch = parseNumericInput(updated[15]);
  const taLunch = parseNumericInput(updated[16]);

  const grabClosing = parseNumericInput(updated[74]);
  const gofoodClosing = parseNumericInput(updated[75]);
  const taClosing = parseNumericInput(updated[76]);

  updated[17] =
    (updated[74] ?? '').trim() !== ''
      ? String(autoDinner(grabLunch, grabClosing))
      : '';
  updated[18] =
    (updated[75] ?? '').trim() !== ''
      ? String(autoDinner(gofoodLunch, gofoodClosing))
      : '';
  updated[19] =
    (updated[76] ?? '').trim() !== '' ? String(autoDinner(taLunch, taClosing)) : '';

  // 2. Entitle Discount Dinner Auto (CEO & Investor 1..3: Dinner = Closing - Lunch)
  const ceoLunch = parseNumericInput(updated[27]);
  const ceoClosing = parseNumericInput(updated[29]);
  updated[28] =
    (updated[29] ?? '').trim() !== '' ? String(autoDinner(ceoLunch, ceoClosing)) : '';

  const inv1Lunch = parseNumericInput(updated[32]);
  const inv1Closing = parseNumericInput(updated[34]);
  updated[33] =
    (updated[34] ?? '').trim() !== ''
      ? String(autoDinner(inv1Lunch, inv1Closing))
      : '';

  const inv2Lunch = parseNumericInput(updated[37]);
  const inv2Closing = parseNumericInput(updated[39]);
  updated[38] =
    (updated[39] ?? '').trim() !== ''
      ? String(autoDinner(inv2Lunch, inv2Closing))
      : '';

  const inv3Lunch = parseNumericInput(updated[42]);
  const inv3Closing = parseNumericInput(updated[44]);
  updated[43] =
    (updated[44] ?? '').trim() !== ''
      ? String(autoDinner(inv3Lunch, inv3Closing))
      : '';

  // 3. Membership Justus & Banking Programs (DBS & Bank Mega) Dinner Auto
  const justusCoverLunch = parseNumericInput(updated[52]);
  const justusCoverClosing = parseNumericInput(updated[54]);
  updated[53] =
    (updated[54] ?? '').trim() !== ''
      ? String(autoDinner(justusCoverLunch, justusCoverClosing))
      : '';

  const justusRevLunch = parseNumericInput(updated[55]);
  const justusRevClosing = parseNumericInput(updated[57]);
  updated[56] =
    (updated[57] ?? '').trim() !== ''
      ? String(autoDinner(justusRevLunch, justusRevClosing))
      : '';

  const dbsCoverLunch = parseNumericInput(updated[59]);
  const dbsCoverClosing = parseNumericInput(updated[61]);
  updated[60] =
    (updated[61] ?? '').trim() !== ''
      ? String(autoDinner(dbsCoverLunch, dbsCoverClosing))
      : '';

  const dbsRevLunch = parseNumericInput(updated[62]);
  const dbsRevClosing = parseNumericInput(updated[64]);
  updated[63] =
    (updated[64] ?? '').trim() !== ''
      ? String(autoDinner(dbsRevLunch, dbsRevClosing))
      : '';
  const dbsCustom = parseNumericInput(updated[65]);

  const megaCoverLunch = parseNumericInput(updated[67]);
  const megaCoverClosing = parseNumericInput(updated[69]);
  updated[68] =
    (updated[69] ?? '').trim() !== ''
      ? String(autoDinner(megaCoverLunch, megaCoverClosing))
      : '';

  const megaRevLunch = parseNumericInput(updated[70]);
  const megaRevClosing = parseNumericInput(updated[72]);
  updated[71] =
    (updated[72] ?? '').trim() !== ''
      ? String(autoDinner(megaRevLunch, megaRevClosing))
      : '';
  const megaCustom = parseNumericInput(updated[73]);

  // 4. Discounts Auto (CEO + Investor 1..3 + Justus + DBS + Mega + Custom + Discount Bank + Cadangan)
  const resolveClosingDisc = (lunch: number, closingRaw: string | undefined) =>
    closingRaw !== undefined && closingRaw.trim() !== ''
      ? parseNumericInput(closingRaw)
      : lunch;

  const bankTotals = computeBankDiscountTotals(updated[BANK_DISCOUNT_VAL_INDEX]);
  const backupTotals = computeBackupDiscountTotals(
    updated[BACKUP_DISCOUNT_VAL_INDEX],
  );
  const extraInvTotals = computeExtraInvestorDiscountTotals(
    updated[EXTRA_INVESTOR_DISCOUNT_VAL_INDEX],
  );
  const satisfactionDisc =
    updated.length > 51 ? parseNumericInput(updated[51]) : 0;
  const hasAnyLunchDisc =
    [27, 32, 37, 42, 55, 62, 65, 70, 73].some(
      (idx) => (updated[idx] ?? '').trim() !== '',
    ) ||
    bankTotals.hasLunchInput ||
    backupTotals.hasLunchInput ||
    extraInvTotals.hasLunchInput;
  const hasAnyClosingDisc =
    [29, 34, 39, 44, 57, 64, 65, 72, 73].some(
      (idx) => (updated[idx] ?? '').trim() !== '',
    ) ||
    bankTotals.hasClosingInput ||
    backupTotals.hasClosingInput ||
    extraInvTotals.hasClosingInput ||
    satisfactionDisc > 0;

  const lunchDisc =
    ceoLunch +
    inv1Lunch +
    inv2Lunch +
    inv3Lunch +
    extraInvTotals.lunchTotal +
    justusRevLunch +
    dbsRevLunch +
    megaRevLunch +
    dbsCustom +
    megaCustom +
    bankTotals.lunchTotal +
    backupTotals.lunchTotal;
  const closingDisc =
    resolveClosingDisc(ceoLunch, updated[29]) +
    resolveClosingDisc(inv1Lunch, updated[34]) +
    resolveClosingDisc(inv2Lunch, updated[39]) +
    resolveClosingDisc(inv3Lunch, updated[44]) +
    extraInvTotals.closingTotal +
    resolveClosingDisc(justusRevLunch, updated[57]) +
    resolveClosingDisc(dbsRevLunch, updated[64]) +
    resolveClosingDisc(megaRevLunch, updated[72]) +
    dbsCustom +
    megaCustom +
    bankTotals.closingTotal +
    backupTotals.closingTotal +
    satisfactionDisc;

  updated[3] = hasAnyLunchDisc ? String(lunchDisc) : '';
  updated[13] = hasAnyClosingDisc ? String(closingDisc) : '';
  updated[6] = hasAnyClosingDisc ? String(Math.max(0, closingDisc - lunchDisc)) : '';

  return updated;
}

const BIG_BOX_CLS =
  'block w-full rounded-[14px] border-2 border-[#EEF2FF] bg-white px-4 py-3.5 text-left transition-colors focus-within:border-[#3B5BDB]';

const BIG_INPUT_CLS =
  'w-full bg-transparent py-1 font-mono text-[22px] font-extrabold outline-none tabular-nums placeholder-slate-300';

const MINI_BOX_CLS =
  'rounded-xl border border-slate-200/80 bg-white p-2.5 text-center transition-colors focus-within:border-[#3B5BDB]';

const MINI_FROZEN_BOX_CLS =
  'pointer-events-none rounded-xl border border-indigo-200/70 bg-[#EEF2FF] p-2.5 text-center';

const MINI_INPUT_CLS =
  'mt-0.5 w-full bg-transparent text-center font-mono text-sm font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300';

const MB_CELL_CLS =
  'rounded-[10px] border border-slate-200/80 bg-white p-2 text-center';

const MB_CELL_FROZEN_CLS =
  'rounded-[10px] border border-indigo-200/70 bg-[#EEF2FF] p-2 text-center';

const MB_CELL_INPUT_CLS =
  'w-full bg-transparent py-1 text-center font-mono text-base font-extrabold outline-none tabular-nums placeholder-slate-400';

const INV_INPUT_CLS =
  'min-h-[44px] w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-[#6C3BFF]';

export function DailyRevenueFormFields({
  values,
  outlet,
  date,
  onChange,
}: DailyRevenueFormFieldsProps) {
  const [copiedScope, setCopiedScope] = useState<'lunch' | 'dinner' | 'closing' | null>(
    null,
  );
  const [promoControl, setPromoControl] = useState<PromoControlConfig>(() =>
    loadPromoControl(),
  );
  const [showOutletControl, setShowOutletControl] = useState(false);
  const [lockedInvestors, setLockedInvestors] = useState<
    Record<'inv1' | 'inv2' | 'inv3', boolean>
  >(() => ({
    inv1: isInvestorNameLocked('inv1'),
    inv2: isInvestorNameLocked('inv2'),
    inv3: isInvestorNameLocked('inv3'),
  }));

  const [mtdPeriodData, setMtdPeriodData] = useState<MtdBudgetPeriodData>(() =>
    loadMtdBudgetForDailyRevenue(outlet),
  );
  const [csBillTotals, setCsBillTotals] = useState(() =>
    getCustomerSatisfactionBillTotals(loadAllSubmissions(), date, outlet),
  );

  useEffect(() => {
    const syncMtdBudget = () => {
      const latest = loadMtdBudgetForDailyRevenue(outlet);
      setMtdPeriodData((prev) =>
        JSON.stringify(prev) === JSON.stringify(latest) ? prev : latest,
      );
      const latestCs = getCustomerSatisfactionBillTotals(
        loadAllSubmissions(),
        date,
        outlet,
      );
      setCsBillTotals((prev) =>
        prev.todayBill === latestCs.todayBill && prev.mtdBill === latestCs.mtdBill
          ? prev
          : latestCs,
      );
    };

    syncMtdBudget();
    const intervalId = window.setInterval(syncMtdBudget, 1500);
    window.addEventListener('storage', syncMtdBudget);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', syncMtdBudget);
    };
  }, [outlet, date]);

  useEffect(() => {
    const storedCs = parseNumericInput(values[51]);
    if (storedCs !== csBillTotals.todayBill) {
      onChange(51, String(csBillTotals.todayBill));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [csBillTotals.todayBill, values[51]]);

  // Core values
  const todayTargetValue = getDailyTargetForDate(mtdPeriodData, date);
  const todayTarget = parseNumericInput(todayTargetValue);

  const lunchRev = parseNumericInput(values[1]);
  const lunchPax = parseNumericInput(values[2]);
  const lunchDisc = parseNumericInput(values[3]);

  const dinnerRev = parseNumericInput(values[4]);
  const dinnerPax = parseNumericInput(values[5]);
  const dinnerDisc = parseNumericInput(values[6]);

  const totalRevInput = parseNumericInput(values[11]);
  const totalPaxInput = parseNumericInput(values[12]);
  const totalDisc = parseNumericInput(values[13]);

  const closingRev = totalRevInput > 0 ? totalRevInput : lunchRev + dinnerRev;
  const closingPax = totalPaxInput > 0 ? totalPaxInput : lunchPax + dinnerPax;
  const closingDisc = totalDisc > 0 ? totalDisc : lunchDisc + dinnerDisc;
  const perfPct = todayTarget > 0 ? (closingRev / todayTarget) * 100 : 0;

  // Online Food & Take Away (Lunch + Closing -> Dinner Auto & Totals)
  const grabLunch = parseNumericInput(values[14]);
  const gofoodLunch = parseNumericInput(values[15]);
  const taLunch = parseNumericInput(values[16]);

  const grabDinner = parseNumericInput(values[17]);
  const gofoodDinner = parseNumericInput(values[18]);
  const taDinner = parseNumericInput(values[19]);

  const grabClosingInput = parseNumericInput(values[74]);
  const gofoodClosingInput = parseNumericInput(values[75]);
  const taClosingInput = parseNumericInput(values[76]);

  const totalGrabFood =
    (values[74] ?? '').trim() !== '' ? grabClosingInput : grabLunch + grabDinner;
  const totalGoFood =
    (values[75] ?? '').trim() !== '' ? gofoodClosingInput : gofoodLunch + gofoodDinner;
  const totalTakeAway =
    (values[76] ?? '').trim() !== '' ? taClosingInput : taLunch + taDinner;
  const totalDineIn = Math.max(
    0,
    closingRev - totalGoFood - totalGrabFood - totalTakeAway,
  );

  // Entitle Discount
  const ceoLunch = parseNumericInput(values[27]);
  const ceoDinner = parseNumericInput(values[28]);
  const ceoClosingInput = parseNumericInput(values[29]);
  const ceoClosing = ceoClosingInput > 0 ? ceoClosingInput : Math.round(ceoLunch + ceoDinner);

  const inv1Name = values[30] ?? '';
  const inv1Lunch = parseNumericInput(values[32]);
  const inv1Dinner = parseNumericInput(values[33]);
  const inv1Closing = parseNumericInput(values[34]);

  const inv2Name = values[35] ?? '';
  const inv2Lunch = parseNumericInput(values[37]);
  const inv2Dinner = parseNumericInput(values[38]);
  const inv2Closing = parseNumericInput(values[39]);

  const inv3Name = values[40] ?? '';
  const inv3Lunch = parseNumericInput(values[42]);
  const inv3Dinner = parseNumericInput(values[43]);
  const inv3Closing = parseNumericInput(values[44]);

  // Membership Justus & Banking Programs (DBS & Mega)
  const justusCoverLunch = parseNumericInput(values[52]);
  const justusCoverDinner = parseNumericInput(values[53]);
  const justusCoverClosing = parseNumericInput(values[54]);
  const justusRevLunch = parseNumericInput(values[55]);
  const justusRevDinner = parseNumericInput(values[56]);
  const justusRevClosing = parseNumericInput(values[57]);

  const dbsName = values[58] ?? 'DIGIBANK BY DBS';
  const dbsCoverLunch = parseNumericInput(values[59]);
  const dbsCoverDinner = parseNumericInput(values[60]);
  const dbsCoverClosing = parseNumericInput(values[61]);
  const dbsRevLunch = parseNumericInput(values[62]);
  const dbsRevDinner = parseNumericInput(values[63]);
  const dbsRevClosing = parseNumericInput(values[64]);

  const megaName = values[66] ?? 'BANK MEGA';
  const megaCoverLunch = parseNumericInput(values[67]);
  const megaCoverDinner = parseNumericInput(values[68]);
  const megaCoverClosing = parseNumericInput(values[69]);
  const megaRevLunch = parseNumericInput(values[70]);
  const megaRevDinner = parseNumericInput(values[71]);
  const megaRevClosing = parseNumericInput(values[72]);

  const ceoRecipientInfo = useMemo(
    () => parseCeoRecipientInfo(values[CEO_RECIPIENT_VAL_INDEX]),
    [values[CEO_RECIPIENT_VAL_INDEX]],
  );

  const bankRaw = values[BANK_DISCOUNT_VAL_INDEX];
  const bankEntries = useMemo(() => parseBankDiscounts(bankRaw), [bankRaw]);
  const bankTotals = useMemo(
    () => computeBankDiscountTotals(bankRaw),
    [bankRaw],
  );
  const visibleBankEntries = useMemo<BankDiscountEntry[]>(
    () =>
      bankEntries.length > 0
        ? bankEntries
        : [
            {
              id: 'bank-default-1',
              bankName: '',
              coverLunch: '',
              coverClosing: '',
              discLunch: '',
              discClosing: '',
              customDisc: '',
              promoActive: promoControl.bankActive,
              promoDesc: promoControl.bankDesc,
            },
          ],
    [bankEntries, promoControl.bankActive, promoControl.bankDesc],
  );

  const backupRaw = values[BACKUP_DISCOUNT_VAL_INDEX];
  const backupEntries = useMemo(() => parseBackupDiscounts(backupRaw), [backupRaw]);
  const backupTotals = useMemo(
    () => computeBackupDiscountTotals(backupRaw),
    [backupRaw],
  );

  const extraInvestorRaw = values[EXTRA_INVESTOR_DISCOUNT_VAL_INDEX];
  const extraInvestorEntries = useMemo(
    () => parseExtraInvestorDiscounts(extraInvestorRaw),
    [extraInvestorRaw],
  );
  const extraInvestorTotals = useMemo(
    () => computeExtraInvestorDiscountTotals(extraInvestorRaw),
    [extraInvestorRaw],
  );

  const baseInvestorSlotsFull =
    (inv1Lunch > 0 || inv1Closing > 0 || parseNumericInput(values[31]) > 0) &&
    (inv2Lunch > 0 || inv2Closing > 0 || parseNumericInput(values[36]) > 0) &&
    (inv3Lunch > 0 || inv3Closing > 0 || parseNumericInput(values[41]) > 0);

  const activePromoCount =
    (promoControl.dbsActive ? 1 : 0) +
    (promoControl.megaActive ? 1 : 0) +
    visibleBankEntries.filter(
      (b) => b.promoActive ?? promoControl.bankActive,
    ).length;

  const mtdTopSummary = useMemo(() => {
    const activeDate = date || getTodayDateISO();
    const monthPrefix = activeDate.slice(0, 7);
    const saved = loadAllSubmissions().filter(
      (r) =>
        r.menu === 'dailyRevenue' &&
        r.date?.startsWith(monthPrefix) &&
        (!outlet || r.outlet === outlet),
    );

    let mtdLunchRev = 0;
    let mtdLunchCover = 0;
    let mtdLunchDisc = 0;
    let mtdDinnerRev = 0;
    let mtdDinnerCover = 0;
    let mtdDinnerDisc = 0;
    let waMtdLunchDisc = 0;
    let waMtdDinnerDisc = 0;
    const uniqueDates = new Set<string>();
    let hasActiveDateSaved = false;

    for (const r of saved) {
      if (r.date === activeDate) hasActiveDateSaved = true;
      if (r.date) uniqueDates.add(r.date);
      const vals = r.vals ?? [];
      const lRev = parseNumericInput(vals[1]);
      const lPax = parseNumericInput(vals[2]);
      const lDisc = parseNumericInput(vals[3]);
      const cRev = parseNumericInput(vals[11]);
      const cPax = parseNumericInput(vals[12]);
      const cDisc = parseNumericInput(vals[13]);

      const dRev =
        (vals[4] ?? '').trim() !== ''
          ? parseNumericInput(vals[4])
          : cRev > 0
            ? Math.max(0, cRev - lRev)
            : 0;
      const dPax =
        (vals[5] ?? '').trim() !== ''
          ? parseNumericInput(vals[5])
          : cPax > 0
            ? Math.max(0, cPax - lPax)
            : 0;
      const dDisc =
        (vals[6] ?? '').trim() !== ''
          ? parseNumericInput(vals[6])
          : cDisc > 0
            ? Math.max(0, cDisc - lDisc)
            : 0;

      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      const waLDisc = Math.max(0, lDisc - recBackup.lunchTotal);
      const waCDisc = cDisc > 0 ? Math.max(0, cDisc - recBackup.closingTotal) : 0;
      const waDDisc =
        waCDisc > 0
          ? Math.max(0, waCDisc - waLDisc)
          : Math.max(0, dDisc - recBackup.dinnerTotal);

      mtdLunchRev += lRev;
      mtdLunchCover += lPax;
      mtdLunchDisc += lDisc;
      mtdDinnerRev += dRev;
      mtdDinnerCover += dPax;
      mtdDinnerDisc += dDisc;
      waMtdLunchDisc += waLDisc;
      waMtdDinnerDisc += waDDisc;
    }

    if (
      !hasActiveDateSaved &&
      (lunchRev > 0 || closingRev > 0 || lunchPax > 0 || closingPax > 0)
    ) {
      uniqueDates.add(activeDate);
      mtdLunchRev += lunchRev;
      mtdLunchCover += lunchPax;
      mtdLunchDisc += lunchDisc;
      mtdDinnerRev += dinnerRev;
      mtdDinnerCover += dinnerPax;
      mtdDinnerDisc += dinnerDisc;
      waMtdLunchDisc += Math.max(0, lunchDisc - backupTotals.lunchTotal);
      waMtdDinnerDisc += Math.max(0, dinnerDisc - backupTotals.dinnerTotal);
    }

    const mtdRev = mtdLunchRev + mtdDinnerRev;
    const mtdCover = mtdLunchCover + mtdDinnerCover;
    const days = Math.max(1, uniqueDates.size);

    return {
      mtdRev,
      mtdCover,
      mtdAvgCheck: mtdCover ? Math.round(mtdRev / mtdCover) : 0,
      mtdLunchRev,
      mtdLunchCover,
      mtdLunchAvgCheck: mtdLunchCover ? Math.round(mtdLunchRev / mtdLunchCover) : 0,
      mtdLunchDisc,
      mtdDinnerRev,
      mtdDinnerCover,
      mtdDinnerAvgCheck: mtdDinnerCover ? Math.round(mtdDinnerRev / mtdDinnerCover) : 0,
      mtdDinnerDisc,
      waMtdLunchDisc,
      waMtdDinnerDisc,
      avgDayLunch: Math.round(mtdLunchRev / days),
      avgDayDinner: Math.round(mtdDinnerRev / days),
      avgDayClosing: Math.round(mtdRev / days),
    };
  }, [
    date,
    outlet,
    lunchRev,
    lunchPax,
    lunchDisc,
    dinnerRev,
    dinnerPax,
    dinnerDisc,
    closingRev,
    closingPax,
    backupTotals,
  ]);

  const saveBankEntries = (entries: BankDiscountEntry[]) => {
    const isAllEmpty =
      entries.length === 1 &&
      !entries[0].bankName.trim() &&
      !entries[0].coverLunch.trim() &&
      !entries[0].coverClosing.trim() &&
      !entries[0].discLunch.trim() &&
      !entries[0].discClosing.trim() &&
      !(entries[0].customDisc ?? '').trim();
    onChange(
      BANK_DISCOUNT_VAL_INDEX,
      !isAllEmpty && entries.length > 0 ? JSON.stringify(entries) : '',
    );
  };

  const handleAddBankDiscount = () => {
    const base = visibleBankEntries;
    const nextEntry: BankDiscountEntry = {
      id: `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bankName: '',
      coverLunch: '',
      coverClosing: '',
      discLunch: '',
      discClosing: '',
      customDisc: '',
      promoActive: promoControl.bankActive,
      promoDesc: promoControl.bankDesc,
    };
    saveBankEntries([...base, nextEntry]);
  };

  const handleUpdateBankDiscount = (
    id: string,
    patch: Partial<Omit<BankDiscountEntry, 'id'>>,
  ) => {
    const next = visibleBankEntries.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    saveBankEntries(next);
  };

  const handleRemoveBankDiscount = (id: string) => {
    const remaining = bankEntries.filter((item) => item.id !== id);
    saveBankEntries(remaining);
  };

  const saveBackupEntries = (entries: BackupDiscountEntry[]) => {
    onChange(
      BACKUP_DISCOUNT_VAL_INDEX,
      entries.length > 0 ? JSON.stringify(entries) : '',
    );
  };

  const handleAddBackupDiscount = () => {
    const nextEntry: BackupDiscountEntry = {
      id: `bd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      category: '',
      lunch: '',
      closing: '',
    };
    saveBackupEntries([...backupEntries, nextEntry]);
  };

  const handleUpdateBackupDiscount = (
    id: string,
    patch: Partial<Omit<BackupDiscountEntry, 'id'>>,
  ) => {
    saveBackupEntries(
      backupEntries.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const handleSelectBackupDiscountType = (id: string, selectedOption: string) => {
    saveBackupEntries(
      backupEntries.map((item) => {
        if (item.id !== id) return item;
        if (selectedOption === BACKUP_DISCOUNT_OTHER_OPTION) {
          const normalizedCurrent = item.name.trim()
            ? normalizeBackupDiscountName(item.name, item.category)
            : '';
          const isCurrentlyPreset = (
            BACKUP_DISCOUNT_OPTIONS as readonly string[]
          ).includes(normalizedCurrent);
          return {
            ...item,
            category: BACKUP_DISCOUNT_OTHER_OPTION,
            name:
              isCurrentlyPreset ||
              normalizedCurrent === BACKUP_DISCOUNT_OTHER_OPTION
                ? ''
                : item.name,
          };
        }
        if (
          (BACKUP_DISCOUNT_OPTIONS as readonly string[]).includes(selectedOption)
        ) {
          return {
            ...item,
            category: selectedOption,
            name: selectedOption,
          };
        }
        return {
          ...item,
          category: '',
          name: '',
        };
      }),
    );
  };

  const handleRemoveBackupDiscount = (id: string) => {
    saveBackupEntries(backupEntries.filter((item) => item.id !== id));
  };

  const saveExtraInvestorEntries = (entries: ExtraInvestorDiscountEntry[]) => {
    onChange(
      EXTRA_INVESTOR_DISCOUNT_VAL_INDEX,
      entries.length > 0 ? JSON.stringify(entries) : '',
    );
  };

  const handleAddExtraInvestor = () => {
    const nextEntry: ExtraInvestorDiscountEntry = {
      id: `inv-extra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      revenue: '',
      lunch: '',
      closing: '',
    };
    saveExtraInvestorEntries([...extraInvestorEntries, nextEntry]);
  };

  const handleUpdateExtraInvestor = (
    id: string,
    patch: Partial<Omit<ExtraInvestorDiscountEntry, 'id'>>,
  ) => {
    saveExtraInvestorEntries(
      extraInvestorEntries.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    );
  };

  const handleRemoveExtraInvestor = (id: string) => {
    saveExtraInvestorEntries(
      extraInvestorEntries.filter((item) => item.id !== id),
    );
  };

  const handlePromoControlUpdate = (patch: Partial<PromoControlConfig>) => {
    const next = { ...promoControl, ...patch };
    setPromoControl(next);
    savePromoControl(next);
  };

  const handleNamedFieldChange = (
    key: 'inv1' | 'inv2' | 'inv3' | 'bank1' | 'bank2',
    idx: number,
    val: string,
  ) => {
    saveMonthlyInvestorName(key, val);
    onChange(idx, val);
  };

  const handleCopy = async (scope: 'lunch' | 'dinner' | 'closing') => {
    const outletLabel = outlet || 'Belum pilih outlet';
    const dbsLabel = dbsName.trim() || 'DIGIBANK BY DBS';
    const megaLabel = megaName.trim() || 'BANK MEGA';
    let text = '';

    if (scope === 'lunch') {
      const resolvedOutlet =
        outlet ||
        localStorage.getItem('inputOutlet') ||
        localStorage.getItem('selectedOutlet') ||
        'SH CIPETE';
      const todayISO = getTodayDateISO();
      const activeDate = date || todayISO;
      const activeInvestors =
        activeDate === todayISO
          ? [
              { name: inv1Name.trim(), disc: inv1Lunch },
              { name: inv2Name.trim(), disc: inv2Lunch },
              { name: inv3Name.trim(), disc: inv3Lunch },
              ...extraInvestorTotals.items.map((item) => ({
                name: item.name.trim(),
                disc: item.lunch,
              })),
            ].filter((item) => item.disc > 0)
          : [];
      const fallbackInv =
        activeDate === todayISO && activeInvestors.length === 0
          ? getTodayInvestorTx(resolvedOutlet, todayISO)
          : null;
      const hasInvestorToday =
        activeDate === todayISO &&
        (activeInvestors.length > 0 || Boolean(fallbackInv));
      const investorName =
        activeInvestors.length > 0
          ? activeInvestors.map((i) => i.name).filter(Boolean).join(', ')
          : fallbackInv?.name || '';
      const investorDisc =
        activeInvestors.length > 0
          ? activeInvestors.reduce((sum, i) => sum + i.disc, 0)
          : fallbackInv?.disc || 0;
      const lunchAvg = lunchPax > 0 ? Math.round(lunchRev / lunchPax) : 0;
      const lunchDineIn = Math.max(0, lunchRev - gofoodLunch - grabLunch - taLunch);
      const pettyCashVal = (values[7] ?? '').trim() !== '' ? parseNumericInput(values[7]) : 1500000;

      const waLunchDisc = Math.max(0, lunchDisc - backupTotals.lunchTotal);
      const waLunchBankDiscounts = bankTotals.items
        .filter((b) => b.discLunch > 0)
        .map((b) => ({
          bankName: b.bankName,
          cover: b.coverLunch,
          discount: b.discLunch,
          promoDesc: b.promoDesc || promoControl.bankDesc,
        }));

      text = buildWaLunchText({
        outlet: resolvedOutlet,
        dateStr: formatWaLunchDateStr(date),
        revenue: lunchRev,
        cover: lunchPax,
        avg: lunchAvg,
        discount: waLunchDisc,
        mtdRevenue: mtdTopSummary.mtdLunchRev,
        mtdCover: mtdTopSummary.mtdLunchCover,
        mtdAvg: mtdTopSummary.mtdLunchAvgCheck,
        mtdAvgPerDay: mtdTopSummary.avgDayLunch,
        mtdDiscount: mtdTopSummary.waMtdLunchDisc,
        dineIn: lunchDineIn,
        takeAway: taLunch,
        goFood: gofoodLunch,
        grabFood: grabLunch,
        ceoDisc: ceoLunch,
        investorName: hasInvestorToday ? investorName : '',
        investorDisc: hasInvestorToday ? investorDisc : 0,
        investorDate: hasInvestorToday ? todayISO : undefined,
        memberCover: justusCoverLunch,
        memberDisc: justusRevLunch,
        dbsCover: dbsCoverLunch,
        dbsRevenue: dbsRevLunch,
        megaCover: megaCoverLunch,
        megaRevenue: megaRevLunch,
        bankDiscounts: waLunchBankDiscounts,
        pettyCash: pettyCashVal,
        setor: parseNumericInput(values[8]),
      });
    } else if (scope === 'dinner') {
      const waDinnerDisc = Math.max(0, dinnerDisc - backupTotals.dinnerTotal);
      const dinnerLines = [
        `REPORT DINNER - ${outletLabel} (${date})`,
        `DINNER REV: ${formatRupiah(dinnerRev)} | PAX: ${dinnerPax} | DISC: ${formatRupiah(waDinnerDisc)}`,
        `GO-FOOD: ${formatRupiah(gofoodDinner)} | GRABFOOD: ${formatRupiah(grabDinner)} | TAKE AWAY: ${formatRupiah(taDinner)}`,
        `JUSTUS MEMBERSHIP: ${formatRupiah(justusRevDinner)} (${justusCoverDinner} Pax)`,
        `${dbsLabel}: ${formatRupiah(dbsRevDinner)} (${dbsCoverDinner} Pax)`,
        `${megaLabel}: ${formatRupiah(megaRevDinner)} (${megaCoverDinner} Pax)`,
        ...bankTotals.items
          .filter((b) => b.discDinner > 0)
          .map(
            (b) =>
              `${b.bankName}: ${formatRupiah(b.discDinner)} (${b.coverDinner} Pax)`,
          ),
      ];
      text = dinnerLines.join('\n');
    } else {
      const resolvedOutlet =
        outlet ||
        localStorage.getItem('inputOutlet') ||
        localStorage.getItem('selectedOutlet') ||
        'SH CIPETE';
      const todayISO = getTodayDateISO();
      const activeDate = date || todayISO;
      const activeInvestors =
        activeDate === todayISO
          ? [
              {
                name: inv1Name.trim(),
                disc: inv1Closing > 0 ? inv1Closing : inv1Lunch,
              },
              {
                name: inv2Name.trim(),
                disc: inv2Closing > 0 ? inv2Closing : inv2Lunch,
              },
              {
                name: inv3Name.trim(),
                disc: inv3Closing > 0 ? inv3Closing : inv3Lunch,
              },
              ...extraInvestorTotals.items.map((item) => ({
                name: item.name.trim(),
                disc: item.closing > 0 ? item.closing : item.lunch,
              })),
            ].filter((item) => item.disc > 0)
          : [];
      const fallbackInv =
        activeDate === todayISO && activeInvestors.length === 0
          ? getTodayInvestorTx(resolvedOutlet, todayISO)
          : null;
      const hasInvestorToday =
        activeDate === todayISO &&
        (activeInvestors.length > 0 || Boolean(fallbackInv));
      const investorName =
        activeInvestors.length > 0
          ? activeInvestors
              .map((i) => i.name)
              .filter(Boolean)
              .join(', ')
          : fallbackInv?.name || '';
      const investorDisc =
        activeInvestors.length > 0
          ? activeInvestors.reduce((sum, i) => sum + i.disc, 0)
          : fallbackInv?.disc || 0;

      const closingAvg = closingPax > 0 ? Math.round(closingRev / closingPax) : 0;
      const pettyCashVal =
        (values[7] ?? '').trim() !== '' ? parseNumericInput(values[7]) : 1500000;

      let resolvedNonFood = (values[77] ?? '').trim();
      if (!resolvedNonFood) {
        const nonFoodItems = loadAllSubmissions().filter(
          (r) =>
            r.menu === 'pettyCash' &&
            r.date === activeDate &&
            (!outlet || r.outlet === outlet) &&
            r.vals?.[0] === 'Non Commodity',
        );
        if (nonFoodItems.length > 0) {
          const nonFoodSum = nonFoodItems.reduce(
            (sum, r) => sum + parseNumericInput(r.vals?.[2]),
            0,
          );
          resolvedNonFood =
            nonFoodSum > 0
              ? `Rp. ${Math.round(nonFoodSum).toLocaleString('id-ID')}`
              : nonFoodItems
                  .map((r) => r.vals?.[1]?.trim())
                  .filter(Boolean)
                  .join(', ') || '-';
        }
      }

      const waClosingDisc = Math.max(0, closingDisc - backupTotals.closingTotal);
      const waClosingBankDiscounts = bankTotals.items
        .filter((b) => b.discClosing > 0)
        .map((b) => ({
          bankName: b.bankName,
          cover: b.coverClosing,
          discount: b.discClosing,
          promoDesc: b.promoDesc || promoControl.bankDesc,
        }));

      text = buildWaClosingText({
        outlet: resolvedOutlet,
        dateStr: formatWaLunchDateStr(date),
        revenue: closingRev,
        cover: closingPax,
        avg: closingAvg,
        discount: waClosingDisc,
        mtdRevenue: mtdTopSummary.mtdRev,
        mtdCover: mtdTopSummary.mtdCover,
        mtdAvg: mtdTopSummary.mtdAvgCheck,
        mtdAvgPerDay: mtdTopSummary.avgDayClosing,
        mtdDiscount: mtdTopSummary.waMtdLunchDisc + mtdTopSummary.waMtdDinnerDisc,
        dineIn: totalDineIn,
        takeAway: totalTakeAway,
        goFood: totalGoFood,
        grabFood: totalGrabFood,
        ceoDisc: ceoClosing,
        investorName,
        investorDisc,
        investorDate: hasInvestorToday ? todayISO : undefined,
        memberCover: justusCoverClosing > 0 ? justusCoverClosing : justusCoverLunch,
        memberDisc: justusRevClosing > 0 ? justusRevClosing : justusRevLunch,
        dbsCover: dbsCoverClosing > 0 ? dbsCoverClosing : dbsCoverLunch,
        dbsRevenue: dbsRevClosing > 0 ? dbsRevClosing : dbsRevLunch,
        megaCover: megaCoverClosing > 0 ? megaCoverClosing : megaCoverLunch,
        megaRevenue: megaRevClosing > 0 ? megaRevClosing : megaRevLunch,
        bankDiscounts: waClosingBankDiscounts,
        pettyCash: pettyCashVal,
        setor: parseNumericInput(values[8]),
        inputNonFood: resolvedNonFood || '-',
      });
    }

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopiedScope(scope);
    window.setTimeout(() => {
      setCopiedScope((prev) => (prev === scope ? null : prev));
    }, 2200);
  };

  return (
    <div className="space-y-4">
      {/* 0. #dailyTopMTD: DAILY REVENUE - ATAS */}
      <div
        id="dailyTopMTD"
        className="rounded-[18px] border border-slate-200/80 bg-white p-4 text-slate-900 shadow-xs"
      >
        <h4 className="mb-3 flex items-center gap-2 text-[13px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
          <BarChart3 className="h-4 w-4 text-[#3B5BDB]" />
          <span>DAILY REVENUE - ATAS</span>
        </h4>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          <div className="rounded-[14px] border border-indigo-200/70 bg-[#EEF2FF] p-3">
            <label
              htmlFor="dr_mtdBudget"
              className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase"
            >
              <span>MTD BUDGET REVENUE</span>
              <span className="rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#92400E]">
                AUTO / BLOCK
              </span>
            </label>
            <input
              id="dr_mtdBudget"
              type="number"
              readOnly
              tabIndex={-1}
              onFocus={(e) => e.currentTarget.blur()}
              value={mtdPeriodData.mtdBudget}
              placeholder="Rp 0"
              className="pointer-events-none mt-1.5 w-full cursor-not-allowed select-none rounded-[10px] border border-indigo-200/70 bg-[#EEF2FF] px-3 py-2.5 font-mono text-base font-extrabold text-[#1E2A8A] outline-none tabular-nums placeholder-slate-400"
            />
          </div>

          <div className="rounded-[14px] border border-indigo-200/70 bg-[#EEF2FF] p-3">
            <label
              htmlFor="dr_todayTarget"
              className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase"
            >
              <span>TODAY TARGET</span>
              <span className="rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#92400E]">
                AUTO / BLOCK
              </span>
            </label>
            <input
              id="dr_todayTarget"
              type="number"
              readOnly
              tabIndex={-1}
              onFocus={(e) => e.currentTarget.blur()}
              value={todayTargetValue}
              placeholder="Rp 0"
              className="pointer-events-none mt-1.5 w-full cursor-not-allowed select-none rounded-[10px] border border-indigo-200/70 bg-[#EEF2FF] px-3 py-2.5 font-mono text-base font-extrabold text-[#1E2A8A] outline-none tabular-nums placeholder-slate-400"
            />
          </div>

          <div className="rounded-[14px] border border-indigo-200/70 bg-[#EEF2FF] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase">
              PERFORMANCE - AUTO
            </span>
            <b
              id="dr_perfTop"
              className={`mt-2.5 block font-mono text-xl font-extrabold tabular-nums ${
                todayTarget > 0
                  ? perfPct >= 100
                    ? 'text-[#16A34A]'
                    : 'text-[#DC2626]'
                  : 'text-[#1E2A8A]'
              }`}
            >
              {perfPct.toFixed(1)}%
            </b>
          </div>
        </div>

        <div className="mt-3.5 mb-2 text-[11px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
          MTD REVENUE
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              MTD REVENUE
            </span>
            <b className="mt-1 block font-mono text-lg font-extrabold text-[#16A34A] tabular-nums">
              Rp {mtdTopSummary.mtdRev.toLocaleString('id-ID')}
            </b>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              MTD COVER
            </span>
            <b className="mt-1 block font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              {mtdTopSummary.mtdCover.toLocaleString('id-ID')} Pax
            </b>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              MTD AVERAGE CHECK
            </span>
            <b className="mt-1 block font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              Rp {mtdTopSummary.mtdAvgCheck.toLocaleString('id-ID')}
            </b>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <div className="mb-2 text-[11px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
              MTD DINNER REVENUE
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  MTD DINNER REVENUE
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-[#EA580C] tabular-nums sm:text-lg">
                  Rp {mtdTopSummary.mtdDinnerRev.toLocaleString('id-ID')}
                </b>
              </div>

              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  COVER
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-slate-900 tabular-nums sm:text-lg">
                  {mtdTopSummary.mtdDinnerCover.toLocaleString('id-ID')} Pax
                </b>
              </div>

              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  AVERAGE CHECK
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-slate-900 tabular-nums sm:text-lg">
                  Rp {mtdTopSummary.mtdDinnerAvgCheck.toLocaleString('id-ID')}
                </b>
              </div>

              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  TOTAL DISCOUNT DINNER
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-[#DC2626] tabular-nums sm:text-lg">
                  Rp {mtdTopSummary.mtdDinnerDisc.toLocaleString('id-ID')}
                </b>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 text-[11px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
              MTD LUNCH REVENUE
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  MTD LUNCH REVENUE
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-[#16A34A] tabular-nums sm:text-lg">
                  Rp {mtdTopSummary.mtdLunchRev.toLocaleString('id-ID')}
                </b>
              </div>

              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  COVER
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-slate-900 tabular-nums sm:text-lg">
                  {mtdTopSummary.mtdLunchCover.toLocaleString('id-ID')} Pax
                </b>
              </div>

              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  AVERAGE CHECK
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-slate-900 tabular-nums sm:text-lg">
                  Rp {mtdTopSummary.mtdLunchAvgCheck.toLocaleString('id-ID')}
                </b>
              </div>

              <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  TOTAL DISCOUNT LUNCH
                </span>
                <b className="mt-1 block font-mono text-base font-extrabold text-[#DC2626] tabular-nums sm:text-lg">
                  Rp {mtdTopSummary.mtdLunchDisc.toLocaleString('id-ID')}
                </b>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3.5 mb-2 text-[11px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
          AVERAGE REVENUE PER DAY
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              AVERAGE REVENUE PER DAY - LUNCH
            </span>
            <b className="mt-1 block font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              Rp {mtdTopSummary.avgDayLunch.toLocaleString('id-ID')}
            </b>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              AVERAGE REVENUE PER DAY - DINNER
            </span>
            <b className="mt-1 block font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              Rp {mtdTopSummary.avgDayDinner.toLocaleString('id-ID')}
            </b>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              AVERAGE REVENUE PER DAY - CLOSING
            </span>
            <b className="mt-1 block font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              Rp {mtdTopSummary.avgDayClosing.toLocaleString('id-ID')}
            </b>
          </div>
        </div>
      </div>

      {/* 1. .dr-new: WHITE DAILY REVENUE MAIN PANEL */}
      <div className="rounded-[18px] border border-slate-200/70 bg-white p-4 text-slate-900">
        {/* .dr-new-top */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-base font-extrabold tracking-tight text-[#1E2A8A] sm:text-lg">
            <Receipt className="h-5 w-5 text-[#1E2A8A]" />
            <span>DAILY REVENUE TODAY</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('lunch')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#1E2A8A] px-3.5 py-2 text-[11px] font-extrabold tracking-wide text-white transition-all hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              {copiedScope === 'lunch' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedScope === 'lunch' ? 'COPY LUNCH Berhasil!' : 'COPY LUNCH'}
            </button>

            <button
              type="button"
              onClick={() => handleCopy('dinner')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#EA580C] px-3.5 py-2 text-[11px] font-extrabold tracking-wide text-white transition-all hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              {copiedScope === 'dinner' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedScope === 'dinner' ? 'COPY DINNER Berhasil!' : 'COPY DINNER'}
            </button>

            <button
              type="button"
              onClick={() => handleCopy('closing')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#16A34A] px-3.5 py-2 text-[11px] font-extrabold tracking-wide text-white transition-all hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              {copiedScope === 'closing' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedScope === 'closing' ? 'COPY CLOSING Berhasil!' : 'COPY CLOSING'}
            </button>
          </div>
        </div>

        {/* .dr-new-grid (3 COLUMNS) */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* KOLOM 1: LUNCH REVENUE (INPUT) */}
          <div className="rounded-2xl border border-slate-200/70 bg-[#F4F5F9] p-3.5">
            <h4 className="mb-3 flex items-center gap-1.5 text-[13px] font-extrabold text-[#1E2A8A]">
              <Sun className="h-4 w-4 text-amber-500" />
              <span>LUNCH REVENUE (INPUT)</span>
            </h4>

            <div className="space-y-2">
              <label htmlFor="dr_lunchRev" className={BIG_BOX_CLS}>
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  LUNCH REV (+)
                </span>
                <input
                  id="dr_lunchRev"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[1] ?? ''}
                  onChange={(e) => onChange(1, e.target.value)}
                  placeholder="Rp 0"
                  className={`${BIG_INPUT_CLS} text-[#16A34A]`}
                />
              </label>

              <label htmlFor="dr_lunchCover" className={BIG_BOX_CLS}>
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  LUNCH PAX (+)
                </span>
                <input
                  id="dr_lunchCover"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[2] ?? ''}
                  onChange={(e) => onChange(2, e.target.value)}
                  placeholder="0 Pax"
                  className={`${BIG_INPUT_CLS} text-slate-900`}
                />
              </label>

              <label htmlFor="dr_lunchDisc" className={BIG_BOX_CLS}>
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  LUNCH DISC (+) - AUTO
                </span>
                <input
                  id="dr_lunchDisc"
                  type="text"
                  readOnly
                  value={formatRupiah(lunchDisc)}
                  className={`${BIG_INPUT_CLS} text-[#DC2626]`}
                />
              </label>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <label htmlFor="dr_gofood" className={MINI_BOX_CLS}>
                <span className="block text-[9px] font-bold text-slate-500 uppercase">
                  GO-FOOD
                </span>
                <input
                  id="dr_gofood"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[15] ?? ''}
                  onChange={(e) => onChange(15, e.target.value)}
                  placeholder="0"
                  className={MINI_INPUT_CLS}
                />
              </label>

              <label htmlFor="dr_grab" className={MINI_BOX_CLS}>
                <span className="block text-[9px] font-bold text-slate-500 uppercase">
                  GRABFOOD
                </span>
                <input
                  id="dr_grab"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[14] ?? ''}
                  onChange={(e) => onChange(14, e.target.value)}
                  placeholder="0"
                  className={MINI_INPUT_CLS}
                />
              </label>

              <label htmlFor="dr_takeaway" className={MINI_BOX_CLS}>
                <span className="block text-[9px] font-bold text-slate-500 uppercase">
                  TAKE AWAY
                </span>
                <input
                  id="dr_takeaway"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[16] ?? ''}
                  onChange={(e) => onChange(16, e.target.value)}
                  placeholder="0"
                  className={MINI_INPUT_CLS}
                />
              </label>
            </div>
          </div>

          {/* KOLOM 2: DINNER REVENUE (AUTO) */}
          <div className="rounded-2xl border border-slate-200/70 bg-[#F4F5F9] p-3.5">
            <h4 className="mb-3 flex items-center gap-1.5 text-[13px] font-extrabold text-[#1E2A8A]">
              <Moon className="h-4 w-4 text-[#3B5BDB]" />
              <span>DINNER REVENUE (AUTO)</span>
            </h4>

            <div className="space-y-2">
              <label
                htmlFor="dr_dinnerRev"
                className="block w-full rounded-[14px] border-2 border-[#EEF2FF] bg-[#EEF2FF] px-4 py-3.5 text-left"
              >
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  DINNER REV (+) - AUTO
                </span>
                <input
                  id="dr_dinnerRev"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={formatRupiah(dinnerRev)}
                  className={`${BIG_INPUT_CLS} cursor-not-allowed select-none text-[#EA580C]`}
                />
              </label>

              <label
                htmlFor="dr_dinnerCover"
                className="block w-full rounded-[14px] border-2 border-[#EEF2FF] bg-[#EEF2FF] px-4 py-3.5 text-left"
              >
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  DINNER PAX (+) - AUTO
                </span>
                <input
                  id="dr_dinnerCover"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={`${dinnerPax} Pax`}
                  className={`${BIG_INPUT_CLS} cursor-not-allowed select-none text-slate-900`}
                />
              </label>

              <label
                htmlFor="dr_dinnerDisc"
                className="block w-full rounded-[14px] border-2 border-[#EEF2FF] bg-[#EEF2FF] px-4 py-3.5 text-left"
              >
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  DINNER DISC (+) - AUTO
                </span>
                <input
                  id="dr_dinnerDisc"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={formatRupiah(dinnerDisc)}
                  className={`${BIG_INPUT_CLS} cursor-not-allowed select-none text-[#DC2626]`}
                />
              </label>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <label htmlFor="dr_gofoodDinner" className={MINI_FROZEN_BOX_CLS}>
                <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                  GO-FOOD (AUTO)
                </span>
                <input
                  id="dr_gofoodDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={formatRupiah(gofoodDinner)}
                  className={`${MINI_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                />
              </label>

              <label htmlFor="dr_grabDinner" className={MINI_FROZEN_BOX_CLS}>
                <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                  GRABFOOD (AUTO)
                </span>
                <input
                  id="dr_grabDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={formatRupiah(grabDinner)}
                  className={`${MINI_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                />
              </label>

              <label htmlFor="dr_takeawayDinner" className={MINI_FROZEN_BOX_CLS}>
                <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                  TAKE AWAY (AUTO)
                </span>
                <input
                  id="dr_takeawayDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={formatRupiah(taDinner)}
                  className={`${MINI_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                />
              </label>
            </div>
          </div>

          {/* KOLOM 3: TOTAL DAILY (INPUT) + BREAKDOWN + CASHIER */}
          <div className="rounded-2xl border border-slate-200/70 bg-[#F4F5F9] p-3.5">
            <h4 className="mb-3 flex items-center gap-1.5 text-[13px] font-extrabold text-[#1E2A8A]">
              <BarChart3 className="h-4 w-4 text-[#16A34A]" />
              <span>TOTAL DAILY (INPUT)</span>
            </h4>

            <div className="space-y-2">
              <label htmlFor="dr_closingRev" className={BIG_BOX_CLS}>
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  TOTAL REVENUE (NET)
                </span>
                <input
                  id="dr_closingRev"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[11] ?? ''}
                  onChange={(e) => onChange(11, e.target.value)}
                  placeholder="Rp 0"
                  className={`${BIG_INPUT_CLS} text-[#16A34A]`}
                />
              </label>

              <label htmlFor="dr_closingCover" className={BIG_BOX_CLS}>
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  TOTAL PAX
                </span>
                <input
                  id="dr_closingCover"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[12] ?? ''}
                  onChange={(e) => onChange(12, e.target.value)}
                  placeholder="0 Pax"
                  className={`${BIG_INPUT_CLS} text-slate-900`}
                />
              </label>

              <label htmlFor="dr_closingDisc" className={BIG_BOX_CLS}>
                <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  TOTAL DISCOUNT - AUTO
                </span>
                <input
                  id="dr_closingDisc"
                  type="text"
                  readOnly
                  value={formatRupiah(closingDisc)}
                  className={`${BIG_INPUT_CLS} text-[#DC2626]`}
                />
              </label>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <label htmlFor="dr_gofoodClosing" className={MINI_BOX_CLS}>
                <span className="block text-[9px] font-bold text-slate-500 uppercase">
                  GOFOOD CLOSING
                </span>
                <input
                  id="dr_gofoodClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[75] ?? ''}
                  onChange={(e) => onChange(75, e.target.value)}
                  placeholder="0"
                  className={MINI_INPUT_CLS}
                />
              </label>

              <label htmlFor="dr_grabClosing" className={MINI_BOX_CLS}>
                <span className="block text-[9px] font-bold text-slate-500 uppercase">
                  GRAB CLOSING
                </span>
                <input
                  id="dr_grabClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[74] ?? ''}
                  onChange={(e) => onChange(74, e.target.value)}
                  placeholder="0"
                  className={MINI_INPUT_CLS}
                />
              </label>

              <label htmlFor="dr_takeawayClosing" className={MINI_BOX_CLS}>
                <span className="block text-[9px] font-bold text-slate-500 uppercase">
                  TAKEAWAY CLOSING
                </span>
                <input
                  id="dr_takeawayClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[76] ?? ''}
                  onChange={(e) => onChange(76, e.target.value)}
                  placeholder="0"
                  className={MINI_INPUT_CLS}
                />
              </label>
            </div>

            <div className="mt-3">
              <p className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                REVENUE BREAKDOWN
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className={MINI_FROZEN_BOX_CLS}>
                  <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                    DINE IN
                  </span>
                  <b className="mt-0.5 block font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                    {formatRupiah(totalDineIn)}
                  </b>
                </div>
                <div id="dr_takeawayTotal" className={MINI_FROZEN_BOX_CLS}>
                  <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                    TAKE AWAY
                  </span>
                  <b className="mt-0.5 block font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                    {formatRupiah(totalTakeAway)}
                  </b>
                </div>
                <div id="dr_gofoodTotal" className={MINI_FROZEN_BOX_CLS}>
                  <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                    GO-FOOD
                  </span>
                  <b className="mt-0.5 block font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                    {formatRupiah(totalGoFood)}
                  </b>
                </div>
                <div id="dr_grabTotal" className={MINI_FROZEN_BOX_CLS}>
                  <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                    GRABFOOD
                  </span>
                  <b className="mt-0.5 block font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                    {formatRupiah(totalGrabFood)}
                  </b>
                </div>
              </div>
            </div>

            <div className="mt-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-[#1E2A8A]">
                <Wallet className="h-3.5 w-3.5" />
                <span>CASHIER SUMMARY</span>
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <label htmlFor="dr_pattyCash" className={BIG_BOX_CLS}>
                  <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    PATTY CASH
                  </span>
                  <input
                    id="dr_pattyCash"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={values[7] ?? ''}
                    onChange={(e) => onChange(7, e.target.value)}
                    placeholder="1500000"
                    className="w-full bg-transparent py-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums"
                  />
                </label>

                <label htmlFor="dr_setor" className={BIG_BOX_CLS}>
                  <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    SETOR TUNAI
                  </span>
                  <input
                    id="dr_setor"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={values[8] ?? ''}
                    onChange={(e) => onChange(8, e.target.value)}
                    placeholder="Rp 0"
                    className="w-full bg-transparent py-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                  />
                </label>

                <label htmlFor="dr_inputNonFood" className={`${BIG_BOX_CLS} col-span-2`}>
                  <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    INPUT NON FOOD
                  </span>
                  <input
                    id="dr_inputNonFood"
                    type="text"
                    value={values[77] ?? ''}
                    onChange={(e) => onChange(77, e.target.value)}
                    placeholder="-"
                    className="w-full bg-transparent py-1 text-sm font-bold text-slate-900 outline-none placeholder-slate-300"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. .mb-wrap: LIGHT WHITE + INDIGO MEMBERSHIP & BANKING PROGRAMS */}
      <div className="rounded-[18px] border border-slate-200/80 bg-white p-4 text-slate-900 shadow-xs sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-[13px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
            <CreditCard className="h-4 w-4 text-[#6C3BFF]" />
            <span>MEMBERSHIP &amp; BANKING PROGRAMS</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-3 py-1.5 text-[11px] font-bold text-[#1E2A8A]">
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              {activePromoCount} Promo Aktif
            </span>
            <button
              type="button"
              id="btnAddBankDiscount"
              onClick={handleAddBankDiscount}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[#1E2A8A] px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap text-white transition-all hover:bg-[#172172] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Discount Bank</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOutletControl((prev) => !prev)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#F59E0B] px-3 py-1.5 text-[11px] font-extrabold text-black transition-all hover:brightness-105 whitespace-nowrap shrink-0"
            >
              <Settings2 className="h-3.5 w-3.5" />
              ATUR DI OUTLET CONTROL
            </button>
          </div>
        </div>

        {/* Inline Outlet Control Editor Drawer */}
        {showOutletControl && (
          <div className="mb-3.5 rounded-2xl border border-slate-200 bg-[#F4F5F9] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                Outlet Control · Status &amp; Deskripsi Promo (T&amp;C)
              </p>
              <button
                type="button"
                onClick={() => setShowOutletControl(false)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                Tutup
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E2A8A]">{dbsName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handlePromoControlUpdate({ dbsActive: !promoControl.dbsActive })
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      promoControl.dbsActive
                        ? 'bg-[#22C55E] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {promoControl.dbsActive ? 'ACTIVE' : 'NON-AKTIF'}
                  </button>
                </div>
                <input
                  type="text"
                  aria-label="Deskripsi Promo DBS"
                  value={promoControl.dbsDesc}
                  onChange={(e) => handlePromoControlUpdate({ dbsDesc: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-[#F4F5F9] px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-[#6C3BFF] focus:bg-white"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E2A8A]">{megaName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handlePromoControlUpdate({ megaActive: !promoControl.megaActive })
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      promoControl.megaActive
                        ? 'bg-[#22C55E] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {promoControl.megaActive ? 'ACTIVE' : 'NON-AKTIF'}
                  </button>
                </div>
                <input
                  type="text"
                  aria-label="Deskripsi Promo Bank Mega"
                  value={promoControl.megaDesc}
                  onChange={(e) => handlePromoControlUpdate({ megaDesc: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-[#F4F5F9] px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-[#6C3BFF] focus:bg-white"
                />
              </div>

              {visibleBankEntries.map((entry, idx) => {
                const labelBank = normalizeBankDiscountName(entry.bankName);
                const isBankActive = entry.promoActive ?? promoControl.bankActive;
                const bankPromoDesc = entry.promoDesc ?? promoControl.bankDesc;

                return (
                  <div
                    key={`ctrl_${entry.id}`}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#1E2A8A]">
                        {labelBank}
                        {visibleBankEntries.length > 1 ? ` #${idx + 1}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextActive = !isBankActive;
                          if (idx === 0) {
                            handlePromoControlUpdate({ bankActive: nextActive });
                          }
                          handleUpdateBankDiscount(entry.id, {
                            promoActive: nextActive,
                          });
                        }}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isBankActive
                            ? 'bg-[#22C55E] text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {isBankActive ? 'ACTIVE' : 'NON-AKTIF'}
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label={`Deskripsi Promo ${labelBank}`}
                      value={bankPromoDesc}
                      placeholder="Masukkan T&C Promo Bank..."
                      onChange={(e) => {
                        const val = e.target.value;
                        if (idx === 0) {
                          handlePromoControlUpdate({ bankDesc: val });
                        }
                        handleUpdateBankDiscount(entry.id, { promoDesc: val });
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-[#F4F5F9] px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-[#6C3BFF] focus:bg-white"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* .mb-grid: UNIFIED MEMBERSHIP & BANKING PROGRAMS */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {/* CARD 1: JUSTUS MEMBERSHIP */}
          <div className="relative rounded-2xl border border-slate-200/80 bg-[#F4F5F9] p-3.5">
            <h4 className="mb-1 text-[13px] font-extrabold text-[#1E2A8A]">
              <span className="mr-1.5 text-[#6C3BFF]">|</span>
              JUSTUS MEMBERSHIP
            </h4>
            <p className="mb-3 text-[10px] text-slate-500">
              Lunch / Dinner (Auto) / Closing
            </p>

            <div className="mt-2 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              COVERS (PAX)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_justusCoverLunch"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  LUNCH
                </label>
                <input
                  id="mb_justusCoverLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[52] ?? ''}
                  onChange={(e) => onChange(52, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                />
              </div>
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_justusCoverClosing"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  CLOSING
                </label>
                <input
                  id="mb_justusCoverClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[54] ?? ''}
                  onChange={(e) => onChange(54, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                />
              </div>
              <div className={MB_CELL_FROZEN_CLS}>
                <label
                  htmlFor="mb_justusCoverDinner"
                  className="block text-[9px] font-bold text-[#1E2A8A]"
                >
                  DINNER (AUTO)
                </label>
                <input
                  id="mb_justusCoverDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={justusCoverDinner}
                  className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                />
              </div>
            </div>

            <div className="mt-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              REVENUE (IDR)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_justusRevLunch"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  LUNCH
                </label>
                <input
                  id="mb_justusRevLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[55] ?? ''}
                  onChange={(e) => onChange(55, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                />
              </div>
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_justusRevClosing"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  CLOSING
                </label>
                <input
                  id="mb_justusRevClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[57] ?? ''}
                  onChange={(e) => onChange(57, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                />
              </div>
              <div className={MB_CELL_FROZEN_CLS}>
                <label
                  htmlFor="mb_justusRevDinner"
                  className="block text-[9px] font-bold text-[#1E2A8A]"
                >
                  DINNER (AUTO)
                </label>
                <input
                  id="mb_justusRevDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={justusRevDinner}
                  className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#EA580C]`}
                />
              </div>
            </div>
          </div>

          {/* CARD 2: DIGIBANK BY DBS */}
          <div className="relative rounded-2xl border border-slate-200/80 bg-[#F4F5F9] p-3.5">
            {promoControl.dbsActive && (
              <span className="absolute top-3 right-3 rounded-full bg-[#22C55E] px-2 py-0.5 text-[10px] font-extrabold text-white">
                ACTIVE
              </span>
            )}
            <h4 className="mb-1 pr-16 text-[13px] font-extrabold text-[#1E2A8A]">
              <span className="mr-1.5 text-[#6C3BFF]">|</span>
              {dbsName.trim() || 'DIGIBANK BY DBS'}
            </h4>
            <p id="label_bank2" className="mb-1 text-[10px] font-bold text-[#3B5BDB]">
              {dbsName.trim() || 'DIGIBANK BY DBS'} - Lunch / Dinner / Closing
            </p>
            <p className="mb-2.5 min-h-[28px] text-[10px] leading-relaxed text-slate-500">
              {promoControl.dbsDesc}
            </p>

            <input
              id="mb_dbsName"
              type="text"
              aria-label="Nama Bank Promo DBS"
              value={dbsName}
              onChange={(e) => handleNamedFieldChange('bank2', 58, e.target.value)}
              className="mb-2 w-full rounded-[10px] border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
            />

            <div className="mt-2 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              COVERS (PAX)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_dbsCoverLunch"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  LUNCH
                </label>
                <input
                  id="mb_dbsCoverLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[59] ?? ''}
                  onChange={(e) => onChange(59, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                />
              </div>
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_dbsCoverClosing"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  CLOSING
                </label>
                <input
                  id="mb_dbsCoverClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[61] ?? ''}
                  onChange={(e) => onChange(61, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                />
              </div>
              <div className={MB_CELL_FROZEN_CLS}>
                <label
                  htmlFor="mb_dbsCoverDinner"
                  className="block text-[9px] font-bold text-[#1E2A8A]"
                >
                  DINNER (AUTO)
                </label>
                <input
                  id="mb_dbsCoverDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={dbsCoverDinner}
                  className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                />
              </div>
            </div>

            <div className="mt-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              REVENUE (IDR)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_dbsRevLunch"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  LUNCH
                </label>
                <input
                  id="mb_dbsRevLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[62] ?? ''}
                  onChange={(e) => onChange(62, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                />
              </div>
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_dbsRevClosing"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  CLOSING
                </label>
                <input
                  id="mb_dbsRevClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[64] ?? ''}
                  onChange={(e) => onChange(64, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                />
              </div>
              <div className={MB_CELL_FROZEN_CLS}>
                <label
                  htmlFor="mb_dbsRevDinner"
                  className="block text-[9px] font-bold text-[#1E2A8A]"
                >
                  DINNER (AUTO)
                </label>
                <input
                  id="mb_dbsRevDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={dbsRevDinner}
                  className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#EA580C]`}
                />
              </div>
            </div>

            <div className="mt-3 mb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              CUSTOM DISCOUNT (OPTIONAL)
            </div>
            <input
              id="mb_dbsCustom"
              type="number"
              min="0"
              inputMode="numeric"
              aria-label="DBS Custom Discount"
              value={values[65] ?? ''}
              onChange={(e) => onChange(65, e.target.value)}
              placeholder="Rp 0"
              className="mt-1 w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
            />
          </div>

          {/* CARD 3: BANK MEGA */}
          <div className="relative rounded-2xl border border-slate-200/80 bg-[#F4F5F9] p-3.5">
            {promoControl.megaActive && (
              <span className="absolute top-3 right-3 rounded-full bg-[#22C55E] px-2 py-0.5 text-[10px] font-extrabold text-white">
                ACTIVE
              </span>
            )}
            <h4 className="mb-1 pr-16 text-[13px] font-extrabold text-[#1E2A8A]">
              <span className="mr-1.5 text-[#6C3BFF]">|</span>
              {megaName.trim() || 'BANK MEGA'}
            </h4>
            <p id="label_bank1" className="mb-1 text-[10px] font-bold text-[#3B5BDB]">
              {megaName.trim() || 'BANK MEGA'} - Lunch / Dinner / Closing
            </p>
            <p className="mb-2.5 min-h-[28px] text-[10px] leading-relaxed text-slate-500">
              {promoControl.megaDesc}
            </p>

            <input
              id="mb_megaName"
              type="text"
              aria-label="Nama Bank Promo Mega"
              value={megaName}
              onChange={(e) => handleNamedFieldChange('bank1', 66, e.target.value)}
              className="mb-2 w-full rounded-[10px] border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
            />

            <div className="mt-2 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              COVERS (PAX)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_megaCoverLunch"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  LUNCH
                </label>
                <input
                  id="mb_megaCoverLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[67] ?? ''}
                  onChange={(e) => onChange(67, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                />
              </div>
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_megaCoverClosing"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  CLOSING
                </label>
                <input
                  id="mb_megaCoverClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[69] ?? ''}
                  onChange={(e) => onChange(69, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                />
              </div>
              <div className={MB_CELL_FROZEN_CLS}>
                <label
                  htmlFor="mb_megaCoverDinner"
                  className="block text-[9px] font-bold text-[#1E2A8A]"
                >
                  DINNER (AUTO)
                </label>
                <input
                  id="mb_megaCoverDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={megaCoverDinner}
                  className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                />
              </div>
            </div>

            <div className="mt-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              REVENUE (IDR)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_megaRevLunch"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  LUNCH
                </label>
                <input
                  id="mb_megaRevLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[70] ?? ''}
                  onChange={(e) => onChange(70, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                />
              </div>
              <div className={MB_CELL_CLS}>
                <label
                  htmlFor="mb_megaRevClosing"
                  className="block text-[9px] font-bold text-slate-500"
                >
                  CLOSING
                </label>
                <input
                  id="mb_megaRevClosing"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={values[72] ?? ''}
                  onChange={(e) => onChange(72, e.target.value)}
                  placeholder="0"
                  className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                />
              </div>
              <div className={MB_CELL_FROZEN_CLS}>
                <label
                  htmlFor="mb_megaRevDinner"
                  className="block text-[9px] font-bold text-[#1E2A8A]"
                >
                  DINNER (AUTO)
                </label>
                <input
                  id="mb_megaRevDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  value={megaRevDinner}
                  className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#EA580C]`}
                />
              </div>
            </div>

            <div className="mt-3 mb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              CUSTOM DISCOUNT (OPTIONAL)
            </div>
            <input
              id="mb_megaCustom"
              type="number"
              min="0"
              inputMode="numeric"
              aria-label="Bank Mega Custom Discount"
              value={values[73] ?? ''}
              onChange={(e) => onChange(73, e.target.value)}
              placeholder="Rp 0"
              className="mt-1 w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
            />
          </div>

          {/* CARD 4+: DISCOUNT BANK (MATCHING BANK MEGA & DBS INPUT & T&C) */}
          {visibleBankEntries.map((entry, idx) => {
            const coverLunchVal = parseNumericInput(entry.coverLunch);
            const hasCoverClosingVal = entry.coverClosing.trim() !== '';
            const coverClosingVal = parseNumericInput(entry.coverClosing);
            const coverDinnerVal = hasCoverClosingVal
              ? Math.max(0, coverClosingVal - coverLunchVal)
              : 0;

            const discLunchVal = parseNumericInput(entry.discLunch);
            const hasDiscClosingVal = entry.discClosing.trim() !== '';
            const discClosingVal = parseNumericInput(entry.discClosing);
            const discDinnerVal = hasDiscClosingVal
              ? Math.max(0, discClosingVal - discLunchVal)
              : 0;

            const labelBank = normalizeBankDiscountName(entry.bankName);
            const isBankActive = entry.promoActive ?? promoControl.bankActive;
            const bankPromoDesc =
              (entry.promoDesc ?? '').trim() || promoControl.bankDesc;

            return (
              <div
                key={entry.id}
                className="relative rounded-2xl border border-slate-200/80 bg-[#F4F5F9] p-3.5"
              >
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  {isBankActive && (
                    <span className="rounded-full bg-[#22C55E] px-2 py-0.5 text-[10px] font-extrabold text-white">
                      ACTIVE
                    </span>
                  )}
                  {bankEntries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveBankDiscount(entry.id)}
                      aria-label={`Hapus ${labelBank}`}
                      title="Hapus discount bank"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-rose-200 bg-white text-rose-600 transition-colors hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <h4 className="mb-1 pr-20 text-[13px] font-extrabold text-[#1E2A8A] uppercase">
                  <span className="mr-1.5 text-[#6C3BFF]">|</span>
                  {labelBank}
                  {visibleBankEntries.length > 1 ? ` #${idx + 1}` : ''}
                </h4>
                <p className="mb-1 text-[10px] font-bold text-[#3B5BDB]">
                  {labelBank} - Lunch / Dinner / Closing
                </p>
                <p className="mb-2.5 min-h-[28px] text-[10px] leading-relaxed text-slate-500">
                  {bankPromoDesc}
                </p>

                <input
                  id={`mb_bankDiscName_${idx}`}
                  type="text"
                  aria-label={`Nama Discount Bank ${idx + 1}`}
                  value={entry.bankName}
                  onChange={(e) =>
                    handleUpdateBankDiscount(entry.id, { bankName: e.target.value })
                  }
                  placeholder="DISCOUNT BANK (cth: BANK BCA / MANDIRI)"
                  className="mb-2 w-full rounded-[10px] border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 outline-none focus:border-[#6C3BFF]"
                />

                <div className="mt-2 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  COVERS (PAX)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className={MB_CELL_CLS}>
                    <label
                      htmlFor={`mb_bankCoverLunch_${idx}`}
                      className="block text-[9px] font-bold text-slate-500"
                    >
                      LUNCH
                    </label>
                    <input
                      id={`mb_bankCoverLunch_${idx}`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={entry.coverLunch}
                      onChange={(e) =>
                        handleUpdateBankDiscount(entry.id, {
                          coverLunch: e.target.value,
                        })
                      }
                      placeholder="0"
                      className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                    />
                  </div>
                  <div className={MB_CELL_CLS}>
                    <label
                      htmlFor={`mb_bankCoverClosing_${idx}`}
                      className="block text-[9px] font-bold text-slate-500"
                    >
                      CLOSING
                    </label>
                    <input
                      id={`mb_bankCoverClosing_${idx}`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={entry.coverClosing}
                      onChange={(e) =>
                        handleUpdateBankDiscount(entry.id, {
                          coverClosing: e.target.value,
                        })
                      }
                      placeholder="0"
                      className={`${MB_CELL_INPUT_CLS} text-slate-900`}
                    />
                  </div>
                  <div className={MB_CELL_FROZEN_CLS}>
                    <label
                      htmlFor={`mb_bankCoverDinner_${idx}`}
                      className="block text-[9px] font-bold text-[#1E2A8A]"
                    >
                      DINNER (AUTO)
                    </label>
                    <input
                      id={`mb_bankCoverDinner_${idx}`}
                      type="text"
                      readOnly
                      tabIndex={-1}
                      onFocus={(e) => e.currentTarget.blur()}
                      value={coverDinnerVal}
                      className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#1E2A8A]`}
                    />
                  </div>
                </div>

                <div className="mt-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  REVENUE (IDR)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className={MB_CELL_CLS}>
                    <label
                      htmlFor={`mb_bankDiscLunch_${idx}`}
                      className="block text-[9px] font-bold text-slate-500"
                    >
                      LUNCH
                    </label>
                    <input
                      id={`mb_bankDiscLunch_${idx}`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={entry.discLunch}
                      onChange={(e) =>
                        handleUpdateBankDiscount(entry.id, {
                          discLunch: e.target.value,
                        })
                      }
                      placeholder="0"
                      className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                    />
                  </div>
                  <div className={MB_CELL_CLS}>
                    <label
                      htmlFor={`mb_bankDiscClosing_${idx}`}
                      className="block text-[9px] font-bold text-slate-500"
                    >
                      CLOSING
                    </label>
                    <input
                      id={`mb_bankDiscClosing_${idx}`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={entry.discClosing}
                      onChange={(e) =>
                        handleUpdateBankDiscount(entry.id, {
                          discClosing: e.target.value,
                        })
                      }
                      placeholder="0"
                      className={`${MB_CELL_INPUT_CLS} text-[#16A34A]`}
                    />
                  </div>
                  <div className={MB_CELL_FROZEN_CLS}>
                    <label
                      htmlFor={`mb_bankDiscDinner_${idx}`}
                      className="block text-[9px] font-bold text-[#1E2A8A]"
                    >
                      DINNER (AUTO)
                    </label>
                    <input
                      id={`mb_bankDiscDinner_${idx}`}
                      type="text"
                      readOnly
                      tabIndex={-1}
                      onFocus={(e) => e.currentTarget.blur()}
                      value={discDinnerVal}
                      className={`${MB_CELL_INPUT_CLS} cursor-not-allowed select-none text-[#EA580C]`}
                    />
                  </div>
                </div>

                <div className="mt-3 mb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  CUSTOM DISCOUNT (OPTIONAL)
                </div>
                <input
                  id={`mb_bankCustom_${idx}`}
                  type="number"
                  min="0"
                  inputMode="numeric"
                  aria-label={`${labelBank} Custom Discount`}
                  value={entry.customDisc ?? ''}
                  onChange={(e) =>
                    handleUpdateBankDiscount(entry.id, {
                      customDisc: e.target.value,
                    })
                  }
                  placeholder="Rp 0"
                  className="mt-1 w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. BOTTOM 2-COLUMN SECTION: ENTITLE DISCOUNT | CUSTOMER SATISFACTION + NOTES */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* LEFT: CEO / PAK YUDI + INVESTOR DISCOUNTS (.ent-wrap) */}
        <div className="rounded-[18px] border border-slate-200/80 bg-white p-4 text-slate-900 shadow-xs">
          <h4 className="mb-3 flex items-center gap-1.5 text-[13px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
            <User className="h-4 w-4 text-[#6C3BFF]" />
            <span>CEO / PAK YUDI</span>
          </h4>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3">
            <div className="flex items-center justify-between gap-2">
              <b className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E2A8A]">
                <User className="h-3.5 w-3.5 text-[#3B5BDB]" />
                <span>CEO / {ceoRecipientInfo.displayName.toUpperCase()}</span>
              </b>
              <span
                id="ceoTotal"
                className="font-mono text-xs font-extrabold text-[#DC2626] tabular-nums"
              >
                RP. {ceoClosing.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                id="btnCeoPakYudi"
                onClick={() => onChange(CEO_RECIPIENT_VAL_INDEX, '')}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                  !ceoRecipientInfo.isOther
                    ? 'bg-[#1E2A8A] text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-indigo-50'
                }`}
              >
                Pak Yudi
              </button>
              <button
                type="button"
                id="btnCeoOtherName"
                onClick={() =>
                  onChange(
                    CEO_RECIPIENT_VAL_INDEX,
                    `OTHER:${ceoRecipientInfo.customName}`,
                  )
                }
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                  ceoRecipientInfo.isOther
                    ? 'bg-[#6C3BFF] text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-[#1E2A8A] hover:bg-indigo-50'
                }`}
              >
                + Nama Lain / Rekan
              </button>
            </div>

            {ceoRecipientInfo.isOther && (
              <div className="mt-2">
                <input
                  id="dr_ceoRecipientName"
                  type="text"
                  aria-label="Nama Rekan Selain Pak Yudi"
                  value={ceoRecipientInfo.customName}
                  onChange={(e) =>
                    onChange(CEO_RECIPIENT_VAL_INDEX, `OTHER:${e.target.value}`)
                  }
                  placeholder="Ketik nama rekan / selain Pak Yudi..."
                  className="w-full rounded-[10px] border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 outline-none focus:border-[#6C3BFF]"
                />
                <p className="mt-1 text-[10px] font-medium text-slate-500">
                  Nama ini tampil di tabel rekapan discount · Di Copy WA tetap tercatat Pak Yudi
                </p>
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                <label
                  htmlFor="dr_ceoLunch"
                  className="block text-[9px] font-bold tracking-wider text-slate-500 uppercase"
                >
                  LUNCH DISC
                </label>
                <input
                  id="dr_ceoLunch"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  aria-label="CEO Lunch Discount"
                  value={values[27] ?? ''}
                  onChange={(e) => onChange(27, e.target.value)}
                  placeholder="RP 0"
                  className="w-full bg-transparent pt-1 font-mono text-lg font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                />
              </div>

              <div className="rounded-xl border border-indigo-200/70 bg-[#EEF2FF] p-2.5">
                <label
                  htmlFor="dr_ceoDinner"
                  className="block text-[9px] font-bold tracking-wider text-[#1E2A8A] uppercase"
                >
                  DINNER DISC
                </label>
                <input
                  id="dr_ceoDinner"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  onFocus={(e) => e.currentTarget.blur()}
                  aria-label="CEO Dinner Discount Auto"
                  value={formatRupiah(ceoDinner)}
                  className="w-full cursor-not-allowed select-none bg-transparent pt-1 font-mono text-lg font-extrabold text-[#1E2A8A] outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-white p-2.5">
              <label
                htmlFor="dr_ceoClosing"
                className="flex flex-wrap items-center gap-1.5 text-[9px] font-bold tracking-wider text-slate-500 uppercase"
              >
                <span>CLOSING</span>
                <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[8px] font-extrabold text-[#1E40AF]">
                  MANUAL
                </span>
              </label>
              <input
                id="dr_ceoClosing"
                type="number"
                min="0"
                inputMode="numeric"
                aria-label="CEO Closing Discount"
                value={values[29] ?? ''}
                onChange={(e) => onChange(29, e.target.value)}
                placeholder="RP 0"
                className="w-full bg-transparent pt-1 font-mono text-lg font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-[13px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
              <Users className="h-4 w-4 text-[#6C3BFF]" />
              <span>INVESTOR DISCOUNTS</span>
            </h4>
            <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[10px] font-bold text-[#1E2A8A]">
              Lunch Manual • Dinner Auto • Closing Manual
            </span>
          </div>

          {[
            {
              key: 'inv1' as const,
              num: 1,
              nameIdx: 30,
              revIdx: 31,
              lunchIdx: 32,
              lunchVal: inv1Lunch,
              dinnerVal: inv1Dinner,
              closingIdx: 34,
              closingVal: inv1Closing,
              nameVal: inv1Name,
            },
            {
              key: 'inv2' as const,
              num: 2,
              nameIdx: 35,
              revIdx: 36,
              lunchIdx: 37,
              lunchVal: inv2Lunch,
              dinnerVal: inv2Dinner,
              closingIdx: 39,
              closingVal: inv2Closing,
              nameVal: inv2Name,
            },
            {
              key: 'inv3' as const,
              num: 3,
              nameIdx: 40,
              revIdx: 41,
              lunchIdx: 42,
              lunchVal: inv3Lunch,
              dinnerVal: inv3Dinner,
              closingIdx: 44,
              closingVal: inv3Closing,
              nameVal: inv3Name,
            },
          ].map((inv) => {
            const displayName = inv.nameVal.trim() || `INVESTOR ${inv.num}`;
            const invTotal = inv.closingVal > 0 ? inv.closingVal : inv.lunchVal;
            const isNameLocked = lockedInvestors[inv.key];

            return (
              <div
                key={inv.key}
                className="mt-3 rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <b className="flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-[#1E2A8A]">
                    <User className="h-3.5 w-3.5 shrink-0 text-[#3B5BDB]" />
                    <span id={`label_inv${inv.num}`} className="truncate uppercase">
                      {displayName}
                    </span>
                    {isNameLocked && (
                      <span className="shrink-0 rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[9px] font-bold text-[#1E2A8A]">
                        TERKUNCI 1 PERIODE
                      </span>
                    )}
                  </b>
                  <span
                    id={`inv${inv.num}Total`}
                    className="shrink-0 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] tabular-nums whitespace-nowrap"
                  >
                    Total: Rp {invTotal.toLocaleString('id-ID')}
                  </span>
                </div>

                <input
                  id={`dr_inv${inv.num}Name`}
                  type="text"
                  readOnly={isNameLocked}
                  tabIndex={isNameLocked ? -1 : undefined}
                  title={
                    isNameLocked
                      ? 'Nama sudah dikunci 1 periode, baru bisa diganti ganti bulan'
                      : undefined
                  }
                  aria-label={`Nama Investor ${inv.num}`}
                  value={inv.nameVal}
                  onChange={(e) => {
                    if (isNameLocked) return;
                    onChange(inv.nameIdx, e.target.value);
                  }}
                  onBlur={(e) => {
                    if (isNameLocked) return;
                    const trimmed = e.target.value.trim();
                    if (trimmed && trimmed !== DEFAULT_INVESTOR_NAMES[inv.key]) {
                      saveMonthlyInvestorName(inv.key, trimmed);
                      setLockedInvestors((prev) => ({ ...prev, [inv.key]: true }));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder={`Investor ${inv.num}`}
                  className={`my-2.5 w-full rounded-[10px] px-3 py-2 text-sm font-extrabold outline-none transition-colors ${
                    isNameLocked
                      ? 'pointer-events-none cursor-not-allowed select-none border border-indigo-200/70 bg-[#EEF2FF] text-[#1E2A8A]'
                      : 'border border-slate-200/80 bg-white text-slate-900 focus:border-[#6C3BFF]'
                  }`}
                />

                <div className="mb-2 flex items-center gap-2">
                  <span className="shrink-0 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    REVENUE
                  </span>
                  <input
                    id={`dr_inv${inv.num}Rev`}
                    type="number"
                    min="0"
                    inputMode="numeric"
                    aria-label={`Revenue ${displayName}`}
                    value={values[inv.revIdx] ?? ''}
                    onChange={(e) => onChange(inv.revIdx, e.target.value)}
                    placeholder="Rp 0"
                    className="min-h-[38px] flex-1 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none transition-colors focus:border-[#6C3BFF]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                    <label
                      htmlFor={`dr_inv${inv.num}Lunch`}
                      className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-500 uppercase"
                    >
                      <span>LUNCH</span>
                      <span className="rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#166534]">
                        MANUAL
                      </span>
                    </label>
                    <input
                      id={`dr_inv${inv.num}Lunch`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      aria-label={`${displayName} Lunch`}
                      value={values[inv.lunchIdx] ?? ''}
                      onChange={(e) => onChange(inv.lunchIdx, e.target.value)}
                      placeholder="RP 0"
                      className="w-full bg-transparent pt-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                    <label
                      htmlFor={`dr_inv${inv.num}Closing`}
                      className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-500 uppercase"
                    >
                      <span>CLOSING</span>
                      <span className="rounded-full bg-[#DBEAFE] px-1.5 py-0.5 text-[8px] font-extrabold text-[#1E40AF]">
                        MANUAL
                      </span>
                    </label>
                    <input
                      id={`dr_inv${inv.num}Closing`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      aria-label={`${displayName} Closing`}
                      value={values[inv.closingIdx] ?? ''}
                      onChange={(e) => onChange(inv.closingIdx, e.target.value)}
                      placeholder="RP 0"
                      className="w-full bg-transparent pt-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                    />
                  </div>

                  <div className="rounded-xl border border-indigo-200/70 bg-[#EEF2FF] p-2.5">
                    <label
                      htmlFor={`dr_inv${inv.num}Dinner`}
                      className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-[#1E2A8A] uppercase"
                    >
                      <span>DINNER</span>
                      <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#92400E]">
                        AUTO / BLOCK
                      </span>
                    </label>
                    <input
                      id={`dr_inv${inv.num}Dinner`}
                      type="text"
                      readOnly
                      tabIndex={-1}
                      onFocus={(e) => e.currentTarget.blur()}
                      aria-label={`${displayName} Dinner Auto`}
                      value={formatRupiah(inv.dinnerVal)}
                      className="w-full cursor-not-allowed select-none bg-transparent pt-1 font-mono text-base font-extrabold text-[#1E2A8A] outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {extraInvestorEntries.map((entry, idx) => {
            const slotNum = 4 + idx;
            const computed = extraInvestorTotals.items[idx];
            const displayName = entry.name.trim() || `INVESTOR ${slotNum}`;
            const invTotal =
              computed.closing > 0 ? computed.closing : computed.lunch;

            return (
              <div
                key={entry.id}
                className="mt-3 rounded-[14px] border border-indigo-200/80 bg-[#F4F5F9] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <b className="flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-[#1E2A8A]">
                    <User className="h-3.5 w-3.5 shrink-0 text-[#6C3BFF]" />
                    <span className="truncate uppercase">{displayName}</span>
                    <span className="shrink-0 rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[9px] font-bold text-[#5B21B6]">
                      TAMBAHAN
                    </span>
                  </b>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                      Total: Rp {invTotal.toLocaleString('id-ID')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraInvestor(entry.id)}
                      title={`Hapus ${displayName}`}
                      aria-label={`Hapus ${displayName}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <input
                  id={`dr_inv${slotNum}Name`}
                  type="text"
                  aria-label={`Nama Investor ${slotNum}`}
                  value={entry.name}
                  onChange={(e) =>
                    handleUpdateExtraInvestor(entry.id, { name: e.target.value })
                  }
                  placeholder={`Nama Investor ${slotNum}`}
                  className="my-2.5 w-full rounded-[10px] border border-slate-200/80 bg-white px-3 py-2 text-sm font-extrabold text-slate-900 outline-none transition-colors focus:border-[#6C3BFF]"
                />

                <div className="mb-2 flex items-center gap-2">
                  <span className="shrink-0 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    REVENUE
                  </span>
                  <input
                    id={`dr_inv${slotNum}Rev`}
                    type="number"
                    min="0"
                    inputMode="numeric"
                    aria-label={`Revenue ${displayName}`}
                    value={entry.revenue}
                    onChange={(e) =>
                      handleUpdateExtraInvestor(entry.id, {
                        revenue: e.target.value,
                      })
                    }
                    placeholder="Rp 0"
                    className="min-h-[38px] flex-1 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none transition-colors focus:border-[#6C3BFF]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                    <label
                      htmlFor={`dr_inv${slotNum}Lunch`}
                      className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-500 uppercase"
                    >
                      <span>LUNCH</span>
                      <span className="rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#166534]">
                        MANUAL
                      </span>
                    </label>
                    <input
                      id={`dr_inv${slotNum}Lunch`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      aria-label={`${displayName} Lunch`}
                      value={entry.lunch}
                      onChange={(e) =>
                        handleUpdateExtraInvestor(entry.id, {
                          lunch: e.target.value,
                        })
                      }
                      placeholder="RP 0"
                      className="w-full bg-transparent pt-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                    <label
                      htmlFor={`dr_inv${slotNum}Closing`}
                      className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-500 uppercase"
                    >
                      <span>CLOSING</span>
                      <span className="rounded-full bg-[#DBEAFE] px-1.5 py-0.5 text-[8px] font-extrabold text-[#1E40AF]">
                        MANUAL
                      </span>
                    </label>
                    <input
                      id={`dr_inv${slotNum}Closing`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      aria-label={`${displayName} Closing`}
                      value={entry.closing}
                      onChange={(e) =>
                        handleUpdateExtraInvestor(entry.id, {
                          closing: e.target.value,
                        })
                      }
                      placeholder="RP 0"
                      className="w-full bg-transparent pt-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                    />
                  </div>

                  <div className="rounded-xl border border-indigo-200/70 bg-[#EEF2FF] p-2.5">
                    <label
                      htmlFor={`dr_inv${slotNum}Dinner`}
                      className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-[#1E2A8A] uppercase"
                    >
                      <span>DINNER</span>
                      <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#92400E]">
                        AUTO / BLOCK
                      </span>
                    </label>
                    <input
                      id={`dr_inv${slotNum}Dinner`}
                      type="text"
                      readOnly
                      tabIndex={-1}
                      onFocus={(e) => e.currentTarget.blur()}
                      aria-label={`${displayName} Dinner Auto`}
                      value={formatRupiah(computed.dinner)}
                      className="w-full cursor-not-allowed select-none bg-transparent pt-1 font-mono text-base font-extrabold text-[#1E2A8A] outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-dashed border-[#6C3BFF]/40 bg-[#F4F5F9]/70 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-600">
              {baseInvestorSlotsFull
                ? 'Slot Investor 1–3 sudah terisi semua. Tambahkan slot baru jika masih ada investor lain.'
                : 'Slot kolom investor habis? Tambahkan slot discount investor tambahan tanpa batas.'}
            </p>
            <button
              type="button"
              id="btnAddExtraInvestor"
              onClick={handleAddExtraInvestor}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-[#5B2BE8] active:scale-[0.99]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Slot Investor</span>
            </button>
          </div>

          {/* DISCOUNT CADANGAN (PILIHAN STANDAR & OTHER - MASUK REPORT, TIDAK MASUK COPY WA) */}
          <div className="mt-4 border-t border-slate-200/80 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-1.5 text-[13px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
                  <Tag className="h-4 w-4 text-[#6C3BFF]" />
                  <span>DISCOUNT CADANGAN</span>
                </h4>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                  Pilih jenis discount standar agar total report terjumlah akurat · Tidak masuk template Copy WA
                </p>
              </div>
              <button
                type="button"
                id="btnAddBackupDiscount"
                onClick={handleAddBackupDiscount}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-3.5 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-[#5B2BE8] active:scale-[0.99]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Discount Cadangan</span>
              </button>
            </div>

            {backupEntries.length === 0 ? (
              <div className="mt-3 rounded-[14px] border border-dashed border-slate-300 bg-[#F4F5F9]/70 px-3.5 py-3 text-xs text-slate-500">
                Belum ada discount cadangan. Klik{' '}
                <span className="font-bold text-[#1E2A8A]">Tambah Discount Cadangan</span>{' '}
                untuk memilih jenis discount tambahan.
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {backupEntries.map((entry, idx) => {
                  const computed = backupTotals.items[idx];
                  const canonicalName = entry.name.trim()
                    ? normalizeBackupDiscountName(entry.name, entry.category)
                    : '';
                  const isPreset = (
                    BACKUP_DISCOUNT_OPTIONS as readonly string[]
                  ).includes(canonicalName);
                  const selectValue = isPreset
                    ? canonicalName
                    : entry.category === BACKUP_DISCOUNT_OTHER_OPTION ||
                        canonicalName !== ''
                      ? BACKUP_DISCOUNT_OTHER_OPTION
                      : '';
                  const isOtherSelected =
                    selectValue === BACKUP_DISCOUNT_OTHER_OPTION;
                  const displayName = canonicalName
                    ? canonicalName
                    : isOtherSelected
                      ? BACKUP_DISCOUNT_OTHER_OPTION
                      : `PILIH DISCOUNT ${idx + 1}`;
                  const rowClosing = computed?.closing ?? 0;
                  const rowDinner = computed?.dinner ?? 0;

                  return (
                    <div
                      key={entry.id}
                      className="rounded-[14px] border border-slate-200/80 bg-[#F4F5F9] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <b className="flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-[#1E2A8A]">
                          <Tag className="h-3.5 w-3.5 shrink-0 text-[#6C3BFF]" />
                          <span className="truncate uppercase">{displayName}</span>
                        </b>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap text-[#1E2A8A] tabular-nums">
                            Total: Rp {rowClosing.toLocaleString('id-ID')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveBackupDiscount(entry.id)}
                            aria-label={`Hapus ${displayName}`}
                            title="Hapus discount cadangan"
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 transition-colors hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="my-2.5 space-y-2">
                        <select
                          id={`dr_backupSelect_${idx}`}
                          aria-label={`Pilih Jenis Discount Cadangan ${idx + 1}`}
                          value={selectValue}
                          onChange={(e) =>
                            handleSelectBackupDiscountType(entry.id, e.target.value)
                          }
                          className="min-h-[42px] w-full rounded-[10px] border border-slate-200/80 bg-white px-3 py-2 text-sm font-extrabold text-slate-900 outline-none transition-colors focus:border-[#6C3BFF]"
                        >
                          <option value="">-- Pilih Jenis Discount --</option>
                          {BACKUP_DISCOUNT_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                          <option value={BACKUP_DISCOUNT_OTHER_OPTION}>
                            {BACKUP_DISCOUNT_OTHER_OPTION}
                          </option>
                        </select>

                        {isOtherSelected && (
                          <input
                            id={`dr_backupName_${idx}`}
                            type="text"
                            aria-label={`Nama Discount Other ${idx + 1}`}
                            value={
                              entry.name.trim().toLowerCase() === 'other'
                                ? ''
                                : entry.name
                            }
                            onChange={(e) =>
                              handleUpdateBackupDiscount(entry.id, {
                                name: e.target.value,
                                category: BACKUP_DISCOUNT_OTHER_OPTION,
                              })
                            }
                            placeholder="Ketik nama discount lainnya (kosongkan jika 'Other')..."
                            className="min-h-[40px] w-full rounded-[10px] border border-slate-200/80 bg-white px-3 py-2 text-sm font-extrabold text-slate-900 outline-none transition-colors placeholder:font-medium placeholder:text-slate-400 focus:border-[#6C3BFF]"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                          <label
                            htmlFor={`dr_backupLunch_${idx}`}
                            className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-500 uppercase"
                          >
                            <span>LUNCH</span>
                            <span className="rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#166534]">
                              MANUAL
                            </span>
                          </label>
                          <input
                            id={`dr_backupLunch_${idx}`}
                            type="number"
                            min="0"
                            inputMode="numeric"
                            aria-label={`${displayName} Lunch`}
                            value={entry.lunch}
                            onChange={(e) =>
                              handleUpdateBackupDiscount(entry.id, {
                                lunch: e.target.value,
                              })
                            }
                            placeholder="RP 0"
                            className="w-full bg-transparent pt-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                          />
                        </div>

                        <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                          <label
                            htmlFor={`dr_backupClosing_${idx}`}
                            className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-500 uppercase"
                          >
                            <span>CLOSING</span>
                            <span className="rounded-full bg-[#DBEAFE] px-1.5 py-0.5 text-[8px] font-extrabold text-[#1E40AF]">
                              MANUAL
                            </span>
                          </label>
                          <input
                            id={`dr_backupClosing_${idx}`}
                            type="number"
                            min="0"
                            inputMode="numeric"
                            aria-label={`${displayName} Closing`}
                            value={entry.closing}
                            onChange={(e) =>
                              handleUpdateBackupDiscount(entry.id, {
                                closing: e.target.value,
                              })
                            }
                            placeholder="RP 0"
                            className="w-full bg-transparent pt-1 font-mono text-base font-extrabold text-slate-900 outline-none tabular-nums placeholder-slate-300"
                          />
                        </div>

                        <div className="rounded-xl border border-indigo-200/70 bg-[#EEF2FF] p-2.5">
                          <label
                            htmlFor={`dr_backupDinner_${idx}`}
                            className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-[#1E2A8A] uppercase"
                          >
                            <span>DINNER</span>
                            <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[8px] font-extrabold text-[#92400E]">
                              AUTO / BLOCK
                            </span>
                          </label>
                          <input
                            id={`dr_backupDinner_${idx}`}
                            type="text"
                            readOnly
                            tabIndex={-1}
                            onFocus={(e) => e.currentTarget.blur()}
                            aria-label={`${displayName} Dinner Auto`}
                            value={formatRupiah(rowDinner)}
                            className="w-full cursor-not-allowed select-none bg-transparent pt-1 font-mono text-base font-extrabold text-[#1E2A8A] outline-none tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: CUSTOMER SATISFACTION + NOTES */}
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl border border-indigo-200/80 bg-[#EEF2FF]/60 p-4">
            <h4 className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] font-extrabold text-[#1E2A8A]">
              <span className="flex items-center gap-2">
                <Smile className="h-4 w-4 text-emerald-600" />
                <span>Customer Satisfaction</span>
              </span>
              <span className="rounded-full bg-[#1E2A8A] px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-white">
                DIBEKUKAN / AUTO CS
              </span>
            </h4>
            <div
              id="csFrozenNote"
              className="mb-2.5 rounded-[10px] bg-[#EEF2FF] px-2.5 py-2 text-[11px] font-semibold text-[#1E2A8A]"
            >
              🔒 Customer Satisfaction dibekukan - Otomatis dari Bill CS hari ini:{' '}
              <b className="font-mono tabular-nums">
                Rp {csBillTotals.todayBill.toLocaleString('id-ID')}
              </b>{' '}
              (MTD:{' '}
              <span className="font-mono font-bold tabular-nums">
                Rp {csBillTotals.mtdBill.toLocaleString('id-ID')}
              </span>
              )
            </div>
            <label
              htmlFor="dr_csRev"
              className="mb-1.5 block text-[11px] font-semibold text-slate-600"
            >
              Revenue (Bill CS Otomatis)
            </label>
            <input
              id="dr_csRev"
              type="text"
              readOnly
              disabled
              tabIndex={-1}
              title={`Dibekukan - Otomatis dari Bill Customer Satisfaction: Rp ${csBillTotals.todayBill.toLocaleString('id-ID')}`}
              value={formatRupiah(csBillTotals.todayBill)}
              className="min-h-[44px] w-full cursor-not-allowed select-none rounded-[10px] border border-indigo-200/80 bg-[#EEF2FF] px-3 py-2.5 font-mono text-sm font-extrabold text-[#1E2A8A] tabular-nums outline-none"
            />
          </div>

          <div className="rounded-2xl border border-slate-200/70 bg-white p-4">
            <h4 className="mb-2.5 flex items-center gap-2 text-[13px] font-extrabold text-[#1E2A8A]">
              <FileText className="h-4 w-4 text-slate-600" />
              <span>Notes / Keterangan Harian</span>
            </h4>
            <input
              id="dr_notes"
              type="text"
              value={values[9] ?? ''}
              onChange={(e) => onChange(9, e.target.value)}
              placeholder="Tulis keterangan harian..."
              className={INV_INPUT_CLS}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
