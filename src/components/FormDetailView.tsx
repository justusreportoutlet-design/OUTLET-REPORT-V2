import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { OUTLETS, type MenuDefinition } from '../data/menus';
import type { DraftPayload, SubmissionRecord } from '../types/report';
import {
  createInitialDailyRevenueValues,
  DailyRevenueFormFields,
  loadMonthlyInvestorNames,
  recomputeDailyRevenueValues,
} from './DailyRevenueFormFields';
import { MenuIcon } from './MenuIcon';
import {
  extractStarCountsFromMatrix,
  GoogleReviewInputBox,
  saveGoogleReviewEntry,
} from './GoogleReviewInputBox';
import { ListAssetSection } from './ListAssetSection';
import { LostFoundSection } from './LostFoundSection';
import { ManpowerTableSection } from './ManpowerTableSection';
import { MenuStrategiSection } from './MenuStrategiSection';
import { MenuProjectionSection } from './MenuProjectionSection';
import { ManagerTableVisitSection } from './ManagerTableVisitSection';
import { GuestComplaintReportSection } from './GuestComplaintReportSection';
import { OperationalIssueSection } from './OperationalIssueSection';
import { MtdBudgetMenuFields } from './MtdBudgetMenuFields';
import { QualityAssuranceSection } from './QualityAssuranceSection';
import { CompetencyTestSection } from './CompetencyTestSection';
import {
  ReservasiFormFields,
  findReservasiConflicts,
  formatReservasiDateLabel,
  type ReservasiConflict,
} from './ReservasiFormFields';
import { SpecialMenuFormFields } from './SpecialMenuFormFields';
import {
  WeeklyOvertimeSection,
  loadNonOffAbsenceDetailsInRange,
} from './WeeklyOvertimeSection';
import {
  MANPOWER_SCHEDULE_UPDATED_EVENT,
  isAlfaShiftCode,
  isIzinShiftCode,
  isResignShiftCode,
  isSickShiftCode,
} from '../utils/manpowerSchedule';
import {
  applyAllDailyTargets,
  autoDistributeMtdBudget,
  clearAllDailyTargets,
  getDailyTargetForDate,
  getGlobalPattyCashPercent,
  loadMtdBudgetForDailyRevenue,
  loadMtdBudgetPeriod,
  resetMtdBudgetPeriod,
  saveDailyTarget,
  saveMtdBudgetAmount,
  savePattyCashPercent,
  type MtdBudgetPeriodData,
} from '../utils/mtdBudgetPeriod';
import {
  EXTRA_INVESTOR_DISCOUNT_VAL_INDEX,
  computeAnalytics,
  computeExtraInvestorDiscountTotals,
  getActiveSessionUser,
  loadAllSubmissions,
  parseNumericInput,
  saveInvestorTx,
} from '../utils/analytics';
import { syncLocalArrayStoreToCloud } from '../utils/cloudSync';

interface FormDetailViewProps {
  menu: MenuDefinition;
  defaultOutlet?: string;
  editingRecord?: SubmissionRecord | null;
  onCancelEdit?: () => void;
  onFinishEdit?: () => void;
  onBack: () => void;
  onOpenReport: () => void;
  onDraftChange: () => void;
  onDataChange?: () => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createEmptyMatrix(menu: MenuDefinition): string[][] {
  if (!menu.matrix) return [];
  return menu.matrix.rows.map(() => menu.matrix!.cols.map(() => ''));
}

export function FormDetailView({
  menu,
  defaultOutlet = '',
  editingRecord = null,
  onCancelEdit,
  onFinishEdit,
  onBack,
  onOpenReport,
  onDraftChange,
  onDataChange,
}: FormDetailViewProps) {
  const isEditing = Boolean(editingRecord && editingRecord.menu === menu.id);
  const outletSelectRef = useRef<HTMLSelectElement>(null);
  const cleanDefaultOutlet =
    defaultOutlet.trim().toLowerCase() === 'all' ||
    defaultOutlet.trim().toLowerCase() === 'semua outlet'
      ? ''
      : defaultOutlet.trim();
  const lockedOutlet = cleanDefaultOutlet;
  const isOutletLocked = lockedOutlet.length > 0;
  const viewOutletLabel = (() => {
    try {
      return localStorage.getItem('viewOutlet') || lockedOutlet || 'Semua Outlet';
    } catch {
      return lockedOutlet || 'Semua Outlet';
    }
  })();

  const [outlet, setOutlet] = useState(lockedOutlet || defaultOutlet);
  const [date, setDate] = useState(getTodayDateString);
  const [values, setValues] = useState<string[]>(() =>
    menu.id === 'dailyRevenue'
      ? createInitialDailyRevenueValues(
          Math.max(
            (menu.fields ?? []).length,
            EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
          ),
          undefined,
          lockedOutlet || defaultOutlet,
        )
      : (menu.fields ?? []).map(() => ''),
  );
  const valuesRef = useRef<string[]>(values);
  valuesRef.current = values;
  const [matrixValues, setMatrixValues] = useState<string[][]>(() =>
    createEmptyMatrix(menu),
  );
  const [outletError, setOutletError] = useState('');
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [mtdBudgetPeriod, setMtdBudgetPeriod] = useState<MtdBudgetPeriodData>(() =>
    loadMtdBudgetPeriod(new Date(), lockedOutlet || defaultOutlet),
  );
  const [submittedBanner, setSubmittedBanner] = useState<{
    label: string;
    outlet: string;
    date: string;
    time: string;
  } | null>(null);
  const [reservasiConflictWarning, setReservasiConflictWarning] = useState<
    ReservasiConflict[] | null
  >(null);
  const [scheduleSyncTick, setScheduleSyncTick] = useState(0);

  useEffect(() => {
    const bump = () => setScheduleSyncTick((t) => t + 1);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, bump);
    window.addEventListener('manpower-updated', bump);
    return () => {
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, bump);
      window.removeEventListener('manpower-updated', bump);
    };
  }, []);

  useEffect(() => {
    if (menu.id === 'mtdBudgetMenu') {
      setOutlet(defaultOutlet);
      setMtdBudgetPeriod(loadMtdBudgetPeriod(new Date(), defaultOutlet));
      setLastSavedText(null);
      setOutletError('');
      return;
    }

    if (editingRecord && editingRecord.menu === menu.id) {
      const resolvedOutlet =
        editingRecord.outlet?.trim() ||
        (isOutletLocked ? lockedOutlet : defaultOutlet);
      const resolvedDate = editingRecord.date || getTodayDateString();
      setOutlet(resolvedOutlet);
      setDate(resolvedDate);
      const targetLen =
        menu.id === 'dailyRevenue'
          ? Math.max(
              (menu.fields ?? []).length,
              editingRecord.vals?.length ?? 0,
              EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
            )
          : (menu.fields ?? []).length;
      const loadedVals = Array.from(
        { length: targetLen },
        (_, idx) => editingRecord.vals?.[idx] ?? '',
      );
      setValues(
        menu.id === 'dailyRevenue'
          ? recomputeDailyRevenueValues(loadedVals, resolvedDate, resolvedOutlet)
          : loadedVals,
      );
      if (menu.matrix) {
        setMatrixValues(
          menu.matrix.rows.map((_, ri) =>
            menu.matrix!.cols.map((__, ci) =>
              editingRecord.matrix?.values?.[ri]?.[ci] !== undefined
                ? String(editingRecord.matrix.values[ri][ci])
                : '',
            ),
          ),
        );
      } else {
        setMatrixValues([]);
      }
      setSubmittedBanner(null);
      setOutletError('');
      setLastSavedText(`Mode Edit · Tanggal ${resolvedDate}`);
      return;
    }

    const draftKey = `v2_draft_${menu.id}`;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DraftPayload>;
        const resolvedDate = parsed.date || getTodayDateString();
        const rawDraftOutlet = (parsed.outlet ?? defaultOutlet).trim();
        const normalizedDraftOutlet =
          rawDraftOutlet.toLowerCase() === 'all' ||
          rawDraftOutlet.toLowerCase() === 'semua outlet'
            ? ''
            : rawDraftOutlet;
        const resolvedOutlet = isOutletLocked
          ? lockedOutlet
          : normalizedDraftOutlet;
        setOutlet(resolvedOutlet);
        setDate(resolvedDate);
        const investorDefaults =
          menu.id === 'dailyRevenue' ? loadMonthlyInvestorNames() : null;
        const targetFieldLength =
          menu.id === 'dailyRevenue'
            ? Math.max(
                (menu.fields ?? []).length,
                parsed.vals?.length ?? 0,
                EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
              )
            : (menu.fields ?? []).length;
        const loadedValues = Array.from({ length: targetFieldLength }, (_, idx) => {
          const savedVal = parsed.vals?.[idx];
          if (savedVal && savedVal.trim() !== '') return savedVal;
          if (menu.id === 'dailyRevenue') {
            if (idx === 7 && savedVal === undefined) return '1500000';
            if (idx === 30) return investorDefaults!.inv1;
            if (idx === 35) return investorDefaults!.inv2;
            if (idx === 40) return investorDefaults!.inv3;
            if (idx === 58) return investorDefaults!.bank2;
            if (idx === 66) return investorDefaults!.bank1;
          }
          return savedVal ?? '';
        });
        if (menu.id === 'dailyRevenue') {
          if (
            (loadedValues[28] ?? '').trim() === '' &&
            (loadedValues[29] ?? '').trim() !== ''
          ) {
            const legacyLunch = Number(loadedValues[27]) || 0;
            const legacyClosing = Number(loadedValues[29]) || 0;
            loadedValues[28] = String(Math.max(0, legacyClosing - legacyLunch));
          }
          if (
            (loadedValues[74] ?? '').trim() === '' &&
            (loadedValues[17] ?? '').trim() !== ''
          ) {
            loadedValues[74] = String(
              (Number(loadedValues[14]) || 0) + (Number(loadedValues[17]) || 0),
            );
          }
          if (
            (loadedValues[75] ?? '').trim() === '' &&
            (loadedValues[18] ?? '').trim() !== ''
          ) {
            loadedValues[75] = String(
              (Number(loadedValues[15]) || 0) + (Number(loadedValues[18]) || 0),
            );
          }
          if (
            (loadedValues[76] ?? '').trim() === '' &&
            (loadedValues[19] ?? '').trim() !== ''
          ) {
            loadedValues[76] = String(
              (Number(loadedValues[16]) || 0) + (Number(loadedValues[19]) || 0),
            );
          }
        }
        setValues(
          menu.id === 'dailyRevenue'
            ? recomputeDailyRevenueValues(loadedValues, resolvedDate, resolvedOutlet)
            : loadedValues,
        );
        if (menu.matrix) {
          setMatrixValues(
            menu.matrix.rows.map((_, ri) =>
              menu.matrix!.cols.map((__, ci) => parsed.matrixVals?.[ri]?.[ci] ?? ''),
            ),
          );
        } else {
          setMatrixValues([]);
        }
        setLastSavedText('Draft dimuat dari perangkat');
      } else {
        setOutlet(defaultOutlet);
        const todayStr = getTodayDateString();
        setDate(todayStr);
        setValues(
          menu.id === 'dailyRevenue'
            ? createInitialDailyRevenueValues(
                Math.max(
                  (menu.fields ?? []).length,
                  EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
                ),
                todayStr,
                defaultOutlet,
              )
            : (menu.fields ?? []).map(() => ''),
        );
        setMatrixValues(createEmptyMatrix(menu));
        setLastSavedText(null);
      }
    } catch {
      setOutlet(defaultOutlet);
      const todayStr = getTodayDateString();
      setDate(todayStr);
      setValues(
        menu.id === 'dailyRevenue'
          ? createInitialDailyRevenueValues(
              Math.max(
                (menu.fields ?? []).length,
                EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
              ),
              todayStr,
              defaultOutlet,
            )
          : (menu.fields ?? []).map(() => ''),
      );
      setMatrixValues(createEmptyMatrix(menu));
      setLastSavedText(null);
    }
    setOutletError('');
  }, [menu, defaultOutlet, editingRecord, isOutletLocked, lockedOutlet]);

  const persistDraft = (
    nextOutlet: string,
    nextDate: string,
    nextVals: string[],
    nextMatrixVals: string[][],
  ) => {
    if (editingRecord && editingRecord.menu === menu.id) {
      return;
    }
    const hasFieldContent = nextVals.some((val) => val.trim().length > 0);
    const hasMatrixContent = nextMatrixVals.some((row) =>
      row.some((cell) => cell.trim().length > 0),
    );
    const hasContent =
      nextOutlet.trim().length > 0 || hasFieldContent || hasMatrixContent;
    const draftKey = `v2_draft_${menu.id}`;

    if (!hasContent) {
      localStorage.removeItem(draftKey);
      setLastSavedText(null);
      onDraftChange();
      return;
    }

    const payload: DraftPayload = {
      outlet: nextOutlet,
      date: nextDate,
      vals: menu.matrix ? undefined : nextVals,
      matrixVals: menu.matrix ? nextMatrixVals : undefined,
      updatedAt: Date.now(),
    };
    localStorage.setItem(draftKey, JSON.stringify(payload));
    const timeStr = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLastSavedText(`Tersimpan di perangkat · ${timeStr}`);
    onDraftChange();
  };

  const handleOutletChange = (val: string) => {
    if (isOutletLocked) {
      setOutlet(lockedOutlet);
      return;
    }
    setOutlet(val);
    setReservasiConflictWarning(null);
    if (outletError && val.trim()) {
      setOutletError('');
    }
    if (menu.id === 'mtdBudgetMenu') {
      setMtdBudgetPeriod(loadMtdBudgetPeriod(new Date(), val));
      setLastSavedText(null);
      return;
    }
    if (menu.id === 'dailyRevenue') {
      const next = recomputeDailyRevenueValues(values, date, val);
      setValues(next);
      persistDraft(val, date, next, matrixValues);
      return;
    }
    persistDraft(val, date, values, matrixValues);
  };

  const handleDateChange = (val: string) => {
    setDate(val);
    setReservasiConflictWarning(null);
    if (menu.id === 'dailyRevenue') {
      const next = recomputeDailyRevenueValues(values, val, outlet);
      setValues(next);
      persistDraft(outlet, val, next, matrixValues);
      return;
    }
    persistDraft(outlet, val, values, matrixValues);
  };

  const handleFieldChange = (idx: number, val: string) => {
    setReservasiConflictWarning(null);
    const draftNext = [...valuesRef.current];
    draftNext[idx] = val;
    const next =
      menu.id === 'dailyRevenue'
        ? recomputeDailyRevenueValues(draftNext, date, outlet)
        : draftNext;
    valuesRef.current = next;
    setValues(next);
    persistDraft(outlet, date, next, matrixValues);
  };

  const handleBatchFieldChange = (updates: Record<number, string>) => {
    setReservasiConflictWarning(null);
    const draftNext = [...valuesRef.current];
    const targetLen = Math.max(draftNext.length, (menu.fields ?? []).length);
    while (draftNext.length < targetLen) {
      draftNext.push('');
    }
    for (const [idxStr, val] of Object.entries(updates)) {
      const idx = Number(idxStr);
      if (Number.isInteger(idx) && idx >= 0) {
        draftNext[idx] = val;
      }
    }
    valuesRef.current = draftNext;
    setValues(draftNext);
    persistDraft(outlet, date, draftNext, matrixValues);
  };

  const handleReservasiAutoFill = (payload: {
    date?: string;
    updates: Record<number, string>;
    replaceEmpty?: boolean;
  }) => {
    setReservasiConflictWarning(null);
    const draftNext = [...valuesRef.current];
    const targetLen = Math.max(draftNext.length, (menu.fields ?? []).length);
    while (draftNext.length < targetLen) {
      draftNext.push('');
    }
    for (const [idxStr, val] of Object.entries(payload.updates)) {
      const idx = Number(idxStr);
      if (Number.isInteger(idx) && idx >= 0 && typeof val === 'string') {
        if (payload.replaceEmpty || val.trim() !== '') {
          draftNext[idx] = val;
        }
      }
    }
    const nextDate = payload.date?.trim() ? payload.date.trim() : date;
    if (payload.date?.trim()) {
      setDate(nextDate);
    }
    valuesRef.current = draftNext;
    setValues(draftNext);
    persistDraft(outlet, nextDate, draftNext, matrixValues);
  };

  const handleMatrixChange = (ri: number, ci: number, val: string) => {
    const next = matrixValues.map((row, rIdx) =>
      rIdx === ri ? row.map((cell, cIdx) => (cIdx === ci ? val : cell)) : row,
    );
    setMatrixValues(next);
    persistDraft(outlet, date, values, next);
  };

  const markMtdSaved = (next: MtdBudgetPeriodData) => {
    setMtdBudgetPeriod(next);
    const timeStr = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const scopeLabel = outlet.trim() || next.period;
    setLastSavedText(`Tersimpan (${scopeLabel}) · ${timeStr}`);
  };

  const handleMtdBudgetAmountChange = (val: string) => {
    markMtdSaved(saveMtdBudgetAmount(val, outlet));
  };

  const handleSavePattyCashPercent = (val: string) => {
    markMtdSaved(savePattyCashPercent(val, outlet));
  };

  const handleDailyTargetChange = (day: number, val: string) => {
    markMtdSaved(saveDailyTarget(day, val, outlet));
  };

  const handleApplyAllDaily = (val: string) => {
    markMtdSaved(applyAllDailyTargets(val, outlet));
  };

  const handleAutoDistributeDaily = () => {
    markMtdSaved(autoDistributeMtdBudget(outlet));
  };

  const handleClearAllDaily = () => {
    markMtdSaved(clearAllDailyTargets(outlet));
  };

  const handleResetDraft = () => {
    if (menu.id === 'mtdBudgetMenu') {
      setMtdBudgetPeriod(resetMtdBudgetPeriod(outlet));
      setLastSavedText(null);
      return;
    }
    localStorage.removeItem(`v2_draft_${menu.id}`);
    setOutlet(defaultOutlet);
    const todayStr = getTodayDateString();
    setDate(todayStr);
    setValues(
      menu.id === 'dailyRevenue'
        ? createInitialDailyRevenueValues(
            Math.max(
              (menu.fields ?? []).length,
              EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
            ),
            todayStr,
            defaultOutlet,
          )
        : (menu.fields ?? []).map(() => ''),
    );
    setMatrixValues(createEmptyMatrix(menu));
    setOutletError('');
    setLastSavedText(null);
    onDraftChange();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (menu.id === 'mtdBudgetMenu') {
      const latest = loadMtdBudgetPeriod(new Date(), outlet);
      setMtdBudgetPeriod(latest);
      setSubmittedBanner({
        label: menu.label,
        outlet: outlet.trim() || `Periode ${latest.period}`,
        date: getTodayDateString(),
        time: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const trimmedOutlet =
      isEditing && editingRecord?.outlet?.trim()
        ? editingRecord.outlet.trim()
        : isOutletLocked
          ? lockedOutlet
          : outlet.trim();
    if (!trimmedOutlet) {
      setOutletError('Pilih Nama Outlet terlebih dahulu sebelum mengirim form.');
      outletSelectRef.current?.focus();
      return;
    }

    if (menu.id === 'reservasi') {
      const conflicts = findReservasiConflicts({
        records: loadAllSubmissions(),
        outlet: trimmedOutlet,
        date,
        table: values[1] ?? '',
        waktu: values[2] ?? '',
        jam: values[7] ?? '',
        nowMs: Date.now(),
        excludeTs: isEditing ? editingRecord?.ts : undefined,
        excludeId: isEditing ? editingRecord?.id : undefined,
      });
      const isHardBlocked = conflicts.some(
        (c) => c.isCheckinLock || c.isMergedConflict,
      );
      if (isHardBlocked || (conflicts.length > 0 && !reservasiConflictWarning)) {
        setReservasiConflictWarning(conflicts);
        return;
      }
    }
    setReservasiConflictWarning(null);

    const activeUser = getActiveSessionUser();
    const record: SubmissionRecord = {
      ...(isEditing && editingRecord?.id ? { id: editingRecord.id } : {}),
      menu: menu.id,
      label: menu.label,
      outlet: trimmedOutlet,
      date,
      ts: isEditing && editingRecord ? editingRecord.ts : Date.now(),
      ...(activeUser.name
        ? { submittedByName: activeUser.name }
        : isEditing && editingRecord?.submittedByName
          ? { submittedByName: editingRecord.submittedByName }
          : {}),
      ...(activeUser.role
        ? { submittedByRole: activeUser.role }
        : isEditing && editingRecord?.submittedByRole
          ? { submittedByRole: editingRecord.submittedByRole }
          : {}),
    };

    if (menu.matrix) {
      const numericMatrix = matrixValues.map((row) =>
        row.map((cell) => {
          const parsed = Number(cell);
          return Number.isFinite(parsed) && cell.trim() !== '' ? parsed : 0;
        }),
      );
      record.matrix = {
        rows: menu.matrix.rows,
        cols: menu.matrix.cols,
        values: numericMatrix,
      };
      if (menu.id === 'googleReview') {
        const starCounts = extractStarCountsFromMatrix(matrixValues);
        saveGoogleReviewEntry({
          date,
          outlet: trimmedOutlet,
          ...starCounts,
        });
      }
    } else {
      if (menu.id === 'dailyRevenue') {
        const synced = recomputeDailyRevenueValues([...values], date, trimmedOutlet);
        const mtdPeriod = loadMtdBudgetForDailyRevenue(trimmedOutlet);
        if (synced.length > 0) synced[0] = getDailyTargetForDate(mtdPeriod, date);
        if (synced.length > 10) synced[10] = mtdPeriod.mtdBudget;
        record.vals = synced;

        const todayISO = getTodayDateString();
        if (date === todayISO) {
          const invSlots: Array<[number, number, number]> = [
            [30, 32, 34],
            [35, 37, 39],
            [40, 42, 44],
          ];
          for (const [nameIdx, lunchIdx, closingIdx] of invSlots) {
            const closingVal = parseNumericInput(synced[closingIdx]);
            const lunchVal = parseNumericInput(synced[lunchIdx]);
            const discVal = closingVal > 0 ? closingVal : lunchVal;
            const invName = (synced[nameIdx] ?? '').trim();
            if (discVal > 0 && invName) {
              saveInvestorTx(invName, discVal, trimmedOutlet, todayISO);
            }
          }
          const extraInvestorTotals = computeExtraInvestorDiscountTotals(
            synced[EXTRA_INVESTOR_DISCOUNT_VAL_INDEX],
          );
          for (const extraInv of extraInvestorTotals.items) {
            const discVal =
              extraInv.closing > 0 ? extraInv.closing : extraInv.lunch;
            if (discVal > 0 && extraInv.name.trim()) {
              saveInvestorTx(extraInv.name.trim(), discVal, trimmedOutlet, todayISO);
            }
          }
        }
      } else {
        record.vals = values;
      }
    }

    try {
      const existingRaw = localStorage.getItem('v2_data');
      const existing: SubmissionRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
      if (isEditing && editingRecord) {
        const matchIdx = existing.findIndex(
          (r) =>
            (editingRecord.id && r.id === editingRecord.id) ||
            (r.menu === editingRecord.menu && r.ts === editingRecord.ts),
        );
        if (matchIdx >= 0) {
          existing[matchIdx] = record;
        } else {
          existing.push(record);
        }
      } else {
        existing.push(record);
      }
      localStorage.setItem('v2_data', JSON.stringify(existing));
    } catch {
      localStorage.setItem('v2_data', JSON.stringify([record]));
    }

    void syncLocalArrayStoreToCloud('v2_data', trimmedOutlet);
    if (menu.id === 'googleReview') {
      void syncLocalArrayStoreToCloud('data_googleReview', trimmedOutlet);
    }
    if (menu.id === 'dailyRevenue') {
      void syncLocalArrayStoreToCloud('data_investor', trimmedOutlet);
    }

    if (isEditing) {
      onDataChange?.();
      if (onFinishEdit) {
        onFinishEdit();
        return;
      }
    }

    localStorage.removeItem(`v2_draft_${menu.id}`);
    const todayStr = getTodayDateString();
    setValues(
      menu.id === 'dailyRevenue'
        ? createInitialDailyRevenueValues(
            Math.max(
              (menu.fields ?? []).length,
              EXTRA_INVESTOR_DISCOUNT_VAL_INDEX + 1,
            ),
            todayStr,
            defaultOutlet,
          )
        : (menu.fields ?? []).map(() => ''),
    );
    setMatrixValues(createEmptyMatrix(menu));
    setOutlet(defaultOutlet);
    setDate(todayStr);
    setLastSavedText(null);
    onDraftChange();
    onDataChange?.();

    setSubmittedBanner({
      label: menu.label,
      outlet: trimmedOutlet,
      date,
      time: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section
      id="inputDataPage"
      data-page="input"
      className={menu.id === 'dailyRevenue' ? 'mx-auto w-full max-w-[1600px]' : 'mx-auto max-w-5xl'}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </button>

        <div className="flex items-center gap-3">
          {lastSavedText && (
            <span className="hidden text-xs font-medium text-slate-500 sm:inline tabular-nums">
              {lastSavedText}
            </span>
          )}
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3B5BDB]/20 bg-[#EEF2FF] px-4 py-2 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#E0E7FF] whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4" />
            Lihat Laporan
          </button>
        </div>
      </div>

      {submittedBanner && (
        <div
          role="status"
          className="mb-5 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-bold text-emerald-900">
                Sync &amp; Submit Berhasil
              </p>
              <p className="mt-0.5 text-xs text-emerald-700 tabular-nums">
                {submittedBanner.label} · Outlet: {submittedBanner.outlet} · Tanggal:{' '}
                {submittedBanner.date} · {submittedBanner.time} · Terkirim 1x
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={onOpenReport}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              Buka Laporan
            </button>
            <button
              type="button"
              onClick={() => setSubmittedBanner(null)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {isEditing && editingRecord && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4"
        >
          <div>
            <p className="text-sm font-extrabold text-amber-950">
              Mode Edit Laporan {menu.label}
            </p>
            <p className="mt-0.5 text-xs font-medium text-amber-800 tabular-nums">
              Mengedit data tanggal {editingRecord.date} · {editingRecord.outlet}
            </p>
          </div>
          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
            >
              Batal Edit
            </button>
          )}
        </div>
      )}

      {menu.id === 'managerTableVisit' ? (
        <ManagerTableVisitSection
          outlet={isOutletLocked ? lockedOutlet : outlet || lockedOutlet}
          date={date}
          mode="input"
          editable
          onDataChange={onDataChange}
        />
      ) : menu.id === 'operationalIssue' ? (
        <OperationalIssueSection
          outlet={isOutletLocked ? lockedOutlet : outlet || lockedOutlet}
          date={date}
          mode="input"
          editable
          onDataChange={onDataChange}
        />
      ) : (
      <form
        onSubmit={handleSubmit}
        noValidate
        className="input-card-main rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-8"
      >
        <div
          id="inputPageNote"
          className="mb-4 flex items-center gap-2 rounded-xl bg-[#EEF2FF] px-3.5 py-2.5 text-xs font-bold text-[#1E2A8A]"
        >
          <Pencil className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isEditing ? 'EDIT DATA - ' : 'INPUT DATA - '}
            {menu.id === 'cityLedger' ||
            menu.id === 'customerSatisfaction' ||
            menu.id === 'complimentary'
              ? 'City Ledger / Customer Satisfaction / Complimentary'
              : menu.label}
          </span>
        </div>

        <div className="mb-6 flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF] text-white">
              <MenuIcon name={menu.icon} className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                {menu.label} — {isEditing ? 'Edit Data' : 'Input'}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {isEditing
                  ? 'Ubah nilai yang diperlukan lalu klik Simpan Perubahan'
                  : 'Form Input Only · Draft tersimpan otomatis di perangkat'}
              </p>
            </div>
          </div>

          {isEditing && onCancelEdit ? (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex min-h-[40px] items-center gap-2 self-start rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 sm:self-center whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Batal Edit
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResetDraft}
              className="inline-flex min-h-[40px] items-center gap-2 self-start rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 sm:self-center whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Bersihkan Form
            </button>
          )}
        </div>

        {/* Info Outlet Terkunci untuk Input vs Outlet Lihat Data */}
        {isOutletLocked && (
          <div
            id="lockedOutletInfo"
            className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2.5 text-xs text-[#1E2A8A]"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              INPUT UNTUK: <b>{lockedOutlet}</b>
            </span>
            <span className="text-slate-400">|</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              LIHAT DATA: <b id="viewOutletLabel">{viewOutletLabel}</b>
            </span>
            <span className="text-[11px] font-medium text-slate-600">
              - Input outlet lain terkunci, lihat data boleh pindah outlet
            </span>
          </div>
        )}

        {/* Core Required Metadata: Outlet Dropdown & Tanggal */}
        <div
          className={`mb-6 grid grid-cols-1 gap-4 border-b border-slate-100 pb-6 ${
            menu.id === 'mtdBudgetMenu' ||
            menu.id === 'manPower' ||
            menu.id === 'overtime' ||
            menu.id === 'lostFound' ||
            menu.id === 'qualityAssurance' ||
            menu.id === 'listAsset' ||
            menu.id === 'competencyTest' ||
            menu.id === 'managerTableVisit' ||
            menu.id === 'operationalIssue' ||
            menu.id === 'guestComplaintReport'
              ? ''
              : 'sm:grid-cols-2'
          }`}
        >
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="outlet-input"
                className="block text-xs font-semibold tracking-wide text-slate-600"
              >
                Nama Outlet {menu.id !== 'mtdBudgetMenu' && <span className="text-[#FF4D2E]">*</span>}
              </label>
              {isOutletLocked && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1E2A8A]">
                  <Lock className="h-3 w-3" />
                  Terkunci 1 outlet
                </span>
              )}
            </div>
            <select
              ref={outletSelectRef}
              id="outlet-input"
              value={
                isEditing
                  ? outlet || editingRecord?.outlet || lockedOutlet
                  : isOutletLocked
                    ? lockedOutlet
                    : outlet
              }
              disabled={isOutletLocked || isEditing}
              onChange={(e) => handleOutletChange(e.target.value)}
              aria-invalid={Boolean(outletError)}
              className={`min-h-[46px] w-full rounded-xl border px-4 py-3 text-sm transition-colors focus:outline-none ${
                isOutletLocked || isEditing
                  ? 'cursor-not-allowed border-[#C7D2FE] bg-[#EEF2FF] font-bold text-[#1E2A8A]'
                  : outletError
                    ? 'border-red-500 bg-[#F4F5F9] font-medium text-slate-900 focus:border-red-500 focus:bg-white'
                    : 'border-slate-200 bg-[#F4F5F9] font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white'
              }`}
            >
              {isOutletLocked || isEditing ? (
                <option
                  value={
                    isEditing
                      ? outlet || editingRecord?.outlet || lockedOutlet
                      : lockedOutlet
                  }
                >
                  {isEditing
                    ? outlet || editingRecord?.outlet || lockedOutlet
                    : lockedOutlet}
                </option>
              ) : (
                <>
                  <option value="">
                    {menu.id === 'mtdBudgetMenu'
                      ? '-- Semua Outlet (Default) --'
                      : '-- Pilih Outlet --'}
                  </option>
                  {OUTLETS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </>
              )}
            </select>
            {outletError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                {outletError}
              </p>
            )}
          </div>

          {menu.id !== 'mtdBudgetMenu' &&
            menu.id !== 'manPower' &&
            menu.id !== 'overtime' &&
            menu.id !== 'lostFound' &&
            menu.id !== 'qualityAssurance' &&
            menu.id !== 'listAsset' &&
            menu.id !== 'competencyTest' &&
            menu.id !== 'managerTableVisit' &&
            menu.id !== 'operationalIssue' &&
            menu.id !== 'guestComplaintReport' && (
            <div>
              <label
                htmlFor="date-input"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
              >
                {menu.id === 'reservasi' ? 'Tanggal Reservasi' : 'Tanggal'}
              </label>
              <input
                id="date-input"
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
              />
              {menu.id === 'reservasi' && date && (
                <p className="mt-1 text-[11px] font-semibold text-sky-700">
                  {formatReservasiDateLabel(date).headline}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Google Review MTD Entry OR Matrix Table (GSI) OR Standard Fields */}
        {menu.id === 'googleReview' ? (
          <GoogleReviewInputBox
            date={date}
            outlet={isOutletLocked ? lockedOutlet : outlet}
            matrixValues={matrixValues}
            onDateChange={handleDateChange}
            onUpdateCounts={({ s5, s4, s3, s2, s1 }) => {
              const rows = menu.matrix?.rows ?? [];
              const cols = menu.matrix?.cols ?? [];
              const next = rows.map((_, ri) =>
                ri === rows.length - 1
                  ? [
                      s5 ? String(s5) : '',
                      s4 ? String(s4) : '',
                      s3 ? String(s3) : '',
                      s2 ? String(s2) : '',
                      s1 ? String(s1) : '',
                    ]
                  : cols.map(() => ''),
              );
              setMatrixValues(next);
              persistDraft(outlet, date, values, next);
            }}
          />
        ) : menu.matrix ? (
          <div>
            <p className="mb-3 text-xs font-semibold tracking-wider text-slate-600">
              {menu.matrix.heading}
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F4F5F9] text-xs font-bold tracking-wider text-slate-700">
                    <th className="border-b border-r border-slate-200 px-4 py-3 text-left whitespace-nowrap">
                      SUBJECT
                    </th>
                    {menu.matrix.cols.map((col) => (
                      <th
                        key={col}
                        className="border-b border-r border-slate-200 px-3 py-3 text-center last:border-r-0 whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {menu.matrix.rows.map((rowLabel, ri) => (
                    <tr
                      key={rowLabel}
                      className="border-b border-slate-200 last:border-b-0 hover:bg-slate-50/70"
                    >
                      <td className="border-r border-slate-200 px-4 py-2.5 text-left text-xs font-bold tracking-wide text-slate-800 sm:text-sm whitespace-nowrap">
                        {rowLabel}
                      </td>
                      {menu.matrix!.cols.map((colLabel, ci) => (
                        <td
                          key={`${rowLabel}-${colLabel}`}
                          className="border-r border-slate-200 p-1.5 text-center last:border-r-0"
                        >
                          <input
                            id={`matrix-${menu.id}-${ri}-${ci}`}
                            type="number"
                            min="0"
                            inputMode="numeric"
                            aria-label={`${rowLabel} ${colLabel}`}
                            placeholder="0"
                            value={matrixValues[ri]?.[ci] ?? ''}
                            onChange={(e) => handleMatrixChange(ri, ci, e.target.value)}
                            className="min-h-[42px] w-full min-w-[64px] rounded-lg border border-slate-200 bg-[#F4F5F9] px-2 py-2 text-center font-mono text-sm text-slate-900 tabular-nums placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Tabel Matrik Harian - Isi angka per kolom, kosong = 0.
            </p>
          </div>
        ) : menu.id === 'mtdBudgetMenu' ? (
          <MtdBudgetMenuFields
            data={mtdBudgetPeriod}
            outletName={outlet}
            currentMtdRevenue={
              computeAnalytics(
                loadAllSubmissions(),
                outlet.trim() || 'ALL',
                new Date(),
              ).mtdRevenue
            }
            globalPattyPercent={
              outlet.trim() ? getGlobalPattyCashPercent(new Date()) : null
            }
            onChangeMtdBudget={handleMtdBudgetAmountChange}
            onSavePattyCashPercent={handleSavePattyCashPercent}
            onChangeDailyTarget={handleDailyTargetChange}
            onApplyAllDaily={handleApplyAllDaily}
            onAutoDistribute={handleAutoDistributeDaily}
            onClearAllDaily={handleClearAllDaily}
          />
        ) : menu.id === 'dailyRevenue' ? (
          <DailyRevenueFormFields
            values={values}
            outlet={outlet}
            date={date}
            onChange={handleFieldChange}
          />
        ) : menu.id === 'manPower' ? (
          <ManpowerTableSection outlet={outlet || lockedOutlet} editable />
        ) : menu.id === 'overtime' ? (
          <WeeklyOvertimeSection outlet={outlet || lockedOutlet} editable />
        ) : menu.id === 'lostFound' ? (
          <LostFoundSection
            outlet={outlet || lockedOutlet}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'menuStrategi' ? (
          <MenuStrategiSection
            outlet={outlet || lockedOutlet}
            date={date}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'menuProjection' ? (
          <MenuProjectionSection
            outlet={outlet || lockedOutlet}
            date={date}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'qualityAssurance' ? (
          <QualityAssuranceSection
            outlet={outlet || lockedOutlet}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'listAsset' ? (
          <ListAssetSection
            outlet={outlet || lockedOutlet}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'competencyTest' ? (
          <CompetencyTestSection
            outlet={outlet || lockedOutlet}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'managerTableVisit' ? (
          <ManagerTableVisitSection
            outlet={outlet || lockedOutlet}
            date={date}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'operationalIssue' ? (
          <OperationalIssueSection
            outlet={outlet || lockedOutlet}
            date={date}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'guestComplaintReport' ? (
          <GuestComplaintReportSection
            outlet={outlet || lockedOutlet}
            date={date}
            mode="input"
            editable
            onDataChange={onDataChange}
          />
        ) : menu.id === 'customerSatisfaction' ||
          menu.id === 'cityLedger' ||
          menu.id === 'complimentary' ? (
          <SpecialMenuFormFields
            menuId={menu.id}
            outlet={
              isEditing
                ? outlet || editingRecord?.outlet || lockedOutlet
                : isOutletLocked
                  ? lockedOutlet
                  : outlet
            }
            values={values}
            onChange={handleFieldChange}
            onBatchChange={handleBatchFieldChange}
          />
        ) : menu.id === 'reservasi' ? (
          <ReservasiFormFields
            values={values}
            outlet={outlet || lockedOutlet}
            date={date}
            editingRecord={isEditing ? editingRecord : null}
            onChange={handleFieldChange}
            onAutoFill={handleReservasiAutoFill}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(menu.fields ?? []).map((field, idx) => {
              const fieldId = `field-${menu.id}-${idx}`;
              const isFullWidth = field.multiline || Boolean(field.quickOptions);

              return (
                <div key={fieldId} className={isFullWidth ? 'sm:col-span-2' : ''}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor={fieldId}
                      className="block text-xs font-semibold tracking-wide text-slate-600"
                    >
                      {field.label}
                    </label>
                  </div>

                  {field.selectOptions ? (
                    <select
                      id={fieldId}
                      value={values[idx] ?? ''}
                      onChange={(e) => handleFieldChange(idx, e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                    >
                      <option value="">{field.placeholder}</option>
                      {field.selectOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : field.multiline ? (
                    <textarea
                      id={fieldId}
                      rows={3}
                      value={values[idx] ?? ''}
                      onChange={(e) => handleFieldChange(idx, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                    />
                  ) : (
                    <input
                      id={fieldId}
                      type="text"
                      inputMode={field.inputMode ?? 'text'}
                      value={values[idx] ?? ''}
                      onChange={(e) => handleFieldChange(idx, e.target.value)}
                      placeholder={field.placeholder}
                      className={`min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none ${
                        field.inputMode ? 'font-mono tabular-nums' : ''
                      }`}
                    />
                  )}

                  {field.quickOptions && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {field.quickOptions.map((option) => {
                        const active = values[idx]?.trim().toLowerCase() === option.toLowerCase();
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => handleFieldChange(idx, option)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'border-[#6C3BFF] bg-[#6C3BFF]/10 text-[#6C3BFF]'
                                : 'border-slate-200 bg-[#F4F5F9] text-slate-600 hover:border-slate-300 hover:text-slate-900'
                            }`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {menu.id === 'pettyCash' &&
                    idx === 1 &&
                    (values[0] ?? '').trim().toLowerCase().includes('casual') &&
                    (() => {
                      const casualReasonOptions = [
                        'Tambahan Man Power',
                        'Back Up Staff Sakit',
                        'Back Up Staff Izin',
                        'Back Up Staff Alfa',
                        'Back Up Staff Resign',
                        'Other',
                      ];
                      const activeOutlet =
                        (isEditing
                          ? outlet || editingRecord?.outlet || lockedOutlet
                          : isOutletLocked
                            ? lockedOutlet
                            : outlet) || '';
                      const absentToday = date
                        ? (void scheduleSyncTick,
                          loadNonOffAbsenceDetailsInRange(activeOutlet, date, date))
                        : [];
                      const curText = (values[1] ?? '').trim();

                      return (
                        <div className="mt-2.5 space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 sm:col-span-2">
                          <div>
                            <div className="mb-1.5 text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                              Pilihan Keterangan Casual
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {casualReasonOptions.map((opt) => {
                                const isOther = opt === 'Other';
                                const isSelected = isOther
                                  ? curText !== '' &&
                                    !casualReasonOptions
                                      .filter((o) => o !== 'Other')
                                      .some((o) =>
                                        curText.toLowerCase().startsWith(o.toLowerCase()),
                                      )
                                  : curText.toLowerCase().startsWith(opt.toLowerCase());
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => {
                                      if (isOther) {
                                        handleFieldChange(1, '');
                                        document.getElementById(fieldId)?.focus();
                                      } else {
                                        handleFieldChange(1, opt);
                                      }
                                    }}
                                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                                      isSelected
                                        ? 'border-amber-600 bg-amber-600 text-white shadow-2xs'
                                        : 'border-amber-200 bg-white text-amber-900 hover:bg-amber-100'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="rounded-lg border border-amber-200/80 bg-white p-2.5">
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold tracking-wide text-slate-700 uppercase">
                              <span>
                                Staff Tidak Hadir (Selain OFF) Tanggal {date || '-'}
                              </span>
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[#1E2A8A]">
                                {absentToday.length} staff
                              </span>
                            </div>
                            {absentToday.length === 0 ? (
                              <div className="text-[11px] font-medium text-slate-500">
                                Tidak ada staff tidak hadir (selain OFF) tercatat di Schedule pada tanggal ini.
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {absentToday.map((st, sIdx) => {
                                  const c = st.code.toUpperCase();
                                  const badgeCls = isSickShiftCode(c)
                                    ? 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100'
                                    : isIzinShiftCode(c)
                                      ? 'border-yellow-200 bg-yellow-50 text-yellow-800 hover:bg-yellow-100'
                                      : isAlfaShiftCode(c)
                                        ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                        : isResignShiftCode(c)
                                          ? 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
                                          : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200';
                                  const backupPrefix = isSickShiftCode(c)
                                    ? 'Back Up Staff Sakit'
                                    : isIzinShiftCode(c)
                                      ? 'Back Up Staff Izin'
                                      : isAlfaShiftCode(c)
                                        ? 'Back Up Staff Alfa'
                                        : isResignShiftCode(c)
                                          ? 'Back Up Staff Resign'
                                          : 'Tambahan Man Power';
                                  return (
                                    <button
                                      key={`${st.outlet}-${st.staffName}-${st.code}-${sIdx}`}
                                      type="button"
                                      onClick={() =>
                                        handleFieldChange(
                                          1,
                                          `${backupPrefix} - ${st.staffName}`,
                                        )
                                      }
                                      title={`Klik untuk isi keterangan back up ${st.staffName}${st.reason ? ` (${st.reason})` : ''}`}
                                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${badgeCls}`}
                                    >
                                      <span>{st.staffName}</span>
                                      <span className="font-normal opacity-80">
                                        · {st.statusLabel}
                                        {!isResignShiftCode(c) && c !== 'CUTI'
                                          ? ` (${c})`
                                          : ''}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                </div>
              );
            })}
          </div>
        )}

        {/* Submit Footer */}
        {menu.id !== 'manPower' &&
          menu.id !== 'overtime' &&
          menu.id !== 'lostFound' &&
          menu.id !== 'menuStrategi' &&
          menu.id !== 'menuProjection' &&
          menu.id !== 'qualityAssurance' &&
          menu.id !== 'listAsset' &&
          menu.id !== 'competencyTest' &&
          menu.id !== 'managerTableVisit' &&
          menu.id !== 'operationalIssue' &&
          menu.id !== 'guestComplaintReport' &&
          menu.id !== 'googleReview' && (
          <div className="mt-7 space-y-4 border-t border-slate-100 pt-5">
            {reservasiConflictWarning && reservasiConflictWarning.length > 0 && (() => {
              const hasLockConflict = reservasiConflictWarning.some((c) => c.isCheckinLock);
              const hasMergedConflict = reservasiConflictWarning.some((c) => c.isMergedConflict);
              const isHardBlocked = hasLockConflict || hasMergedConflict;
              return (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-300 bg-red-50 p-4 text-red-950"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                    <div className="flex-1 text-xs leading-relaxed">
                      <p className="text-sm font-extrabold text-red-900">
                        {hasLockConflict
                          ? 'Table Terkunci (Check-in 3 Jam)'
                          : hasMergedConflict
                            ? 'Table Sudah Di-merge oleh Reservasi Lain'
                            : 'Peringatan Bentrok Table & Waktu Reservasi'}
                      </p>
                      <p className="mt-0.5 font-medium text-red-800">
                        {hasLockConflict ? (
                          <>
                            Table <b>{values[1]?.trim()}</b> pada tanggal <b>{date}</b> sedang digunakan (Check-in) dan otomatis terbuka setelah 3 jam:
                          </>
                        ) : hasMergedConflict ? (
                          <>
                            Nomor table pada pilihan <b>{values[1]?.trim()}</b> sudah di-merge untuk reservasi lain di jam/sesi yang sama pada tanggal <b>{date}</b> dan tidak dapat digunakan:
                          </>
                        ) : (
                          <>
                            Table <b>{values[1]?.trim()}</b> di waktu yang sama pada tanggal{' '}
                            <b>{date}</b> sudah terisi oleh:
                          </>
                        )}
                      </p>
                      <ul className="mt-1.5 space-y-0.5 font-semibold text-red-900">
                        {reservasiConflictWarning.map((c, idx) => (
                          <li key={`submit-conflict-${c.record.ts}-${idx}`}>
                            · {c.guestName} ({c.pax} Pax) — Table {c.table}
                            {c.isMergedConflict ? ' [MERGE]' : ''} · {c.waktuDisplay}
                            {c.isCheckinLock && c.unlockTimeLabel
                              ? ` — Terkunci s/d ${c.unlockTimeLabel} (${c.remainingText} lagi)`
                              : ''}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setReservasiConflictWarning(null)}
                          className="min-h-[40px] rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-900 hover:bg-red-100"
                        >
                          {isHardBlocked ? 'Pilih Table Lain' : 'Ubah Table / Waktu'}
                        </button>
                        {!isHardBlocked && (
                          <button
                            type="submit"
                            className="min-h-[40px] rounded-xl bg-red-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-700"
                          >
                            Tetap Simpan Reservasi
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <button
              type="submit"
              className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#6C3BFF] to-[#3B82F6] px-6 py-3.5 text-sm font-extrabold tracking-wide text-white shadow-sm transition-transform hover:brightness-105 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C3BFF]"
            >
              <RefreshCw className="h-4 w-4" />
              {isEditing
                ? 'SIMPAN PERUBAHAN'
                : menu.id === 'mtdBudgetMenu'
                  ? 'SIMPAN PERIODE'
                  : 'SYNC & SUBMIT'}
            </button>
          </div>
        )}
      </form>
      )}
    </section>
  );
}
