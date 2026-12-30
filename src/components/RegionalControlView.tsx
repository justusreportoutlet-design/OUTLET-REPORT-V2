import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Copy,
  EyeOff,
  LayoutGrid,
  Leaf,
  Minus,
  Monitor,
  Move,
  Plus,
  Power,
  RotateCw,
  Save,
  Shapes,
  Tag,
  Target,
  Trash2,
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
  AREA_ROOM_SHAPE_OPTIONS,
  DEFAULT_CANVAS_HEIGHT,
  FLOOR_ELEMENT_OPTIONS,
  MAX_CANVAS_HEIGHT,
  MIN_CANVAS_HEIGHT,
  SECTION_COLOR_OPTIONS,
  TABLE_AREA_OPTIONS,
  TABLE_CAPACITY_UPDATED_EVENT,
  TABLE_SHAPE_OPTIONS,
  TABLE_SIZE_OPTIONS,
  clampCanvasHeight,
  createAreaSection,
  createDefaultAreaLayout,
  createFloorElement,
  createSectionPresetABC,
  createSmokingNonSmokingSections,
  generateTableNumberRange,
  getAreaRoomPolygon,
  getDefaultTablePosition,
  getNextSuggestedTableName,
  getTableCapacitySummary,
  getTableConfig,
  loadTableCapacity,
  resolveSofaComposition,
  saveTableCapacity,
  type AreaLayoutConfig,
  type AreaRoomShape,
  type AreaSection,
  type FloorElement,
  type FloorElementType,
  type SectionColor,
  type TableArea,
  type TableConfig,
  type TableShape,
  type TableSize,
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
        shapeConfigured?: boolean;
        enabled?: boolean;
        sofaSeats?: number;
        chairSeats?: number;
        x?: number;
        y?: number;
        rotation?: number;
        size?: TableSize;
      }
    >
  >({});
  const [elementsDraft, setElementsDraft] = useState<FloorElement[]>([]);
  const [areaLayoutsDraft, setAreaLayoutsDraft] = useState<
    Partial<Record<TableArea, AreaLayoutConfig>>
  >({});
  const [activeElementId, setActiveElementId] = useState<string | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [mergeSourceArea, setMergeSourceArea] = useState<TableArea>('Area Smoking');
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
  const [customTablesDraft, setCustomTablesDraft] = useState<string[]>([]);
  const [showAddTableForm, setShowAddTableForm] = useState(false);
  const [addTableMode, setAddTableMode] = useState<'single' | 'range'>('single');
  const [newTableName, setNewTableName] = useState('');
  const [rangePrefix, setRangePrefix] = useState('T');
  const [rangeStart, setRangeStart] = useState('41');
  const [rangeEnd, setRangeEnd] = useState('45');
  const [newTableCapacity, setNewTableCapacity] = useState('4');
  const [newTableShape, setNewTableShape] = useState<TableShape>('square');
  const [newTableSize, setNewTableSize] = useState<TableSize>('sm');
  const [newTableArea, setNewTableArea] = useState<TableArea>('Lantai 1');
  const [renameTableDraft, setRenameTableDraft] = useState('');
  const [copyTargetOutlet, setCopyTargetOutlet] = useState('');
  const [capacityRefreshTick, setCapacityRefreshTick] = useState(0);

  const allTables = useMemo(
    () => [...VALID_RESERVASI_TABLES, ...customTablesDraft],
    [customTablesDraft],
  );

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
        shapeConfigured?: boolean;
        enabled?: boolean;
        sofaSeats?: number;
        chairSeats?: number;
        x?: number;
        y?: number;
        rotation?: number;
        size?: TableSize;
      }
    > = {};
    const loadedCustom = payload.customTables ?? [];
    for (const t of [...VALID_RESERVASI_TABLES, ...loadedCustom]) {
      const cfg = getTableConfig(payload, t);
      next[t] = {
        capacity: cfg.capacity > 0 ? String(cfg.capacity) : '',
        shape: cfg.shape,
        area: cfg.area,
        shapeConfigured: cfg.shapeConfigured === true,
        enabled: cfg.enabled !== false,
        ...(cfg.sofaSeats !== undefined ? { sofaSeats: cfg.sofaSeats } : {}),
        ...(cfg.chairSeats !== undefined ? { chairSeats: cfg.chairSeats } : {}),
        ...(cfg.x !== undefined ? { x: cfg.x } : {}),
        ...(cfg.y !== undefined ? { y: cfg.y } : {}),
        ...(cfg.rotation !== undefined ? { rotation: cfg.rotation } : {}),
        ...(cfg.size !== undefined ? { size: cfg.size } : {}),
      };
    }
    setCustomTablesDraft(loadedCustom);
    setCapacityDraft(next);
    setElementsDraft(payload.elements ?? []);
    setAreaLayoutsDraft(payload.areaLayouts ?? {});
    setActiveElementId(null);
    setActiveSectionId(null);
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
    for (const t of allTables) {
      const entry = capacityDraft[t];
      const num = Math.max(0, Math.round(Number(entry?.capacity) || 0));
      const shape: TableShape =
        entry?.shape ?? (t.toLowerCase().includes('vip') ? 'long' : 'square');
      const area: TableArea = entry?.area ?? 'Lantai 1';
      const enabled = entry?.enabled !== false;
      const shapeConfigured = entry?.shapeConfigured === true;
      if (num > 0 && enabled) numericMap[t] = num;
      configMap[t] = {
        capacity: num,
        shape,
        area,
        shapeConfigured,
        enabled,
        ...(shape === 'sofa' && entry?.sofaSeats !== undefined
          ? { sofaSeats: entry.sofaSeats }
          : {}),
        ...(shape === 'sofa' && entry?.chairSeats !== undefined
          ? { chairSeats: entry.chairSeats }
          : {}),
        ...(entry?.x !== undefined ? { x: entry.x } : {}),
        ...(entry?.y !== undefined ? { y: entry.y } : {}),
        ...(entry?.rotation !== undefined ? { rotation: entry.rotation } : {}),
        ...(entry?.size !== undefined ? { size: entry.size } : {}),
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

  const handleRotateTable = (tableName: string, rotation: number) => {
    const normalized = ((Math.round(rotation) % 360) + 360) % 360;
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
        [tableName]: { ...cur, rotation: normalized },
      };
    });
  };

  const handleSetTableSize = (tableName: string, size: TableSize) => {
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
        [tableName]: { ...cur, size },
      };
    });
  };

  const handleAddElement = (type: FloorElementType) => {
    const targetArea: TableArea =
      capacityAreaFilter === 'ALL' ? 'Lantai 1' : capacityAreaFilter;
    const sameCount = elementsDraft.filter(
      (el) => el.area === targetArea && el.type === type,
    ).length;
    const offset = (sameCount % 5) * 4;
    const newEl = createFloorElement(type, targetArea, {
      x: 50 + offset - 8,
      y: type === 'line' ? 50 + offset : 16 + offset,
    });
    setElementsDraft((prev) => [...prev, newEl]);
    setActiveLayoutTable(null);
    setActiveElementId(newEl.id);
    setCapacityViewMode('layout');
  };

  const handleMoveElement = (elementId: string, x: number, y: number) => {
    setElementsDraft((prev) =>
      prev.map((el) => (el.id === elementId ? { ...el, x, y } : el)),
    );
  };

  const handleUpdateElement = (
    elementId: string,
    patch: Partial<FloorElement>,
  ) => {
    setElementsDraft((prev) =>
      prev.map((el) => (el.id === elementId ? { ...el, ...patch } : el)),
    );
  };

  const handleDuplicateElement = (elementId: string) => {
    const found = elementsDraft.find((el) => el.id === elementId);
    if (!found) return;
    const copy = createFloorElement(found.type, found.area, {
      label: found.label,
      color: found.color,
      x: found.x + 4,
      y: found.y + 4,
      width: found.width,
      height: found.height,
      curve: found.curve,
      curveStart: found.curveStart,
      curveEnd: found.curveEnd,
      curveStartX: found.curveStartX,
      curveEndX: found.curveEndX,
      rotation: found.rotation,
    });
    setElementsDraft((prev) => [...prev, copy]);
    setActiveElementId(copy.id);
  };

  const handleDeleteElement = (elementId: string) => {
    setElementsDraft((prev) => prev.filter((el) => el.id !== elementId));
    setActiveElementId((prev) => (prev === elementId ? null : prev));
  };

  // --- AREA ROOM SHAPE & SECTION A/B/C HANDLERS ---
  const getTargetLayoutArea = (): TableArea =>
    capacityAreaFilter === 'ALL' ? 'Lantai 1' : capacityAreaFilter;

  const getAreaLayoutDraft = (areaName: TableArea): AreaLayoutConfig =>
    areaLayoutsDraft[areaName] ?? createDefaultAreaLayout();

  const updateAreaLayoutDraft = (
    areaName: TableArea,
    patch: Partial<AreaLayoutConfig>,
  ) => {
    setAreaLayoutsDraft((prev) => {
      const current = prev[areaName] ?? createDefaultAreaLayout();
      return {
        ...prev,
        [areaName]: { ...current, ...patch },
      };
    });
  };

  const handleSetAreaRoomShape = (areaName: TableArea, shape: AreaRoomShape) => {
    const current = getAreaLayoutDraft(areaName);
    updateAreaLayoutDraft(areaName, {
      shape,
      cutX: current.cutX ?? 50,
      cutY: current.cutY ?? 50,
    });
    setCapacityViewMode('layout');
  };

  const handlePresetSectionsABC = (areaName: TableArea) => {
    const current = getAreaLayoutDraft(areaName);
    const preset = createSectionPresetABC(current);
    updateAreaLayoutDraft(areaName, { sections: preset });
    setActiveLayoutTable(null);
    setActiveElementId(null);
    setActiveSectionId(preset[0]?.id ?? null);
    setCapacityViewMode('layout');
    showNotice(`Section A, B, C diterapkan pada ${areaName}. Tarik label atau sudut section untuk menyesuaikan.`);
  };

  const handlePresetSmokingNonSmoking = (areaName: TableArea) => {
    const preset = createSmokingNonSmokingSections();
    updateAreaLayoutDraft(areaName, { sections: preset });
    setActiveLayoutTable(null);
    setActiveElementId(null);
    setActiveSectionId(preset[0]?.id ?? null);
    setCapacityViewMode('layout');
    showNotice(
      `Area Non Smoking & Smoking ditambahkan di ${areaName}. Geser atau ubah ukuran zona & tempel Label Area sesuai kebutuhan.`,
    );
  };

  const handleMergeAreaIntoTarget = (
    sourceArea: TableArea,
    targetArea: TableArea,
  ) => {
    if (sourceArea === targetArea) {
      showNotice('Pilih area sumber yang berbeda dari area tujuan.');
      return;
    }
    let movedTables = 0;
    setCapacityDraft((prev) => {
      const next = { ...prev };
      for (const t of allTables) {
        const cur = next[t];
        if (!cur) continue;
        if (cur.area === sourceArea && (cur.shapeConfigured || cur.capacity)) {
          movedTables += 1;
          next[t] = {
            ...cur,
            area: targetArea,
            x: Math.min(92, Math.max(8, Math.round((50 + ((cur.x ?? 50) - 50) * 0.45 + 22) * 10) / 10)),
          };
        }
      }
      return next;
    });

    let movedElements = 0;
    const isSmokingSource = sourceArea === 'Area Smoking';
    const ts = Date.now();
    const labelTarget = createFloorElement('label', targetArea, {
      id: `el_lbl_target_${ts}`,
      label: isSmokingSource ? 'NON SMOKING AREA' : `${targetArea.toUpperCase()}`,
      color: isSmokingSource ? 'emerald' : 'indigo',
      x: 26,
      y: 10,
      width: 185,
      height: 36,
    });
    const labelSource = createFloorElement('label', targetArea, {
      id: `el_lbl_source_${ts + 1}`,
      label: isSmokingSource ? 'SMOKING AREA' : `${sourceArea.toUpperCase()}`,
      color: isSmokingSource ? 'amber' : 'sky',
      x: 74,
      y: 10,
      width: 165,
      height: 36,
    });

    setElementsDraft((prev) => {
      const updated = prev.map((el) => {
        if (el.area === sourceArea) {
          movedElements += 1;
          return { ...el, area: targetArea };
        }
        return el;
      });
      return [...updated, labelTarget, labelSource];
    });

    const sourceSections = areaLayoutsDraft[sourceArea]?.sections ?? [];
    const targetSections = areaLayoutsDraft[targetArea]?.sections ?? [];
    if (isSmokingSource && targetSections.length === 0) {
      updateAreaLayoutDraft(targetArea, {
        sections: createSmokingNonSmokingSections(),
      });
    } else if (sourceSections.length > 0) {
      updateAreaLayoutDraft(targetArea, {
        sections: [...targetSections, ...sourceSections],
      });
    }
    if (sourceSections.length > 0) {
      updateAreaLayoutDraft(sourceArea, { sections: [] });
    }

    setCapacityAreaFilter(targetArea);
    setCapacityViewMode('layout');
    setActiveElementId(labelSource.id);
    showNotice(
      `${sourceArea} digabung ke ${targetArea} (${movedTables} meja, ${movedElements} elemen dipindahkan) lengkap dengan label nama yang bisa digeser.`,
    );
  };

  const handleAddSection = (areaName: TableArea) => {
    const current = getAreaLayoutDraft(areaName);
    const newSec = createAreaSection(current.sections.length);
    updateAreaLayoutDraft(areaName, {
      sections: [...current.sections, newSec],
    });
    setActiveLayoutTable(null);
    setActiveElementId(null);
    setActiveSectionId(newSec.id);
    setCapacityViewMode('layout');
  };

  const handleUpdateSection = (
    areaName: TableArea,
    sectionId: string,
    patch: Partial<AreaSection>,
  ) => {
    setAreaLayoutsDraft((prev) => {
      const current = prev[areaName] ?? createDefaultAreaLayout();
      return {
        ...prev,
        [areaName]: {
          ...current,
          sections: current.sections.map((sec) =>
            sec.id === sectionId ? { ...sec, ...patch } : sec,
          ),
        },
      };
    });
  };

  const handleDeleteSection = (areaName: TableArea, sectionId: string) => {
    setAreaLayoutsDraft((prev) => {
      const current = prev[areaName] ?? createDefaultAreaLayout();
      return {
        ...prev,
        [areaName]: {
          ...current,
          sections: current.sections.filter((sec) => sec.id !== sectionId),
        },
      };
    });
    setActiveSectionId((prev) => (prev === sectionId ? null : prev));
  };

  const handleClearSections = (areaName: TableArea) => {
    updateAreaLayoutDraft(areaName, { sections: [] });
    setActiveSectionId(null);
  };

  const handleAutoArrangeArea = (targetArea: TableArea) => {
    const areaTables = allTables.filter((t) => {
      const e = capacityDraft[t];
      return (
        (e?.area ?? 'Lantai 1') === targetArea &&
        e?.enabled !== false &&
        e?.shapeConfigured === true
      );
    });
    setCapacityDraft((prev) => {
      const next = { ...prev };
      areaTables.forEach((t, idx) => {
        const pos = getDefaultTablePosition(idx, areaTables.length);
        const cur = next[t] ?? {
          capacity: '',
          shape: t.toLowerCase().includes('vip') ? 'long' : 'square',
          area: targetArea,
          shapeConfigured: true,
          enabled: true,
        };
        next[t] = { ...cur, x: pos.x, y: pos.y };
      });
      return next;
    });
    showNotice(`Posisi ${areaTables.length} meja aktif di ${targetArea} dirapikan.`);
  };

  const handleToggleTableEnabled = (tableName: string) => {
    setCapacityDraft((prev) => {
      const isVip = tableName.toLowerCase().includes('vip');
      const cur = prev[tableName] ?? {
        capacity: '',
        shape: isVip ? ('long' as TableShape) : ('square' as TableShape),
        area: 'Lantai 1' as TableArea,
        shapeConfigured: false,
        enabled: true,
      };
      const nextEnabled = cur.enabled === false;
      if (!nextEnabled && activeLayoutTable === tableName) {
        setActiveLayoutTable(null);
      }
      return {
        ...prev,
        [tableName]: { ...cur, enabled: nextEnabled },
      };
    });
  };

  const handleActivateTableToLayout = (tableName: string) => {
    const targetArea: TableArea =
      capacityAreaFilter === 'ALL' ? 'Lantai 1' : capacityAreaFilter;
    const isVip = tableName.toLowerCase().includes('vip');
    setCapacityDraft((prev) => {
      const cur = prev[tableName] ?? {
        capacity: isVip ? '8' : '4',
        shape: isVip ? ('long' as TableShape) : ('square' as TableShape),
        area: targetArea,
        shapeConfigured: false,
        enabled: true,
      };
      return {
        ...prev,
        [tableName]: {
          ...cur,
          area: cur.shapeConfigured ? cur.area : targetArea,
          shapeConfigured: true,
          enabled: true,
          capacity: cur.capacity || (isVip ? '8' : '4'),
        },
      };
    });
    setActiveElementId(null);
    setActiveLayoutTable(tableName);
    setCapacityViewMode('layout');
  };

  const handleAddCustomTable = () => {
    const capNum = Math.max(1, Math.round(Number(newTableCapacity) || 4));
    if (addTableMode === 'range') {
      const startNum = Math.max(1, Math.round(Number(rangeStart) || 41));
      const endNum = Math.max(startNum, Math.round(Number(rangeEnd) || startNum));
      const generated = generateTableNumberRange(
        rangePrefix,
        startNum,
        endNum,
        allTables,
      );
      if (generated.length === 0) {
        showNotice(
          'Semua nomor meja pada rentang tersebut sudah ada. Ubah awalan atau rentang nomor.',
        );
        return;
      }
      setCustomTablesDraft((prev) => [...prev, ...generated]);
      setCapacityDraft((prev) => {
        const next = { ...prev };
        generated.forEach((name, idx) => {
          const totalIdx = customTablesDraft.length + idx;
          const col = totalIdx % 6;
          const row = Math.floor(totalIdx / 6) % 5;
          next[name] = {
            capacity: String(capNum),
            shape: newTableShape,
            area: newTableArea,
            size: newTableSize,
            shapeConfigured: true,
            enabled: true,
            x: Math.min(88, 16 + col * 13),
            y: Math.min(88, 22 + row * 14),
          };
        });
        return next;
      });
      setActiveElementId(null);
      setActiveSectionId(null);
      setActiveLayoutTable(generated[0]);
      setRenameTableDraft(generated[0]);
      setCapacityViewMode('layout');
      if (capacityAreaFilter !== 'ALL' && capacityAreaFilter !== newTableArea) {
        setCapacityAreaFilter(newTableArea);
      }
      setShowAddTableForm(false);
      showNotice(
        `${generated.length} nomor meja (${generated[0]}${generated.length > 1 ? ` s/d ${generated[generated.length - 1]}` : ''}) ditambahkan ke ${newTableArea}. Klik Simpan/Salurkan agar tampil di Reservasi.`,
      );
      return;
    }

    const suggested = getNextSuggestedTableName(allTables);
    const trimmed = newTableName.trim().slice(0, 24) || suggested;
    const exists = allTables.some(
      (t) => t.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exists) {
      showNotice(`Meja "${trimmed}" sudah ada. Gunakan nama meja lain.`);
      return;
    }
    const offsetIdx = customTablesDraft.length % 6;
    const spawnX = 42 + offsetIdx * 4;
    const spawnY = 44 + (offsetIdx % 3) * 6;
    setCustomTablesDraft((prev) => [...prev, trimmed]);
    setCapacityDraft((prev) => ({
      ...prev,
      [trimmed]: {
        capacity: String(capNum),
        shape: newTableShape,
        area: newTableArea,
        size: newTableSize,
        shapeConfigured: true,
        enabled: true,
        x: spawnX,
        y: spawnY,
      },
    }));
    setActiveElementId(null);
    setActiveSectionId(null);
    setActiveLayoutTable(trimmed);
    setRenameTableDraft(trimmed);
    setCapacityViewMode('layout');
    if (capacityAreaFilter !== 'ALL' && capacityAreaFilter !== newTableArea) {
      setCapacityAreaFilter(newTableArea);
    }
    setNewTableName('');
    setShowAddTableForm(false);
    showNotice(
      `Meja "${trimmed}" (${capNum} pax) ditambahkan ke ${newTableArea}. Klik Simpan/Salurkan agar tampil di Reservasi.`,
    );
  };

  const handleRenameCustomTable = (oldName: string, rawNewName: string) => {
    if (!customTablesDraft.includes(oldName)) return;
    const trimmed = rawNewName.trim().slice(0, 24);
    if (!trimmed || trimmed === oldName) return;
    const conflict = allTables.some(
      (t) => t !== oldName && t.toLowerCase() === trimmed.toLowerCase(),
    );
    if (conflict) {
      showNotice(`Nomor meja "${trimmed}" sudah ada.`);
      return;
    }
    setCustomTablesDraft((prev) =>
      prev.map((t) => (t === oldName ? trimmed : t)),
    );
    setCapacityDraft((prev) => {
      const entry = prev[oldName];
      if (!entry) return prev;
      const next = { ...prev };
      delete next[oldName];
      next[trimmed] = entry;
      return next;
    });
    if (activeLayoutTable === oldName) {
      setActiveLayoutTable(trimmed);
    }
    setRenameTableDraft(trimmed);
    showNotice(
      `Nomor meja "${oldName}" diubah menjadi "${trimmed}". Klik Simpan/Salurkan untuk memperbarui Reservasi.`,
    );
  };

  const handleDeleteCustomTable = (tableName: string) => {
    if (!customTablesDraft.includes(tableName)) return;
    setCustomTablesDraft((prev) => prev.filter((t) => t !== tableName));
    setCapacityDraft((prev) => {
      const next = { ...prev };
      delete next[tableName];
      return next;
    });
    if (activeLayoutTable === tableName) {
      setActiveLayoutTable(null);
    }
    showNotice(
      `Meja tambahan "${tableName}" dihapus. Klik Simpan/Salurkan untuk memperbarui Reservasi.`,
    );
  };

  const getBulkTargetTables = () =>
    allTables.filter((t) => {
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
          shapeConfigured: false,
          enabled: true,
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
          shapeConfigured: false,
          enabled: true,
        };
        next[t] = {
          ...cur,
          shape: bulkShape,
          shapeConfigured: true,
          enabled: true,
        };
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
          shapeConfigured: false,
          enabled: true,
        };
        next[t] = { ...cur, area: bulkArea };
      }
      return next;
    });
  };

  const handleSaveCapacity = (targetOutlet: string) => {
    const { numericMap, configMap } = buildCapacitySaveMaps();
    saveTableCapacity(
      targetOutlet,
      numericMap,
      configMap,
      elementsDraft,
      areaLayoutsDraft,
      customTablesDraft,
    );
    onDataChange?.();
    const summary = getTableCapacitySummary(loadTableCapacity(targetOutlet));
    showNotice(
      `Layout, bentuk area, section, kapasitas ${summary.configuredTables} meja aktif (${summary.totalSeats} pax) + ${elementsDraft.length} elemen di ${targetOutlet} berhasil disalurkan ke menu Reservasi.`,
    );
  };

  const handleCopyCapacityToOutlet = () => {
    const target = copyTargetOutlet.trim();
    if (!target || target === capacityOutlet) return;
    const { numericMap, configMap } = buildCapacitySaveMaps();
    saveTableCapacity(
      target,
      numericMap,
      configMap,
      elementsDraft,
      areaLayoutsDraft,
      customTablesDraft,
    );
    onDataChange?.();
    showNotice(
      `Layout kapasitas, bentuk area, section & ${elementsDraft.length} elemen dari ${capacityOutlet} berhasil disalin & disalurkan ke ${target}.`,
    );
    setCopyTargetOutlet('');
  };

  const currentCapacitySummary = useMemo(() => {
    let totalSeats = 0;
    let configuredTables = 0;
    let vipSeats = 0;
    let disabledTables = 0;
    const byArea: Record<TableArea, { tables: number; seats: number }> = {
      'Lantai 1': { tables: 0, seats: 0 },
      'Lantai 2': { tables: 0, seats: 0 },
      'Area Smoking': { tables: 0, seats: 0 },
    };
    for (const t of allTables) {
      const entry = capacityDraft[t];
      if (entry?.enabled === false) {
        disabledTables += 1;
        continue;
      }
      const num = Math.max(0, Math.round(Number(entry?.capacity) || 0));
      const area: TableArea = entry?.area ?? 'Lantai 1';
      if (entry?.shapeConfigured === true) {
        byArea[area].tables += 1;
      }
      if (num > 0) {
        totalSeats += num;
        configuredTables += 1;
        byArea[area].seats += num;
        if (t.toLowerCase().includes('vip')) vipSeats += num;
      }
    }
    return { totalSeats, configuredTables, vipSeats, disabledTables, byArea };
  }, [allTables, capacityDraft]);

  const filteredCapacityTables = useMemo(
    () =>
      capacityAreaFilter === 'ALL'
        ? allTables
        : allTables.filter(
            (t) => (capacityDraft[t]?.area ?? 'Lantai 1') === capacityAreaFilter,
          ),
    [allTables, capacityAreaFilter, capacityDraft],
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
                {currentCapacitySummary.configuredTables}/{allTables.length} meja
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
                Semua Area ({allTables.length})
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
              <button
                type="button"
                onClick={() => {
                  setShowAddTableForm((prev) => {
                    const nextOpen = !prev;
                    if (nextOpen) {
                      setNewTableArea(
                        capacityAreaFilter === 'ALL'
                          ? 'Lantai 1'
                          : capacityAreaFilter,
                      );
                      setNewTableName('');
                      const nextSug = getNextSuggestedTableName(allTables);
                      const nextMatch = /^t(\d+)$/i.exec(nextSug);
                      if (nextMatch) {
                        const s = Number(nextMatch[1]);
                        setRangePrefix('T');
                        setRangeStart(String(s));
                        setRangeEnd(String(s + 4));
                      }
                    }
                    return nextOpen;
                  });
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                  showAddTableForm
                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500 hover:bg-emerald-100'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Nomor Table</span>
              </button>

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

          {showAddTableForm && (
            <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-emerald-900 uppercase">
                    Tambah Nomor Table — {capacityOutlet}
                  </span>
                  <div className="inline-flex rounded-lg border border-emerald-300 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setAddTableMode('single')}
                      className={`rounded-md px-2.5 py-0.5 text-[11px] font-extrabold transition-colors ${
                        addTableMode === 'single'
                          ? 'bg-emerald-700 text-white'
                          : 'text-emerald-800 hover:bg-emerald-50'
                      }`}
                    >
                      Satuan
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddTableMode('range')}
                      className={`rounded-md px-2.5 py-0.5 text-[11px] font-extrabold transition-colors ${
                        addTableMode === 'range'
                          ? 'bg-emerald-700 text-white'
                          : 'text-emerald-800 hover:bg-emerald-50'
                      }`}
                    >
                      Banyak Nomor
                    </button>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-emerald-800">
                  {addTableMode === 'single'
                    ? `Kosongkan nama untuk otomatis pakai "${getNextSuggestedTableName(allTables)}"`
                    : (() => {
                        const preview = generateTableNumberRange(
                          rangePrefix,
                          Number(rangeStart) || 41,
                          Number(rangeEnd) || Number(rangeStart) || 41,
                          allTables,
                        );
                        return preview.length > 0
                          ? `Akan menambahkan ${preview.length} nomor: ${preview[0]}${preview.length > 1 ? ` s/d ${preview[preview.length - 1]}` : ''}`
                          : 'Tidak ada nomor baru dalam rentang ini';
                      })()}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                {addTableMode === 'single' ? (
                  <div>
                    <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                      Nomor / Nama Meja
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={newTableName}
                      onChange={(e) => setNewTableName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTable();
                        }
                      }}
                      placeholder={getNextSuggestedTableName(allTables)}
                      className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                        Prefix
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        value={rangePrefix}
                        onChange={(e) => setRangePrefix(e.target.value)}
                        placeholder="T"
                        className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                        Dari
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={rangeStart}
                        onChange={(e) => setRangeStart(e.target.value)}
                        className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                        Sampai
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={rangeEnd}
                        onChange={(e) => setRangeEnd(e.target.value)}
                        className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Kapasitas (Pax)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={newTableCapacity}
                    onChange={(e) => setNewTableCapacity(e.target.value)}
                    className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Bentuk Meja
                  </label>
                  <select
                    value={newTableShape}
                    onChange={(e) => setNewTableShape(e.target.value as TableShape)}
                    className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_SHAPE_OPTIONS.map((opt) => (
                      <option key={`new-shape-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Ukuran Meja
                  </label>
                  <select
                    value={newTableSize}
                    onChange={(e) => setNewTableSize(e.target.value as TableSize)}
                    className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_SIZE_OPTIONS.map((opt) => (
                      <option key={`new-size-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Area
                  </label>
                  <select
                    value={newTableArea}
                    onChange={(e) => setNewTableArea(e.target.value as TableArea)}
                    className="h-9 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_AREA_OPTIONS.map((areaName) => (
                      <option key={`new-area-${areaName}`} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={handleAddCustomTable}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddTableForm(false)}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            </div>
          )}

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
              {/* Element Add Toolbar (Cashier, POS, Checker, Tanaman, Garis) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase">
                    Tambah Elemen ({capacityAreaFilter === 'ALL' ? 'Lantai 1' : capacityAreaFilter}):
                  </span>
                  {FLOOR_ELEMENT_OPTIONS.map((opt) => {
                    const IconComp =
                      opt.type === 'cashier'
                        ? Banknote
                        : opt.type === 'pos'
                          ? Monitor
                          : opt.type === 'checker'
                            ? ClipboardCheck
                            : opt.type === 'plant'
                              ? Leaf
                              : opt.type === 'label'
                                ? Tag
                                : Minus;
                    const badgeCls =
                      opt.type === 'cashier'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : opt.type === 'pos'
                          ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                          : opt.type === 'checker'
                            ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : opt.type === 'plant'
                              ? 'border-green-200 bg-green-50 text-green-800 hover:bg-green-100'
                              : opt.type === 'label'
                                ? 'border-indigo-300 bg-indigo-50 text-[#1E2A8A] hover:bg-indigo-100'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
                    return (
                      <button
                        key={`add-el-${opt.type}`}
                        type="button"
                        onClick={() => handleAddElement(opt.type)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors ${badgeCls}`}
                      >
                        <IconComp className="h-3.5 w-3.5 shrink-0" />
                        <span>+ {opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  Total elemen: <strong className="text-slate-800">{elementsDraft.length}</strong>
                </span>
              </div>

              {/* Bentuk Area (Letter L / U / T / Persegi) & Pembagian Section A, B, C */}
              {(() => {
                const targetArea = getTargetLayoutArea();
                const layoutCfg = getAreaLayoutDraft(targetArea);
                const isCustomShape = layoutCfg.shape !== 'rect';
                return (
                  <div className="space-y-2.5 rounded-2xl border border-indigo-200/80 bg-[#EEF2FF]/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
                          <Shapes className="h-3.5 w-3.5 text-[#6C3BFF]" />
                          Bentuk Area ({targetArea}):
                        </span>
                        {AREA_ROOM_SHAPE_OPTIONS.map((opt) => {
                          const isSelected = layoutCfg.shape === opt.value;
                          const poly = getAreaRoomPolygon({
                            shape: opt.value,
                            cutX: 50,
                            cutY: 50,
                            sections: [],
                          })
                            .map(([px, py]) => `${px},${py}`)
                            .join(' ');
                          return (
                            <button
                              key={`shape-${opt.value}`}
                              type="button"
                              title={opt.label}
                              onClick={() =>
                                handleSetAreaRoomShape(targetArea, opt.value)
                              }
                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-extrabold transition-colors ${
                                isSelected
                                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs'
                                  : 'border-indigo-200 bg-white text-slate-700 hover:border-[#6C3BFF]'
                              }`}
                            >
                              <svg
                                viewBox="-6 -6 112 112"
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                              >
                                <polygon
                                  points={poly}
                                  fill={isSelected ? '#A5B4FC' : '#CBD5E1'}
                                  stroke={isSelected ? '#FFFFFF' : '#334155'}
                                  strokeWidth="8"
                                  strokeLinejoin="round"
                                />
                              </svg>
                              <span>{opt.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePresetSmokingNonSmoking(targetArea)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-emerald-700"
                        >
                          <Tag className="h-3.5 w-3.5" />
                          <span>Non Smoking + Smoking</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePresetSectionsABC(targetArea)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#6C3BFF] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#5B2BE8]"
                        >
                          <LayoutGrid className="h-3.5 w-3.5" />
                          <span>Bagi Section A, B, C</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddSection(targetArea)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-indigo-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Section</span>
                        </button>
                        {layoutCfg.sections.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleClearSections(targetArea)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus Semua</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Gabung Area (contoh: gabungkan Area Smoking ke Lantai 1) */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-indigo-200/70 pt-2">
                      <span className="text-[10px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
                        Gabung Area:
                      </span>
                      <select
                        value={
                          mergeSourceArea === targetArea
                            ? TABLE_AREA_OPTIONS.find((a) => a !== targetArea) ??
                              'Area Smoking'
                            : mergeSourceArea
                        }
                        onChange={(e) =>
                          setMergeSourceArea(e.target.value as TableArea)
                        }
                        className="min-h-[32px] rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 outline-none focus:border-[#6C3BFF]"
                      >
                        {TABLE_AREA_OPTIONS.filter((a) => a !== targetArea).map(
                          (a) => (
                            <option key={`merge-src-${a}`} value={a}>
                              {a}
                            </option>
                          ),
                        )}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const src =
                            mergeSourceArea === targetArea
                              ? TABLE_AREA_OPTIONS.find((a) => a !== targetArea) ??
                                'Area Smoking'
                              : mergeSourceArea;
                          handleMergeAreaIntoTarget(src, targetArea);
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#1E2A8A] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-[#1E2A8A] hover:text-white"
                      >
                        <span>Gabung ke {targetArea}</span>
                      </button>
                      <span className="text-[10px] font-medium text-slate-500">
                        Meja, elemen &amp; label area otomatis disatukan dan dapat digeser bebas.
                      </span>
                    </div>

                    {isCustomShape && (
                      <div className="flex flex-wrap items-center gap-4 border-t border-indigo-200/70 pt-2">
                        <label className="flex min-w-[200px] items-center gap-2 text-[11px] font-bold text-[#1E2A8A]">
                          <span className="whitespace-nowrap">
                            Proporsi Lebar ({layoutCfg.cutX ?? 50}%):
                          </span>
                          <input
                            type="range"
                            min={30}
                            max={70}
                            step={2}
                            value={layoutCfg.cutX ?? 50}
                            onChange={(e) =>
                              updateAreaLayoutDraft(targetArea, {
                                cutX: Number(e.target.value) || 50,
                              })
                            }
                            className="w-full accent-[#6C3BFF]"
                          />
                        </label>
                        <label className="flex min-w-[200px] items-center gap-2 text-[11px] font-bold text-[#1E2A8A]">
                          <span className="whitespace-nowrap">
                            Proporsi Tinggi ({layoutCfg.cutY ?? 50}%):
                          </span>
                          <input
                            type="range"
                            min={30}
                            max={70}
                            step={2}
                            value={layoutCfg.cutY ?? 50}
                            onChange={(e) =>
                              updateAreaLayoutDraft(targetArea, {
                                cutY: Number(e.target.value) || 50,
                              })
                            }
                            className="w-full accent-[#6C3BFF]"
                          />
                        </label>
                      </div>
                    )}

                    {/* Tinggi Denah ke Bawah */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/70 pt-2">
                      <div className="flex min-w-[230px] flex-1 items-center gap-2">
                        <span className="text-[11px] font-bold text-[#1E2A8A] whitespace-nowrap">
                          Tinggi Denah ({clampCanvasHeight(layoutCfg.canvasHeight)} px):
                        </span>
                        <input
                          type="range"
                          min={MIN_CANVAS_HEIGHT}
                          max={MAX_CANVAS_HEIGHT}
                          step={20}
                          value={clampCanvasHeight(layoutCfg.canvasHeight)}
                          onChange={(e) =>
                            updateAreaLayoutDraft(targetArea, {
                              canvasHeight: clampCanvasHeight(e.target.value),
                            })
                          }
                          className="w-full max-w-[220px] accent-[#6C3BFF]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { label: 'Ringkas', h: 560 },
                          { label: 'Luas', h: DEFAULT_CANVAS_HEIGHT },
                          { label: 'Sangat Luas', h: 920 },
                          { label: 'Ekstra', h: 1120 },
                          { label: 'Maks', h: 1320 },
                        ].map((preset) => {
                          const curH = clampCanvasHeight(layoutCfg.canvasHeight);
                          const isActiveH = Math.abs(curH - preset.h) <= 10;
                          return (
                            <button
                              key={`h-preset-${preset.h}`}
                              type="button"
                              onClick={() =>
                                updateAreaLayoutDraft(targetArea, {
                                  canvasHeight: preset.h,
                                })
                              }
                              className={`min-h-[30px] rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition-colors ${
                                isActiveH
                                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                                  : 'border-indigo-200 bg-white text-slate-700 hover:border-[#6C3BFF]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-[#EEF2FF]/70 px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#1E2A8A]">
                  <input
                    type="checkbox"
                    checked={snapToGrid}
                    onChange={(e) => setSnapToGrid(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6C3BFF]"
                  />
                  <span>Snap otomatis ke grid agar posisi meja &amp; elemen rapi</span>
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

              {/* Selected Section Inspector */}
              {activeSectionId && (() => {
                let foundArea: TableArea | null = null;
                let foundSec: AreaSection | null = null;
                for (const areaName of TABLE_AREA_OPTIONS) {
                  const sec = getAreaLayoutDraft(areaName).sections.find(
                    (s) => s.id === activeSectionId,
                  );
                  if (sec) {
                    foundArea = areaName;
                    foundSec = sec;
                    break;
                  }
                }
                if (!foundArea || !foundSec) return null;
                const secArea = foundArea;
                const activeSec = foundSec;
                return (
                  <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-indigo-300 bg-indigo-50/80 p-3">
                    <div>
                      <span className="block text-[10px] font-bold tracking-wider text-indigo-700 uppercase">
                        Section Aktif ({secArea})
                      </span>
                      <strong className="text-sm font-black text-[#1E2A8A]">
                        {activeSec.label}
                      </strong>
                    </div>

                    <div className="min-w-[150px]">
                      <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Nama Section
                      </label>
                      <input
                        type="text"
                        maxLength={28}
                        value={activeSec.label}
                        onChange={(e) =>
                          handleUpdateSection(secArea, activeSec.id, {
                            label: e.target.value,
                          })
                        }
                        placeholder="Mis: Section A"
                        className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Warna Zona
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {SECTION_COLOR_OPTIONS.map((cOpt) => {
                          const isColActive = activeSec.color === cOpt.value;
                          return (
                            <button
                              key={`sec-col-${cOpt.value}`}
                              type="button"
                              onClick={() =>
                                handleUpdateSection(secArea, activeSec.id, {
                                  color: cOpt.value as SectionColor,
                                })
                              }
                              className={`min-h-[34px] rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                                isColActive
                                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {cOpt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="w-24">
                      <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Lebar (%)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={100 - Math.round(activeSec.x)}
                        value={Math.round(activeSec.width)}
                        onChange={(e) => {
                          const maxW = Math.max(10, 100 - activeSec.x);
                          handleUpdateSection(secArea, activeSec.id, {
                            width: Math.max(10, Math.min(maxW, Number(e.target.value) || 20)),
                          });
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    <div className="w-24">
                      <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Tinggi (%)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={100 - Math.round(activeSec.y)}
                        value={Math.round(activeSec.height)}
                        onChange={(e) => {
                          const maxH = Math.max(10, 100 - activeSec.y);
                          handleUpdateSection(secArea, activeSec.id, {
                            height: Math.max(10, Math.min(maxH, Number(e.target.value) || 20)),
                          });
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteSection(secArea, activeSec.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                );
              })()}

              {/* Selected Floor Element Inspector */}
              {activeElementId && (() => {
                const activeEl = elementsDraft.find(
                  (el) => el.id === activeElementId,
                );
                if (!activeEl) return null;
                const isLine = activeEl.type === 'line';
                const isPlant = activeEl.type === 'plant';
                return (
                  <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-3">
                    <div>
                      <span className="block text-[10px] font-bold tracking-wider text-emerald-700 uppercase">
                        Elemen Aktif
                      </span>
                      <strong className="text-sm font-black text-emerald-950 capitalize">
                        {activeEl.type === 'plant'
                          ? 'Tanaman'
                          : activeEl.type === 'line'
                            ? 'Garis'
                            : activeEl.type === 'label'
                              ? 'Label Area'
                              : activeEl.type === 'pos'
                                ? 'POS'
                                : activeEl.type}
                      </strong>
                    </div>

                    <div className="min-w-[155px]">
                      <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Label
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={activeEl.label ?? ''}
                        onChange={(e) =>
                          handleUpdateElement(activeEl.id, {
                            label: e.target.value,
                          })
                        }
                        placeholder="Label elemen"
                        className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    {activeEl.type === 'label' && (
                      <>
                        <div>
                          <span className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                            Preset Nama Area
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {[
                              { text: 'NON SMOKING AREA', color: 'emerald' as SectionColor },
                              { text: 'SMOKING AREA', color: 'amber' as SectionColor },
                              { text: 'VIP AREA', color: 'violet' as SectionColor },
                              { text: 'OUTDOOR', color: 'sky' as SectionColor },
                              { text: 'LANTAI 1', color: 'indigo' as SectionColor },
                              { text: 'LANTAI 2', color: 'rose' as SectionColor },
                            ].map((p) => (
                              <button
                                key={p.text}
                                type="button"
                                onClick={() =>
                                  handleUpdateElement(activeEl.id, {
                                    label: p.text,
                                    color: p.color,
                                  })
                                }
                                className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-extrabold text-slate-700 hover:border-[#6C3BFF] hover:bg-indigo-50"
                              >
                                {p.text}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <span className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                            Warna Label
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {SECTION_COLOR_OPTIONS.map((c) => (
                              <button
                                key={`lbl-col-${c.value}`}
                                type="button"
                                onClick={() =>
                                  handleUpdateElement(activeEl.id, {
                                    color: c.value,
                                  })
                                }
                                className={`min-h-[32px] rounded-lg border px-2 py-1 text-[10px] font-bold ${
                                  (activeEl.color ?? 'emerald') === c.value
                                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    <div className="min-w-[130px]">
                      <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Area
                      </label>
                      <select
                        value={activeEl.area}
                        onChange={(e) =>
                          handleUpdateElement(activeEl.id, {
                            area: e.target.value as TableArea,
                          })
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

                    <div className="w-28">
                      <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        {isLine
                          ? 'Panjang (px)'
                          : isPlant
                            ? 'Ukuran (px)'
                            : 'Panjang/Lebar (px)'}
                      </label>
                      <input
                        type="number"
                        min={isLine ? 30 : isPlant ? 26 : 52}
                        max={isLine ? 760 : isPlant ? 72 : 480}
                        step={4}
                        value={activeEl.width ?? 80}
                        onChange={(e) =>
                          handleUpdateElement(activeEl.id, {
                            width: Math.max(
                              isLine ? 30 : isPlant ? 26 : 52,
                              Math.min(
                                isLine ? 760 : isPlant ? 72 : 480,
                                Number(e.target.value) || 60,
                              ),
                            ),
                          })
                        }
                        className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                      />
                    </div>

                    {!isLine && !isPlant && (
                      <>
                        <div className="w-24">
                          <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                            Tinggi (px)
                          </label>
                          <input
                            type="number"
                            min={26}
                            max={140}
                            step={2}
                            value={activeEl.height ?? 38}
                            onChange={(e) =>
                              handleUpdateElement(activeEl.id, {
                                height: Math.max(
                                  26,
                                  Math.min(140, Number(e.target.value) || 38),
                                ),
                              })
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                          />
                        </div>

                        {activeEl.type === 'checker' && (
                          <div>
                            <span className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                              Ukuran Checker
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {[
                                { label: 'Normal', w: 92, h: 38 },
                                { label: 'Panjang', w: 190, h: 36 },
                                { label: 'Ekstra', w: 280, h: 34 },
                              ].map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateElement(activeEl.id, {
                                      width: preset.w,
                                      height: preset.h,
                                    })
                                  }
                                  className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {isLine && (
                      <>
                        <div className="w-24">
                          <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                            Tebal (px)
                          </label>
                          <input
                            type="number"
                            min={2}
                            max={20}
                            value={activeEl.height ?? 4}
                            onChange={(e) =>
                              handleUpdateElement(activeEl.id, {
                                height: Math.max(
                                  2,
                                  Math.min(20, Number(e.target.value) || 4),
                                ),
                              })
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                          />
                        </div>

                        <div className="min-w-[150px]">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="text-[10px] font-bold text-[#6C3BFF] uppercase">
                              Lengkung Ujung 1 ({activeEl.curveStart ?? activeEl.curve ?? 0}px)
                            </label>
                          </div>
                          <div className="flex min-h-[36px] items-center gap-2 rounded-lg border border-indigo-200 bg-white px-2.5">
                            <input
                              type="range"
                              min={-240}
                              max={240}
                              step={5}
                              value={activeEl.curveStart ?? activeEl.curve ?? 0}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                const endVal = activeEl.curveEnd ?? activeEl.curve ?? 0;
                                handleUpdateElement(activeEl.id, {
                                  curveStart: val,
                                  curve: Math.round((val + endVal) / 2),
                                });
                              }}
                              className="w-full accent-[#6C3BFF]"
                            />
                          </div>
                        </div>

                        <div className="min-w-[150px]">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="text-[10px] font-bold text-sky-700 uppercase">
                              Lengkung Ujung 2 ({activeEl.curveEnd ?? activeEl.curve ?? 0}px)
                            </label>
                          </div>
                          <div className="flex min-h-[36px] items-center gap-2 rounded-lg border border-sky-200 bg-white px-2.5">
                            <input
                              type="range"
                              min={-240}
                              max={240}
                              step={5}
                              value={activeEl.curveEnd ?? activeEl.curve ?? 0}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                const startVal = activeEl.curveStart ?? activeEl.curve ?? 0;
                                handleUpdateElement(activeEl.id, {
                                  curveEnd: val,
                                  curve: Math.round((startVal + val) / 2),
                                });
                              }}
                              className="w-full accent-sky-600"
                            />
                          </div>
                        </div>

                        <div>
                          <span className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                            Preset Lengkungan
                          </span>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateElement(activeEl.id, {
                                  curve: 0,
                                  curveStart: 0,
                                  curveEnd: 0,
                                  curveStartX: 0,
                                  curveEndX: 0,
                                })
                              }
                              className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                            >
                              Lurus
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateElement(activeEl.id, {
                                  curve: 50,
                                  curveStart: 50,
                                  curveEnd: 50,
                                  curveStartX: 0,
                                  curveEndX: 0,
                                })
                              }
                              className="min-h-[36px] rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-indigo-100"
                            >
                              Arch
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateElement(activeEl.id, {
                                  curve: 0,
                                  curveStart: 55,
                                  curveEnd: -55,
                                  curveStartX: 0,
                                  curveEndX: 0,
                                })
                              }
                              className="min-h-[36px] rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
                            >
                              S-Curve
                            </button>
                          </div>
                        </div>
                      </>
                    )}

                    <div>
                      <span className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                        Rotasi ({activeEl.rotation ?? 0}°)
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {[0, 45, 90, 135].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() =>
                              handleUpdateElement(activeEl.id, { rotation: deg })
                            }
                            className={`min-h-[36px] rounded-lg border px-2 py-1 font-mono text-[11px] font-bold ${
                              (activeEl.rotation ?? 0) === deg
                                ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {deg}°
                          </button>
                        ))}
                        <button
                          type="button"
                          title="Putar +15°"
                          onClick={() =>
                            handleUpdateElement(activeEl.id, {
                              rotation: ((activeEl.rotation ?? 0) + 15) % 360,
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicateElement(activeEl.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplikat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteElement(activeEl.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Selected Table Quick Inspector */}
              {activeLayoutTable && capacityDraft[activeLayoutTable] && (() => {
                const activeDraft = capacityDraft[activeLayoutTable];
                const activeCapNum = Math.max(
                  0,
                  Math.round(Number(activeDraft.capacity) || 0),
                );
                const sofaComp = resolveSofaComposition(
                  activeCapNum,
                  activeDraft.sofaSeats,
                  activeDraft.chairSeats,
                );
                return (
                <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#6C3BFF]/40 bg-[#FAF9FF] p-3">
                  <div>
                    <span className="block text-[10px] font-bold tracking-wider text-[#6C3BFF] uppercase">
                      Meja Aktif
                    </span>
                    {customTablesDraft.includes(activeLayoutTable) ? (
                      <div className="mt-0.5 flex items-center gap-1">
                        <input
                          type="text"
                          maxLength={24}
                          value={renameTableDraft || activeLayoutTable}
                          onChange={(e) => setRenameTableDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleRenameCustomTable(
                                activeLayoutTable,
                                renameTableDraft || activeLayoutTable,
                              );
                            }
                          }}
                          aria-label="Ubah nomor meja"
                          className="min-h-[34px] w-28 rounded-lg border border-[#6C3BFF]/40 bg-white px-2 text-xs font-black text-[#1E2A8A] outline-none focus:border-[#6C3BFF]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleRenameCustomTable(
                              activeLayoutTable,
                              renameTableDraft || activeLayoutTable,
                            )
                          }
                          title="Simpan nomor meja baru"
                          className="inline-flex min-h-[34px] items-center rounded-lg bg-[#6C3BFF] px-2 text-[10px] font-extrabold text-white hover:bg-[#5B2BE8]"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <strong className="text-base font-black text-[#1E2A8A]">
                        {activeLayoutTable}
                      </strong>
                    )}
                  </div>

                  <div className="w-24">
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Total Pax
                    </label>
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={activeDraft.capacity}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        const parsed = Math.max(0, Math.round(Number(rawVal) || 0));
                        setCapacityDraft((prev) => {
                          const cur = prev[activeLayoutTable];
                          if (cur.shape === 'sofa') {
                            const nextSofa = cur.sofaSeats ?? Math.ceil(parsed / 2);
                            const clampedSofa = Math.min(parsed, nextSofa);
                            const nextChairs = Math.max(0, parsed - clampedSofa);
                            return {
                              ...prev,
                              [activeLayoutTable]: {
                                ...cur,
                                capacity: rawVal,
                                sofaSeats: clampedSofa,
                                chairSeats: nextChairs,
                              },
                            };
                          }
                          return {
                            ...prev,
                            [activeLayoutTable]: {
                              ...cur,
                              capacity: rawVal,
                            },
                          };
                        });
                      }}
                      className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-extrabold text-slate-900 outline-none focus:border-[#6C3BFF]"
                    />
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Bentuk Meja
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {TABLE_SHAPE_OPTIONS.map((opt) => {
                        const active = activeDraft.shape === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setCapacityDraft((prev) => {
                                const cur = prev[activeLayoutTable];
                                if (opt.value === 'sofa') {
                                  const capNow = Math.max(
                                    0,
                                    Math.round(Number(cur.capacity) || 0),
                                  );
                                  const comp = resolveSofaComposition(
                                    capNow,
                                    cur.sofaSeats,
                                    cur.chairSeats,
                                  );
                                  const totalNext = comp.sofa + comp.chairs;
                                  return {
                                    ...prev,
                                    [activeLayoutTable]: {
                                      ...cur,
                                      shape: 'sofa',
                                      shapeConfigured: true,
                                      enabled: true,
                                      sofaSeats: comp.sofa,
                                      chairSeats: comp.chairs,
                                      capacity:
                                        capNow > 0 ? cur.capacity : String(totalNext),
                                    },
                                  };
                                }
                                return {
                                  ...prev,
                                  [activeLayoutTable]: {
                                    ...cur,
                                    shape: opt.value,
                                    shapeConfigured: true,
                                    enabled: true,
                                  },
                                };
                              })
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

                  {activeDraft.shape === 'sofa' && (
                    <>
                      <div className="w-24">
                        <label className="mb-1 block text-[10px] font-bold text-[#6C3BFF] uppercase">
                          Sofa (Pax)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="16"
                          inputMode="numeric"
                          value={sofaComp.sofa}
                          onChange={(e) => {
                            const nextSofa = Math.max(
                              0,
                              Math.min(16, Math.round(Number(e.target.value) || 0)),
                            );
                            const total = nextSofa + sofaComp.chairs;
                            setCapacityDraft((prev) => ({
                              ...prev,
                              [activeLayoutTable]: {
                                ...prev[activeLayoutTable],
                                sofaSeats: nextSofa,
                                chairSeats: sofaComp.chairs,
                                capacity: total > 0 ? String(total) : '',
                              },
                            }));
                          }}
                          className="min-h-[36px] w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-mono text-sm font-extrabold text-[#1E2A8A] outline-none focus:border-[#6C3BFF]"
                        />
                      </div>
                      <div className="w-24">
                        <label className="mb-1 block text-[10px] font-bold text-[#6C3BFF] uppercase">
                          + Kursi
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="16"
                          inputMode="numeric"
                          value={sofaComp.chairs}
                          onChange={(e) => {
                            const nextChairs = Math.max(
                              0,
                              Math.min(16, Math.round(Number(e.target.value) || 0)),
                            );
                            const total = sofaComp.sofa + nextChairs;
                            setCapacityDraft((prev) => ({
                              ...prev,
                              [activeLayoutTable]: {
                                ...prev[activeLayoutTable],
                                sofaSeats: sofaComp.sofa,
                                chairSeats: nextChairs,
                                capacity: total > 0 ? String(total) : '',
                              },
                            }));
                          }}
                          className="min-h-[36px] w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-mono text-sm font-extrabold text-[#1E2A8A] outline-none focus:border-[#6C3BFF]"
                        />
                      </div>
                    </>
                  )}

                  <div className="min-w-[140px]">
                    <label className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Area
                    </label>
                    <select
                      value={activeDraft.area}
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

                  <div>
                    <span className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Ukuran Meja
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {TABLE_SIZE_OPTIONS.map((sz) => {
                        const currentSize: TableSize =
                          activeDraft.size ??
                          (activeLayoutTable.toLowerCase().includes('vip')
                            ? 'md'
                            : 'sm');
                        return (
                          <button
                            key={`tbl-sz-${sz.value}`}
                            type="button"
                            title={sz.label}
                            onClick={() =>
                              handleSetTableSize(activeLayoutTable, sz.value)
                            }
                            className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                              currentSize === sz.value
                                ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white shadow-xs'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {sz.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-bold text-slate-500 uppercase">
                      Rotasi ({activeDraft.rotation ?? 0}°)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {[0, 45, 90, 135, 180].map((deg) => (
                        <button
                          key={`tbl-rot-${deg}`}
                          type="button"
                          onClick={() => handleRotateTable(activeLayoutTable, deg)}
                          className={`min-h-[36px] rounded-lg border px-2 py-1 font-mono text-[11px] font-bold ${
                            (activeDraft.rotation ?? 0) === deg
                              ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                      <button
                        type="button"
                        title="Putar meja +15°"
                        onClick={() =>
                          handleRotateTable(
                            activeLayoutTable,
                            ((activeDraft.rotation ?? 0) + 15) % 360,
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleTableEnabled(activeLayoutTable)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700 hover:bg-red-100"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Nonaktifkan</span>
                  </button>
                  {customTablesDraft.includes(activeLayoutTable) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomTable(activeLayoutTable)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-extrabold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus Meja</span>
                    </button>
                  )}
                </div>
                );
              })()}

              {/* Hidden / Unconfigured Tables Quick Activation Tray */}
              {(() => {
                const hiddenTables = allTables.filter((t) => {
                  const e = capacityDraft[t];
                  return e?.enabled === false || e?.shapeConfigured !== true;
                });
                if (hiddenTables.length === 0) return null;
                return (
                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-amber-900 uppercase">
                        Meja Belum Diatur Bentuknya / Nonaktif ({hiddenTables.length})
                      </span>
                      <span className="text-[11px] font-medium text-amber-800">
                        Klik nomor meja untuk menampilkan &amp; mengatur bentuknya di denah
                      </span>
                    </div>
                    <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                      {hiddenTables.map((tbl) => {
                        const isOff = capacityDraft[tbl]?.enabled === false;
                        return (
                          <button
                            key={`hidden-${tbl}`}
                            type="button"
                            onClick={() => handleActivateTableToLayout(tbl)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                              isOff
                                ? 'border-red-200 bg-white text-red-700 line-through hover:bg-red-50'
                                : 'border-amber-300 bg-white text-amber-900 hover:border-[#6C3BFF] hover:bg-indigo-50'
                            }`}
                          >
                            + {tbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {(capacityAreaFilter === 'ALL'
                ? TABLE_AREA_OPTIONS
                : [capacityAreaFilter]
              ).map((areaName) => {
                const areaTables = allTables.filter((t) => {
                  const entry = capacityDraft[t];
                  return (
                    (entry?.area ?? 'Lantai 1') === areaName &&
                    entry?.enabled !== false &&
                    entry?.shapeConfigured === true
                  );
                }).map((t) => {
                  const isVip = t.toLowerCase().includes('vip');
                  const entry = capacityDraft[t];
                  const cap = Math.max(0, Math.round(Number(entry?.capacity) || 0));
                  const shape =
                    entry?.shape ?? (isVip ? ('long' as TableShape) : 'square');
                  return {
                    name: t,
                    capacity: cap,
                    shape,
                    sofaSeats: entry?.sofaSeats,
                    chairSeats: entry?.chairSeats,
                    rotation: entry?.rotation,
                    size: entry?.size,
                    x: entry?.x,
                    y: entry?.y,
                    titleText: `${t} · ${cap} pax${shape === 'sofa' ? ` (Sofa+Kursi)` : ''} · Klik untuk edit/putar, geser untuk pindah posisi`,
                  };
                });
                const areaElements = elementsDraft.filter(
                  (el) => el.area === areaName,
                );

                const areaLayout = areaLayoutsDraft[areaName];
                const hasAreaCustom =
                  areaLayout &&
                  (areaLayout.shape !== 'rect' || areaLayout.sections.length > 0);

                if (
                  capacityAreaFilter === 'ALL' &&
                  areaTables.length === 0 &&
                  areaElements.length === 0 &&
                  !hasAreaCustom
                ) {
                  return null;
                }

                return (
                  <TableFloorPlan
                    key={`edit-plan-${areaName}`}
                    area={areaName}
                    tables={areaTables}
                    elements={areaElements}
                    areaLayout={areaLayout}
                    editable
                    snapToGrid={snapToGrid}
                    activeTableName={activeLayoutTable}
                    activeElementId={activeElementId}
                    activeSectionId={activeSectionId}
                    onMoveTable={handleMoveTable}
                    onRotateTable={handleRotateTable}
                    onMoveElement={handleMoveElement}
                    onUpdateElement={handleUpdateElement}
                    onUpdateSection={(secId, patch) =>
                      handleUpdateSection(areaName, secId, patch)
                    }
                    onResizeCanvas={(height) =>
                      updateAreaLayoutDraft(areaName, { canvasHeight: height })
                    }
                    onActiveTableChange={(tbl) => {
                      setActiveLayoutTable(tbl);
                      setRenameTableDraft(tbl ?? '');
                    }}
                    onActiveElementChange={setActiveElementId}
                    onActiveSectionChange={setActiveSectionId}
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
              const sofaComp = resolveSofaComposition(
                capNum,
                entry.sofaSeats,
                entry.chairSeats,
              );

              const isDisabled = entry.enabled === false;
              const isShapeSet = entry.shapeConfigured === true;

              return (
                <div
                  key={tableName}
                  className={`flex flex-col gap-2 rounded-2xl border p-3 transition-opacity ${
                    isDisabled
                      ? 'border-red-200 bg-red-50/50 opacity-70'
                      : !isShapeSet
                        ? 'border-dashed border-slate-300 bg-slate-50/70'
                        : isVip
                          ? 'border-amber-300 bg-amber-50/70'
                          : 'border-slate-200 bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`cap-${tableName}`}
                      className={`text-sm font-black ${
                        isDisabled
                          ? 'text-red-700 line-through'
                          : isVip
                            ? 'text-amber-900'
                            : 'text-[#1E2A8A]'
                      }`}
                    >
                      {tableName}
                    </label>
                    <div className="flex items-center gap-1">
                      {customTablesDraft.includes(tableName) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomTable(tableName)}
                          title={`Hapus meja tambahan ${tableName}`}
                          className="inline-flex items-center justify-center rounded-md border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleTableEnabled(tableName)}
                        title={
                          isDisabled
                            ? `Aktifkan kembali ${tableName}`
                            : `Nonaktifkan nomor meja ${tableName}`
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold transition-colors ${
                          isDisabled
                            ? 'border-red-300 bg-red-100 text-red-800 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        <span>{isDisabled ? 'Nonaktif' : 'Aktif'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Live 3D Table + Chair / Sofa Diagram */}
                  <div className="relative flex min-h-[76px] flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-white p-1.5">
                    {isShapeSet ? (
                      <TableShapeIcon
                        shape={entry.shape}
                        capacity={capNum}
                        sofaSeats={entry.sofaSeats}
                        chairSeats={entry.chairSeats}
                        size="lg"
                        tone={isVip ? 'vip' : 'default'}
                      />
                    ) : (
                      <span className="px-2 text-center text-[10px] font-bold text-slate-400">
                        Pilih bentuk di bawah agar muncul di denah
                      </span>
                    )}
                    {isShapeSet && (
                      <span className="mt-0.5 font-mono text-[9px] font-bold text-slate-500">
                        {entry.shape === 'sofa'
                          ? `${sofaComp.sofa}S+${sofaComp.chairs}K`
                          : `${capNum} kursi`}
                      </span>
                    )}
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
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        const parsed = Math.max(0, Math.round(Number(rawVal) || 0));
                        setCapacityDraft((prev) => {
                          if (entry.shape === 'sofa') {
                            const nextSofa = Math.min(
                              parsed,
                              entry.sofaSeats ?? Math.ceil(parsed / 2),
                            );
                            return {
                              ...prev,
                              [tableName]: {
                                ...entry,
                                capacity: rawVal,
                                sofaSeats: nextSofa,
                                chairSeats: Math.max(0, parsed - nextSofa),
                              },
                            };
                          }
                          return {
                            ...prev,
                            [tableName]: {
                              ...entry,
                              capacity: rawVal,
                            },
                          };
                        });
                      }}
                      placeholder="0"
                      className="min-h-[34px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-[#6C3BFF]"
                    />
                  </div>

                  {/* Shape picker (Bulat, Kotak, Panjang, Sofa) */}
                  <div className="grid grid-cols-4 gap-1">
                    {TABLE_SHAPE_OPTIONS.map((opt) => {
                      const active = isShapeSet && entry.shape === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setCapacityDraft((prev) => {
                              if (opt.value === 'sofa') {
                                const comp = resolveSofaComposition(
                                  capNum,
                                  entry.sofaSeats,
                                  entry.chairSeats,
                                );
                                const total = comp.sofa + comp.chairs;
                                return {
                                  ...prev,
                                  [tableName]: {
                                    ...entry,
                                    shape: 'sofa',
                                    shapeConfigured: true,
                                    enabled: true,
                                    sofaSeats: comp.sofa,
                                    chairSeats: comp.chairs,
                                    capacity:
                                      capNum > 0 ? entry.capacity : String(total),
                                  },
                                };
                              }
                              return {
                                ...prev,
                                [tableName]: {
                                  ...entry,
                                  shape: opt.value,
                                  shapeConfigured: true,
                                  enabled: true,
                                },
                              };
                            })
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

                  {/* Sofa + Kursi combination inputs */}
                  {entry.shape === 'sofa' && (
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50/60 p-1.5">
                      <label className="block">
                        <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                          Sofa
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="16"
                          inputMode="numeric"
                          value={sofaComp.sofa}
                          onChange={(e) => {
                            const nextSofa = Math.max(
                              0,
                              Math.min(16, Math.round(Number(e.target.value) || 0)),
                            );
                            const total = nextSofa + sofaComp.chairs;
                            setCapacityDraft((prev) => ({
                              ...prev,
                              [tableName]: {
                                ...entry,
                                sofaSeats: nextSofa,
                                chairSeats: sofaComp.chairs,
                                capacity: total > 0 ? String(total) : '',
                              },
                            }));
                          }}
                          className="mt-0.5 w-full rounded border border-indigo-200 bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[9px] font-bold text-[#1E2A8A] uppercase">
                          + Kursi
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="16"
                          inputMode="numeric"
                          value={sofaComp.chairs}
                          onChange={(e) => {
                            const nextChairs = Math.max(
                              0,
                              Math.min(16, Math.round(Number(e.target.value) || 0)),
                            );
                            const total = sofaComp.sofa + nextChairs;
                            setCapacityDraft((prev) => ({
                              ...prev,
                              [tableName]: {
                                ...entry,
                                sofaSeats: sofaComp.sofa,
                                chairSeats: nextChairs,
                                capacity: total > 0 ? String(total) : '',
                              },
                            }));
                          }}
                          className="mt-0.5 w-full rounded border border-indigo-200 bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                        />
                      </label>
                    </div>
                  )}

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
