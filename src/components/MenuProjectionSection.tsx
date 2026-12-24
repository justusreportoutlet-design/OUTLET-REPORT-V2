import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  Image as ImageIcon,
  ListChecks,
  Plus,
  Save,
  Search,
  Target,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  MENU_STRATEGI_UPDATED_EVENT,
  getEffectiveMenuCatalog,
  type MenuStrategiItem,
} from '../data/menuStrategiCatalog';
import { OUTLETS } from '../data/menus';
import {
  formatDateRangeLabelID,
  formatRupiah,
  getTodayDateISO,
  matchesReportDateRange,
  type EyeReportPeriod,
  type ReportDateRange,
} from '../utils/analytics';
import {
  MENU_PROJECTION_UPDATED_EVENT,
  aggregateProjectionsByPeriod,
  aggregateStaffProjectionRanking,
  buildMenuProjectionWaText,
  computeAchievementStats,
  computeStaffAchievement,
  formatProjectionDateID,
  getAchievementToneClasses,
  getDailyProjection,
  loadMenuProjectionForOutlets,
  loadMenuProjectionStore,
  saveDailyProjection,
  type DailyMenuProjection,
  type ProjectionMenuTarget,
  type StaffProjectionEntry,
} from '../utils/menuProjection';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
import {
  MANPOWER_SCHEDULE_UPDATED_EVENT,
  getScheduleCodeDef,
  isOffShiftCode,
  isWorkShiftCode,
  loadManpowerScheduleStore,
  makeStaffScheduleKey,
} from '../utils/manpowerSchedule';
import {
  downloadMenuProjectionHtmlFile,
  downloadMenuProjectionImagePng,
  renderMenuProjectionCanvasDataUrl,
  type MenuProjectionExportData,
} from '../utils/menuProjectionImageExport';
import { getManpowerStaffOptions } from './ManpowerTableSection';

interface MenuProjectionSectionProps {
  outlet: string;
  date?: string;
  mode: 'input' | 'report';
  editable?: boolean;
  defaultPeriod?: EyeReportPeriod;
  dateRange?: ReportDateRange | null;
  effectiveToday?: Date;
  onDataChange?: () => void;
}

const PERIOD_OPTIONS: Array<{ id: EyeReportPeriod; label: string }> = [
  { id: 'harian', label: 'Harian' },
  { id: 'mingguan', label: 'Weekly' },
  { id: 'bulanan', label: 'Bulanan' },
  { id: 'tahunan', label: 'Tahunan' },
];

export function MenuProjectionSection({
  outlet,
  date,
  mode,
  editable = true,
  defaultPeriod = 'harian',
  dateRange = null,
  effectiveToday,
  onDataChange,
}: MenuProjectionSectionProps) {
  const effectiveTodayKey = effectiveToday ? effectiveToday.getTime() : -1;
  const resolvedToday = useMemo(
    () => (effectiveTodayKey >= 0 ? new Date(effectiveTodayKey) : new Date()),
    [effectiveTodayKey],
  );
  const normalizedOutlet = outlet.trim();
  const initialDate = (date || '').trim() || getTodayDateISO(resolvedToday);
  const catalogOutlet =
    normalizedOutlet ||
    (typeof window !== 'undefined' ? localStorage.getItem('inputOutlet')?.trim() : '') ||
    OUTLETS[0];
  const targetOutlets = useMemo(
    () => (normalizedOutlet ? [normalizedOutlet] : [...OUTLETS]),
    [normalizedOutlet],
  );

  const [revision, setRevision] = useState(0);
  const [innerTab, setInnerTab] = useState<'input' | 'report'>(
    mode === 'input' && editable ? 'input' : 'report',
  );
  const [inputDate, setInputDate] = useState(initialDate);
  const [reportPeriod, setReportPeriod] = useState<EyeReportPeriod>(defaultPeriod);
  const [expandedBucketKey, setExpandedBucketKey] = useState<string | null>(null);
  const [showMenuPicker, setShowMenuPicker] = useState(true);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCatFilter, setMenuCatFilter] = useState('ALL');
  const [selectedStaffToAdd, setSelectedStaffToAdd] = useState('');
  const [manualStaffName, setManualStaffName] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(true);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const hasUnsavedRef = useRef(false);
  hasUnsavedRef.current = hasUnsaved;
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);
  const [showAllStaffOverride, setShowAllStaffOverride] = useState(false);

  const [draft, setDraft] = useState<DailyMenuProjection>(() =>
    normalizedOutlet
      ? getDailyProjection(normalizedOutlet, initialDate)
      : { date: initialDate, projectionMenuIds: [], staffEntries: [], updatedAt: 0 },
  );

  const reload = useCallback(() => setRevision((n) => n + 1), []);

  useEffect(() => {
    setInnerTab(mode === 'input' && editable ? 'input' : 'report');
  }, [mode, editable]);

  useEffect(() => {
    if (date && date.trim()) {
      setInputDate(date.trim());
    }
  }, [date]);

  useEffect(() => {
    setReportPeriod(defaultPeriod);
  }, [defaultPeriod]);

  useEffect(() => {
    const onProjUpdate = () => reload();
    const onMpUpdate = () => reload();
    const onMenuUpdate = () => reload();
    const onScheduleUpdate = () => reload();
    window.addEventListener(MENU_PROJECTION_UPDATED_EVENT, onProjUpdate);
    window.addEventListener('manpower-updated', onMpUpdate);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, onMenuUpdate);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, onScheduleUpdate);
    return () => {
      window.removeEventListener(MENU_PROJECTION_UPDATED_EVENT, onProjUpdate);
      window.removeEventListener('manpower-updated', onMpUpdate);
      window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, onMenuUpdate);
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, onScheduleUpdate);
    };
  }, [reload]);

  // Load draft when outlet or inputDate changes
  useEffect(() => {
    if (!normalizedOutlet) {
      setDraft({
        date: inputDate,
        projectionMenuIds: [],
        staffEntries: [],
        updatedAt: 0,
      });
      setHasUnsaved(false);
      hasUnsavedRef.current = false;
      return;
    }
    const loaded = getDailyProjection(normalizedOutlet, inputDate);
    setDraft(loaded);
    setHasUnsaved(false);
    hasUnsavedRef.current = false;
    setSaveNotice(null);
  }, [normalizedOutlet, inputDate]);

  // Refresh draft on remote update if user has no unsaved edits
  useEffect(() => {
    if (revision === 0 || !normalizedOutlet || hasUnsavedRef.current) return;
    setDraft(getDailyProjection(normalizedOutlet, inputDate));
  }, [revision, normalizedOutlet, inputDate]);

  const catalog = useMemo(() => {
    void revision;
    return getEffectiveMenuCatalog(catalogOutlet);
  }, [catalogOutlet, revision]);

  const catalogMap = useMemo(() => {
    const m = new Map<string, MenuStrategiItem>();
    for (const item of catalog) m.set(item.id, item);
    return m;
  }, [catalog]);

  const catalogCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalog) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalog]);

  const manpowerStaff = useMemo(() => {
    void revision;
    return normalizedOutlet ? getManpowerStaffOptions(normalizedOutlet) : [];
  }, [normalizedOutlet, revision]);

  // Schedule attendance lookup for inputDate (months[YYYY-MM][staffKey][dayStr])
  const scheduleInfo = useMemo(() => {
    void revision;
    if (!normalizedOutlet || !/^\d{4}-\d{2}-\d{2}$/.test(inputDate)) {
      return {
        hasScheduleForDate: false,
        shiftByStaff: new Map<string, { code: string; time: string; isWork: boolean; isOff: boolean }>(),
        presentStaff: manpowerStaff,
      };
    }
    const monthKey = inputDate.slice(0, 7);
    const dayStr = String(Number(inputDate.slice(8, 10)));
    const store = loadManpowerScheduleStore(normalizedOutlet);
    const monthMap = store.months[monthKey] ?? {};
    const shiftByStaff = new Map<
      string,
      { code: string; time: string; isWork: boolean; isOff: boolean }
    >();
    let anyScheduleRecorded = false;
    for (const mp of manpowerStaff) {
      const code = (monthMap[makeStaffScheduleKey(mp.name)]?.[dayStr] ?? '').trim().toUpperCase();
      if (!code) continue;
      anyScheduleRecorded = true;
      const def = getScheduleCodeDef(code);
      shiftByStaff.set(mp.name.toLowerCase(), {
        code,
        time: def?.time ?? code,
        isWork: isWorkShiftCode(code),
        isOff: isOffShiftCode(code),
      });
    }
    const presentStaff = anyScheduleRecorded
      ? manpowerStaff.filter((mp) => shiftByStaff.get(mp.name.toLowerCase())?.isWork)
      : manpowerStaff;
    return {
      hasScheduleForDate: anyScheduleRecorded,
      shiftByStaff,
      presentStaff,
    };
  }, [normalizedOutlet, inputDate, manpowerStaff, revision]);

  const defaultProjectionCount = useMemo(() => {
    void revision;
    return normalizedOutlet
      ? loadMenuProjectionStore(normalizedOutlet).defaultProjectionMenuIds.length
      : 0;
  }, [normalizedOutlet, revision]);

  const selectedMenuItems = useMemo(() => {
    const list: MenuStrategiItem[] = [];
    for (const id of draft.projectionMenuIds) {
      const found = catalogMap.get(id);
      if (found) list.push(found);
    }
    return list;
  }, [draft.projectionMenuIds, catalogMap]);

  const filteredCatalog = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return catalog.filter((item) => {
      if (menuCatFilter !== 'ALL' && item.category !== menuCatFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.category} ${item.remark ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [catalog, menuSearch, menuCatFilter]);

  const draftTotals = useMemo(
    () => computeAchievementStats(draft.staffEntries.flatMap((s) => s.items)),
    [draft.staffEntries],
  );

  const toggleProjectionMenu = (menuId: string) => {
    setDraft((prev) => {
      const exists = prev.projectionMenuIds.includes(menuId);
      const nextIds = exists
        ? prev.projectionMenuIds.filter((id) => id !== menuId)
        : [...prev.projectionMenuIds, menuId];
      return { ...prev, projectionMenuIds: nextIds };
    });
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const makeTargetRowFromMenu = (item: MenuStrategiItem): ProjectionMenuTarget => ({
    menuId: item.id,
    menuName: item.name,
    category: item.category,
    price: item.price,
    targetQty: 1,
    actualQty: 0,
  });

  const handleAddStaff = (nameRaw?: string, roleRaw?: string, deptRaw?: string) => {
    const name = (nameRaw ?? selectedStaffToAdd).trim();
    if (!name) return;
    const foundMp = manpowerStaff.find(
      (m) => m.name.toLowerCase() === name.toLowerCase(),
    );
    const role = (roleRaw ?? foundMp?.role ?? '').trim();
    const department = (deptRaw ?? foundMp?.department ?? '').trim();

    setDraft((prev) => {
      if (
        prev.staffEntries.some(
          (s) => s.staffName.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return prev;
      }
      const starterItems = selectedMenuItems.map(makeTargetRowFromMenu);
      const nextEntry: StaffProjectionEntry = {
        staffName: foundMp?.name ?? name,
        staffRole: role,
        staffDepartment: department,
        items: starterItems,
      };
      return {
        ...prev,
        staffEntries: [...prev.staffEntries, nextEntry],
      };
    });
    setSelectedStaffToAdd('');
    setManualStaffName('');
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleLoadServiceStaff = () => {
    if (manpowerStaff.length === 0) return;
    const basePool =
      scheduleInfo.hasScheduleForDate && scheduleInfo.presentStaff.length > 0
        ? scheduleInfo.presentStaff
        : manpowerStaff;
    const serviceOnly = basePool.filter((m) =>
      /(service|foh|floor|front|waiter|server|captain|supervisor|greeter|manager)/i.test(
        `${m.department} ${m.role}`,
      ),
    );
    const pool = serviceOnly.length > 0 ? serviceOnly : basePool;
    setDraft((prev) => {
      const existingLower = new Set(
        prev.staffEntries.map((s) => s.staffName.toLowerCase()),
      );
      const additions: StaffProjectionEntry[] = [];
      for (const mp of pool) {
        if (existingLower.has(mp.name.toLowerCase())) continue;
        additions.push({
          staffName: mp.name,
          staffRole: mp.role,
          staffDepartment: mp.department,
          items: selectedMenuItems.map(makeTargetRowFromMenu),
        });
      }
      if (additions.length === 0) return prev;
      return {
        ...prev,
        staffEntries: [...prev.staffEntries, ...additions],
      };
    });
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleRemoveStaff = (staffIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      staffEntries: prev.staffEntries.filter((_, i) => i !== staffIdx),
    }));
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleAddMenuRowToStaff = (staffIdx: number) => {
    setDraft((prev) => {
      const nextEntries = prev.staffEntries.map((entry, idx) => {
        if (idx !== staffIdx) return entry;
        const usedIds = new Set(entry.items.map((it) => it.menuId));
        const candidate =
          selectedMenuItems.find((m) => !usedIds.has(m.id)) ??
          selectedMenuItems[0] ??
          catalog[0];
        if (!candidate) return entry;
        return {
          ...entry,
          items: [...entry.items, makeTargetRowFromMenu(candidate)],
        };
      });
      return { ...prev, staffEntries: nextEntries };
    });
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleAssignAllProjectionMenusToStaff = (staffIdx: number) => {
    if (selectedMenuItems.length === 0) return;
    setDraft((prev) => {
      const nextEntries = prev.staffEntries.map((entry, idx) => {
        if (idx !== staffIdx) return entry;
        const existingIds = new Set(entry.items.map((it) => it.menuId));
        const additions = selectedMenuItems
          .filter((m) => !existingIds.has(m.id))
          .map(makeTargetRowFromMenu);
        if (additions.length === 0) return entry;
        return { ...entry, items: [...entry.items, ...additions] };
      });
      return { ...prev, staffEntries: nextEntries };
    });
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleChangeStaffMenuRow = (
    staffIdx: number,
    rowIdx: number,
    newMenuId: string,
  ) => {
    const item = catalogMap.get(newMenuId);
    if (!item) return;
    setDraft((prev) => ({
      ...prev,
      staffEntries: prev.staffEntries.map((entry, sIdx) => {
        if (sIdx !== staffIdx) return entry;
        return {
          ...entry,
          items: entry.items.map((row, rIdx) =>
            rIdx === rowIdx
              ? {
                  ...row,
                  menuId: item.id,
                  menuName: item.name,
                  category: item.category,
                  price: item.price,
                }
              : row,
          ),
        };
      }),
    }));
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleUpdateStaffQty = (
    staffIdx: number,
    rowIdx: number,
    field: 'targetQty' | 'actualQty',
    nextVal: number,
  ) => {
    const cleanVal = Math.max(0, Math.round(Number(nextVal) || 0));
    setDraft((prev) => ({
      ...prev,
      staffEntries: prev.staffEntries.map((entry, sIdx) => {
        if (sIdx !== staffIdx) return entry;
        return {
          ...entry,
          items: entry.items.map((row, rIdx) =>
            rIdx === rowIdx ? { ...row, [field]: cleanVal } : row,
          ),
        };
      }),
    }));
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleRemoveStaffMenuRow = (staffIdx: number, rowIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      staffEntries: prev.staffEntries.map((entry, sIdx) => {
        if (sIdx !== staffIdx) return entry;
        return {
          ...entry,
          items: entry.items.filter((_, rIdx) => rIdx !== rowIdx),
        };
      }),
    }));
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleSave = () => {
    if (!normalizedOutlet) {
      setSaveNotice('Pilih outlet terlebih dahulu sebelum menyimpan.');
      return;
    }
    saveDailyProjection(normalizedOutlet, inputDate, draft, saveAsDefault);
    setHasUnsaved(false);
    hasUnsavedRef.current = false;
    setSaveNotice(
      `Menu Projection Harian tanggal ${formatProjectionDateID(inputDate)} berhasil disimpan.`,
    );
    onDataChange?.();
  };

  const handleCopyWa = () => {
    const text = buildMenuProjectionWaText(normalizedOutlet, inputDate, draft);
    copyPlainTextSyncOrAsync(text);
    setCopiedWa(true);
    window.setTimeout(() => setCopiedWa(false), 2200);
  };

  // REPORT DATA
  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const allFilteredProjections = useMemo(() => {
    void revision;
    const raw = loadMenuProjectionForOutlets(targetOutlets);
    if (!hasDateRange) return raw;
    return raw.filter((row) => matchesReportDateRange(row.date, dateRange));
  }, [targetOutlets, hasDateRange, dateRange, revision]);

  const periodBuckets = useMemo(
    () => aggregateProjectionsByPeriod(allFilteredProjections, reportPeriod),
    [allFilteredProjections, reportPeriod],
  );

  const staffRanking = useMemo(
    () => aggregateStaffProjectionRanking(allFilteredProjections),
    [allFilteredProjections],
  );

  const reportSummary = useMemo(() => {
    const allItems = allFilteredProjections.flatMap((row) =>
      row.daily.staffEntries.flatMap((s) => s.items),
    );
    const stats = computeAchievementStats(allItems);
    const uniqueDates = new Set(allFilteredProjections.map((r) => r.date)).size;
    return {
      ...stats,
      uniqueDates,
      staffCount: staffRanking.length,
    };
  }, [allFilteredProjections, staffRanking.length]);

  useEffect(() => {
    if (periodBuckets.length === 0) {
      setExpandedBucketKey(null);
      return;
    }
    setExpandedBucketKey((prev) =>
      prev && periodBuckets.some((b) => b.key === prev)
        ? prev
        : periodBuckets[0].key,
    );
  }, [periodBuckets]);

  const renderAchievementBadge = (pct: number) => {
    const tone = getAchievementToneClasses(pct);
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${tone.badge}`}
      >
        {pct.toFixed(1)}%
      </span>
    );
  };

  const renderInputView = () => {
    const totalTone = getAchievementToneClasses(draftTotals.qtyPct);
    const assignedStaffSet = new Set(
      draft.staffEntries.map((s) => s.staffName.toLowerCase()),
    );
    const staffSourcePool =
      scheduleInfo.hasScheduleForDate && !showAllStaffOverride
        ? scheduleInfo.presentStaff
        : manpowerStaff;
    const availableManpower = staffSourcePool.filter(
      (m) => !assignedStaffSet.has(m.name.toLowerCase()),
    );

    return (
      <div className="space-y-4">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C7D2FE]/80 bg-[#EEF2FF]/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-bold text-[#1E2A8A]">
              <Calendar className="h-4 w-4 text-[#3B5BDB]" />
              <span>Tanggal Projection:</span>
              <input
                type="date"
                value={inputDate}
                onChange={(e) => setInputDate(e.target.value)}
                className="min-h-[36px] rounded-lg border border-[#C7D2FE] bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#1E2A8A] focus:border-[#3B5BDB] focus:outline-none"
              />
            </label>
            <span className="text-xs font-semibold text-slate-600">
              Outlet: <b className="font-black text-[#1E2A8A]">{normalizedOutlet || 'Pilih Outlet'}</b>
            </span>
            {hasUnsaved && (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 uppercase">
                Belum Disimpan
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {draft.staffEntries.length > 0 && (
              <button
                type="button"
                onClick={handleCopyWa}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  copiedWa
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                {copiedWa ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedWa ? 'WA Tersalin' : 'Copy WA'}
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={!normalizedOutlet}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#17206B] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan Projection
            </button>
          </div>
        </div>

        {saveNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{saveNotice}</span>
          </div>
        )}

        {/* Live KPI Summary */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
              Total Target
            </p>
            <p className="mt-1 font-mono text-lg font-black text-slate-900 tabular-nums">
              {draftTotals.targetQty.toLocaleString('id-ID')} Qty
            </p>
            <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
              {formatRupiah(draftTotals.targetValue)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
              Total Actual Terjual
            </p>
            <p className="mt-1 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
              {draftTotals.actualQty.toLocaleString('id-ID')} Qty
            </p>
            <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#3B5BDB] tabular-nums">
              {formatRupiah(draftTotals.actualValue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
              Achievement Total
            </p>
            <p className={`mt-1 font-mono text-lg font-black tabular-nums ${totalTone.text}`}>
              {draftTotals.qtyPct.toFixed(1)}%
            </p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${totalTone.bar}`}
                style={{ width: `${Math.min(100, draftTotals.qtyPct)}%` }}
              />
            </div>
          </div>
          <div className="rounded-2xl border border-[#6C3BFF]/25 bg-[#F5F2FF]/60 p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-[#6C3BFF] uppercase">
              Menu &amp; Staff Aktif
            </p>
            <p className="mt-1 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
              {draft.staffEntries.length} Staff
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#6C3BFF]">
              {selectedMenuItems.length} Menu Projection dipilih
            </p>
          </div>
        </div>

        {/* STEP 1: PILIH MENU PROJECTION DARI MENU LIST */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <button
            type="button"
            onClick={() => setShowMenuPicker((v) => !v)}
            className="flex w-full items-center justify-between gap-2 bg-[#F4F5F9]/80 px-4 py-3 text-left transition-colors hover:bg-[#EEF2FF]/60"
          >
            <div className="flex flex-wrap items-center gap-2">
              <ListChecks className="h-4 w-4 text-[#6C3BFF]" />
              <span className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
                1. Pilih Menu untuk Menu Projection ({selectedMenuItems.length} Dipilih)
              </span>
              {defaultProjectionCount > 0 && (
                <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#3B5BDB]">
                  Default: {defaultProjectionCount} menu
                </span>
              )}
            </div>
            {showMenuPicker ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </button>

          {selectedMenuItems.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-white px-4 py-2.5">
              {selectedMenuItems.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A]"
                >
                  <span>{m.name}</span>
                  <span className="font-mono text-[10px] text-[#3B5BDB]">
                    {formatRupiah(m.price)}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleProjectionMenu(m.id)}
                    aria-label={`Hapus ${m.name} dari Menu Projection`}
                    className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-rose-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {showMenuPicker && (
            <div className="space-y-3 border-t border-slate-100 p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Cari dari Menu List untuk dimasukkan ke Projection..."
                    className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
                  />
                </div>
                <select
                  value={menuCatFilter}
                  onChange={(e) => setMenuCatFilter(e.target.value)}
                  aria-label="Filter kategori menu projection"
                  className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 focus:border-[#3B5BDB] focus:outline-none"
                >
                  <option value="ALL">Semua Kategori ({catalog.length})</option>
                  {catalogCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={saveAsDefault}
                    onChange={(e) => setSaveAsDefault(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#6C3BFF]"
                  />
                  Simpan sebagai default menu projection
                </label>
              </div>

              <div className="grid max-h-[260px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCatalog.map((item) => {
                  const selected = draft.projectionMenuIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleProjectionMenu(item.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                        selected
                          ? 'border-[#3B5BDB] bg-[#EEF2FF] text-[#1E2A8A] shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{item.name}</p>
                        <p className="truncate text-[10px] font-medium text-slate-500">
                          {item.category} · {formatRupiah(item.price)}
                        </p>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          selected
                            ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* STEP 2: STAFF & TARGET MENU (MAN POWER OUTLET) */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#1E2A8A]" />
              <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
                2. Target &amp; Actual per Staff (Dari Man Power {normalizedOutlet || 'Outlet'})
              </h3>
            </div>

            {manpowerStaff.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {scheduleInfo.hasScheduleForDate && (
                  <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700">
                    Sesuai Schedule Hadir: {scheduleInfo.presentStaff.length} staff
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleLoadServiceStaff}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1 text-[11px] font-extrabold text-[#1E2A8A] transition-colors hover:bg-[#E0E7FF]"
                >
                  <Users className="h-3.5 w-3.5" />
                  {scheduleInfo.hasScheduleForDate
                    ? 'Muat Staff Hadir (Schedule)'
                    : 'Muat Semua Staff Service'}
                </button>
              </div>
            )}
          </div>

          {/* Add Staff Controls */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {manpowerStaff.length > 0 ? (
                <>
                  <select
                    value={selectedStaffToAdd}
                    onChange={(e) => setSelectedStaffToAdd(e.target.value)}
                    aria-label="Pilih nama staff sesuai schedule kehadiran"
                    className="min-h-[40px] min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-[#3B5BDB] focus:outline-none"
                  >
                    <option value="">
                      {scheduleInfo.hasScheduleForDate && !showAllStaffOverride
                        ? `-- Pilih Staff Hadir Sesuai Schedule (${availableManpower.length} tersedia) --`
                        : `-- Pilih Staff Man Power (${availableManpower.length} tersedia) --`}
                    </option>
                    {availableManpower.map((mp) => {
                      const sh = scheduleInfo.shiftByStaff.get(mp.name.toLowerCase());
                      const shiftLabel = sh
                        ? ` [${sh.isWork ? sh.time : sh.code}]`
                        : '';
                      return (
                        <option key={`${mp.department}-${mp.name}`} value={mp.name}>
                          {mp.name}
                          {mp.role ? ` — ${mp.role}` : ''} ({mp.department}){shiftLabel}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddStaff()}
                    disabled={!selectedStaffToAdd}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#5B2BE8] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    Tambah Staff
                  </button>
                </>
              ) : (
              <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <p className="w-full text-[11px] font-semibold text-amber-800">
                  Data Man Power untuk outlet <b>{normalizedOutlet || '-'}</b> belum tersedia. Isi menu Man Power agar nama staff otomatis muncul, atau tambahkan nama secara manual di bawah:
                </p>
                <input
                  type="text"
                  value={manualStaffName}
                  onChange={(e) => setManualStaffName(e.target.value)}
                  placeholder="Ketik nama staff..."
                  className="min-h-[38px] min-w-[200px] flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddStaff(manualStaffName)}
                  disabled={!manualStaffName.trim()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#6C3BFF] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Tambah
                </button>
              </div>
            )}
            </div>
            {manpowerStaff.length > 0 && scheduleInfo.hasScheduleForDate && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={showAllStaffOverride}
                  onChange={(e) => setShowAllStaffOverride(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#6C3BFF]"
                />
                Tampilkan semua staff Man Power (termasuk OFF / CUTI / belum terjadwal)
              </label>
            )}
          </div>

          {/* Staff Cards */}
          {draft.staffEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
              <Target className="mx-auto mb-2 h-7 w-7 text-slate-300" />
              <p className="text-xs font-bold text-slate-600">
                Belum ada staff di Menu Projection tanggal {formatProjectionDateID(inputDate)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Pilih Menu Projection di atas, lalu tambahkan nama staff dari Man Power outlet. Setiap staff bisa menjual lebih dari 1 menu.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {draft.staffEntries.map((staff, staffIdx) => {
                const stAch = computeStaffAchievement(staff);
                const tone = getAchievementToneClasses(stAch.qtyPct);
                return (
                  <div
                    key={`proj-staff-${staffIdx}-${staff.staffName}`}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                  >
                    {/* Staff Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1E2A8A] font-mono text-[10px] font-black text-white">
                            {staffIdx + 1}
                          </span>
                          <h4 className="text-sm font-black text-[#1E2A8A]">
                            {staff.staffName}
                          </h4>
                          {(staff.staffRole || staff.staffDepartment) && (
                            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                              {[staff.staffRole, staff.staffDepartment]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <p className="font-mono text-xs font-black text-slate-900 tabular-nums">
                              {stAch.actualQty} / {stAch.targetQty} Qty
                            </p>
                            <p className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                              {formatRupiah(stAch.actualValue)}
                            </p>
                          </div>
                          {renderAchievementBadge(stAch.qtyPct)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStaff(staffIdx)}
                          title={`Hapus ${staff.staffName}`}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-1 w-full bg-slate-100">
                      <div
                        className={`h-full transition-all ${tone.bar}`}
                        style={{ width: `${Math.min(100, stAch.qtyPct)}%` }}
                      />
                    </div>

                    {/* Multi-Menu Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
                            <th className="px-3 py-2 text-left">Menu yang Harus Dijual</th>
                            <th className="w-32 px-2 py-2 text-center">Target Qty</th>
                            <th className="w-32 px-2 py-2 text-center">Actual Terjual</th>
                            <th className="w-28 px-2 py-2 text-right">Nilai Actual</th>
                            <th className="w-24 px-2 py-2 text-center">Achievement</th>
                            <th className="w-10 px-2 py-2 text-center" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {staff.items.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-3 py-3 text-center text-[11px] text-slate-400"
                              >
                                Belum ada menu yang ditugaskan. Klik &ldquo;+ Tambah Menu&rdquo; di bawah.
                              </td>
                            </tr>
                          ) : (
                            staff.items.map((row, rowIdx) => {
                              const rowPct =
                                row.targetQty > 0
                                  ? (row.actualQty / row.targetQty) * 100
                                  : 0;
                              const rowTone = getAchievementToneClasses(rowPct);
                              return (
                                <tr
                                  key={`staff-${staffIdx}-row-${rowIdx}`}
                                  className="hover:bg-slate-50/70"
                                >
                                  <td className="px-3 py-2">
                                    <select
                                      value={row.menuId}
                                      onChange={(e) =>
                                        handleChangeStaffMenuRow(
                                          staffIdx,
                                          rowIdx,
                                          e.target.value,
                                        )
                                      }
                                      aria-label={`Pilih menu untuk ${staff.staffName}`}
                                      className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-[#1E2A8A] focus:border-[#3B5BDB] focus:outline-none"
                                    >
                                      {selectedMenuItems.length > 0 && (
                                        <optgroup label="Menu Projection Dipilih">
                                          {selectedMenuItems.map((m) => (
                                            <option key={`sel-${m.id}`} value={m.id}>
                                              {m.name} ({formatRupiah(m.price)})
                                            </option>
                                          ))}
                                        </optgroup>
                                      )}
                                      <optgroup label="Semua Menu List">
                                        {catalog
                                          .filter(
                                            (m) =>
                                              !draft.projectionMenuIds.includes(m.id),
                                          )
                                          .map((m) => (
                                            <option key={`all-${m.id}`} value={m.id}>
                                              {m.name} ({formatRupiah(m.price)})
                                            </option>
                                          ))}
                                      </optgroup>
                                    </select>
                                  </td>
                                  <td className="px-2 py-2">
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateStaffQty(
                                            staffIdx,
                                            rowIdx,
                                            'targetQty',
                                            row.targetQty - 1,
                                          )
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Target qty ${row.menuName}`}
                                        value={row.targetQty > 0 ? String(row.targetQty) : ''}
                                        placeholder="0"
                                        onChange={(e) =>
                                          handleUpdateStaffQty(
                                            staffIdx,
                                            rowIdx,
                                            'targetQty',
                                            Number(e.target.value.replace(/[^\d]/g, '')),
                                          )
                                        }
                                        className="h-7 w-12 rounded-md border border-slate-200 bg-[#F4F5F9] text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateStaffQty(
                                            staffIdx,
                                            rowIdx,
                                            'targetQty',
                                            row.targetQty + 1,
                                          )
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-2 py-2">
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateStaffQty(
                                            staffIdx,
                                            rowIdx,
                                            'actualQty',
                                            row.actualQty - 1,
                                          )
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Actual qty ${row.menuName}`}
                                        value={row.actualQty > 0 ? String(row.actualQty) : ''}
                                        placeholder="0"
                                        onChange={(e) =>
                                          handleUpdateStaffQty(
                                            staffIdx,
                                            rowIdx,
                                            'actualQty',
                                            Number(e.target.value.replace(/[^\d]/g, '')),
                                          )
                                        }
                                        className="h-7 w-12 rounded-md border border-[#C7D2FE] bg-[#EEF2FF]/70 text-center font-mono text-xs font-black text-[#1E2A8A] tabular-nums focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateStaffQty(
                                            staffIdx,
                                            rowIdx,
                                            'actualQty',
                                            row.actualQty + 1,
                                          )
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
                                    {formatRupiah(row.actualQty * row.price)}
                                  </td>
                                  <td className="px-2 py-2 text-center">
                                    <span className={`font-mono text-xs font-extrabold tabular-nums ${rowTone.text}`}>
                                      {rowPct.toFixed(0)}%
                                    </span>
                                  </td>
                                  <td className="px-2 py-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveStaffMenuRow(staffIdx, rowIdx)
                                      }
                                      aria-label="Hapus menu"
                                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Add More Menu Actions */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleAddMenuRowToStaff(staffIdx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-[#EEF2FF]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Menu
                      </button>
                      {selectedMenuItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAssignAllProjectionMenusToStaff(staffIdx)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#3B5BDB] hover:bg-[#E0E7FF]"
                        >
                          <ListChecks className="h-3.5 w-3.5" />
                          Tambahkan Semua Menu Projection ({selectedMenuItems.length})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderReportView = () => {
    const overallTone = getAchievementToneClasses(reportSummary.qtyPct);
    const activePeriodLabel =
      PERIOD_OPTIONS.find((p) => p.id === reportPeriod)?.label ?? 'Harian';

    return (
      <div className="space-y-4">
        {/* Period Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
              <CalendarDays className="h-3.5 w-3.5 text-[#3B5BDB]" />
              Laporan:
            </span>
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReportPeriod(opt.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                  reportPeriod === opt.id
                    ? 'bg-[#1E2A8A] text-white shadow-xs'
                    : 'bg-[#F4F5F9] text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
            <span>{normalizedOutlet || 'Semua Outlet'}</span>
            {hasDateRange && (
              <span className="rounded-lg border border-indigo-200 bg-[#EEF2FF] px-2 py-0.5 font-bold text-[#1E2A8A]">
                Filter: {formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                const expData: MenuProjectionExportData = {
                  outletLabel: normalizedOutlet || 'Semua Outlet',
                  dateLabel: hasDateRange
                    ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
                    : `${activePeriodLabel} (${reportSummary.uniqueDates} Hari)`,
                  fileDateSlug: hasDateRange
                    ? `${dateRange!.start}_${dateRange!.end}`
                    : `${reportPeriod}-${getTodayDateISO(resolvedToday)}`,
                  totalTargetQty: reportSummary.targetQty,
                  totalActualQty: reportSummary.actualQty,
                  totalQtyPct: reportSummary.qtyPct,
                  totalTargetValue: reportSummary.targetValue,
                  totalActualValue: reportSummary.actualValue,
                  staffRows: staffRanking,
                  showOutletCol: !normalizedOutlet,
                };
                const url = renderMenuProjectionCanvasDataUrl(expData);
                downloadMenuProjectionImagePng(url, expData.outletLabel, expData.fileDateSlug);
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-indigo-200 bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Gambar PNG
            </button>
            <button
              type="button"
              onClick={() => {
                const expData: MenuProjectionExportData = {
                  outletLabel: normalizedOutlet || 'Semua Outlet',
                  dateLabel: hasDateRange
                    ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
                    : `${activePeriodLabel} (${reportSummary.uniqueDates} Hari)`,
                  fileDateSlug: hasDateRange
                    ? `${dateRange!.start}_${dateRange!.end}`
                    : `${reportPeriod}-${getTodayDateISO(resolvedToday)}`,
                  totalTargetQty: reportSummary.targetQty,
                  totalActualQty: reportSummary.actualQty,
                  totalQtyPct: reportSummary.qtyPct,
                  totalTargetValue: reportSummary.targetValue,
                  totalActualValue: reportSummary.actualValue,
                  staffRows: staffRanking,
                  showOutletCol: !normalizedOutlet,
                };
                downloadMenuProjectionHtmlFile(expData);
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              HTML
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
              Total Target ({activePeriodLabel})
            </p>
            <p className="mt-1 font-mono text-lg font-black text-slate-900 tabular-nums">
              {reportSummary.targetQty.toLocaleString('id-ID')} Qty
            </p>
            <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
              {formatRupiah(reportSummary.targetValue)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
              Total Actual Terjual
            </p>
            <p className="mt-1 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
              {reportSummary.actualQty.toLocaleString('id-ID')} Qty
            </p>
            <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#3B5BDB] tabular-nums">
              {formatRupiah(reportSummary.actualValue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
              Achievement Total
            </p>
            <p className={`mt-1 font-mono text-lg font-black tabular-nums ${overallTone.text}`}>
              {reportSummary.qtyPct.toFixed(1)}%
            </p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${overallTone.bar}`}
                style={{ width: `${Math.min(100, reportSummary.qtyPct)}%` }}
              />
            </div>
          </div>
          <div className="rounded-2xl border border-[#6C3BFF]/25 bg-[#F5F2FF]/60 p-3.5">
            <p className="text-[10px] font-extrabold tracking-wide text-[#6C3BFF] uppercase">
              Cakupan Data
            </p>
            <p className="mt-1 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
              {reportSummary.uniqueDates} Hari
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#6C3BFF]">
              {reportSummary.staffCount} Staff tercatat
            </p>
          </div>
        </div>

        {/* Period Recap Table (Harian / Weekly / Bulanan / Tahunan) */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
            <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
              Rekap Laporan {activePeriodLabel} ({periodBuckets.length} Periode)
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              Klik baris untuk melihat detail per Staff &amp; per Menu
            </span>
          </div>

          {periodBuckets.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <TrendingUp className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-bold text-slate-600">
                Belum ada data Menu Projection Harian
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Pilih Menu Projection dan input target/actual staff pada tab Input Menu Projection Harian.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                    <th className="px-4 py-2.5 text-left">
                      {reportPeriod === 'harian'
                        ? 'Tanggal'
                        : reportPeriod === 'mingguan'
                          ? 'Minggu (Weekly)'
                          : reportPeriod === 'bulanan'
                            ? 'Bulan'
                            : 'Tahun'}
                    </th>
                    <th className="px-2.5 py-2.5 text-center">Hari</th>
                    <th className="px-2.5 py-2.5 text-center">Staff</th>
                    <th className="px-2.5 py-2.5 text-center">Target Qty</th>
                    <th className="px-2.5 py-2.5 text-center">Actual Qty</th>
                    <th className="px-3 py-2.5 text-right">Target Rp</th>
                    <th className="px-3 py-2.5 text-right">Actual Rp</th>
                    <th className="w-40 px-4 py-2.5 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodBuckets.map((bucket) => {
                    const isExpanded = expandedBucketKey === bucket.key;
                    const bTone = getAchievementToneClasses(bucket.qtyPct);
                    return (
                      <Fragment key={bucket.key}>
                        <tr
                          onClick={() =>
                            setExpandedBucketKey(isExpanded ? null : bucket.key)
                          }
                          className={`cursor-pointer transition-colors ${
                            isExpanded
                              ? 'bg-[#EEF2FF]/70'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4 shrink-0 text-[#3B5BDB]" />
                              ) : (
                                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                              )}
                              <div>
                                <p className="font-extrabold text-[#1E2A8A]">
                                  {bucket.label}
                                </p>
                                <p className="text-[10px] font-medium text-slate-500">
                                  {bucket.subLabel}
                                  {bucket.outletCount > 1
                                    ? ` · ${bucket.outletCount} Outlet`
                                    : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2.5 py-3 text-center font-mono font-bold text-slate-700 tabular-nums">
                            {bucket.dateCount}
                          </td>
                          <td className="px-2.5 py-3 text-center font-mono font-bold text-slate-700 tabular-nums">
                            {bucket.staffCount}
                          </td>
                          <td className="px-2.5 py-3 text-center font-mono font-bold text-slate-800 tabular-nums">
                            {bucket.targetQty.toLocaleString('id-ID')}
                          </td>
                          <td className="px-2.5 py-3 text-center font-mono font-black text-[#1E2A8A] tabular-nums">
                            {bucket.actualQty.toLocaleString('id-ID')}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                            {formatRupiah(bucket.targetValue)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                            {formatRupiah(bucket.actualValue)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              {renderAchievementBadge(bucket.qtyPct)}
                              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${bTone.bar}`}
                                  style={{
                                    width: `${Math.min(100, bucket.qtyPct)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={8} className="px-4 py-3">
                              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                                {/* Detail per Staff */}
                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                  <div className="border-b border-slate-100 bg-[#EEF2FF]/60 px-3 py-2 text-[11px] font-black text-[#1E2A8A] uppercase">
                                    Achievement per Staff ({bucket.staffBreakdown.length})
                                  </div>
                                  <div className="divide-y divide-slate-100">
                                    {bucket.staffBreakdown.map((st) => (
                                      <div key={st.key} className="px-3 py-2.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div>
                                            <p className="text-xs font-extrabold text-slate-900">
                                              {st.staffName}
                                              {!normalizedOutlet && (
                                                <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                                                  ({st.outlet})
                                                </span>
                                              )}
                                            </p>
                                            {(st.staffRole || st.staffDepartment) && (
                                              <p className="text-[10px] text-slate-500">
                                                {[st.staffRole, st.staffDepartment]
                                                  .filter(Boolean)
                                                  .join(' · ')}
                                              </p>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <span className="font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                                              {st.actualQty}/{st.targetQty} Qty
                                            </span>
                                            {renderAchievementBadge(st.qtyPct)}
                                          </div>
                                        </div>
                                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                                          {st.menus.map((m) => (
                                            <span
                                              key={`${st.key}-${m.menuId}`}
                                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                                            >
                                              {m.menuName}:{' '}
                                              <b className="font-mono text-[#1E2A8A]">
                                                {m.actualQty}/{m.targetQty}
                                              </b>{' '}
                                              ({m.qtyPct.toFixed(0)}%)
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {/* Detail per Menu */}
                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                  <div className="border-b border-slate-100 bg-[#F5F2FF] px-3 py-2 text-[11px] font-black text-[#6C3BFF] uppercase">
                                    Rekap per Menu Projection ({bucket.menuBreakdown.length})
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-[11px]">
                                      <thead>
                                        <tr className="border-b border-slate-100 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase">
                                          <th className="px-3 py-1.5 text-left">Menu</th>
                                          <th className="px-2 py-1.5 text-center">Actual/Target</th>
                                          <th className="px-2 py-1.5 text-right">Nilai</th>
                                          <th className="px-3 py-1.5 text-right">Ach.</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {bucket.menuBreakdown.map((m) => {
                                          const mt = getAchievementToneClasses(m.qtyPct);
                                          return (
                                            <tr key={`${bucket.key}-m-${m.menuId}`}>
                                              <td className="px-3 py-2 font-bold text-slate-800">
                                                {m.menuName}
                                              </td>
                                              <td className="px-2 py-2 text-center font-mono font-bold text-[#1E2A8A] tabular-nums">
                                                {m.actualQty}/{m.targetQty}
                                              </td>
                                              <td className="px-2 py-2 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                                                {formatRupiah(m.actualValue)}
                                              </td>
                                              <td className={`px-3 py-2 text-right font-mono font-extrabold tabular-nums ${mt.text}`}>
                                                {m.qtyPct.toFixed(0)}%
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Staff Achievement Ranking Table */}
        {staffRanking.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#6C3BFF]" />
                <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
                  Achievement &amp; Ranking per Staff ({staffRanking.length} Staff)
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Akumulasi dari seluruh tanggal terfilter
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                    <th className="w-12 px-3 py-2.5 text-center">#</th>
                    <th className="px-3 py-2.5 text-left">Nama Staff</th>
                    {!normalizedOutlet && (
                      <th className="px-3 py-2.5 text-left">Outlet</th>
                    )}
                    <th className="px-3 py-2.5 text-left">Menu yang Dijual</th>
                    <th className="px-2 py-2.5 text-center">Hari</th>
                    <th className="px-2 py-2.5 text-center">Actual / Target</th>
                    <th className="px-3 py-2.5 text-right">Nilai Penjualan</th>
                    <th className="w-36 px-3 py-2.5 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffRanking.map((st, idx) => {
                    const tone = getAchievementToneClasses(st.qtyPct);
                    return (
                      <tr key={st.key} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 text-center font-mono font-black text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-extrabold text-[#1E2A8A]">
                            {st.staffName}
                          </p>
                          {(st.staffRole || st.staffDepartment) && (
                            <p className="text-[10px] font-medium text-slate-500">
                              {[st.staffRole, st.staffDepartment]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </td>
                        {!normalizedOutlet && (
                          <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                            {st.outlet}
                          </td>
                        )}
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {st.menus.map((m) => (
                              <span
                                key={`${st.key}-rank-${m.menuId}`}
                                className="rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-bold text-[#1E2A8A]"
                              >
                                {m.menuName}: {m.actualQty}/{m.targetQty}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono font-bold text-slate-600 tabular-nums">
                          {st.daysActive}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono font-black text-slate-900 tabular-nums whitespace-nowrap">
                          {st.actualQty} / {st.targetQty}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                          {formatRupiah(st.actualValue)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="flex flex-col items-end gap-1">
                            {renderAchievementBadge(st.qtyPct)}
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${tone.bar}`}
                                style={{ width: `${Math.min(100, st.qtyPct)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-view switcher (Input Harian vs Laporan Multi-Periode) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#F4F5F9] p-1">
          {editable && (
            <button
              type="button"
              onClick={() => setInnerTab('input')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                innerTab === 'input'
                  ? 'bg-[#6C3BFF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              Input Projection Harian
            </button>
          )}
          <button
            type="button"
            onClick={() => setInnerTab('report')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition-all ${
              innerTab === 'report'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Laporan (Harian / Weekly / Bulanan / Tahunan)
          </button>
        </div>
      </div>

      {innerTab === 'input' && editable ? renderInputView() : renderReportView()}
    </div>
  );
}
