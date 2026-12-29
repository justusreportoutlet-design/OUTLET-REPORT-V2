import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  LayoutGrid,
  Move,
  Save,
  Target,
  Users,
} from 'lucide-react';
import { OUTLETS, OUTLETS_UPDATED_EVENT } from '../data/menus';
import { formatRupiah, parseNumericInput } from '../utils/analytics';
import {
  autoDistributeMtdBudget,
  getCurrentMtdPeriod,
  getDaysInMtdPeriod,
  loadMtdBudgetPeriod,
  saveDailyTarget,
  saveMtdBudgetAmount,
  savePattyCashPercent,
} from '../utils/mtdBudgetPeriod';
import { VALID_RESERVASI_TABLES } from '../utils/reservasiJson';
import {
  TABLE_AREA_OPTIONS,
  TABLE_CAPACITY_UPDATED_EVENT,
  TABLE_SHAPE_OPTIONS,
  getDefaultTablePosition,
  getTableCapacitySummary,
  getTableConfig,
  loadTableCapacity,
  saveTableCapacity,
  type TableArea,
  type TableConfig,
  type TableShape,
} from '../utils/tableCapacity';
import { TableFloorPlan } from './TableFloorPlan';
import { TableShapeIcon } from './TableShapeIcon';
import {
  getOvertimeCutOffPeriod,
  loadOvertimeSummaryStrict,
  saveOvertimeRateAndBudgetForOutlet,
} from './WeeklyOvertimeSection';

type RegionalTab = 'mtdBudget' | 'overtime' | 'tableCapacity';

interface RegionalBudgetDraft {
  mtdBudget: string;
  pattyCashPercent: string;
  autoDistribute: boolean;
  daily: Record<number, string>;
}

interface RegionalOvertimeDraft {
  rate: string;
  budgets: [string, string, string, string];
  currentHours: number;
  weekLabels: string[];
  weekRanges: string[];
}

interface RegionalControlViewProps {
  onBack: () => void;
  onDataChange?: () => void;
}

export function RegionalControlView({
  onBack,
  onDataChange,
}: RegionalControlViewProps) {
  const now = useMemo(() => new Date(), []);
  const currentPeriod = useMemo(() => getCurrentMtdPeriod(now), [now]);
  const daysInMonth = useMemo(() => getDaysInMtdPeriod(now), [now]);
  const overtimeCutOff = useMemo(() => getOvertimeCutOffPeriod(now), [now]);

  const [outlets, setOutlets] = useState<string[]>(() => [...OUTLETS]);
  const [activeTab, setActiveTab] = useState<RegionalTab>('mtdBudget');
  const [notice, setNotice] = useState<string | null>(null);

  // Tab 1: MTD Budget drafts per outlet
  const [budgetDrafts, setBudgetDrafts] = useState<
    Record<string, RegionalBudgetDraft>
  >({});
  const [expandedBudgetOutlet, setExpandedBudgetOutlet] = useState<string | null>(
    null,
  );

  // Tab 2: Overtime rate & weekly budget drafts per outlet
  const [overtimeDrafts, setOvertimeDrafts] = useState<
    Record<string, RegionalOvertimeDraft>
  >({});
  const [globalOvertimeRate, setGlobalOvertimeRate] = useState('');

  // Tab 3: Sitting capacity, shape & area per table per outlet
  const [capacityOutlet, setCapacityOutlet] = useState<string>(
    () => OUTLETS[0] ?? '',
  );
  const [capacityDraft, setCapacityDraft] = useState<
    Record<
      string,
      {
        capacity: string;
        shape: TableShape;
        area: TableArea;
        x?: number;
        y?: number;
      }
    >
  >({});
  const [capacityAreaFilter, setCapacityAreaFilter] = useState<
    'ALL' | TableArea
  >('ALL');
  const [capacityViewMode, setCapacityViewMode] = useState<'layout' | 'list'>(
    'layout',
  );
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [activeLayoutTable, setActiveLayoutTable] = useState<string | null>(
    null,
  );
  const [bulkRegularSeats, setBulkRegularSeats] = useState('4');
  const [bulkShape, setBulkShape] = useState<TableShape>('square');
  const [bulkArea, setBulkArea] = useState<TableArea>('Lantai 1');
  const [copyTargetOutlet, setCopyTargetOutlet] = useState('');
  const [capacityRefreshTick, setCapacityRefreshTick] = useState(0);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((prev) => (prev === message ? null : prev));
    }, 3200);
  };

  const reloadBudgetDrafts = (outletList: string[]) => {
    const next: Record<string, RegionalBudgetDraft> = {};
    for (const o of outletList) {
      const data = loadMtdBudgetPeriod(now, o);
      next[o] = {
        mtdBudget: data.mtdBudget ?? '',
        pattyCashPercent: data.pattyCashPercent ?? '',
        autoDistribute: true,
        daily: { ...data.daily },
      };
    }
    setBudgetDrafts(next);
  };

  const reloadOvertimeDrafts = (outletList: string[]) => {
    const next: Record<string, RegionalOvertimeDraft> = {};
    for (const o of outletList) {
      const ot = loadOvertimeSummaryStrict(o, now);
      const weeks = ot.weeks ?? [];
      const currentHours = weeks.reduce(
        (sum, w) => sum + w.service + w.bar + w.kitchen,
        0,
      );
      next[o] = {
        rate: ot.rate > 0 ? String(ot.rate) : '',
        budgets: [
          weeks[0]?.budget ? String(weeks[0].budget) : '',
          weeks[1]?.budget ? String(weeks[1].budget) : '',
          weeks[2]?.budget ? String(weeks[2].budget) : '',
          weeks[3]?.budget ? String(weeks[3].budget) : '',
        ],
        currentHours,
        weekLabels: [
          weeks[0]?.label || 'Week 1',
          weeks[1]?.label || 'Week 2',
          weeks[2]?.label || 'Week 3',
          weeks[3]?.label || 'Week 4',
        ],
        weekRanges: [
          weeks[0]?.range || '',
          weeks[1]?.range || '',
          weeks[2]?.range || '',
          weeks[3]?.range || '',
        ],
      };
    }
    setOvertimeDrafts(next);
  };

  const reloadCapacityDraft = (targetOutlet: string) => {
    const payload = loadTableCapacity(targetOutlet);
    const next: Record<
      string,
      {
        capacity: string;
        shape: TableShape;
        area: TableArea;
        x?: number;
        y?: number;
      }
    > = {};
    for (const t of VALID_RESERVASI_TABLES) {
      const cfg = getTableConfig(payload, t);
      next[t] = {
        capacity: cfg.capacity > 0 ? String(cfg.capacity) : '',
        shape: cfg.shape,
        area: cfg.area,
        ...(cfg.x !== undefined ? { x: cfg.x } : {}),
        ...(cfg.y !== undefined ? { y: cfg.y } : {}),
      };
    }
    setCapacityDraft(next);
  };

  useEffect(() => {
    reloadBudgetDrafts(outlets);
    reloadOvertimeDrafts(outlets);
    if (capacityOutlet) {
      reloadCapacityDraft(capacityOutlet);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlets]);

  useEffect(() => {
    if (capacityOutlet) {
      reloadCapacityDraft(capacityOutlet);
    }
  }, [capacityOutlet, capacityRefreshTick]);

  useEffect(() => {
    const handleOutletsUpdated = () => {
      const nextOutlets = [...OUTLETS];
      setOutlets(nextOutlets);
      if (!nextOutlets.includes(capacityOutlet)) {
        setCapacityOutlet(nextOutlets[0] ?? '');
      }
    };
    const handleOvertimeUpdated = () => reloadOvertimeDrafts(outlets);
    const handleCapacityUpdated = () => setCapacityRefreshTick((t) => t + 1);

    window.addEventListener(OUTLETS_UPDATED_EVENT, handleOutletsUpdated);
    window.addEventListener('overtime-updated', handleOvertimeUpdated);
    window.addEventListener(TABLE_CAPACITY_UPDATED_EVENT, handleCapacityUpdated);
    return () => {
      window.removeEventListener(OUTLETS_UPDATED_EVENT, handleOutletsUpdated);
      window.removeEventListener('overtime-updated', handleOvertimeUpdated);
      window.removeEventListener(
        TABLE_CAPACITY_UPDATED_EVENT,
        handleCapacityUpdated,
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlets, capacityOutlet]);

  // --- MTD BUDGET HANDLERS ---
  const updateBudgetDraft = (
    outletName: string,
    patch: Partial<RegionalBudgetDraft>,
  ) => {
    setBudgetDrafts((prev) => ({
      ...prev,
      [outletName]: {
        ...(prev[outletName] ?? {
          mtdBudget: '',
          pattyCashPercent: '',
          autoDistribute: true,
          daily: {},
        }),
        ...patch,
      },
    }));
  };

  const persistSingleBudget = (outletName: string) => {
    const draft = budgetDrafts[outletName];
    if (!draft) return;
    saveMtdBudgetAmount(draft.mtdBudget.trim(), outletName, now);
    savePattyCashPercent(draft.pattyCashPercent.trim(), outletName, now);
    if (draft.autoDistribute) {
      const distributed = autoDistributeMtdBudget(outletName, now);
      updateBudgetDraft(outletName, { daily: { ...distributed.daily } });
    } else {
      for (const [dayKey, val] of Object.entries(draft.daily)) {
        const dayNum = Number(dayKey);
        if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= daysInMonth) {
          saveDailyTarget(dayNum, val.trim(), outletName, now);
        }
      }
    }
  };

  const handleSaveBudgetOutlet = (outletName: string) => {
    persistSingleBudget(outletName);
    window.dispatchEvent(new Event('storage'));
    onDataChange?.();
    showNotice(`MTD Budget ${outletName} berhasil disimpan & disalurkan.`);
  };

  const handleSaveAllBudgets = () => {
    for (const o of outlets) {
      persistSingleBudget(o);
    }
    window.dispatchEvent(new Event('storage'));
    onDataChange?.();
    showNotice(
      `MTD Budget untuk ${outlets.length} outlet berhasil disimpan & disalurkan.`,
    );
  };

  const totalRegionalMtdBudget = useMemo(
    () =>
      outlets.reduce(
        (sum, o) => sum + parseNumericInput(budgetDrafts[o]?.mtdBudget),
        0,
      ),
    [outlets, budgetDrafts],
  );

  // --- OVERTIME HANDLERS ---
  const updateOvertimeDraft = (
    outletName: string,
    patch: Partial<RegionalOvertimeDraft>,
  ) => {
    setOvertimeDrafts((prev) => ({
      ...prev,
      [outletName]: {
        ...(prev[outletName] ?? {
          rate: '',
          budgets: ['', '', '', ''],
          currentHours: 0,
          weekLabels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
          weekRanges: ['', '', '', ''],
        }),
        ...patch,
      },
    }));
  };

  const handleApplyGlobalRate = () => {
    const clean = globalOvertimeRate.trim();
    if (!clean) return;
    setOvertimeDrafts((prev) => {
      const next = { ...prev };
      for (const o of outlets) {
        if (next[o]) {
          next[o] = { ...next[o], rate: clean };
        }
      }
      return next;
    });
    showNotice(
      `Rate ${formatRupiah(parseNumericInput(clean))}/jam diterapkan ke semua draft outlet. Klik Simpan Semua untuk menyalurkan.`,
    );
  };

  const persistSingleOvertime = (outletName: string) => {
    const draft = overtimeDrafts[outletName];
    if (!draft) return;
    const rateNum = parseNumericInput(draft.rate);
    const budgetsNum = draft.budgets.map((b) => parseNumericInput(b));
    saveOvertimeRateAndBudgetForOutlet(outletName, rateNum, budgetsNum, now);
  };

  const handleSaveOvertimeOutlet = (outletName: string) => {
    persistSingleOvertime(outletName);
    onDataChange?.();
    showNotice(`Biaya & budget Overtime ${outletName} berhasil disalurkan.`);
  };

  const handleSaveAllOvertime = () => {
    for (const o of outlets) {
      persistSingleOvertime(o);
    }
    onDataChange?.();
    showNotice(
      `Biaya & budget Overtime untuk ${outlets.length} outlet berhasil disalurkan.`,
    );
  };

  // --- TABLE CAPACITY HANDLERS ---
  const buildCapacitySaveMaps = () => {
    const numericMap: Record<string, number> = {};
    const configMap: Record<string, TableConfig> = {};
    for (const t of VALID_RESERVASI_TABLES) {
      const entry = capacityDraft[t];
      const num = Math.max(0, Math.round(Number(entry?.capacity) || 0));
      const shape: TableShape =
        entry?.shape ?? (t.toLowerCase().includes('vip') ? 'long' : 'square');
      const area: TableArea = entry?.area ?? 'Lantai 1';
      if (num > 0) numericMap[t] = num;
      configMap[t] = {
        capacity: num,
        shape,
        area,
        ...(entry?.x !== undefined ? { x: entry.x } : {}),
        ...(entry?.y !== undefined ? { y: entry.y } : {}),
      };
    }
    return { numericMap, configMap };
  };

  const handleMoveTable = (tableName: string, x: number, y: number) => {
    setCapacityDraft((prev) => {
      const cur = prev[tableName] ?? {
        capacity: '',
        shape: tableName.toLowerCase().includes('vip')
          ? ('long' as TableShape)
          : ('square' as TableShape),
        area: 'Lantai 1' as TableArea,
      };
      return {
        ...prev,
        [tableName]: { ...cur, x, y },
      };
    });
  };

  const handleAutoArrangeArea = (targetArea: TableArea) => {
    const areaTables = VALID_RESERVASI_TABLES.filter(
      (t) => (capacityDraft[t]?.area ?? 'Lantai 1') === targetArea,
    );
    setCapacityDraft((prev) => {
      const next = { ...prev };
      areaTables.forEach((t, idx) => {
        const pos = getDefaultTablePosition(idx, areaTables.length);
        const cur = next[t] ?? {
          capacity: '',
          shape: t.toLowerCase().includes('vip') ? 'long' : 'square',
          area: targetArea,
        };
        next[t] = { ...cur, x: pos.x, y: pos.y };
      });
      return next;
    });
    showNotice(`Posisi ${areaTables.length} meja di ${targetArea} dirapikan.`);
  };

  const getBulkTargetTables = () =>
    VALID_RESERVASI_TABLES.filter((t) => {
      if (capacityAreaFilter !== 'ALL') {
        return (capacityDraft[t]?.area ?? 'Lantai 1') === capacityAreaFilter;
      }
      return !t.toLowerCase().includes('vip');
    });

  const handleSetBulkRegularSeats = () => {
    const val = Math.max(0, Math.round(Number(bulkRegularSeats) || 0));
    const nextStr = val > 0 ? String(val) : '';
    const targets = new Set(getBulkTargetTables());
    setCapacityDraft((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        const cur = next[t] ?? {
          capacity: '',
          shape: t.toLowerCase().includes('vip') ? 'long' : 'square',
          area: 'Lantai 1' as TableArea,
        };
        next[t] = { ...cur, capacity: nextStr };
      }
      return next;
    });
  };

  const handleSetBulkShape = () => {
    const targets = new Set(getBulkTargetTables());
    setCapacityDraft((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        const cur = next[t] ?? {
          capacity: '',
          shape: 'square' as TableShape,
          area: 'Lantai 1' as TableArea,
        };
        next[t] = { ...cur, shape: bulkShape };
      }
      return next;
    });
  };

  const handleSetBulkArea = () => {
    const targets = new Set(getBulkTargetTables());
    setCapacityDraft((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        const cur = next[t] ?? {
          capacity: '',
          shape: 'square' as TableShape,
          area: 'Lantai 1' as TableArea,
        };
        next[t] = { ...cur, area: bulkArea };
      }
      return next;
    });
  };

  const handleSaveCapacity = (targetOutlet: string) => {
    const { numericMap, configMap } = buildCapacitySaveMaps();
    saveTableCapacity(targetOutlet, numericMap, configMap);
    onDataChange?.();
    const summary = getTableCapacitySummary(loadTableCapacity(targetOutlet));
    showNotice(
      `Kapasitas, bentuk & area ${summary.configuredTables} meja (${summary.totalSeats} pax) di ${targetOutlet} berhasil disalurkan ke menu Reservasi.`,
    );
  };

  const handleCopyCapacityToOutlet = () => {
    const target = copyTargetOutlet.trim();
    if (!target || target === capacityOutlet) return;
    const { numericMap, configMap } = buildCapacitySaveMaps();
    saveTableCapacity(target, numericMap, configMap);
    onDataChange?.();
    showNotice(
      `Layout kapasitas, bentuk & area meja dari ${capacityOutlet} berhasil disalin & disalurkan ke ${target}.`,
    );
    setCopyTargetOutlet('');
  };

  const currentCapacitySummary = useMemo(() => {
    let totalSeats = 0;
    let configuredTables = 0;
    let vipSeats = 0;
    const byArea: Record<TableArea, { tables: number; seats: number }> = {
      'Lantai 1': { tables: 0, seats: 0 },
      'Lantai 2': { tables: 0, seats: 0 },
      'Area Smoking': { tables: 0, seats: 0 },
    };
    for (const t of VALID_RESERVASI_TABLES) {
      const entry = capacityDraft[t];
      const num = Math.max(0, Math.round(Number(entry?.capacity) || 0));
      const area: TableArea = entry?.area ?? 'Lantai 1';
      byArea[area].tables += 1;
      if (num > 0) {
        totalSeats += num;
        configuredTables += 1;
        byArea[area].seats += num;
        if (t.toLowerCase().includes('vip')) vipSeats += num;
      }
    }
    return { totalSeats, configuredTables, vipSeats, byArea };
  }, [capacityDraft]);

  const filteredCapacityTables = useMemo(
    () =>
      capacityAreaFilter === 'ALL'
        ? VALID_RESERVASI_TABLES
        : VALID_RESERVASI_TABLES.filter(
            (t) => (capacityDraft[t]?.area ?? 'Lantai 1') === capacityAreaFilter,
          ),
    [capacityAreaFilter, capacityDraft],
  );

  const outletCapacityOverview = useMemo(() => {
    const map: Record<string, { totalSeats: number; configuredTables: number }> =
      {};
    for (const o of outlets) {
      const sum = getTableCapacitySummary(loadTableCapacity(o));
      map[o] = {
        totalSeats: sum.totalSeats,
        configuredTables: sum.configuredTables,
      };
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlets, capacityRefreshTick, notice]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-[#1E2A8A] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke Dashboard"
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Building2 className="h-5 w-5 text-[#FBBF24]" />
              <h1 className="text-lg font-black tracking-tight sm:text-xl">
                MENU REGIONAL
              </h1>
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#E0E7FF] uppercase">
                Regional Service Manager
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#C7D2FE]">
              Input terpusat yang otomatis tersalurkan ke masing-masing outlet &amp; tersinkronisasi real-time.
            </p>
          </div>
        </div>
      </div>

      {/* Inline Success Notice */}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-xs"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('mtdBudget')}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors sm:text-sm whitespace-nowrap ${
            activeTab === 'mtdBudget'
              ? 'bg-[#1E2A8A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Target className="h-4 w-4 shrink-0" />
          <span>MTD Budget Outlet</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('overtime')}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors sm:text-sm whitespace-nowrap ${
            activeTab === 'overtime'
              ? 'bg-[#1E2A8A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Clock className="h-4 w-4 shrink-0" />
          <span>Biaya Overtime</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tableCapacity')}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors sm:text-sm whitespace-nowrap ${
            activeTab === 'tableCapacity'
              ? 'bg-[#1E2A8A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span>Sitting Capacity Meja</span>
        </button>
      </div>

      {/* TAB 1: MTD BUDGET OUTLET */}
      {activeTab === 'mtdBudget' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Input MTD Budget per Outlet ({currentPeriod})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Total MTD Budget Regional:{' '}
                <strong className="font-mono text-[#1E2A8A]">
                  {formatRupiah(totalRegionalMtdBudget)}
                </strong>{' '}
                · Otomatis mengalir ke Daily Revenue &amp; Dashboard masing-masing outlet.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveAllBudgets}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#5B2BE8]"
            >
              <Save className="h-4 w-4" />
              <span>Simpan &amp; Salurkan Semua</span>
            </button>
          </div>

          <div className="space-y-3">
            {outlets.map((outletName) => {
              const draft = budgetDrafts[outletName] ?? {
                mtdBudget: '',
                pattyCashPercent: '',
                autoDistribute: true,
                daily: {},
              };
              const budgetVal = parseNumericInput(draft.mtdBudget);
              const avgDaily = daysInMonth > 0 ? Math.round(budgetVal / daysInMonth) : 0;
              const isExpanded = expandedBudgetOutlet === outletName;

              return (
                <div
                  key={outletName}
                  className="rounded-2xl border border-slate-200/80 bg-[#F4F5F9]/70 p-3.5"
                >
                  <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
                    <div className="md:col-span-3">
                      <span className="block text-sm font-black text-[#1E2A8A]">
                        {outletName}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
                        Rata-rata/hari: {formatRupiah(avgDaily)}
                      </span>
                    </div>

                    <div className="md:col-span-3">
                      <label className="mb-1 block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                        MTD Budget Revenue (Rp)
                      </label>
                      <input
                        type="number"
                        min="0"
                        inputMode="numeric"
                        value={draft.mtdBudget}
                        onChange={(e) =>
                          updateBudgetDraft(outletName, {
                            mtdBudget: e.target.value,
                          })
                        }
                        placeholder="0"
                        className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                        % Petty Cash
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.pattyCashPercent}
                        onChange={(e) =>
                          updateBudgetDraft(outletName, {
                            pattyCashPercent: e.target.value,
                          })
                        }
                        placeholder="mis. 2.5"
                        className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 md:col-span-4 md:justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBudgetOutlet(isExpanded ? null : outletName)
                        }
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>Harian</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveBudgetOutlet(outletName)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[#16206B]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Simpan</span>
                      </button>
                    </div>
                  </div>

                  <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      checked={draft.autoDistribute}
                      onChange={(e) =>
                        updateBudgetDraft(outletName, {
                          autoDistribute: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded accent-[#6C3BFF]"
                    />
                    <span>
                      Auto-bagi rata ke target harian tanggal 1 – {daysInMonth} ({formatRupiah(avgDaily)}/hari)
                    </span>
                  </label>

                  {isExpanded && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-600 uppercase">
                          Atur Target Harian Manual (Matikan centang auto-bagi saat menyimpan)
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7">
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                          (day) => (
                            <label key={day} className="block">
                              <span className="block text-[10px] font-bold text-slate-500">
                                Tgl {day}
                              </span>
                              <input
                                type="number"
                                min="0"
                                inputMode="numeric"
                                value={draft.daily[day] ?? ''}
                                onChange={(e) =>
                                  updateBudgetDraft(outletName, {
                                    autoDistribute: false,
                                    daily: {
                                      ...draft.daily,
                                      [day]: e.target.value,
                                    },
                                  })
                                }
                                placeholder="0"
                                className="mt-0.5 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-2 py-1 font-mono text-[11px] font-bold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                              />
                            </label>
                          ),
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: BIAYA OVERTIME OUTLET */}
      {activeTab === 'overtime' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Input Biaya &amp; Budget Overtime per Outlet
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Periode Cut-off: <strong>{overtimeCutOff.label}</strong> · Jam lembur Service/Bar/Kitchen masing-masing outlet tetap aman tidak tertimpa.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveAllOvertime}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#5B2BE8]"
            >
              <Save className="h-4 w-4" />
              <span>Simpan &amp; Salurkan Semua</span>
            </button>
          </div>

          {/* Quick global rate apply */}
          <div className="mb-4 flex flex-wrap items-end gap-2 rounded-2xl border border-indigo-200/70 bg-[#EEF2FF]/70 p-3.5">
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase">
                Terapkan Rate Overtime / Jam yang Sama ke Semua Outlet (Rp)
              </label>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={globalOvertimeRate}
                onChange={(e) => setGlobalOvertimeRate(e.target.value)}
                placeholder="Contoh: 25000"
                className="min-h-[40px] w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyGlobalRate}
              className="min-h-[40px] rounded-xl bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[#16206B]"
            >
              Terapkan ke Semua Draft
            </button>
          </div>

          <div className="space-y-3">
            {outlets.map((outletName) => {
              const draft = overtimeDrafts[outletName] ?? {
                rate: '',
                budgets: ['', '', '', ''] as [string, string, string, string],
                currentHours: 0,
                weekLabels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
                weekRanges: ['', '', '', ''],
              };
              const rateNum = parseNumericInput(draft.rate);
              const totalBudget = draft.budgets.reduce(
                (sum, b) => sum + parseNumericInput(b),
                0,
              );
              const estCost = draft.currentHours * rateNum;

              return (
                <div
                  key={outletName}
                  className="rounded-2xl border border-slate-200/80 bg-[#F4F5F9]/70 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <div>
                      <span className="text-sm font-black text-[#1E2A8A]">
                        {outletName}
                      </span>
                      <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                        Jam OT tercatat: <strong>{draft.currentHours} Jam</strong> · Est. Biaya:{' '}
                        <strong className="font-mono text-slate-800">
                          {formatRupiah(estCost)}
                        </strong>{' '}
                        · Total Budget:{' '}
                        <strong className="font-mono text-[#1E2A8A]">
                          {formatRupiah(totalBudget)}
                        </strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSaveOvertimeOutlet(outletName)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[#16206B]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Simpan</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase">
                        Rate / Jam (Rp)
                      </label>
                      <input
                        type="number"
                        min="0"
                        inputMode="numeric"
                        value={draft.rate}
                        onChange={(e) =>
                          updateOvertimeDraft(outletName, {
                            rate: e.target.value,
                          })
                        }
                        placeholder="0"
                        className="min-h-[40px] w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 font-mono text-sm font-extrabold text-[#1E2A8A] tabular-nums outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    {[0, 1, 2, 3].map((wkIdx) => (
                      <div key={wkIdx}>
                        <label className="mb-1 block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                          Budget {draft.weekLabels[wkIdx]}
                          {draft.weekRanges[wkIdx]
                            ? ` (${draft.weekRanges[wkIdx]})`
                            : ''}
                        </label>
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          value={draft.budgets[wkIdx]}
                          onChange={(e) => {
                            const nextBudgets: [string, string, string, string] =
                              [...draft.budgets] as [
                                string,
                                string,
                                string,
                                string,
                              ];
                            nextBudgets[wkIdx] = e.target.value;
                            updateOvertimeDraft(outletName, {
                              budgets: nextBudgets,
                            });
                          }}
                          placeholder="0"
                          className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: SITTING CAPACITY MEJA */}
      {activeTab === 'tableCapacity' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Input Sitting Capacity per Meja
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Kapasitas kursi otomatis tampil di setiap tombol meja pada form <strong>Reservasi</strong> outlet terkait.
              </p>
            </div>
            {capacityOutlet && (
              <button
                type="button"
                onClick={() => handleSaveCapacity(capacityOutlet)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#5B2BE8]"
              >
                <Save className="h-4 w-4" />
                <span>Simpan &amp; Salurkan ke {capacityOutlet}</span>
              </button>
            )}
          </div>

          {/* Outlet Selector Strip */}
          <div className="mb-4 flex flex-wrap gap-2">
            {outlets.map((o) => {
              const isSelected = o === capacityOutlet;
              const stats = outletCapacityOverview[o] ?? {
                totalSeats: 0,
                configuredTables: 0,
              };
              return (
                <button
                  key={o}
                  type="button"
                  onClick={() => setCapacityOutlet(o)}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs'
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-800 hover:border-[#6C3BFF]/50'
                  }`}
                >
                  <span className="text-xs font-extrabold">{o}</span>
                  <span
                    className={`text-[10px] font-semibold ${
                      isSelected ? 'text-[#C7D2FE]' : 'text-slate-500'
                    }`}
                  >
                    {stats.configuredTables} meja · {stats.totalSeats} pax
                  </span>
                </button>
              );
            })}
          </div>

          {/* Summary KPI Strip */}
          <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-indigo-100 bg-[#EEF2FF] p-3">
              <div className="text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase">
                Total Kapasitas
              </div>
              <div className="mt-0.5 font-mono text-xl font-black text-[#1E2A8A] tabular-nums">
                {currentCapacitySummary.totalSeats} Pax
              </div>
              <div className="text-[10px] font-semibold text-[#3B5BDB]">
                {currentCapacitySummary.configuredTables}/{VALID_RESERVASI_TABLES.length} meja
              </div>
            </div>
            {TABLE_AREA_OPTIONS.map((areaName) => {
              const info = currentCapacitySummary.byArea[areaName];
              return (
                <div
                  key={areaName}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
                >
                  <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    {areaName}
                  </div>
                  <div className="mt-0.5 font-mono text-xl font-black text-slate-900 tabular-nums">
                    {info.seats} Pax
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    {info.tables} meja
                  </div>
                </div>
              );
            })}
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-3">
              <div className="text-[10px] font-bold tracking-wider text-amber-800 uppercase">
                Total VIP
              </div>
              <div className="mt-0.5 font-mono text-xl font-black text-amber-900 tabular-nums">
                {currentCapacitySummary.vipSeats} Pax
              </div>
            </div>
          </div>

          {/* Area Filter Bar + View Mode Toggle */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Filter Area:
              </span>
              <button
                type="button"
                onClick={() => setCapacityAreaFilter('ALL')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  capacityAreaFilter === 'ALL'
                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#6C3BFF]/50'
                }`}
              >
                Semua Area ({VALID_RESERVASI_TABLES.length})
              </button>
              {TABLE_AREA_OPTIONS.map((areaName) => {
                const isActive = capacityAreaFilter === areaName;
                const info = currentCapacitySummary.byArea[areaName];
                return (
                  <button
                    key={`filter-${areaName}`}
                    type="button"
                    onClick={() => setCapacityAreaFilter(areaName)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                      isActive
                        ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-[#6C3BFF]/50'
                    }`}
                  >
                    {areaName} ({info.tables})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-[#F4F5F9] p-1">
                <button
                  type="button"
                  onClick={() => setCapacityViewMode('layout')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    capacityViewMode === 'layout'
                      ? 'bg-[#1E2A8A] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Move className="h-3.5 w-3.5" />
                  <span>Denah Geser</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCapacityViewMode('list')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    capacityViewMode === 'list'
                      ? 'bg-[#1E2A8A] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Daftar Meja</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quick Bulk Tools */}
          <div className="mb-4 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
            <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-[#F4F5F9]/70 p-2.5">
              <div className="min-w-0 flex-1">
                <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                  Set Pax {capacityAreaFilter === 'ALL' ? '(T1–T40)' : `(${capacityAreaFilter})`}
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={bulkRegularSeats}
                  onChange={(e) => setBulkRegularSeats(e.target.value)}
                  placeholder="4"
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                />
              </div>
              <button
                type="button"
                onClick={handleSetBulkRegularSeats}
                className="min-h-[36px] shrink-0 rounded-lg bg-[#1E2A8A] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#16206B]"
              >
                Set
              </button>
            </div>

            <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-[#F4F5F9]/70 p-2.5">
              <div className="min-w-0 flex-1">
                <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                  Set Bentuk {capacityAreaFilter === 'ALL' ? '(T1–T40)' : `(${capacityAreaFilter})`}
                </label>
                <select
                  value={bulkShape}
                  onChange={(e) => setBulkShape(e.target.value as TableShape)}
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#6C3BFF]"
                >
                  {TABLE_SHAPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleSetBulkShape}
                className="min-h-[36px] shrink-0 rounded-lg bg-[#1E2A8A] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#16206B]"
              >
                Set
              </button>
            </div>

            <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-[#F4F5F9]/70 p-2.5">
              <div className="min-w-0 flex-1">
                <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                  Set Area {capacityAreaFilter === 'ALL' ? '(T1–T40)' : `(${capacityAreaFilter})`}
                </label>
                <select
                  value={bulkArea}
                  onChange={(e) => setBulkArea(e.target.value as TableArea)}
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#6C3BFF]"
                >
                  {TABLE_AREA_OPTIONS.map((areaName) => (
                    <option key={areaName} value={areaName}>
                      {areaName}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleSetBulkArea}
                className="min-h-[36px] shrink-0 rounded-lg bg-[#1E2A8A] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#16206B]"
              >
                Set
              </button>
            </div>

            <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-[#F4F5F9]/70 p-2.5">
              <div className="min-w-0 flex-1">
                <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                  Salin ke Outlet Lain
                </label>
                <select
                  value={copyTargetOutlet}
                  onChange={(e) => setCopyTargetOutlet(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#6C3BFF]"
                >
                  <option value="">-- Outlet Tujuan --</option>
                  {outlets
                    .filter((o) => o !== capacityOutlet)
                    .map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!copyTargetOutlet}
                onClick={handleCopyCapacityToOutlet}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#6C3BFF] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#5B2BE8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Salin</span>
              </button>
            </div>
          </div>

          {/* INTERACTIVE DRAG & DROP FLOOR PLAN MODE */}
          {capacityViewMode === 'layout' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-[#EEF2FF]/70 px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#1E2A8A]">
                  <input
                    type="checkbox"
                    checked={snapToGrid}
                    onChange={(e) => setSnapToGrid(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6C3BFF]"
                  />
                  <span>Snap otomatis ke grid agar posisi meja rapi</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {(capacityAreaFilter === 'ALL'
                    ? TABLE_AREA_OPTIONS
                    : [capacityAreaFilter]
                  ).map((areaName) => (
                    <button
                      key={`arrange-${areaName}`}
                      type="button"
                      onClick={() => handleAutoArrangeArea(areaName)}
                      className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-indigo-50"
                    >
                      Rapikan {areaName}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selected Table Quick Inspector */}
              {activeLayoutTable && capacityDraft[activeLayoutTable] && (
                <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#6C3BFF]/40 bg-[#FAF9FF] p-3">
                  <div>
                    <span className="block text-[10px] font-bold tracking-wider text-[#6C3BFF] uppercase">
                      Meja Aktif
                    </span>
                    <strong className="text-base font-black text-[#1E2A8A]">
                      {activeLayoutTable}
                    </strong>
                  </div>

                  <div className="w-24">
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Kapasitas (Pax)
                    </label>
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={capacityDraft[activeLayoutTable].capacity}
                      onChange={(e) =>
                        setCapacityDraft((prev) => ({
                          ...prev,
                          [activeLayoutTable]: {
                            ...prev[activeLayoutTable],
                            capacity: e.target.value,
                          },
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-extrabold text-slate-900 outline-none focus:border-[#6C3BFF]"
                    />
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Bentuk Meja
                    </span>
                    <div className="flex gap-1">
                      {TABLE_SHAPE_OPTIONS.map((opt) => {
                        const active =
                          capacityDraft[activeLayoutTable].shape === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setCapacityDraft((prev) => ({
                                ...prev,
                                [activeLayoutTable]: {
                                  ...prev[activeLayoutTable],
                                  shape: opt.value,
                                },
                              }))
                            }
                            className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors ${
                              active
                                ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-[#6C3BFF]/50'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="min-w-[140px]">
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Area
                    </label>
                    <select
                      value={capacityDraft[activeLayoutTable].area}
                      onChange={(e) =>
                        setCapacityDraft((prev) => ({
                          ...prev,
                          [activeLayoutTable]: {
                            ...prev[activeLayoutTable],
                            area: e.target.value as TableArea,
                          },
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#6C3BFF]"
                    >
                      {TABLE_AREA_OPTIONS.map((areaName) => (
                        <option key={areaName} value={areaName}>
                          {areaName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {(capacityAreaFilter === 'ALL'
                ? TABLE_AREA_OPTIONS
                : [capacityAreaFilter]
              ).map((areaName) => {
                const areaTables = VALID_RESERVASI_TABLES.filter(
                  (t) => (capacityDraft[t]?.area ?? 'Lantai 1') === areaName,
                ).map((t) => {
                  const isVip = t.toLowerCase().includes('vip');
                  const entry = capacityDraft[t];
                  const cap = Math.max(0, Math.round(Number(entry?.capacity) || 0));
                  return {
                    name: t,
                    capacity: cap,
                    shape:
                      entry?.shape ?? (isVip ? ('long' as TableShape) : 'square'),
                    x: entry?.x,
                    y: entry?.y,
                    titleText: `${t} · ${cap} pax · Klik untuk edit, geser untuk pindah posisi`,
                  };
                });

                if (capacityAreaFilter === 'ALL' && areaTables.length === 0) {
                  return null;
                }

                return (
                  <TableFloorPlan
                    key={`edit-plan-${areaName}`}
                    area={areaName}
                    tables={areaTables}
                    editable
                    snapToGrid={snapToGrid}
                    activeTableName={activeLayoutTable}
                    onMoveTable={handleMoveTable}
                    onActiveTableChange={setActiveLayoutTable}
                  />
                );
              })}
            </div>
          ) : (
          /* Grid Inputs for T1..T40, Vip Small, Vip Large with Live Chair Preview */
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredCapacityTables.map((tableName) => {
              const isVip = tableName.toLowerCase().includes('vip');
              const entry = capacityDraft[tableName] ?? {
                capacity: '',
                shape: isVip ? ('long' as TableShape) : ('square' as TableShape),
                area: 'Lantai 1' as TableArea,
              };
              const capNum = Math.max(0, Math.round(Number(entry.capacity) || 0));

              return (
                <div
                  key={tableName}
                  className={`flex flex-col gap-2 rounded-2xl border p-3 ${
                    isVip
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-200 bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`cap-${tableName}`}
                      className={`text-sm font-black ${
                        isVip ? 'text-amber-900' : 'text-[#1E2A8A]'
                      }`}
                    >
                      {tableName}
                    </label>
                    <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] font-extrabold text-slate-700 border border-slate-200">
                      {capNum} kursi
                    </span>
                  </div>

                  {/* Live Table + Chair Diagram */}
                  <div className="flex min-h-[68px] items-center justify-center rounded-xl border border-slate-200/80 bg-white p-1.5">
                    <TableShapeIcon
                      shape={entry.shape}
                      capacity={capNum}
                      size="lg"
                      tone={isVip ? 'vip' : 'default'}
                    />
                  </div>

                  {/* Capacity input */}
                  <div className="flex items-center gap-1.5">
                    <span className="w-12 shrink-0 text-[10px] font-bold text-slate-500 uppercase">
                      Pax
                    </span>
                    <input
                      id={`cap-${tableName}`}
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={entry.capacity}
                      onChange={(e) =>
                        setCapacityDraft((prev) => ({
                          ...prev,
                          [tableName]: {
                            ...entry,
                            capacity: e.target.value,
                          },
                        }))
                      }
                      placeholder="0"
                      className="min-h-[34px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                    />
                  </div>

                  {/* Shape picker (Bulat, Kotak, Panjang) */}
                  <div className="grid grid-cols-3 gap-1">
                    {TABLE_SHAPE_OPTIONS.map((opt) => {
                      const active = entry.shape === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setCapacityDraft((prev) => ({
                              ...prev,
                              [tableName]: {
                                ...entry,
                                shape: opt.value,
                              },
                            }))
                          }
                          className={`rounded-lg border px-1 py-1 text-[10px] font-extrabold transition-colors ${
                            active
                              ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-[#6C3BFF]/50'
                          }`}
                        >
                          {opt.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* Area selector (Lantai 1, Lantai 2, Area Smoking) */}
                  <select
                    aria-label={`Area ${tableName}`}
                    value={entry.area}
                    onChange={(e) =>
                      setCapacityDraft((prev) => ({
                        ...prev,
                        [tableName]: {
                          ...entry,
                          area: e.target.value as TableArea,
                        },
                      }))
                    }
                    className="min-h-[32px] w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_AREA_OPTIONS.map((areaName) => (
                      <option key={areaName} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          )}
          {capacityViewMode === 'list' && filteredCapacityTables.length === 0 && (
            <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs font-semibold text-slate-500">
              Belum ada meja yang ditempatkan di area <strong>{capacityAreaFilter}</strong>.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
