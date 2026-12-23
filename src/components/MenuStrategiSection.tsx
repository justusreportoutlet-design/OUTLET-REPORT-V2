import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Globe,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { MenuProjectionSection } from './MenuProjectionSection';
import {
  BASE_MENU_CATEGORIES,
  MENU_STRATEGI_UPDATED_EVENT,
  NPD_CATEGORY_NAME,
  addCustomMenuItem,
  deleteCustomMenuItem,
  getEffectiveMenuCatalog,
  getMenuReportCategory,
  getMenuSalesAggregated,
  getMenuSalesForDate,
  isNpdOrEnhancement,
  saveMenuSalesForDate,
  updateMenuItemDetails,
  updateMenuItemRemark,
  type MenuStrategiRemark,
} from '../data/menuStrategiCatalog';
import { OUTLETS } from '../data/menus';
import {
  formatRupiah,
  getTodayDateISO,
  loadAllSubmissions,
  matchesReportDateRange,
  matchesReportPeriod,
  parseNumericInput,
  type EyeReportPeriod,
  type ReportDateRange,
} from '../utils/analytics';

interface MenuStrategiSectionProps {
  outlet: string;
  date?: string;
  mode: 'input' | 'report';
  editable?: boolean;
  period?: EyeReportPeriod;
  dateRange?: ReportDateRange | null;
  effectiveToday?: Date;
  onDataChange?: () => void;
}

type InputViewTab = 'sales' | 'projection' | 'menuList';
type ReportViewTab = 'report' | 'projection' | 'menuList';
type SortMode = 'contribution' | 'total' | 'qty' | 'name' | 'category';

function computeDailyRevenueSum(
  outlets: readonly string[],
  datePredicate: (dateISO: string) => boolean,
): number {
  const outletSet = new Set(outlets.map((o) => o.trim()));
  const all = loadAllSubmissions();
  let sum = 0;
  for (const r of all) {
    if (r.menu !== 'dailyRevenue') continue;
    if (outletSet.size > 0 && !outletSet.has((r.outlet ?? '').trim())) continue;
    if (!datePredicate(r.date || '')) continue;
    const lunchRev = parseNumericInput(r.vals?.[1]);
    const dinnerRev = parseNumericInput(r.vals?.[4]);
    const closingRev = parseNumericInput(r.vals?.[11]);
    sum += closingRev > 0 ? closingRev : lunchRev + dinnerRev;
  }
  return sum;
}

function formatPercent(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0.00%';
  if (pct < 0.01) return '<0.01%';
  return `${pct.toFixed(2)}%`;
}

export function MenuStrategiSection({
  outlet,
  date,
  mode,
  editable = true,
  period = 'harian',
  dateRange = null,
  effectiveToday,
  onDataChange,
}: MenuStrategiSectionProps) {
  const effectiveTodayKey = effectiveToday ? effectiveToday.getTime() : -1;
  const resolvedToday = useMemo(
    () => (effectiveTodayKey >= 0 ? new Date(effectiveTodayKey) : new Date()),
    [effectiveTodayKey],
  );
  const normalizedOutlet = outlet.trim();
  const activeDate = (date || '').trim() || getTodayDateISO(resolvedToday);
  const targetOutlets = useMemo(
    () => (normalizedOutlet ? [normalizedOutlet] : [...OUTLETS]),
    [normalizedOutlet],
  );
  const catalogOutlet =
    normalizedOutlet ||
    (typeof window !== 'undefined' ? localStorage.getItem('inputOutlet')?.trim() : '') ||
    OUTLETS[0];

  const [revision, setRevision] = useState(0);
  const [inputTab, setInputTab] = useState<InputViewTab>('sales');
  const [reportTab, setReportTab] = useState<ReportViewTab>('report');

  // Sales input draft map (for active outlet + date)
  const [draftSales, setDraftSales] = useState<Record<string, number>>(() =>
    normalizedOutlet ? getMenuSalesForDate(normalizedOutlet, activeDate) : {},
  );
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const hasUnsavedRef = useRef(false);
  hasUnsavedRef.current = hasUnsaved;
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [onlySold, setOnlySold] = useState(mode === 'report');
  const [sortMode, setSortMode] = useState<SortMode>('contribution');

  // Menu List add/edit state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('LIGHTMEAL');
  const [newPrice, setNewPrice] = useState('');
  const [newRemark, setNewRemark] = useState<MenuStrategiRemark>('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState('');
  const [editingRemarkVal, setEditingRemarkVal] = useState<MenuStrategiRemark>('');
  const [editingRemarkOnlyId, setEditingRemarkOnlyId] = useState<string | null>(null);

  const reload = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  useEffect(() => {
    const onUpdate = () => reload();
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, onUpdate);
  }, [reload]);

  useEffect(() => {
    if (mode !== 'input') return;
    setDraftSales(
      normalizedOutlet ? getMenuSalesForDate(normalizedOutlet, activeDate) : {},
    );
    setHasUnsaved(false);
    hasUnsavedRef.current = false;
    setSaveNotice(null);
  }, [mode, normalizedOutlet, activeDate]);

  useEffect(() => {
    if (mode !== 'input' || revision === 0 || hasUnsavedRef.current) return;
    setDraftSales(
      normalizedOutlet ? getMenuSalesForDate(normalizedOutlet, activeDate) : {},
    );
  }, [mode, normalizedOutlet, activeDate, revision]);

  const catalog = useMemo(() => {
    void revision;
    return getEffectiveMenuCatalog(catalogOutlet);
  }, [catalogOutlet, revision]);

  const allBaseCategories = useMemo(() => {
    const set = new Set<string>(BASE_MENU_CATEGORIES);
    for (const item of catalog) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [catalog]);

  const reportDatePredicate = useMemo(() => {
    if (mode === 'input') {
      return (d: string) => d === activeDate;
    }
    if (dateRange) {
      return (d: string) => matchesReportDateRange(d, dateRange);
    }
    if (date && date.trim()) {
      const target = date.trim();
      return (d: string) => d === target;
    }
    return (d: string) => matchesReportPeriod(d, period, resolvedToday);
  }, [mode, activeDate, dateRange, date, period, resolvedToday]);

  const todayRevenue = useMemo(() => {
    void revision;
    return computeDailyRevenueSum(targetOutlets, reportDatePredicate);
  }, [targetOutlets, reportDatePredicate, revision]);

  const activeSalesMap = useMemo(() => {
    void revision;
    if (mode === 'input') return draftSales;
    return getMenuSalesAggregated(targetOutlets, reportDatePredicate);
  }, [mode, draftSales, targetOutlets, reportDatePredicate, revision]);

  const computedRows = useMemo(() => {
    return catalog.map((item) => {
      const qty = Math.max(0, Math.round(Number(activeSalesMap[item.id]) || 0));
      const total = qty * item.price;
      const contribution = todayRevenue > 0 ? (total / todayRevenue) * 100 : 0;
      const reportCategory = getMenuReportCategory(item);
      return {
        item,
        qty,
        total,
        contribution,
        reportCategory,
        isNpdGroup: isNpdOrEnhancement(item),
      };
    });
  }, [catalog, activeSalesMap, todayRevenue]);

  const summary = useMemo(() => {
    let totalQty = 0;
    let totalSales = 0;
    let npdQty = 0;
    let npdSales = 0;
    let soldItemCount = 0;
    let npdMenuCount = 0;

    for (const row of computedRows) {
      if (row.isNpdGroup) npdMenuCount += 1;
      if (row.qty > 0) {
        soldItemCount += 1;
        totalQty += row.qty;
        totalSales += row.total;
      }
      if (row.isNpdGroup && row.qty > 0) {
        npdQty += row.qty;
        npdSales += row.total;
      }
    }

    return {
      totalQty,
      totalSales,
      totalContribution: todayRevenue > 0 ? (totalSales / todayRevenue) * 100 : 0,
      npdQty,
      npdSales,
      npdContribution: todayRevenue > 0 ? (npdSales / todayRevenue) * 100 : 0,
      soldItemCount,
      npdMenuCount,
    };
  }, [computedRows, todayRevenue]);

  const categoryRecap = useMemo(() => {
    const map = new Map<
      string,
      { category: string; menuCount: number; qty: number; total: number; isNpd: boolean }
    >();
    for (const row of computedRows) {
      const key = row.reportCategory;
      const existing = map.get(key) ?? {
        category: key,
        menuCount: 0,
        qty: 0,
        total: 0,
        isNpd: key === NPD_CATEGORY_NAME,
      };
      existing.menuCount += 1;
      existing.qty += row.qty;
      existing.total += row.total;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .filter((c) => c.total > 0 || c.isNpd)
      .sort((a, b) => b.total - a.total || (a.isNpd ? -1 : b.isNpd ? 1 : a.category.localeCompare(b.category)));
  }, [computedRows]);

  const filteredReportRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = computedRows.filter((row) => {
      if (mode === 'report' && onlySold && row.qty <= 0) return false;
      if (categoryFilter === NPD_CATEGORY_NAME && !row.isNpdGroup) return false;
      if (
        categoryFilter !== 'ALL' &&
        categoryFilter !== NPD_CATEGORY_NAME &&
        row.item.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${row.item.name} ${row.item.category} ${row.reportCategory} ${row.item.remark ?? ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (mode === 'input') return list;

    return list.slice().sort((a, b) => {
      switch (sortMode) {
        case 'contribution':
          return b.contribution - a.contribution || b.total - a.total || a.item.name.localeCompare(b.item.name);
        case 'total':
          return b.total - a.total || b.qty - a.qty || a.item.name.localeCompare(b.item.name);
        case 'qty':
          return b.qty - a.qty || b.total - a.total || a.item.name.localeCompare(b.item.name);
        case 'category':
          return a.reportCategory.localeCompare(b.reportCategory) || a.item.name.localeCompare(b.item.name);
        case 'name':
        default:
          return a.item.name.localeCompare(b.item.name);
      }
    });
  }, [computedRows, mode, onlySold, categoryFilter, searchQuery, sortMode]);

  const filteredMenuList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (categoryFilter === NPD_CATEGORY_NAME && !isNpdOrEnhancement(item)) return false;
      if (
        categoryFilter !== 'ALL' &&
        categoryFilter !== NPD_CATEGORY_NAME &&
        item.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${item.name} ${item.category} ${item.remark ?? ''}`.toLowerCase().includes(q);
    });
  }, [catalog, categoryFilter, searchQuery]);

  const handleQtyChange = (itemId: string, rawVal: string) => {
    const digits = rawVal.replace(/[^\d]/g, '');
    const qty = digits ? Math.max(0, Number(digits)) : 0;
    setDraftSales((prev) => {
      const next = { ...prev };
      if (qty > 0) next[itemId] = qty;
      else delete next[itemId];
      return next;
    });
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleQtyStep = (itemId: string, delta: number) => {
    setDraftSales((prev) => {
      const cur = prev[itemId] ?? 0;
      const nextQty = Math.max(0, cur + delta);
      const next = { ...prev };
      if (nextQty > 0) next[itemId] = nextQty;
      else delete next[itemId];
      return next;
    });
    setHasUnsaved(true);
    setSaveNotice(null);
  };

  const handleSaveSales = () => {
    if (!normalizedOutlet) {
      setSaveNotice('Pilih nama outlet terlebih dahulu.');
      return;
    }
    saveMenuSalesForDate(normalizedOutlet, activeDate, draftSales);
    setHasUnsaved(false);
    hasUnsavedRef.current = false;
    setSaveNotice(`Penjualan Menu Strategi tanggal ${activeDate} berhasil disimpan.`);
    onDataChange?.();
  };

  const handleAddMenuItem = () => {
    if (!newName.trim() || !newCategory.trim()) return;
    const priceNum = parseNumericInput(newPrice);
    addCustomMenuItem(catalogOutlet, {
      name: newName,
      category: newCategory,
      price: priceNum,
      remark: newRemark,
    });
    setNewName('');
    setNewPrice('');
    setNewRemark('');
    setShowAddForm(false);
    reload();
    onDataChange?.();
  };

  const handleSaveEditedItem = (itemId: string) => {
    const priceNum = parseNumericInput(editingPriceVal);
    updateMenuItemDetails(catalogOutlet, itemId, {
      price: priceNum,
      remark: editingRemarkVal,
    });
    setEditingPriceId(null);
    setEditingPriceVal('');
    setEditingRemarkVal('');
    onDataChange?.();
  };

  const handleSaveRemarkOnly = (itemId: string, nextRemark: MenuStrategiRemark) => {
    updateMenuItemRemark(catalogOutlet, itemId, nextRemark);
    setEditingRemarkOnlyId(null);
    onDataChange?.();
  };

  const handleDeleteCustomItem = (itemId: string) => {
    deleteCustomMenuItem(catalogOutlet, itemId);
    reload();
    onDataChange?.();
  };

  const renderMenuListView = () => (
    <div className="space-y-4">
      {/* Add Menu Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama menu atau kategori..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter kategori menu"
          className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#3B5BDB] focus:outline-none"
        >
          <option value="ALL">Semua Kategori ({catalog.length})</option>
          <option value={NPD_CATEGORY_NAME}>
            {NPD_CATEGORY_NAME} ({summary.npdMenuCount})
          </option>
          {allBaseCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        {editable && (
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#5B2BE8]"
          >
            {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showAddForm ? 'Tutup Form' : 'Tambah Menu'}
          </button>
        )}
      </div>

      {/* Add New Menu Form */}
      {editable && showAddForm && (
        <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-4">
          <p className="mb-3 text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
            Tambah Item Menu Baru
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Nama Menu *
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contoh: Wagyu Truffle Rice"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Category Menu *
              </label>
              <input
                type="text"
                list="ms-category-list"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Pilih / ketik kategori"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
              />
              <datalist id="ms-category-list">
                {allBaseCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Price (Rp) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="Rp 0"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-[#3B5BDB] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Remark (Jika NPD / Enhancment, laporan masuk ke New Product Development)
              </label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: '', label: 'Menu Regular' },
                    { id: 'NPD', label: 'NPD' },
                    { id: 'ENHANCMENT', label: 'Enhancment' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id || 'reg'}
                    type="button"
                    onClick={() => setNewRemark(opt.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                      newRemark === opt.id
                        ? 'border-[#3B5BDB] bg-[#1E2A8A] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-end justify-end">
              <button
                type="button"
                onClick={handleAddMenuItem}
                disabled={!newName.trim() || !newCategory.trim()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[#17206B] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Simpan Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Menu List Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
              Menu List ({filteredMenuList.length} Item)
            </h3>
            <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#3B5BDB]">
              <Globe className="h-3 w-3" />
              Terhubung ke seluruh outlet
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            NPD &amp; Enhancment otomatis tergabung ke &ldquo;{NPD_CATEGORY_NAME}&rdquo;
          </span>
        </div>
        <div className="max-h-[540px] overflow-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
              <tr className="border-b border-slate-200">
                <th className="w-12 px-3 py-2.5 text-center">No</th>
                <th className="px-3 py-2.5 text-left">Nama Menu</th>
                <th className="px-3 py-2.5 text-left">Category Menu</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Price</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Remark</th>
                {editable && <th className="w-20 px-3 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMenuList.map((item, idx) => {
                const isEditing = editingPriceId === item.id;
                const npdFlag = isNpdOrEnhancement(item);
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#F4F5F9]/60 ${npdFlag ? 'bg-[#EEF2FF]/35' : ''}`}
                  >
                    <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">
                      {item.name}
                      {item.isCustom && (
                        <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 uppercase">
                          Custom
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700">
                      {item.category}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={editingPriceVal}
                            onChange={(e) => setEditingPriceVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEditedItem(item.id);
                              if (e.key === 'Escape') {
                                setEditingPriceId(null);
                                setEditingPriceVal('');
                                setEditingRemarkVal('');
                              }
                            }}
                            aria-label="Edit harga"
                            className="w-24 rounded-lg border border-[#3B5BDB] bg-white px-2 py-1 text-right font-mono text-xs tabular-nums focus:outline-none"
                          />
                        </div>
                      ) : (
                        formatRupiah(item.price)
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {isEditing ? (
                        <select
                          value={editingRemarkVal}
                          onChange={(e) =>
                            setEditingRemarkVal(e.target.value as MenuStrategiRemark)
                          }
                          aria-label="Edit remark"
                          className="rounded-lg border border-[#3B5BDB] bg-white px-2 py-1 text-[11px] font-bold text-[#1E2A8A] focus:outline-none"
                        >
                          <option value="">Menu Regular</option>
                          <option value="NPD">NPD</option>
                          <option value="ENHANCMENT">Enhancment</option>
                        </select>
                      ) : editable && editingRemarkOnlyId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <select
                            autoFocus
                            value={item.remark ?? ''}
                            onChange={(e) =>
                              handleSaveRemarkOnly(
                                item.id,
                                e.target.value as MenuStrategiRemark,
                              )
                            }
                            onBlur={() => setEditingRemarkOnlyId(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingRemarkOnlyId(null);
                            }}
                            aria-label="Ubah remark menu"
                            className="rounded-lg border border-[#3B5BDB] bg-white px-2 py-1 text-[11px] font-bold text-[#1E2A8A] focus:outline-none"
                          >
                            <option value="">Menu Regular</option>
                            <option value="NPD">NPD</option>
                            <option value="ENHANCMENT">Enhancment</option>
                          </select>
                        </div>
                      ) : editable ? (
                        <button
                          type="button"
                          title="Klik untuk ubah remark"
                          onClick={() => {
                            setEditingPriceId(null);
                            setEditingRemarkOnlyId(item.id);
                          }}
                          className="group inline-flex items-center gap-1 rounded-md transition-colors hover:bg-[#EEF2FF]"
                        >
                          {item.remark ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#6C3BFF]/12 px-2 py-0.5 text-[10px] font-extrabold text-[#6C3BFF] group-hover:bg-[#6C3BFF]/20">
                              <Sparkles className="h-3 w-3" />
                              {item.remark}
                            </span>
                          ) : (
                            <span className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-[#3B5BDB]">
                              - Edit
                            </span>
                          )}
                        </button>
                      ) : item.remark ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#6C3BFF]/12 px-2 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                          <Sparkles className="h-3 w-3" />
                          {item.remark}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    {editable && (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSaveEditedItem(item.id)}
                                aria-label="Simpan harga dan remark"
                                title="Simpan perubahan"
                                className="rounded-md bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPriceId(null);
                                  setEditingPriceVal('');
                                  setEditingRemarkVal('');
                                }}
                                aria-label="Batal edit"
                                title="Batal"
                                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              title="Edit harga & remark"
                              onClick={() => {
                                setEditingRemarkOnlyId(null);
                                setEditingPriceId(item.id);
                                setEditingPriceVal(String(item.price));
                                setEditingRemarkVal(item.remark ?? '');
                              }}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {item.isCustom && (
                            <button
                              type="button"
                              title="Hapus menu custom"
                              onClick={() => handleDeleteCustomItem(item.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderSummaryCards = () => (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div className="rounded-2xl border border-[#C7D2FE] bg-gradient-to-br from-[#EEF2FF] to-white p-3.5">
        <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
          Today Revenue
        </p>
        <p className="mt-1 font-mono text-base font-black text-[#1E2A8A] tabular-nums sm:text-lg">
          {formatRupiah(todayRevenue)}
        </p>
        <p className="mt-0.5 text-[10px] font-medium text-slate-500">
          {todayRevenue > 0 ? 'Sumber: Daily Revenue' : 'Belum ada Daily Revenue'}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
          Qty Penjualan
        </p>
        <p className="mt-1 font-mono text-base font-black text-slate-900 tabular-nums sm:text-lg">
          {summary.totalQty.toLocaleString('id-ID')}
        </p>
        <p className="mt-0.5 text-[10px] font-medium text-slate-500">
          {summary.soldItemCount} menu terjual
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
          Total Penjualan
        </p>
        <p className="mt-1 font-mono text-base font-black text-[#1E2A8A] tabular-nums sm:text-lg">
          {formatRupiah(summary.totalSales)}
        </p>
        <p className="mt-0.5 text-[10px] font-medium text-slate-500">
          Harga × Qty terjual
        </p>
      </div>

      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
        <p className="text-[10px] font-extrabold tracking-wide text-emerald-700 uppercase">
          Kontribusi Total
        </p>
        <p className="mt-1 font-mono text-base font-black text-emerald-700 tabular-nums sm:text-lg">
          {todayRevenue > 0 ? formatPercent(summary.totalContribution) : '-'}
        </p>
        <p className="mt-0.5 text-[10px] font-medium text-emerald-700/80">
          to Today Revenue
        </p>
      </div>

      <div className="col-span-2 rounded-2xl border border-[#6C3BFF]/25 bg-gradient-to-br from-[#F5F2FF] to-white p-3.5 lg:col-span-1">
        <p className="flex items-center gap-1 text-[10px] font-extrabold tracking-wide text-[#6C3BFF] uppercase">
          <Sparkles className="h-3 w-3 shrink-0" />
          New Product Dev.
        </p>
        <p className="mt-1 font-mono text-base font-black text-[#1E2A8A] tabular-nums sm:text-lg">
          {formatRupiah(summary.npdSales)}
        </p>
        <p className="mt-0.5 font-mono text-[10px] font-bold text-[#6C3BFF] tabular-nums">
          {summary.npdQty} Qty · {todayRevenue > 0 ? formatPercent(summary.npdContribution) : '-'}
        </p>
      </div>
    </div>
  );

  // INPUT MODE
  if (mode === 'input') {
    return (
      <div className="space-y-4">
        {/* Sub-tab Switcher */}
        <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[#F4F5F9] p-1.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setInputTab('sales')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all sm:text-sm ${
              inputTab === 'sales'
                ? 'bg-[#1E2A8A] text-white shadow-sm'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="h-4 w-4 shrink-0" />
            Input Qty Penjualan
          </button>
          <button
            type="button"
            onClick={() => setInputTab('projection')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all sm:text-sm ${
              inputTab === 'projection'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <Target className="h-4 w-4 shrink-0" />
            Menu Projection Harian
          </button>
          <button
            type="button"
            onClick={() => setInputTab('menuList')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all sm:text-sm ${
              inputTab === 'menuList'
                ? 'bg-[#6C3BFF] text-white shadow-sm'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            Menu List ({catalog.length})
          </button>
        </div>

        {inputTab === 'menuList' ? (
          renderMenuListView()
        ) : inputTab === 'projection' ? (
          <MenuProjectionSection
            outlet={normalizedOutlet}
            date={activeDate}
            mode="input"
            editable={editable}
            defaultPeriod={period}
            dateRange={dateRange}
            effectiveToday={resolvedToday}
            onDataChange={onDataChange}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C7D2FE]/80 bg-[#EEF2FF]/70 px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#1E2A8A]">
                Input Qty Penjualan khusus outlet:{' '}
                <b className="font-black">{normalizedOutlet || 'Pilih Outlet'}</b>
                <span className="ml-1.5 text-[11px] text-slate-600">
                  (terpisah antar outlet)
                </span>
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#3B5BDB]">
                <Globe className="h-3.5 w-3.5" />
                List Menu terhubung semua outlet
              </span>
            </div>
            {renderSummaryCards()}

            {saveNotice && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800"
              >
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {saveNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setSaveNotice(null)}
                  className="rounded p-0.5 hover:bg-emerald-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Filter & Save Toolbar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama menu..."
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#3B5BDB] focus:outline-none"
              >
                <option value="ALL">Semua Kategori</option>
                <option value={NPD_CATEGORY_NAME}>
                  {NPD_CATEGORY_NAME} (NPD + Enhancment)
                </option>
                {allBaseCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSaveSales}
                disabled={!normalizedOutlet}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors disabled:opacity-50 ${
                  hasUnsaved
                    ? 'bg-[#6C3BFF] hover:bg-[#5B2BE8]'
                    : 'bg-[#1E2A8A] hover:bg-[#17206B]'
                }`}
              >
                <Save className="h-4 w-4" />
                {hasUnsaved ? 'Simpan Penjualan*' : 'Simpan Penjualan'}
              </button>
            </div>

            {/* Sales Qty Entry Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="max-h-[540px] overflow-auto">
                <table className="w-full min-w-[780px] border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                    <tr className="border-b border-slate-200">
                      <th className="w-10 px-3 py-2.5 text-center">No</th>
                      <th className="px-3 py-2.5 text-left">Nama Menu</th>
                      <th className="px-3 py-2.5 text-left">Kategori</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Harga</th>
                      <th className="w-36 px-3 py-2.5 text-center whitespace-nowrap">
                        Qty Penjualan
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Total Harga
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Kontribusi %
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReportRows.map((row, idx) => (
                      <tr
                        key={row.item.id}
                        className={`hover:bg-[#F4F5F9]/60 ${
                          row.qty > 0
                            ? 'bg-emerald-50/30'
                            : row.isNpdGroup
                              ? 'bg-[#EEF2FF]/25'
                              : ''
                        }`}
                      >
                        <td className="px-3 py-2 text-center font-mono text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#1E2A8A]">
                          {row.item.name}
                        </td>
                        <td className="px-3 py-2">
                          {row.isNpdGroup ? (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#6C3BFF]/12 px-2 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                                <Sparkles className="h-2.5 w-2.5" />
                                {NPD_CATEGORY_NAME}
                              </span>
                              <span className="mt-0.5 block text-[10px] text-slate-400">
                                {row.item.category} · {row.item.remark}
                              </span>
                            </div>
                          ) : (
                            <span className="font-semibold text-slate-600">
                              {row.item.category}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatRupiah(row.item.price)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQtyStep(row.item.id, -1)}
                              aria-label={`Kurangi qty ${row.item.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50"
                            >
                              -
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Qty penjualan ${row.item.name}`}
                              value={row.qty > 0 ? String(row.qty) : ''}
                              placeholder="0"
                              onChange={(e) => handleQtyChange(row.item.id, e.target.value)}
                              className="h-7 w-14 rounded-lg border border-slate-200 bg-[#F4F5F9] px-1 text-center font-mono text-xs font-bold text-[#1E2A8A] tabular-nums focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleQtyStep(row.item.id, 1)}
                              aria-label={`Tambah qty ${row.item.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white font-bold text-slate-600 hover:bg-slate-50"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {row.total > 0 ? formatRupiah(row.total) : '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-[#3B5BDB] tabular-nums whitespace-nowrap">
                          {row.qty > 0 && todayRevenue > 0
                            ? formatPercent(row.contribution)
                            : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // REPORT MODE
  return (
    <div className="space-y-5">
      {/* Report Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F4F5F9] p-1">
          <button
            type="button"
            onClick={() => setReportTab('report')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-all ${
              reportTab === 'report'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Tabel Laporan
          </button>
          <button
            type="button"
            onClick={() => setReportTab('projection')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-all ${
              reportTab === 'projection'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            Menu Projection Harian
          </button>
          <button
            type="button"
            onClick={() => setReportTab('menuList')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-all ${
              reportTab === 'menuList'
                ? 'bg-[#6C3BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Menu List ({catalog.length})
          </button>
        </div>
        <p className="text-[11px] font-semibold text-slate-500">
          {normalizedOutlet ? `Outlet: ${normalizedOutlet}` : 'Semua Outlet'}
        </p>
      </div>

      {reportTab === 'menuList' ? (
        renderMenuListView()
      ) : reportTab === 'projection' ? (
        <MenuProjectionSection
          outlet={normalizedOutlet}
          date={activeDate}
          mode="report"
          editable={editable}
          defaultPeriod={period}
          dateRange={dateRange}
          effectiveToday={resolvedToday}
          onDataChange={onDataChange}
        />
      ) : (
        <div className="space-y-5">
          {renderSummaryCards()}

          {/* Filters & Sorting */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama menu atau kategori..."
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#3B5BDB] focus:outline-none"
            >
              <option value="ALL">Semua Kategori</option>
              <option value={NPD_CATEGORY_NAME}>
                {NPD_CATEGORY_NAME} (NPD + Enhancment)
              </option>
              {allBaseCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Urutkan tabel laporan"
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#3B5BDB] focus:outline-none"
            >
              <option value="contribution">Urut: Kontribusi Tertinggi</option>
              <option value="total">Urut: Total Penjualan</option>
              <option value="qty">Urut: Qty Terjual</option>
              <option value="category">Urut: Kategori</option>
              <option value="name">Urut: Nama A-Z</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlySold((prev) => !prev)}
              className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                onlySold
                  ? 'border-[#3B5BDB] bg-[#EEF2FF] text-[#1E2A8A]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {onlySold ? 'Hanya Terjual (Qty > 0)' : 'Tampilkan Semua Menu'}
            </button>
          </div>

          {/* Main Report Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#1E2A8A] px-4 py-3 text-white">
              <h3 className="text-xs font-black tracking-wide uppercase">
                Tabel Laporan Menu Strategi
              </h3>
              <span className="text-[11px] font-semibold text-white/80 tabular-nums">
                {filteredReportRows.length} baris · Kontribusi terhadap Today Revenue ({formatRupiah(todayRevenue)})
              </span>
            </div>

            {filteredReportRows.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-bold text-slate-700">
                  Belum ada data penjualan menu untuk filter ini
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Input Qty Penjualan melalui menu Input Data → Menu Strategi, atau matikan filter &ldquo;Hanya Terjual&rdquo; untuk melihat seluruh daftar menu.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F4F5F9] text-[11px] font-extrabold tracking-wide text-slate-700 uppercase">
                      <th className="w-10 px-3 py-3 text-center">No</th>
                      <th className="px-3 py-3 text-left">Nama Menu</th>
                      <th className="px-3 py-3 text-left">Kategori</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Harga</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">
                        Qty Penjualan
                      </th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">
                        Total Harga Penjualan
                      </th>
                      <th className="w-52 px-3 py-3 text-right whitespace-nowrap">
                        Kontribusi to Today Revenue
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReportRows.map((row, idx) => (
                      <tr
                        key={row.item.id}
                        className={`hover:bg-[#F4F5F9]/60 ${
                          row.isNpdGroup ? 'bg-[#F5F2FF]/45' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">
                          {row.item.name}
                        </td>
                        <td className="px-3 py-2.5">
                          {row.isNpdGroup ? (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#6C3BFF]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                                <Sparkles className="h-2.5 w-2.5" />
                                {NPD_CATEGORY_NAME}
                              </span>
                              <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                                {row.item.category} · {row.item.remark}
                              </span>
                            </div>
                          ) : (
                            <span className="font-semibold text-slate-700">
                              {row.item.category}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatRupiah(row.item.price)}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-black text-slate-900 tabular-nums">
                          {row.qty.toLocaleString('id-ID')}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                          {formatRupiah(row.total)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span
                              className={`font-mono text-xs font-extrabold tabular-nums ${
                                row.isNpdGroup ? 'text-[#6C3BFF]' : 'text-[#3B5BDB]'
                              }`}
                            >
                              {todayRevenue > 0 ? formatPercent(row.contribution) : '-'}
                            </span>
                            {todayRevenue > 0 && row.contribution > 0 && (
                              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    row.isNpdGroup ? 'bg-[#6C3BFF]' : 'bg-[#3B5BDB]'
                                  }`}
                                  style={{ width: `${Math.min(100, row.contribution)}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#1E2A8A]/20 bg-[#EEF2FF] text-xs font-black text-[#1E2A8A]">
                      <td colSpan={4} className="px-3 py-3 text-left uppercase">
                        Total ({filteredReportRows.length} Menu)
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums">
                        {filteredReportRows
                          .reduce((s, r) => s + r.qty, 0)
                          .toLocaleString('id-ID')}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRupiah(filteredReportRows.reduce((s, r) => s + r.total, 0))}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {todayRevenue > 0
                          ? formatPercent(
                              (filteredReportRows.reduce((s, r) => s + r.total, 0) /
                                todayRevenue) *
                                100,
                            )
                          : '-'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Category Recap Table */}
          {categoryRecap.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
                <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
                  Rekap Kontribusi per Kategori
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                      <th className="px-4 py-2.5 text-left">Kategori</th>
                      <th className="px-3 py-2.5 text-center">Jml Menu</th>
                      <th className="px-3 py-2.5 text-center">Total Qty</th>
                      <th className="px-3 py-2.5 text-right">Total Penjualan</th>
                      <th className="px-4 py-2.5 text-right">Kontribusi to Today Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categoryRecap.map((cat) => {
                      const pct = todayRevenue > 0 ? (cat.total / todayRevenue) * 100 : 0;
                      return (
                        <tr
                          key={cat.category}
                          className={cat.isNpd ? 'bg-[#F5F2FF]/60 font-bold' : 'hover:bg-slate-50/70'}
                        >
                          <td className="px-4 py-2.5">
                            {cat.isNpd ? (
                              <span className="inline-flex items-center gap-1 font-extrabold text-[#6C3BFF]">
                                <Sparkles className="h-3.5 w-3.5" />
                                {cat.category}
                              </span>
                            ) : (
                              <span className="font-semibold text-slate-800">{cat.category}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono text-slate-600 tabular-nums">
                            {cat.menuCount}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900 tabular-nums">
                            {cat.qty.toLocaleString('id-ID')}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1E2A8A] tabular-nums">
                            {formatRupiah(cat.total)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-extrabold text-[#3B5BDB] tabular-nums">
                            {todayRevenue > 0 ? formatPercent(pct) : '-'}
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
      )}
    </div>
  );
}
