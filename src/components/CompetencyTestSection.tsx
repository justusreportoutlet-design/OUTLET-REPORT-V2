import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BASE_MENU_CATEGORIES,
  MENU_STRATEGI_UPDATED_EVENT,
  NPD_CATEGORY_NAME,
  getEffectiveMenuCatalog,
  isNpdOrEnhancement,
  type MenuStrategiItem,
} from '../data/menuStrategiCatalog';
import {
  DEFAULT_NPD_SEED_LIST,
  DEFAULT_NPD_SEED_MAP,
} from '../data/npdDefaultDescriptions';
import { OUTLETS } from '../data/menus';
import { MONTH_NAMES_ID, formatRupiah, getTodayDateISO } from '../utils/analytics';
import { MomGrowthBadge } from './MomGrowthBadge';
import {
  COMPETENCY_MATERI_UPDATED_EVENT,
  getEffectiveMenuDescription,
  loadCompetencyMateriStore,
} from '../utils/competencyMateri';
import {
  COMPETENCY_TEST_TYPES,
  COMPETENCY_TEST_UPDATED_EVENT,
  addCompetencyTestItems,
  buildCompetencyStaffSummary,
  clampCompetencyScore,
  deleteCompetencyTestItem,
  formatCompetencyDateID,
  formatCompetencyScore,
  getCompetencyStatus,
  getCompetencyStatusBadgeClasses,
  getCompetencyTestTypeBadgeClasses,
  getCompetencyTestTypeShortLabel,
  loadCompetencyTestItems,
  loadCompetencyTestItemsForOutlets,
  updateCompetencyTestItem,
  type CompetencyStatus,
  type CompetencyTestItem,
  type CompetencyTestType,
} from '../utils/competencyTest';
import { getManpowerLeaderOptions } from '../utils/lostFound';
import {
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from './ManpowerTableSection';

const NPD_ENHANCMENT_CATEGORY = 'New Product Development & Enhancment';

interface CompetencyTestSectionProps {
  outlet?: string;
  mode: 'input' | 'report';
  editable?: boolean;
  onDataChange?: () => void;
}

interface DraftScoreRow {
  score: string;
  notes: string;
}

interface EvaluableItem {
  id: string;
  name: string;
  category: string;
  price: number;
  subtitle?: string;
  badge?: string;
  stepNumber?: number;
  sla?: string;
  hint?: string;
  description?: string;
  tasteNote?: string;
  alatSaji?: string;
  criticalPoint?: string;
  photoUrl?: string;
}

type ReportTab = 'staff' | 'monthly' | 'detail';

function formatPeriodLabelID(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${MONTH_NAMES_ID[m - 1]} ${y}`;
}

function formatPeriodShortID(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${MONTH_NAMES_ID[m - 1].slice(0, 3)} ${String(y).slice(-2)}`;
}

function getPrevPeriodKey(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return '';
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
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

function getTestTypeActiveButtonClasses(testType: CompetencyTestType): string {
  switch (testType) {
    case 'SOS':
      return 'border-emerald-600 bg-emerald-600 text-white shadow-xs';
    case 'NPD Menu Description':
      return 'border-[#6C3BFF] bg-[#6C3BFF] text-white shadow-xs';
    case 'Product Knowledge':
    default:
      return 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs';
  }
}

function getTestTypeInactiveButtonClasses(testType: CompetencyTestType): string {
  switch (testType) {
    case 'SOS':
      return 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100';
    case 'NPD Menu Description':
      return 'border-[#6C3BFF]/25 bg-[#F5F2FF] text-[#6C3BFF] hover:bg-[#EDE9FE]';
    case 'Product Knowledge':
    default:
      return 'border-[#C7D2FE] bg-[#EEF2FF] text-[#1E2A8A] hover:bg-[#E0E7FF]';
  }
}

function renderTestTypeIcon(testType: CompetencyTestType, className = 'h-4 w-4') {
  switch (testType) {
    case 'SOS':
      return <ClipboardList className={className} />;
    case 'NPD Menu Description':
      return <Sparkles className={className} />;
    case 'Product Knowledge':
    default:
      return <BookOpen className={className} />;
  }
}

function draftKey(testType: CompetencyTestType, itemId: string): string {
  return `${testType}::${itemId}`;
}

export function CompetencyTestSection({
  outlet,
  mode,
  editable = false,
  onDataChange,
}: CompetencyTestSectionProps) {
  const normalizedOutlet = normalizeOutlet(outlet);
  const isAllOutlets = !normalizedOutlet;

  const [version, setVersion] = useState(0);
  const [tanggal, setTanggal] = useState<string>(() => getTodayDateISO());
  const [selectedTestType, setSelectedTestType] =
    useState<CompetencyTestType>('Product Knowledge');
  const [selectedStaff, setSelectedStaff] = useState('');
  const [manualStaff, setManualStaff] = useState('');
  const [selectedPic, setSelectedPic] = useState('');
  const [manualPic, setManualPic] = useState('');

  // Input filters & draft scores (isolated per testType::itemId)
  const [inputCategory, setInputCategory] = useState<string>('ALL');
  const [inputSearch, setInputSearch] = useState('');
  const [draftScores, setDraftScores] = useState<Record<string, DraftScoreRow>>(
    {},
  );
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Report state
  const [reportTab, setReportTab] = useState<ReportTab>('staff');
  const [reportPeriod, setReportPeriod] = useState<string>(() =>
    getTodayDateISO().slice(0, 7),
  );
  const [reportTestType, setReportTestType] = useState<
    'ALL' | CompetencyTestType
  >('ALL');
  const [reportSearch, setReportSearch] = useState('');
  const [reportCategory, setReportCategory] = useState('ALL');
  const [reportStatus, setReportStatus] = useState<'ALL' | CompetencyStatus>(
    'ALL',
  );
  const [editingItem, setEditingItem] = useState<CompetencyTestItem | null>(
    null,
  );
  const [editScore, setEditScore] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPic, setEditPic] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<CompetencyTestItem | null>(
    null,
  );
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(COMPETENCY_TEST_UPDATED_EVENT, bump);
    window.addEventListener(COMPETENCY_MATERI_UPDATED_EVENT, bump);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(COMPETENCY_TEST_UPDATED_EVENT, bump);
      window.removeEventListener(COMPETENCY_MATERI_UPDATED_EVENT, bump);
      window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
      window.removeEventListener('manpower-updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const showBanner = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  // Catalog & Materi stores
  const menuCatalog = useMemo(() => {
    void version;
    return getEffectiveMenuCatalog();
  }, [version]);

  const materiStore = useMemo(() => {
    void version;
    return loadCompetencyMateriStore();
  }, [version]);

  const categories = useMemo(() => {
    const set = new Set<string>(BASE_MENU_CATEGORIES);
    for (const item of menuCatalog) {
      if (item.category?.trim()) set.add(item.category.trim());
    }
    return Array.from(set);
  }, [menuCatalog]);

  const npdItemRemarkMap = useMemo(() => {
    const map = new Map<string, 'NPD' | 'ENHANCMENT'>();
    for (const item of menuCatalog) {
      if (isNpdOrEnhancement(item) && item.remark) {
        map.set(item.id, item.remark);
      }
    }
    return map;
  }, [menuCatalog]);

  const npdOrderedItems = useMemo(() => {
    const byId = new Map<string, MenuStrategiItem>();
    for (const item of menuCatalog) byId.set(item.id, item);

    const ordered: MenuStrategiItem[] = [];
    const seen = new Set<string>();
    for (const seed of DEFAULT_NPD_SEED_LIST) {
      const live = byId.get(seed.menuItemId);
      if (live) {
        ordered.push(live);
        seen.add(live.id);
      }
    }
    for (const item of menuCatalog) {
      if (!seen.has(item.id) && isNpdOrEnhancement(item)) {
        ordered.push(item);
        seen.add(item.id);
      }
    }
    return ordered;
  }, [menuCatalog]);

  const npdMenuCount = npdOrderedItems.length;

  // Build evaluable items for the currently selected Test Type
  const activePool: EvaluableItem[] = useMemo(() => {
    if (selectedTestType === 'SOS') {
      return materiStore.sosSteps.map((step, idx) => ({
        id: step.id,
        name: `${idx + 1}. ${step.title}`,
        category: step.group || 'SOS',
        price: 0,
        stepNumber: idx + 1,
        sla: step.targetTime || '-',
        subtitle: step.group
          ? step.standard
            ? `${step.group} · ${step.standard}`
            : step.group
          : step.standard,
      }));
    }

    if (selectedTestType === 'NPD Menu Description') {
      return npdOrderedItems.map((item) => {
        const desc = getEffectiveMenuDescription(materiStore, item.id);
        return {
          id: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          badge:
            item.remark ||
            (DEFAULT_NPD_SEED_MAP[item.id] ? 'NPD GUIDE' : undefined),
          description: desc?.description || '',
          tasteNote: desc?.tasteNote || '',
          alatSaji: desc?.alatSaji || '',
          criticalPoint: desc?.criticalPoint || '',
          photoUrl: desc?.photoDataUrl || '',
        };
      });
    }

    return menuCatalog.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      price: item.price,
      badge: isNpdOrEnhancement(item) ? item.remark : undefined,
    }));
  }, [selectedTestType, materiStore, npdOrderedItems, menuCatalog]);

  // Filtered input rows for active test type
  const filteredInputItems = useMemo(() => {
    const q = inputSearch.trim().toLowerCase();
    return activePool.filter((item) => {
      if (selectedTestType === 'Product Knowledge') {
        if (inputCategory === NPD_ENHANCMENT_CATEGORY) {
          if (!npdItemRemarkMap.has(item.id) && !DEFAULT_NPD_SEED_MAP[item.id]) {
            return false;
          }
        } else if (inputCategory !== 'ALL' && item.category !== inputCategory) {
          return false;
        }
      }
      if (!q) return true;
      const hay = `${item.name} ${item.category} ${item.subtitle ?? ''} ${item.sla ?? ''} ${item.badge ?? ''} ${item.hint ?? ''} ${item.description ?? ''} ${item.tasteNote ?? ''} ${item.alatSaji ?? ''} ${item.criticalPoint ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activePool, selectedTestType, inputCategory, inputSearch, npdItemRemarkMap]);

  // Draft entries filled for the currently active testType
  const filledDraftEntries = useMemo(() => {
    const list: Array<{
      menuCategory: string;
      menuItemId: string;
      menuItemName: string;
      menuPrice: number;
      score: number;
      notes?: string;
    }> = [];
    for (const item of activePool) {
      const d = draftScores[draftKey(selectedTestType, item.id)];
      if (!d || d.score.trim() === '') continue;
      const num = Number(d.score.replace(',', '.'));
      if (!Number.isFinite(num)) continue;
      list.push({
        menuCategory: item.category,
        menuItemId: item.id,
        menuItemName: item.name,
        menuPrice: item.price,
        score: clampCompetencyScore(num),
        ...(d.notes.trim() ? { notes: d.notes.trim() } : {}),
      });
    }
    return list;
  }, [activePool, draftScores, selectedTestType]);

  // Count filled items per test type (shown as badge on the 3 selector buttons)
  const filledCountByTestType = useMemo(() => {
    const counts: Record<CompetencyTestType, number> = {
      SOS: 0,
      'NPD Menu Description': 0,
      'Product Knowledge': 0,
    };
    for (const [k, v] of Object.entries(draftScores)) {
      if (!v || v.score.trim() === '') continue;
      const num = Number(v.score.replace(',', '.'));
      if (!Number.isFinite(num)) continue;
      if (k.startsWith('SOS::')) counts.SOS += 1;
      else if (k.startsWith('NPD Menu Description::')) {
        counts['NPD Menu Description'] += 1;
      } else if (k.startsWith('Product Knowledge::')) {
        counts['Product Knowledge'] += 1;
      }
    }
    return counts;
  }, [draftScores]);

  // Staff from Data Man Power & PIC from Data Leader
  const staffOptions: ManpowerStaffOption[] = useMemo(() => {
    void version;
    return getManpowerStaffOptions(normalizedOutlet);
  }, [normalizedOutlet, version]);

  const leaderOpts = useMemo(() => {
    void version;
    return getManpowerLeaderOptions(normalizedOutlet);
  }, [normalizedOutlet, version]);

  const allPicPool = useMemo(
    () => [...leaderOpts.leaders, ...leaderOpts.others],
    [leaderOpts],
  );

  // Stored items for report
  const storedItems = useMemo(() => {
    void version;
    if (isAllOutlets) {
      return loadCompetencyTestItemsForOutlets([...OUTLETS]);
    }
    return loadCompetencyTestItems(normalizedOutlet);
  }, [isAllOutlets, normalizedOutlet, version]);

  // Available monthly periods from stored test records (always include current month)
  const availablePeriods = useMemo(() => {
    const set = new Set<string>([getTodayDateISO().slice(0, 7)]);
    for (const it of storedItems) {
      if (it.tanggal && /^\d{4}-\d{2}/.test(it.tanggal)) {
        set.add(it.tanggal.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [storedItems]);

  const effectivePeriod = useMemo(() => {
    if (availablePeriods.includes(reportPeriod)) return reportPeriod;
    return availablePeriods[0] ?? getTodayDateISO().slice(0, 7);
  }, [availablePeriods, reportPeriod]);

  // All items in the selected ranking period (before test type/search filters)
  const periodStoredItems = useMemo(
    () => storedItems.filter((it) => (it.tanggal ?? '').startsWith(effectivePeriod)),
    [storedItems, effectivePeriod],
  );

  // Summary per Test Type (SOS, NPD Menu Description, Product Knowledge) for selected period
  const testTypeSummary = useMemo(() => {
    const map: Record<
      CompetencyTestType,
      { total: number; avg: number; menguasai: number; needFollowUp: number }
    > = {
      SOS: { total: 0, avg: 0, menguasai: 0, needFollowUp: 0 },
      'NPD Menu Description': {
        total: 0,
        avg: 0,
        menguasai: 0,
        needFollowUp: 0,
      },
      'Product Knowledge': {
        total: 0,
        avg: 0,
        menguasai: 0,
        needFollowUp: 0,
      },
    };
    const scoreSums: Record<CompetencyTestType, number> = {
      SOS: 0,
      'NPD Menu Description': 0,
      'Product Knowledge': 0,
    };

    for (const it of periodStoredItems) {
      const bucket = map[it.testType];
      bucket.total += 1;
      scoreSums[it.testType] += it.score;
      if (it.status === 'Menguasai') bucket.menguasai += 1;
      else bucket.needFollowUp += 1;
    }

    for (const t of COMPETENCY_TEST_TYPES) {
      if (map[t].total > 0) {
        map[t].avg =
          Math.round((scoreSums[t] / map[t].total) * 10) / 10;
      }
    }
    return map;
  }, [periodStoredItems]);

  // Filtered across ALL months (used to show each staff's monthly progression history)
  const baseFilteredItems = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return storedItems.filter((it) => {
      if (reportTestType !== 'ALL' && it.testType !== reportTestType) {
        return false;
      }
      if (reportCategory === NPD_ENHANCMENT_CATEGORY) {
        const isNpd =
          npdItemRemarkMap.has(it.menuItemId) ||
          Boolean(DEFAULT_NPD_SEED_MAP[it.menuItemId]) ||
          it.menuCategory === NPD_CATEGORY_NAME ||
          it.menuCategory === NPD_ENHANCMENT_CATEGORY;
        if (!isNpd) return false;
      } else if (reportCategory !== 'ALL' && it.menuCategory !== reportCategory) {
        return false;
      }
      if (reportStatus !== 'ALL' && it.status !== reportStatus) {
        return false;
      }
      if (!q) return true;
      const hay = `${it.testType} ${it.staffName} ${it.picName ?? ''} ${it.menuItemName} ${it.menuCategory} ${it.outlet} ${it.notes ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [
    storedItems,
    reportTestType,
    reportSearch,
    reportCategory,
    reportStatus,
    npdItemRemarkMap,
  ]);

  // Filtered strictly to selected period (used for Ranking & KPI cards)
  const filteredReportItems = useMemo(
    () =>
      baseFilteredItems.filter((it) =>
        (it.tanggal ?? '').startsWith(effectivePeriod),
      ),
    [baseFilteredItems, effectivePeriod],
  );

  // Per-period ranking (STRICTLY scoped to effectivePeriod)
  const staffSummary = useMemo(
    () => buildCompetencyStaffSummary(filteredReportItems),
    [filteredReportItems],
  );

  // Full monthly history across all months per staff key (for delta & progression display)
  const monthlyHistoryData = useMemo(() => {
    const monthSet = new Set<string>([effectivePeriod]);
    const staffMeta = new Map<
      string,
      { outlet: string; staffName: string; staffRole: string }
    >();
    const rawMap = new Map<string, Map<string, number[]>>();

    for (const it of baseFilteredItems) {
      if (!it.tanggal || !/^\d{4}-\d{2}/.test(it.tanggal)) continue;
      const ym = it.tanggal.slice(0, 7);
      monthSet.add(ym);
      const staffKey = `${it.outlet.toLowerCase()}::${it.staffName.toLowerCase()}`;
      if (!staffMeta.has(staffKey)) {
        staffMeta.set(staffKey, {
          outlet: it.outlet,
          staffName: it.staffName,
          staffRole: it.staffRole || '',
        });
      } else if (!staffMeta.get(staffKey)!.staffRole && it.staffRole) {
        staffMeta.get(staffKey)!.staffRole = it.staffRole;
      }
      const mMap = rawMap.get(staffKey) ?? new Map<string, number[]>();
      const scores = mMap.get(ym) ?? [];
      scores.push(it.score);
      mMap.set(ym, scores);
      rawMap.set(staffKey, mMap);
    }

    const monthsAsc = Array.from(monthSet).sort((a, b) => a.localeCompare(b));
    const staffMonthMap = new Map<
      string,
      Map<string, { avg: number; count: number }>
    >();

    for (const [staffKey, mMap] of rawMap.entries()) {
      const avgMap = new Map<string, { avg: number; count: number }>();
      for (const [ym, scores] of mMap.entries()) {
        const avg =
          Math.round(
            (scores.reduce((s, n) => s + n, 0) / scores.length) * 10,
          ) / 10;
        avgMap.set(ym, { avg, count: scores.length });
      }
      staffMonthMap.set(staffKey, avgMap);
    }

    const trendRows = Array.from(staffMeta.entries())
      .map(([key, meta]) => {
        const avgMap = staffMonthMap.get(key) ?? new Map();
        const populated = monthsAsc
          .filter((ym) => avgMap.has(ym))
          .map((ym) => ({ ym, ...avgMap.get(ym)! }));
        const firstAvg = populated.length > 0 ? populated[0].avg : null;
        const lastAvg =
          populated.length > 0 ? populated[populated.length - 1].avg : null;
        return {
          key,
          ...meta,
          avgMap,
          populated,
          firstAvg,
          lastAvg,
          overallDelta:
            populated.length >= 2 && firstAvg !== null && lastAvg !== null
              ? Math.round((lastAvg - firstAvg) * 10) / 10
              : null,
        };
      })
      .sort(
        (a, b) =>
          a.outlet.localeCompare(b.outlet) ||
          a.staffName.localeCompare(b.staffName),
      );

    return { monthsAsc, staffMonthMap, trendRows };
  }, [baseFilteredItems, effectivePeriod]);

  const reportStats = useMemo(() => {
    const total = filteredReportItems.length;
    const avg =
      total > 0
        ? Math.round(
            (filteredReportItems.reduce((s, it) => s + it.score, 0) / total) *
              10,
          ) / 10
        : 0;
    const menguasai = filteredReportItems.filter(
      (it) => it.status === 'Menguasai',
    ).length;
    const needFollowUp = total - menguasai;
    return { total, avg, menguasai, needFollowUp };
  }, [filteredReportItems]);

  const updateDraftScore = (itemId: string, score: string) => {
    const key = draftKey(selectedTestType, itemId);
    setDraftScores((prev) => ({
      ...prev,
      [key]: {
        score,
        notes: prev[key]?.notes ?? '',
      },
    }));
  };

  const updateDraftNotes = (itemId: string, notes: string) => {
    const key = draftKey(selectedTestType, itemId);
    setDraftScores((prev) => ({
      ...prev,
      [key]: {
        score: prev[key]?.score ?? '',
        notes,
      },
    }));
  };

  const handleSaveInput = () => {
    if (!normalizedOutlet) {
      showBanner('error', 'Pilih outlet terlebih dahulu sebelum menyimpan.');
      return;
    }
    const finalStaffName =
      staffOptions.length > 0 ? selectedStaff.trim() : manualStaff.trim();
    if (!finalStaffName) {
      showBanner('error', 'Nama Staff (dari Data Man Power) wajib dipilih.');
      return;
    }
    if (filledDraftEntries.length === 0) {
      showBanner(
        'error',
        `Isi minimal 1 skor ${selectedTestType} (0 - 100) pada daftar di bawah.`,
      );
      return;
    }

    const staffObj = staffOptions.find(
      (s) => s.name.toLowerCase() === finalStaffName.toLowerCase(),
    );
    const finalPicName =
      allPicPool.length > 0 ? selectedPic.trim() : manualPic.trim();
    const picObj = allPicPool.find(
      (p) => p.name.toLowerCase() === finalPicName.toLowerCase(),
    );

    const created = addCompetencyTestItems({
      outlet: normalizedOutlet,
      tanggal: tanggal || getTodayDateISO(),
      testType: selectedTestType,
      staffName: finalStaffName,
      staffRole: staffObj?.role,
      staffDepartment: staffObj?.department,
      picName: finalPicName || undefined,
      picRole: picObj?.role,
      entries: filledDraftEntries,
    });

    if (created.length === 0) {
      showBanner('error', 'Gagal menyimpan Competency Test.');
      return;
    }

    // Clear only saved drafts for active testType
    setDraftScores((prev) => {
      const next: Record<string, DraftScoreRow> = {};
      const prefix = `${selectedTestType}::`;
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
    onDataChange?.();
    showBanner(
      'success',
      `Tersimpan ${created.length} penilaian ${selectedTestType} untuk ${finalStaffName}.`,
    );
  };

  const openEdit = (item: CompetencyTestItem) => {
    setEditingItem(item);
    setEditScore(String(item.score));
    setEditNotes(item.notes ?? '');
    setEditPic(item.picName ?? '');
  };

  const handleSaveEdit = () => {
    if (!editingItem) return;
    const num = Number(editScore.replace(',', '.'));
    if (!Number.isFinite(num)) {
      showBanner('error', 'Skor harus berupa angka 0 - 100.');
      return;
    }
    const picObj = allPicPool.find(
      (p) => p.name.toLowerCase() === editPic.trim().toLowerCase(),
    );
    const ok = updateCompetencyTestItem(editingItem.outlet, editingItem.id, {
      score: clampCompetencyScore(num),
      notes: editNotes.trim(),
      picName: editPic.trim(),
      picRole: picObj?.role ?? editingItem.picRole,
    });
    if (ok) {
      setEditingItem(null);
      onDataChange?.();
      showBanner('success', 'Data Competency Test berhasil diperbarui.');
    }
  };

  const handleDeleteConfirmed = () => {
    if (!confirmDelete) return;
    const ok = deleteCompetencyTestItem(confirmDelete.outlet, confirmDelete.id);
    setConfirmDelete(null);
    if (ok) {
      onDataChange?.();
      showBanner('success', 'Data Competency Test dihapus.');
    }
  };

  const handleSwitchTestType = (nextType: CompetencyTestType) => {
    setSelectedTestType(nextType);
    setInputSearch('');
    setInputCategory('ALL');
  };

  if (mode === 'input') {
    const activeSubtitle =
      selectedTestType === 'SOS'
        ? 'Penilaian langkah Sequence of Service (SLA & standar pelayanan) · Sumber: Materi SOS'
        : selectedTestType === 'NPD Menu Description'
          ? 'Penilaian penguasaan deskripsi, taste note, alat saji & critical point menu NPD / Enhancement'
          : 'Menu & kategori otomatis dari Menu List · Nama Staff dari Data Man Power · Nama PIC dari Data Leader';

    const saveButtonClasses =
      selectedTestType === 'SOS'
        ? 'bg-emerald-600 hover:bg-emerald-700'
        : selectedTestType === 'NPD Menu Description'
          ? 'bg-[#6C3BFF] hover:bg-[#5A2EE0]'
          : 'bg-[#1E2A8A] hover:bg-[#16206E]';

    const unitLabel = selectedTestType === 'SOS' ? 'Langkah' : 'Menu';

    return (
      <div className="space-y-5">
        {banner && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
              banner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#F5F2FF]/60 via-white to-[#EEF2FF]/40 p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C3BFF] to-[#1E2A8A] text-white">
              <GraduationCap className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                {selectedTestType} — Competency Test
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                {activeSubtitle}
              </p>
            </div>
          </div>

          {/* Pilihan Kategori Test (3 options) */}
          <div className="mb-4">
            <p className="mb-2 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
              Pilih Kategori Test <span className="text-[#FF4D2E]">*</span>
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {COMPETENCY_TEST_TYPES.map((t) => {
                const isActive = selectedTestType === t;
                const draftCount = filledCountByTestType[t];
                const poolCount =
                  t === 'SOS'
                    ? materiStore.sosSteps.length
                    : t === 'NPD Menu Description'
                      ? npdMenuCount
                      : menuCatalog.length;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleSwitchTestType(t)}
                    className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      isActive
                        ? getTestTypeActiveButtonClasses(t)
                        : getTestTypeInactiveButtonClasses(t)
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {renderTestTypeIcon(t, 'h-4 w-4 shrink-0')}
                      <span className="truncate text-xs font-extrabold sm:text-[13px]">
                        {t}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white/80 text-slate-700'
                      }`}
                    >
                      {draftCount > 0 ? `${draftCount}/${poolCount}` : poolCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!normalizedOutlet && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
              Pilih outlet di atas terlebih dahulu agar daftar Nama Staff (Man Power) dan PIC (Leader) sesuai outlet.
            </div>
          )}

          {/* Metadata Test */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="ct-tanggal"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
              >
                Tanggal Test
              </label>
              <input
                id="ct-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ct-staff"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
              >
                Nama Staff <span className="text-[#FF4D2E]">*</span>{' '}
                <span className="font-normal text-slate-400">(Man Power)</span>
              </label>
              {staffOptions.length > 0 ? (
                <select
                  id="ct-staff"
                  value={selectedStaff}
                  onChange={(e) => setSelectedStaff(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                >
                  <option value="">-- Pilih Staff Man Power --</option>
                  {staffOptions.map((s) => (
                    <option key={`${s.department}-${s.name}`} value={s.name}>
                      {s.name}
                      {s.role ? ` — ${s.role}` : ''}
                      {s.department ? ` (${s.department})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <input
                    id="ct-staff"
                    type="text"
                    value={manualStaff}
                    onChange={(e) => setManualStaff(e.target.value)}
                    placeholder="Ketik nama staff"
                    className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] font-medium text-amber-700">
                    Data Man Power outlet ini belum diisi. Isi menu Man Power Outlet agar muncul otomatis.
                  </p>
                </>
              )}
            </div>

            <div>
              <label
                htmlFor="ct-pic"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
              >
                Nama PIC / Penguji{' '}
                <span className="font-normal text-slate-400">(Leader)</span>
              </label>
              {allPicPool.length > 0 ? (
                <>
                  <select
                    id="ct-pic"
                    value={selectedPic}
                    onChange={(e) => setSelectedPic(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                  >
                    <option value="">-- Pilih PIC / Leader --</option>
                    {leaderOpts.leaders.length > 0 && (
                      <optgroup label="Data Leader (Man Power)">
                        {leaderOpts.leaders.map((s) => (
                          <option key={`ld-${s.name}`} value={s.name}>
                            {s.name}
                            {s.role ? ` — ${s.role}` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {leaderOpts.others.length > 0 && (
                      <optgroup
                        label={
                          leaderOpts.leaders.length > 0
                            ? 'Staff Man Power Lainnya'
                            : 'Data Man Power (Jabatan Leader Belum Ditandai)'
                        }
                      >
                        {leaderOpts.others.map((s) => (
                          <option key={`ot-${s.name}`} value={s.name}>
                            {s.name}
                            {s.role ? ` — ${s.role}` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  {leaderOpts.leaders.length === 0 && (
                    <p className="mt-1 text-[10px] font-medium text-slate-500">
                      Tips: Tandai jabatan Leader/SPV/Captain/Manager di Man Power Outlet.
                    </p>
                  )}
                </>
              ) : (
                <input
                  id="ct-pic"
                  type="text"
                  value={manualPic}
                  onChange={(e) => setManualPic(e.target.value)}
                  placeholder="Ketik nama PIC / Leader"
                  className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                />
              )}
            </div>
          </div>
        </div>

        {/* Scoring Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-100 bg-[#F4F5F9]/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {selectedTestType === 'Product Knowledge' && (
                <>
                  <select
                    value={inputCategory}
                    onChange={(e) => setInputCategory(e.target.value)}
                    aria-label="Filter kategori menu"
                    className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-[#1E2A8A] focus:outline-none"
                  >
                    <option value="ALL">
                      Semua Kategori ({menuCatalog.length} Menu)
                    </option>
                    <option value={NPD_ENHANCMENT_CATEGORY}>
                      {NPD_ENHANCMENT_CATEGORY} ({npdMenuCount} Menu)
                    </option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setInputCategory((prev) =>
                        prev === NPD_ENHANCMENT_CATEGORY
                          ? 'ALL'
                          : NPD_ENHANCMENT_CATEGORY,
                      )
                    }
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
                      inputCategory === NPD_ENHANCMENT_CATEGORY
                        ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white shadow-xs'
                        : 'border-[#6C3BFF]/30 bg-[#F5F2FF] text-[#6C3BFF] hover:bg-[#EDE9FE]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    NPD &amp; Enhancment ({npdMenuCount})
                  </button>
                </>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={inputSearch}
                  onChange={(e) => setInputSearch(e.target.value)}
                  placeholder={
                    selectedTestType === 'SOS'
                      ? 'Cari langkah SOS...'
                      : 'Cari nama menu...'
                  }
                  className="min-h-[38px] w-56 rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <span>Diisi ({selectedTestType}):</span>
              <span className="rounded-lg bg-[#EEF2FF] px-2 py-0.5 font-mono text-[#1E2A8A] tabular-nums">
                {filledDraftEntries.length} {unitLabel}
              </span>
            </div>
          </div>

          <div
            className={`overflow-auto ${
              selectedTestType === 'NPD Menu Description'
                ? 'max-h-[680px]'
                : 'max-h-[480px]'
            }`}
          >
            <table className="w-full min-w-[760px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5 text-left">
                    {selectedTestType === 'SOS'
                      ? 'Langkah SOS & Standar'
                      : selectedTestType === 'NPD Menu Description'
                        ? 'Menu NPD & Description'
                        : 'Menu & Kategori'}
                  </th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    {selectedTestType === 'SOS' ? 'Target SLA' : 'Harga'}
                  </th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    Skor (0–100)
                  </th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    Status
                  </th>
                  <th className="px-4 py-2.5 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filteredInputItems.map((item) => {
                  const row = draftScores[draftKey(selectedTestType, item.id)] ?? {
                    score: '',
                    notes: '',
                  };
                  const hasScore =
                    row.score.trim() !== '' &&
                    Number.isFinite(Number(row.score.replace(',', '.')));
                  const parsedScore = hasScore
                    ? clampCompetencyScore(Number(row.score.replace(',', '.')))
                    : null;
                  const status =
                    parsedScore !== null
                      ? getCompetencyStatus(parsedScore)
                      : null;

                  const criticalLines = (item.criticalPoint ?? '')
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const alatSajiLines = (item.alatSaji ?? '')
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);

                  return (
                    <tr
                      key={item.id}
                      className={
                        hasScore ? 'bg-[#F5F2FF]/45' : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-4 py-3 align-top">
                        {selectedTestType === 'NPD Menu Description' ? (
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                            {item.photoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxUrl(item.photoUrl ?? null)
                                }
                                title={`Perbesar foto ${item.name}`}
                                className="group w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs transition-all hover:border-[#6C3BFF] sm:w-32"
                              >
                                <img
                                  src={item.photoUrl}
                                  alt={item.name}
                                  loading="lazy"
                                  className="aspect-[3/2] w-full object-cover transition-transform duration-200 group-hover:scale-[1.04]"
                                />
                              </button>
                            )}
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-[13px] font-black text-[#1E2A8A]">
                                  {item.name}
                                </p>
                                {item.badge && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                                    <Sparkles className="h-2.5 w-2.5" />
                                    {item.badge}
                                  </span>
                                )}
                                <span className="text-[10px] font-bold text-slate-500">
                                  · {item.category}
                                </span>
                              </div>

                              {item.description ? (
                                <p className="text-[11.5px] leading-relaxed text-slate-800">
                                  {item.description}
                                </p>
                              ) : (
                                <p className="text-[11px] text-slate-400 italic">
                                  Deskripsi belum diisi di Materi → NPD Menu Description.
                                </p>
                              )}

                              {item.tasteNote && (
                                <p className="text-[11px] text-slate-700">
                                  <span className="font-extrabold text-[#6C3BFF]">
                                    Taste Note :
                                  </span>{' '}
                                  {item.tasteNote}
                                </p>
                              )}

                              {alatSajiLines.length > 0 && (
                                <div className="text-[11px] text-slate-700">
                                  {alatSajiLines.length === 1 ? (
                                    <p>
                                      <span className="font-extrabold text-[#1E2A8A]">
                                        Alat Saji :
                                      </span>{' '}
                                      {alatSajiLines[0]}
                                    </p>
                                  ) : (
                                    <>
                                      <p className="font-extrabold text-[#1E2A8A]">
                                        Alat Saji :
                                      </p>
                                      <ul className="mt-0.5 space-y-0.5 pl-4">
                                        {alatSajiLines.map((line, lIdx) => (
                                          <li key={lIdx} className="list-disc">
                                            {line}
                                          </li>
                                        ))}
                                      </ul>
                                    </>
                                  )}
                                </div>
                              )}

                              {criticalLines.length > 0 && (
                                <div className="rounded-lg border border-rose-200/80 bg-rose-50/70 px-2.5 py-1.5 text-rose-700">
                                  <p className="text-[10.5px] font-extrabold">
                                    Critical Point :
                                  </p>
                                  <ul className="mt-0.5 space-y-0.5 pl-4 text-[10.5px] font-medium">
                                    {criticalLines.map((line, cIdx) => (
                                      <li key={cIdx} className="list-disc">
                                        {line}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="font-bold text-slate-900">
                              {item.name}
                            </p>
                            {item.subtitle ? (
                              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">
                                {item.subtitle}
                              </p>
                            ) : (
                              <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold text-slate-500">
                                <span>{item.category}</span>
                                {item.badge && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 font-extrabold text-[#6C3BFF]">
                                    <Sparkles className="h-2.5 w-2.5" />
                                    {item.badge}
                                  </span>
                                )}
                              </p>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right align-top font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {selectedTestType === 'SOS'
                          ? item.sla || '-'
                          : formatRupiah(item.price)}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-col items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            inputMode="decimal"
                            value={row.score}
                            onChange={(e) =>
                              updateDraftScore(item.id, e.target.value)
                            }
                            placeholder="0–100"
                            aria-label={`Skor ${selectedTestType} ${item.name}`}
                            className="w-20 rounded-lg border border-slate-200 bg-[#F4F5F9] px-2 py-1.5 text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                          />
                          <div className="flex items-center gap-1">
                            {[100, 85, 75, 60].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  updateDraftScore(item.id, String(preset))
                                }
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 hover:bg-[#EDE9FE] hover:text-[#6C3BFF]"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center align-top whitespace-nowrap">
                        {status ? (
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getCompetencyStatusBadgeClasses(
                              status,
                            )}`}
                          >
                            {status}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <input
                          type="text"
                          value={row.notes}
                          onChange={(e) =>
                            updateDraftNotes(item.id, e.target.value)
                          }
                          placeholder="Opsional..."
                          className="w-full min-w-[140px] rounded-lg border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
                {filteredInputItems.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-xs font-medium text-slate-500"
                    >
                      {selectedTestType === 'SOS'
                        ? 'Langkah SOS tidak ditemukan.'
                        : 'Menu tidak ditemukan.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              Skala: <b className="text-emerald-700">≥85 Menguasai</b> ·{' '}
              <b className="text-amber-700">70–84 Perlu Coaching</b> ·{' '}
              <b className="text-rose-700">&lt;70 Belum Menguasai</b>
            </div>
            <button
              type="button"
              onClick={handleSaveInput}
              disabled={!editable || filledDraftEntries.length === 0}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${saveButtonClasses}`}
            >
              <CheckCircle2 className="h-4 w-4" />
              Simpan {selectedTestType} ({filledDraftEntries.length} {unitLabel})
            </button>
          </div>
        </div>

        {/* Photo Lightbox */}
        {lightboxUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
            onClick={() => setLightboxUrl(null)}
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Tutup foto"
              className="absolute top-4 right-4 rounded-xl bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Foto referensi plating NPD"
              className="max-h-[86vh] max-w-full rounded-2xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </div>
    );
  }

  // REPORT MODE — Laporan Penilaian 3 Kategori Test
  return (
    <div className="space-y-4">
      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Ringkasan Penilaian per 3 Kategori Test (Clickable filter cards) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {COMPETENCY_TEST_TYPES.map((t) => {
          const stat = testTypeSummary[t];
          const isActive = reportTestType === t;
          const borderAccent =
            t === 'SOS'
              ? isActive
                ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-500/30'
                : 'border-emerald-200/80 bg-white hover:border-emerald-400'
              : t === 'NPD Menu Description'
                ? isActive
                  ? 'border-[#6C3BFF] bg-[#F5F2FF] ring-1 ring-[#6C3BFF]/30'
                  : 'border-[#6C3BFF]/25 bg-white hover:border-[#6C3BFF]/60'
                : isActive
                  ? 'border-[#1E2A8A] bg-[#EEF2FF] ring-1 ring-[#1E2A8A]/30'
                  : 'border-[#C7D2FE] bg-white hover:border-[#1E2A8A]/50';
          const textAccent =
            t === 'SOS'
              ? 'text-emerald-700'
              : t === 'NPD Menu Description'
                ? 'text-[#6C3BFF]'
                : 'text-[#1E2A8A]';
          return (
            <button
              key={t}
              type="button"
              onClick={() =>
                setReportTestType((prev) => (prev === t ? 'ALL' : t))
              }
              className={`rounded-2xl border p-4 text-left transition-all ${borderAccent}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${textAccent}`}
                >
                  {renderTestTypeIcon(t, 'h-4 w-4')}
                  {t}
                </span>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                  {stat.total} Tes
                </span>
              </div>
              <div className="mt-2.5 flex items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">
                    Rata-Rata
                  </p>
                  <p className={`font-mono text-2xl font-black tabular-nums ${textAccent}`}>
                    {stat.total > 0 ? formatCompetencyScore(stat.avg) : '-'}
                  </p>
                </div>
                <div className="text-right text-[10px] font-bold">
                  <p className="text-emerald-700">
                    Menguasai: <span className="font-mono">{stat.menguasai}</span>
                  </p>
                  <p className="text-amber-700">
                    Follow-up:{' '}
                    <span className="font-mono">{stat.needFollowUp}</span>
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Overall Filtered KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
            Total Pengujian
          </p>
          <p className="mt-1 font-mono text-xl font-black text-slate-900 tabular-nums">
            {reportStats.total}
          </p>
        </div>
        <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-3.5">
          <p className="text-[10px] font-bold tracking-wide text-[#1E2A8A] uppercase">
            Rata-Rata Skor
          </p>
          <p className="mt-1 font-mono text-xl font-black text-[#1E2A8A] tabular-nums">
            {reportStats.total > 0 ? formatCompetencyScore(reportStats.avg) : '-'}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
          <p className="text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
            Menguasai (≥85)
          </p>
          <p className="mt-1 font-mono text-xl font-black text-emerald-900 tabular-nums">
            {reportStats.menguasai}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
          <p className="text-[10px] font-bold tracking-wide text-amber-700 uppercase">
            Coaching / Belum
          </p>
          <p className="mt-1 font-mono text-xl font-black text-amber-900 tabular-nums">
            {reportStats.needFollowUp}
          </p>
        </div>
      </div>

      {/* Period Ranking Banner + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/70 px-4 py-2.5">
        <div>
          <p className="text-xs font-extrabold text-[#1E2A8A]">
            Periode Ranking: {formatPeriodLabelID(effectivePeriod)}
          </p>
          <p className="text-[11px] text-slate-600">
            Ranking hanya berlaku per periode bulan terpilih. Riwayat hasil tiap bulan tetap ditampilkan untuk menilai peningkatan / penurunan tiap nama.
          </p>
        </div>
        <select
          value={effectivePeriod}
          onChange={(e) => setReportPeriod(e.target.value)}
          aria-label="Pilih periode ranking competency test"
          className="min-h-[38px] rounded-xl border border-[#C7D2FE] bg-white px-3 py-1.5 text-xs font-extrabold text-[#1E2A8A] shadow-2xs focus:border-[#6C3BFF] focus:outline-none"
        >
          {availablePeriods.map((ym) => (
            <option key={ym} value={ym}>
              {formatPeriodLabelID(ym)}
            </option>
          ))}
        </select>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F9] p-1">
            <button
              type="button"
              onClick={() => setReportTab('staff')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
                reportTab === 'staff'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ranking Periode ({staffSummary.length})
            </button>
            <button
              type="button"
              onClick={() => setReportTab('monthly')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
                reportTab === 'monthly'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Progres Bulanan ({monthlyHistoryData.trendRows.length})
            </button>
            <button
              type="button"
              onClick={() => setReportTab('detail')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
                reportTab === 'detail'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Detail Penilaian ({filteredReportItems.length})
            </button>
          </div>

          <select
            value={reportTestType}
            onChange={(e) =>
              setReportTestType(e.target.value as 'ALL' | CompetencyTestType)
            }
            aria-label="Filter kategori test"
            className="min-h-[36px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          >
            <option value="ALL">
              Semua Kategori Test ({periodStoredItems.length})
            </option>
            {COMPETENCY_TEST_TYPES.map((t) => (
              <option key={t} value={t}>
                {t} ({testTypeSummary[t].total})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reportTestType !== 'SOS' && (
            <select
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value)}
              aria-label="Filter kategori menu"
              className="min-h-[36px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua Kategori Menu</option>
              <option value={NPD_ENHANCMENT_CATEGORY}>
                {NPD_ENHANCMENT_CATEGORY} ({npdMenuCount})
              </option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          <select
            value={reportStatus}
            onChange={(e) =>
              setReportStatus(e.target.value as 'ALL' | CompetencyStatus)
            }
            aria-label="Filter status laporan"
            className="min-h-[36px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            <option value="Menguasai">Menguasai</option>
            <option value="Perlu Coaching">Perlu Coaching</option>
            <option value="Belum Menguasai">Belum Menguasai</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={reportSearch}
              onChange={(e) => setReportSearch(e.target.value)}
              placeholder="Cari staff / item / PIC..."
              className="min-h-[36px] w-48 rounded-xl border border-slate-200 bg-[#F4F5F9] py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {reportTab === 'staff' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {staffSummary.length === 0 ? (
            <div className="p-8 text-center">
              <ClipboardCheck className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-xs font-bold text-slate-600">
                Belum ada data penilaian Competency Test pada periode{' '}
                {formatPeriodLabelID(effectivePeriod)}.
              </p>
              {monthlyHistoryData.trendRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReportTab('monthly')}
                  className="mt-3 rounded-lg bg-[#1E2A8A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B5BDB]"
                >
                  Lihat Riwayat Progres Bulanan
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] border-collapse text-xs">
                <thead className="bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">
                      Rank
                    </th>
                    {isAllOutlets && (
                      <th className="px-4 py-2.5 text-left">Outlet</th>
                    )}
                    <th className="px-4 py-2.5 text-left">Nama Staff</th>
                    <th className="px-3 py-2.5 text-center text-emerald-700">
                      SOS
                    </th>
                    <th className="px-3 py-2.5 text-center text-[#6C3BFF]">
                      NPD Desc
                    </th>
                    <th className="px-3 py-2.5 text-center text-[#1E2A8A]">
                      Product Knowledge
                    </th>
                    <th className="px-3 py-2.5 text-center">Total Diuji</th>
                    <th className="px-3 py-2.5 text-center">
                      Rata-Rata ({formatPeriodShortID(effectivePeriod)})
                    </th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">
                      Vs Bulan Lalu
                    </th>
                    <th className="px-3 py-2.5 text-left whitespace-nowrap">
                      Hasil Tiap Bulan
                    </th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-right">Test Terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffSummary.map((s, idx) => {
                    const rankNum = idx + 1;
                    const rankCls =
                      rankNum === 1
                        ? 'border-amber-300 bg-amber-100 text-amber-900'
                        : rankNum === 2
                          ? 'border-slate-300 bg-slate-200 text-slate-800'
                          : rankNum === 3
                            ? 'border-orange-300 bg-orange-100 text-orange-900'
                            : 'border-slate-200 bg-slate-50 text-slate-600';
                    const avgMap =
                      monthlyHistoryData.staffMonthMap.get(s.key) ?? new Map();
                    const prevKey = getPrevPeriodKey(effectivePeriod);
                    const prevEntry = avgMap.get(prevKey) ?? null;
                    const historyMonths = monthlyHistoryData.monthsAsc.filter(
                      (ym) => avgMap.has(ym),
                    );
                    return (
                      <tr key={s.key} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex h-6 min-w-[28px] items-center justify-center rounded-md border px-1.5 font-mono text-[11px] font-black ${rankCls}`}
                          >
                            #{rankNum}
                          </span>
                        </td>
                        {isAllOutlets && (
                          <td className="px-4 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                            {s.outlet}
                          </td>
                        )}
                        <td className="px-4 py-2.5">
                          <p className="font-bold text-[#1E2A8A]">{s.staffName}</p>
                          {s.staffRole && (
                            <p className="text-[10px] text-slate-500">
                              {s.staffRole}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {s.sosAvg !== null ? (
                            <div>
                              <span className="font-black text-emerald-700">
                                {formatCompetencyScore(s.sosAvg)}
                              </span>
                              <span className="block text-[9px] text-slate-400">
                                ({s.sosCount})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {s.npdAvg !== null ? (
                            <div>
                              <span className="font-black text-[#6C3BFF]">
                                {formatCompetencyScore(s.npdAvg)}
                              </span>
                              <span className="block text-[9px] text-slate-400">
                                ({s.npdCount})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {s.pkAvg !== null ? (
                            <div>
                              <span className="font-black text-[#1E2A8A]">
                                {formatCompetencyScore(s.pkAvg)}
                              </span>
                              <span className="block text-[9px] text-slate-400">
                                ({s.pkCount})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 tabular-nums">
                          {s.totalTests}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-black text-slate-900 tabular-nums">
                          {formatCompetencyScore(s.avgScore)}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <MomGrowthBadge
                            current={s.avgScore}
                            previous={prevEntry ? prevEntry.avg : null}
                            mode="points"
                            unit=" pt"
                            decimals={1}
                            prevLabel={formatPeriodLabelID(prevKey)}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex max-w-[260px] flex-wrap gap-1">
                            {historyMonths.map((ym) => {
                              const entry = avgMap.get(ym)!;
                              const isSelected = ym === effectivePeriod;
                              return (
                                <span
                                  key={`${s.key}-${ym}`}
                                  title={`${formatPeriodLabelID(ym)}: rata-rata ${formatCompetencyScore(entry.avg)} (${entry.count} tes)`}
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap ${
                                    isSelected
                                      ? 'bg-[#1E2A8A] text-white'
                                      : 'border border-slate-200 bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <span className="font-sans font-semibold opacity-80">
                                    {formatPeriodShortID(ym)}:
                                  </span>
                                  <span>{formatCompetencyScore(entry.avg)}</span>
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getCompetencyStatusBadgeClasses(
                              s.status,
                            )}`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-600 whitespace-nowrap">
                          {formatCompetencyDateID(s.lastDate)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : reportTab === 'monthly' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <p className="text-xs font-extrabold text-[#1E2A8A]">
              Progres Hasil Competency Test Tiap Bulan (Non-Ranking)
            </p>
            <p className="text-[11px] text-slate-500">
              Menampilkan skor rata-rata dan selisih naik/turun setiap nama dari bulan ke bulan tanpa menggabungkan ranking lintas periode.
            </p>
          </div>
          {monthlyHistoryData.trendRows.length === 0 ? (
            <div className="p-8 text-center">
              <ClipboardCheck className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-xs font-bold text-slate-600">
                Belum ada riwayat nilai Competency Test untuk filter ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-xs">
                <thead className="bg-slate-100 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                  <tr className="border-b border-slate-200">
                    {isAllOutlets && (
                      <th className="px-4 py-2.5 text-left whitespace-nowrap">
                        Outlet
                      </th>
                    )}
                    <th className="px-4 py-2.5 text-left whitespace-nowrap">
                      Nama Staff
                    </th>
                    {monthlyHistoryData.monthsAsc.map((ym) => (
                      <th
                        key={`th-mo-${ym}`}
                        className={`px-3 py-2.5 text-center whitespace-nowrap ${
                          ym === effectivePeriod
                            ? 'bg-[#EEF2FF] text-[#1E2A8A]'
                            : ''
                        }`}
                      >
                        {formatPeriodShortID(ym)}
                      </th>
                    ))}
                    <th className="px-4 py-2.5 text-center whitespace-nowrap">
                      Tren Awal → Akhir
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyHistoryData.trendRows.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50/70">
                      {isAllOutlets && (
                        <td className="px-4 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                          {row.outlet}
                        </td>
                      )}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <p className="font-bold text-[#1E2A8A]">
                          {row.staffName}
                        </p>
                        {row.staffRole && (
                          <p className="text-[10px] text-slate-500">
                            {row.staffRole}
                          </p>
                        )}
                      </td>
                      {monthlyHistoryData.monthsAsc.map((ym, mIdx) => {
                        const entry = row.avgMap.get(ym) ?? null;
                        // Find previous recorded month strictly before ym for this staff
                        let prevAvg: number | null = null;
                        let prevYm = '';
                        for (let p = mIdx - 1; p >= 0; p--) {
                          const pKey = monthlyHistoryData.monthsAsc[p];
                          const pEntry = row.avgMap.get(pKey);
                          if (pEntry) {
                            prevAvg = pEntry.avg;
                            prevYm = pKey;
                            break;
                          }
                        }
                        return (
                          <td
                            key={`${row.key}-col-${ym}`}
                            className={`px-3 py-2.5 text-center font-mono tabular-nums whitespace-nowrap ${
                              ym === effectivePeriod ? 'bg-[#EEF2FF]/45' : ''
                            }`}
                          >
                            {entry ? (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="font-black text-slate-900">
                                  {formatCompetencyScore(entry.avg)}
                                </span>
                                <span className="text-[9px] text-slate-400">
                                  ({entry.count} tes)
                                </span>
                                {prevAvg !== null && (
                                  <MomGrowthBadge
                                    current={entry.avg}
                                    previous={prevAvg}
                                    mode="points"
                                    unit=" pt"
                                    decimals={1}
                                    prevLabel={formatPeriodLabelID(prevYm)}
                                  />
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-center whitespace-nowrap">
                        {row.overallDelta !== null &&
                        row.firstAvg !== null &&
                        row.lastAvg !== null ? (
                          <MomGrowthBadge
                            current={row.lastAvg}
                            previous={row.firstAvg}
                            mode="points"
                            unit=" pt"
                            decimals={1}
                            prevLabel={formatPeriodLabelID(row.populated[0].ym)}
                          />
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {filteredReportItems.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs font-bold text-slate-600">
                Tidak ada detail penilaian untuk filter ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-xs">
                <thead className="bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5 text-left whitespace-nowrap">
                      Tanggal
                    </th>
                    {isAllOutlets && (
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">
                        Outlet
                      </th>
                    )}
                    <th className="px-3 py-2.5 text-left whitespace-nowrap">
                      Kategori Test
                    </th>
                    <th className="px-3 py-2.5 text-left">Nama Staff</th>
                    <th className="px-3 py-2.5 text-left">PIC / Penguji</th>
                    <th className="px-3 py-2.5 text-left">Item Dinilai</th>
                    <th className="px-3 py-2.5 text-center">Skor</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-left">Catatan</th>
                    {editable && (
                      <th className="px-4 py-2.5 text-right">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReportItems.map((it) => (
                    <tr
                      key={`${it.outlet}-${it.id}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                        {formatCompetencyDateID(it.tanggal)}
                      </td>
                      {isAllOutlets && (
                        <td className="px-3 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                          {it.outlet}
                        </td>
                      )}
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getCompetencyTestTypeBadgeClasses(
                            it.testType,
                          )}`}
                        >
                          {renderTestTypeIcon(it.testType, 'h-3 w-3')}
                          {getCompetencyTestTypeShortLabel(it.testType)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-[#1E2A8A]">{it.staffName}</p>
                        {it.staffRole && (
                          <p className="text-[10px] text-slate-500">
                            {it.staffRole}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {it.picName ? (
                          <>
                            <p className="font-semibold">{it.picName}</p>
                            {it.picRole && (
                              <p className="text-[10px] text-slate-400">
                                {it.picRole}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-slate-900">
                          {it.menuItemName}
                        </p>
                        {it.testType === 'SOS' ? (
                          <p className="mt-0.5 text-[10px] text-emerald-700">
                            Sequence of Service
                          </p>
                        ) : (
                          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                            <span>
                              {it.menuCategory} · {formatRupiah(it.menuPrice)}
                            </span>
                            {npdItemRemarkMap.has(it.menuItemId) && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 font-extrabold text-[#6C3BFF]">
                                <Sparkles className="h-2.5 w-2.5" />
                                {npdItemRemarkMap.get(it.menuItemId)}
                              </span>
                            )}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black text-[#1E2A8A] tabular-nums">
                        {formatCompetencyScore(it.score)}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getCompetencyStatusBadgeClasses(
                            it.status,
                          )}`}
                        >
                          {it.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {it.notes || <span className="text-slate-300">-</span>}
                      </td>
                      {editable && (
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(it)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
                              aria-label="Edit penilaian"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(it)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                              aria-label="Hapus penilaian"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setEditingItem(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Edit Penilaian {editingItem.testType}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {editingItem.staffName} · {editingItem.menuItemName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Skor (0–100)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editScore}
                  onChange={(e) => setEditScore(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  PIC / Penguji (Data Leader)
                </label>
                {(() => {
                  const editLeaders = getManpowerLeaderOptions(
                    editingItem.outlet,
                  );
                  const editPool = [
                    ...editLeaders.leaders,
                    ...editLeaders.others,
                  ];
                  if (editPool.length === 0) {
                    return (
                      <input
                        type="text"
                        value={editPic}
                        onChange={(e) => setEditPic(e.target.value)}
                        placeholder="Ketik nama PIC / Leader"
                        className="w-full rounded-xl border border-amber-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                      />
                    );
                  }
                  const exists =
                    !editPic.trim() ||
                    editPool.some(
                      (p) =>
                        p.name.toLowerCase() === editPic.trim().toLowerCase(),
                    );
                  return (
                    <select
                      value={editPic}
                      onChange={(e) => setEditPic(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                    >
                      <option value="">-- Pilih PIC / Leader --</option>
                      {!exists && (
                        <option value={editPic}>{editPic} (Tersimpan)</option>
                      )}
                      {editLeaders.leaders.length > 0 && (
                        <optgroup label="Data Leader (Man Power)">
                          {editLeaders.leaders.map((s) => (
                            <option key={`eld-${s.name}`} value={s.name}>
                              {s.name}
                              {s.role ? ` — ${s.role}` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {editLeaders.others.length > 0 && (
                        <optgroup
                          label={
                            editLeaders.leaders.length > 0
                              ? 'Staff Man Power Lainnya'
                              : 'Data Man Power (Jabatan Leader Belum Ditandai)'
                          }
                        >
                          {editLeaders.others.map((s) => (
                            <option key={`eot-${s.name}`} value={s.name}>
                              {s.name}
                              {s.role ? ` — ${s.role}` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  );
                })()}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Catatan
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5A2EE0]"
              >
                Simpan Perubahan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDelete(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              Hapus Data Penilaian?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Hapus hasil {confirmDelete.testType}{' '}
              <b>{confirmDelete.menuItemName}</b> untuk{' '}
              <b>{confirmDelete.staffName}</b>?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
