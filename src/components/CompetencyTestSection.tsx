import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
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
} from '../data/menuStrategiCatalog';

const NPD_ENHANCMENT_CATEGORY = 'New Product Development & Enhancment';
import { OUTLETS } from '../data/menus';
import { formatRupiah, getTodayDateISO } from '../utils/analytics';
import {
  COMPETENCY_TEST_UPDATED_EVENT,
  addCompetencyTestItems,
  buildCompetencyStaffSummary,
  clampCompetencyScore,
  deleteCompetencyTestItem,
  formatCompetencyDateID,
  formatCompetencyScore,
  getCompetencyStatus,
  getCompetencyStatusBadgeClasses,
  loadCompetencyTestItems,
  loadCompetencyTestItemsForOutlets,
  updateCompetencyTestItem,
  type CompetencyStatus,
  type CompetencyTestItem,
} from '../utils/competencyTest';
import { getManpowerLeaderOptions } from '../utils/lostFound';
import {
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from './ManpowerTableSection';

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

type ReportTab = 'staff' | 'detail';

function normalizeOutlet(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return '';
  }
  return trimmed;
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
  const [selectedStaff, setSelectedStaff] = useState('');
  const [manualStaff, setManualStaff] = useState('');
  const [selectedPic, setSelectedPic] = useState('');
  const [manualPic, setManualPic] = useState('');

  // Menu List filter for Input
  const [inputCategory, setInputCategory] = useState<string>('ALL');
  const [inputSearch, setInputSearch] = useState('');
  const [draftScores, setDraftScores] = useState<Record<string, DraftScoreRow>>({});
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Report state
  const [reportTab, setReportTab] = useState<ReportTab>('staff');
  const [reportSearch, setReportSearch] = useState('');
  const [reportCategory, setReportCategory] = useState('ALL');
  const [reportStatus, setReportStatus] = useState<'ALL' | CompetencyStatus>('ALL');
  const [editingItem, setEditingItem] = useState<CompetencyTestItem | null>(null);
  const [editScore, setEditScore] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPic, setEditPic] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<CompetencyTestItem | null>(null);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(COMPETENCY_TEST_UPDATED_EVENT, bump);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(COMPETENCY_TEST_UPDATED_EVENT, bump);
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

  // Catalog from Menu List
  const menuCatalog = useMemo(() => {
    void version;
    return getEffectiveMenuCatalog();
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

  const npdMenuCount = npdItemRemarkMap.size;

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

  // Filtered menu items for Product Knowledge input
  const filteredInputMenus = useMemo(() => {
    const q = inputSearch.trim().toLowerCase();
    return menuCatalog.filter((item) => {
      if (inputCategory === NPD_ENHANCMENT_CATEGORY) {
        if (!isNpdOrEnhancement(item)) return false;
      } else if (inputCategory !== 'ALL' && item.category !== inputCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.remark ?? '').toLowerCase().includes(q)
      );
    });
  }, [menuCatalog, inputCategory, inputSearch]);

  // Count how many menu items have been given a valid numeric score
  const filledDraftEntries = useMemo(() => {
    const list: Array<{
      menuCategory: string;
      menuItemId: string;
      menuItemName: string;
      menuPrice: number;
      score: number;
      notes?: string;
    }> = [];
    for (const item of menuCatalog) {
      const d = draftScores[item.id];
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
  }, [menuCatalog, draftScores]);

  // Stored items for report / recent history
  const storedItems = useMemo(() => {
    void version;
    if (isAllOutlets) {
      return loadCompetencyTestItemsForOutlets([...OUTLETS]);
    }
    return loadCompetencyTestItems(normalizedOutlet);
  }, [isAllOutlets, normalizedOutlet, version]);

  const filteredReportItems = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return storedItems.filter((it) => {
      if (reportCategory === NPD_ENHANCMENT_CATEGORY) {
        const isNpd =
          npdItemRemarkMap.has(it.menuItemId) ||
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
      const hay = `${it.staffName} ${it.picName ?? ''} ${it.menuItemName} ${it.menuCategory} ${it.outlet} ${it.notes ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [storedItems, reportSearch, reportCategory, reportStatus, npdItemRemarkMap]);

  const staffSummary = useMemo(
    () => buildCompetencyStaffSummary(filteredReportItems),
    [filteredReportItems],
  );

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

  const updateDraftScore = (menuId: string, score: string) => {
    setDraftScores((prev) => ({
      ...prev,
      [menuId]: {
        score,
        notes: prev[menuId]?.notes ?? '',
      },
    }));
  };

  const updateDraftNotes = (menuId: string, notes: string) => {
    setDraftScores((prev) => ({
      ...prev,
      [menuId]: {
        score: prev[menuId]?.score ?? '',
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
        'Isi minimal 1 skor Product Knowledge (0 - 100) pada daftar menu.',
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

    setDraftScores({});
    onDataChange?.();
    showBanner(
      'success',
      `Tersimpan ${created.length} penilaian Product Knowledge untuk ${finalStaffName}.`,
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

  if (mode === 'input') {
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

        <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-br from-violet-50/70 to-white p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                Product Knowledge — Competency Test
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                Menu &amp; kategori otomatis dari Menu List · Nama Staff dari Data Man Power · Nama PIC dari Data Leader
              </p>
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
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-violet-500 focus:outline-none"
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
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-violet-500 focus:outline-none"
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
                    className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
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
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-violet-500 focus:outline-none"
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
                  className="min-h-[44px] w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
                />
              )}
            </div>
          </div>
        </div>

        {/* Menu List Filter & Scoring Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-100 bg-[#F4F5F9]/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={inputCategory}
                onChange={(e) => setInputCategory(e.target.value)}
                aria-label="Filter kategori menu"
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-violet-500 focus:outline-none"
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

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={inputSearch}
                  onChange={(e) => setInputSearch(e.target.value)}
                  placeholder="Cari nama menu..."
                  className="min-h-[38px] w-56 rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <span>Diisi:</span>
              <span className="rounded-lg bg-violet-100 px-2 py-0.5 font-mono text-violet-800 tabular-nums">
                {filledDraftEntries.length} Menu
              </span>
            </div>
          </div>

          <div className="max-h-[460px] overflow-auto">
            <table className="w-full min-w-[700px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5 text-left">Menu &amp; Kategori</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Harga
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
              <tbody className="divide-y divide-slate-100">
                {filteredInputMenus.map((item) => {
                  const row = draftScores[item.id] ?? { score: '', notes: '' };
                  const hasScore =
                    row.score.trim() !== '' &&
                    Number.isFinite(Number(row.score.replace(',', '.')));
                  const parsedScore = hasScore
                    ? clampCompetencyScore(Number(row.score.replace(',', '.')))
                    : null;
                  const status =
                    parsedScore !== null ? getCompetencyStatus(parsedScore) : null;

                  return (
                    <tr
                      key={item.id}
                      className={hasScore ? 'bg-violet-50/40' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-slate-900">{item.name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold text-slate-500">
                          <span>{item.category}</span>
                          {isNpdOrEnhancement(item) && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 font-extrabold text-[#6C3BFF]">
                              <Sparkles className="h-2.5 w-2.5" />
                              {item.remark}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {formatRupiah(item.price)}
                      </td>
                      <td className="px-3 py-2.5">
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
                            aria-label={`Skor Product Knowledge ${item.name}`}
                            className="w-20 rounded-lg border border-slate-200 bg-[#F4F5F9] px-2 py-1.5 text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-violet-500 focus:bg-white focus:outline-none"
                          />
                          <div className="flex items-center gap-1">
                            {[100, 85, 75, 60].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  updateDraftScore(item.id, String(preset))
                                }
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 hover:bg-violet-100 hover:text-violet-800"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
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
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={row.notes}
                          onChange={(e) =>
                            updateDraftNotes(item.id, e.target.value)
                          }
                          placeholder="Opsional..."
                          className="w-full min-w-[140px] rounded-lg border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
                {filteredInputMenus.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-xs font-medium text-slate-500"
                    >
                      Menu tidak ditemukan di Menu List.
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
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Simpan Competency Test ({filledDraftEntries.length} Menu)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // REPORT MODE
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

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
            Total Pengujian
          </p>
          <p className="mt-1 font-mono text-xl font-black text-slate-900 tabular-nums">
            {reportStats.total}
          </p>
        </div>
        <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3.5">
          <p className="text-[10px] font-bold tracking-wide text-violet-700 uppercase">
            Rata-Rata Skor
          </p>
          <p className="mt-1 font-mono text-xl font-black text-violet-900 tabular-nums">
            {formatCompetencyScore(reportStats.avg)}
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

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="inline-flex rounded-xl bg-[#F4F5F9] p-1">
          <button
            type="button"
            onClick={() => setReportTab('staff')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
              reportTab === 'staff'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rekap per Staff ({staffSummary.length})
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
            Detail Menu ({filteredReportItems.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={reportCategory}
            onChange={(e) => setReportCategory(e.target.value)}
            aria-label="Filter kategori laporan"
            className="min-h-[36px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:border-violet-500 focus:bg-white focus:outline-none"
          >
            <option value="ALL">Semua Kategori</option>
            <option value={NPD_ENHANCMENT_CATEGORY}>
              {NPD_ENHANCMENT_CATEGORY} ({npdMenuCount})
            </option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={reportStatus}
            onChange={(e) =>
              setReportStatus(e.target.value as 'ALL' | CompetencyStatus)
            }
            aria-label="Filter status laporan"
            className="min-h-[36px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:border-violet-500 focus:bg-white focus:outline-none"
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
              placeholder="Cari staff / menu / PIC..."
              className="min-h-[36px] w-48 rounded-xl border border-slate-200 bg-[#F4F5F9] py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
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
                Belum ada data Competency Test — Product Knowledge
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-xs">
                <thead className="bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                  <tr className="border-b border-slate-200">
                    {isAllOutlets && (
                      <th className="px-4 py-2.5 text-left">Outlet</th>
                    )}
                    <th className="px-4 py-2.5 text-left">Nama Staff</th>
                    <th className="px-3 py-2.5 text-center">Menu Diuji</th>
                    <th className="px-3 py-2.5 text-center">Menguasai</th>
                    <th className="px-3 py-2.5 text-center">Coaching</th>
                    <th className="px-3 py-2.5 text-center">Belum</th>
                    <th className="px-3 py-2.5 text-center">Rata-Rata</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-right">Test Terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffSummary.map((s) => (
                    <tr key={s.key} className="hover:bg-slate-50/70">
                      {isAllOutlets && (
                        <td className="px-4 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                          {s.outlet}
                        </td>
                      )}
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-[#1E2A8A]">{s.staffName}</p>
                        {s.staffRole && (
                          <p className="text-[10px] text-slate-500">{s.staffRole}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 tabular-nums">
                        {s.totalTests}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-emerald-700 tabular-nums">
                        {s.menguasaiCount}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-amber-700 tabular-nums">
                        {s.coachingCount}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-rose-700 tabular-nums">
                        {s.belumCount}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black text-violet-900 tabular-nums">
                        {formatCompetencyScore(s.avgScore)}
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
                Tidak ada detail Product Knowledge untuk filter ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-xs">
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
                    <th className="px-3 py-2.5 text-left">Nama Staff</th>
                    <th className="px-3 py-2.5 text-left">PIC / Penguji</th>
                    <th className="px-3 py-2.5 text-left">Menu &amp; Kategori</th>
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
                    <tr key={`${it.outlet}-${it.id}`} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                        {formatCompetencyDateID(it.tanggal)}
                      </td>
                      {isAllOutlets && (
                        <td className="px-3 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                          {it.outlet}
                        </td>
                      )}
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-[#1E2A8A]">{it.staffName}</p>
                        {it.staffRole && (
                          <p className="text-[10px] text-slate-500">{it.staffRole}</p>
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
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black text-violet-900 tabular-nums">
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
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-violet-50 hover:text-violet-700"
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
                  Edit Penilaian Product Knowledge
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
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  PIC / Penguji (Data Leader)
                </label>
                {(() => {
                  const editLeaders = getManpowerLeaderOptions(editingItem.outlet);
                  const editPool = [...editLeaders.leaders, ...editLeaders.others];
                  if (editPool.length === 0) {
                    return (
                      <input
                        type="text"
                        value={editPic}
                        onChange={(e) => setEditPic(e.target.value)}
                        placeholder="Ketik nama PIC / Leader"
                        className="w-full rounded-xl border border-amber-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    );
                  }
                  const exists =
                    !editPic.trim() ||
                    editPool.some(
                      (p) => p.name.toLowerCase() === editPic.trim().toLowerCase(),
                    );
                  return (
                    <select
                      value={editPic}
                      onChange={(e) => setEditPic(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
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
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-violet-700"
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
              Hapus hasil Product Knowledge <b>{confirmDelete.menuItemName}</b> untuk{' '}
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
