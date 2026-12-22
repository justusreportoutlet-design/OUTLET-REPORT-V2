import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ClipboardList,
  FilePlus2,
  FileText,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BASE_MENU_CATEGORIES,
  MENU_STRATEGI_UPDATED_EVENT,
  getEffectiveMenuCatalog,
  isNpdOrEnhancement,
  type MenuStrategiItem,
} from '../data/menuStrategiCatalog';
import {
  DEFAULT_NPD_SEED_LIST,
  DEFAULT_NPD_SEED_MAP,
} from '../data/npdDefaultDescriptions';
import { formatRupiah } from '../utils/analytics';
import {
  COMPETENCY_MATERI_UPDATED_EVENT,
  compressMateriPhoto,
  fetchCompetencyMateriFromSupabase,
  getEffectiveMenuDescription,
  loadCompetencyMateriStore,
  resetSosStepsToDefault,
  saveMenuDescription,
  saveSosSteps,
  type CompetencyMateriStore,
  type SosStepItem,
} from '../utils/competencyMateri';

type MateriTab = 'productKnowledge' | 'npdDescription' | 'sos';

interface CompetencyMateriViewProps {
  onBack: () => void;
  onOpenInput: () => void;
  onOpenReport: () => void;
}

const NPD_FILTER = 'New Product Development & Enhancment';

export function CompetencyMateriView({
  onBack,
  onOpenInput,
  onOpenReport,
}: CompetencyMateriViewProps) {
  const [activeTab, setActiveTab] = useState<MateriTab>('productKnowledge');
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [store, setStore] = useState<CompetencyMateriStore>(() =>
    loadCompetencyMateriStore(),
  );

  // Filters
  const [pkCategory, setPkCategory] = useState('ALL');
  const [pkSearch, setPkSearch] = useState('');
  const [npdSearch, setNpdSearch] = useState('');

  // Menu description modal
  const [editingMenu, setEditingMenu] = useState<MenuStrategiItem | null>(null);
  const [descText, setDescText] = useState('');
  const [tasteNoteText, setTasteNoteText] = useState('');
  const [alatSajiText, setAlatSajiText] = useState('');
  const [criticalPointText, setCriticalPointText] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [sellingPointText, setSellingPointText] = useState('');
  const [allergenText, setAllergenText] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoError, setPhotoError] = useState('');

  // SOS modal
  const [editingSos, setEditingSos] = useState<SosStepItem | null>(null);
  const [creatingSos, setCreatingSos] = useState(false);
  const [sosTitle, setSosTitle] = useState('');
  const [sosGroup, setSosGroup] = useState('');
  const [sosTargetTime, setSosTargetTime] = useState('');
  const [sosStandard, setSosStandard] = useState('');
  const [sosKeyPoints, setSosKeyPoints] = useState('');
  const [confirmResetSos, setConfirmResetSos] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    void fetchCompetencyMateriFromSupabase();
  }, []);

  useEffect(() => {
    const syncStore = () => setStore(loadCompetencyMateriStore());
    const syncCatalog = () => setCatalogVersion((v) => v + 1);
    window.addEventListener(COMPETENCY_MATERI_UPDATED_EVENT, syncStore);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, syncCatalog);
    window.addEventListener('storage', syncStore);
    window.addEventListener('storage', syncCatalog);
    return () => {
      window.removeEventListener(COMPETENCY_MATERI_UPDATED_EVENT, syncStore);
      window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, syncCatalog);
      window.removeEventListener('storage', syncStore);
      window.removeEventListener('storage', syncCatalog);
    };
  }, []);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const menuCatalog = useMemo(() => {
    void catalogVersion;
    return getEffectiveMenuCatalog();
  }, [catalogVersion]);

  const categories = useMemo(() => {
    const set = new Set<string>(BASE_MENU_CATEGORIES);
    for (const item of menuCatalog) {
      if (item.category?.trim()) set.add(item.category.trim());
    }
    return Array.from(set);
  }, [menuCatalog]);

  const npdItems = useMemo(() => {
    const byId = new Map<string, MenuStrategiItem>();
    for (const item of menuCatalog) {
      byId.set(item.id, item);
    }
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

  // Filtered Product Knowledge grouped by category
  const pkGrouped = useMemo(() => {
    const q = pkSearch.trim().toLowerCase();
    const map = new Map<string, MenuStrategiItem[]>();
    for (const item of menuCatalog) {
      if (pkCategory === NPD_FILTER) {
        if (!isNpdOrEnhancement(item) && !DEFAULT_NPD_SEED_MAP[item.id]) {
          continue;
        }
      } else if (pkCategory !== 'ALL' && item.category !== pkCategory) {
        continue;
      }
      if (q) {
        const desc = getEffectiveMenuDescription(store, item.id);
        const hay = `${item.name} ${item.category} ${item.remark ?? ''} ${desc?.description ?? ''} ${desc?.tasteNote ?? ''} ${desc?.alatSaji ?? ''} ${desc?.criticalPoint ?? ''} ${desc?.ingredients ?? ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }

    const orderedKeys: string[] = [];
    for (const cat of categories) {
      if (map.has(cat)) orderedKeys.push(cat);
    }
    for (const k of map.keys()) {
      if (!orderedKeys.includes(k)) orderedKeys.push(k);
    }
    return orderedKeys.map((category) => ({
      category,
      items: map.get(category) ?? [],
    }));
  }, [menuCatalog, categories, pkCategory, pkSearch, store]);

  const filteredNpdItems = useMemo(() => {
    const q = npdSearch.trim().toLowerCase();
    if (!q) return npdItems;
    return npdItems.filter((item) => {
      const desc = getEffectiveMenuDescription(store, item.id);
      const seedName = DEFAULT_NPD_SEED_MAP[item.id]?.displayName ?? '';
      const hay = `${item.name} ${seedName} ${item.category} ${item.remark ?? ''} ${desc?.description ?? ''} ${desc?.tasteNote ?? ''} ${desc?.alatSaji ?? ''} ${desc?.criticalPoint ?? ''} ${desc?.ingredients ?? ''} ${desc?.sellingPoint ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [npdItems, npdSearch, store]);

  const openMenuDescEditor = (item: MenuStrategiItem) => {
    const existing = getEffectiveMenuDescription(store, item.id);
    setEditingMenu(item);
    setDescText(existing?.description ?? '');
    setTasteNoteText(existing?.tasteNote ?? '');
    setAlatSajiText(existing?.alatSaji ?? '');
    setCriticalPointText(existing?.criticalPoint ?? '');
    setIngredientsText(existing?.ingredients ?? '');
    setSellingPointText(existing?.sellingPoint ?? '');
    setAllergenText(existing?.allergenNotes ?? '');
    setPhotoDataUrl(existing?.photoDataUrl ?? '');
    setPhotoError('');
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    try {
      const url = await compressMateriPhoto(file);
      setPhotoDataUrl(url);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memproses foto.',
      );
    }
  };

  const handleSaveMenuDesc = () => {
    if (!editingMenu) return;
    saveMenuDescription(editingMenu.id, {
      description: descText,
      tasteNote: tasteNoteText,
      alatSaji: alatSajiText,
      criticalPoint: criticalPointText,
      ingredients: ingredientsText,
      sellingPoint: sellingPointText,
      allergenNotes: allergenText,
      photoDataUrl,
    });
    setEditingMenu(null);
    flashNotice(`Materi untuk "${editingMenu.name}" berhasil disimpan.`);
  };

  const openCreateSos = () => {
    setCreatingSos(true);
    setEditingSos(null);
    setSosTitle('');
    setSosGroup('');
    setSosTargetTime('');
    setSosStandard('');
    setSosKeyPoints('');
  };

  const openEditSos = (step: SosStepItem) => {
    setCreatingSos(false);
    setEditingSos(step);
    setSosTitle(step.title);
    setSosGroup(step.group ?? '');
    setSosTargetTime(step.targetTime);
    setSosStandard(step.standard);
    setSosKeyPoints(step.keyPoints);
  };

  const closeSosModal = () => {
    setCreatingSos(false);
    setEditingSos(null);
  };

  const handleSaveSos = () => {
    if (!sosTitle.trim()) return;
    if (creatingSos) {
      const newStep: SosStepItem = {
        id: `sos_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        stepNumber: store.sosSteps.length + 1,
        ...(sosGroup.trim() ? { group: sosGroup.trim() } : {}),
        title: sosTitle.trim(),
        targetTime: sosTargetTime.trim(),
        standard: sosStandard.trim(),
        keyPoints: sosKeyPoints.trim(),
        updatedAt: Date.now(),
      };
      saveSosSteps([...store.sosSteps, newStep]);
      flashNotice('Langkah SOS baru ditambahkan.');
    } else if (editingSos) {
      const next = store.sosSteps.map((s) =>
        s.id === editingSos.id
          ? {
              ...s,
              group: sosGroup.trim() || undefined,
              title: sosTitle.trim(),
              targetTime: sosTargetTime.trim(),
              standard: sosStandard.trim(),
              keyPoints: sosKeyPoints.trim(),
              updatedAt: Date.now(),
            }
          : s,
      );
      saveSosSteps(next);
      flashNotice(`Langkah "${sosTitle.trim()}" diperbarui.`);
    }
    closeSosModal();
  };

  const handleDeleteSos = (stepId: string) => {
    const next = store.sosSteps.filter((s) => s.id !== stepId);
    saveSosSteps(next);
    flashNotice('Langkah SOS dihapus.');
  };

  const handleConfirmResetSos = () => {
    resetSosStepsToDefault();
    setConfirmResetSos(false);
    flashNotice('SOS dikembalikan ke standar awal.');
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenInput}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-800 hover:bg-violet-100"
          >
            <FilePlus2 className="h-4 w-4" />
            Input Competency Test
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2 text-xs font-bold text-[#1E2A8A] hover:bg-[#E0E7FF]"
          >
            <FileText className="h-4 w-4" />
            Laporan
          </button>
        </div>
      </div>

      {/* Main Header Card */}
      <section className="rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6C3BFF] to-[#3B5BDB] text-white shadow-xs">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">
                COMPETENCY TEST — MATERI
              </h1>
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                Panduan belajar &amp; referensi resmi seluruh outlet · Product Knowledge, NPD Menu Description &amp; SOS
              </p>
            </div>
          </div>

          {statusNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
              {statusNotice}
            </div>
          )}
        </div>

        {/* 3 Materi Tabs */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('productKnowledge')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors sm:text-sm ${
              activeTab === 'productKnowledge'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'bg-[#F4F5F9] text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Product Knowledge ({menuCatalog.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('npdDescription')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors sm:text-sm ${
              activeTab === 'npdDescription'
                ? 'bg-[#6C3BFF] text-white shadow-xs'
                : 'bg-[#F5F2FF] text-[#6C3BFF] hover:bg-[#EDE9FE]'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            NPD Menu Description ({npdItems.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sos')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors sm:text-sm ${
              activeTab === 'sos'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            SOS ({store.sosSteps.length} Langkah)
          </button>
        </div>
      </section>

      {/* TAB 1: PRODUCT KNOWLEDGE (DAFTAR MENU & KATEGORI) */}
      {activeTab === 'productKnowledge' && (
        <section className="overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#F4F5F9]/60 px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={pkCategory}
                onChange={(e) => setPkCategory(e.target.value)}
                aria-label="Filter kategori Product Knowledge"
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-[#3B5BDB] focus:outline-none"
              >
                <option value="ALL">
                  Semua Kategori ({menuCatalog.length} Menu)
                </option>
                <option value={NPD_FILTER}>
                  {NPD_FILTER} ({npdItems.length} Menu)
                </option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={pkSearch}
                  onChange={(e) => setPkSearch(e.target.value)}
                  placeholder="Cari nama menu atau deskripsi..."
                  className="min-h-[38px] w-60 rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
                />
              </div>
            </div>

            <p className="text-[11px] font-semibold text-slate-500">
              Sumber: Menu List ({pkGrouped.length} Kategori)
            </p>
          </div>

          <div className="max-h-[680px] overflow-auto">
            <table className="w-full min-w-[740px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5 text-left">Nama Menu</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Harga
                  </th>
                  <th className="px-3 py-2.5 text-left">
                    Deskripsi / Selling Point
                  </th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">
                    Materi
                  </th>
                </tr>
              </thead>
              <tbody>
                {pkGrouped.map((group, gIdx) => (
                  <Fragment key={group.category}>
                    <tr
                      className={`${
                        gIdx > 0 ? 'border-t-2 border-slate-200' : ''
                      } border-b border-[#1E2A8A]/12 bg-[#EEF2FF]/80`}
                    >
                      <td
                        colSpan={4}
                        className="border-l-4 border-l-[#1E2A8A] px-3.5 py-2"
                      >
                        <span className="text-[11px] font-black tracking-wide text-[#1E2A8A] uppercase">
                          {group.category}
                        </span>
                        <span className="ml-2 text-[10px] font-bold text-slate-500">
                          · {group.items.length} menu
                        </span>
                      </td>
                    </tr>
                    {group.items.map((item) => {
                      const desc = getEffectiveMenuDescription(store, item.id);
                      const isNpd =
                        isNpdOrEnhancement(item) ||
                        Boolean(DEFAULT_NPD_SEED_MAP[item.id]);
                      return (
                        <tr
                          key={item.id}
                          className={`border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70 ${
                            isNpd ? 'bg-[#F5F2FF]/25' : 'bg-white'
                          }`}
                        >
                          <td className="py-2.5 pr-3 pl-5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">
                                {item.name}
                              </span>
                              {isNpd && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  {item.remark}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                            {formatRupiah(item.price)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {desc?.description ? (
                              <p className="line-clamp-2 text-[11px] leading-relaxed">
                                {desc.description}
                              </p>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">
                                Belum ada deskripsi — klik Edit Materi untuk melengkapi
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openMenuDescEditor(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-[#EEF2FF]"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
                {pkGrouped.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-xs font-medium text-slate-500"
                    >
                      Menu tidak ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: NPD MENU DESCRIPTION (NPD & ENHANCMENT) */}
      {activeTab === 'npdDescription' && (
        <section className="overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#6C3BFF]/15 bg-[#F5F2FF]/70 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1E2A8A]">
                <Sparkles className="h-4 w-4 text-[#6C3BFF]" />
                NPD &amp; Enhancment Menu Description ({filteredNpdItems.length}{' '}
                Menu)
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                Standar deskripsi menu, taste note, alat saji, critical point &amp; foto referensi plating seluruh outlet. Klik foto untuk memperbesar.
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={npdSearch}
                onChange={(e) => setNpdSearch(e.target.value)}
                placeholder="Cari menu, alat saji, atau poin..."
                className="min-h-[38px] w-64 rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
              />
            </div>
          </div>

          {filteredNpdItems.length === 0 ? (
            <div className="p-8 text-center text-xs font-medium text-slate-500">
              Tidak ada menu NPD &amp; Enhancment yang cocok.
            </div>
          ) : (
            <>
              {/* Desktop Structured Table (No | Menu | Description | Picture) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[920px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#1E2A8A] text-[11px] font-extrabold tracking-wide text-white">
                      <th className="w-12 border-r border-white/15 px-3 py-3 text-center">
                        No
                      </th>
                      <th className="w-56 border-r border-white/15 px-4 py-3 text-left">
                        Menu
                      </th>
                      <th className="border-r border-white/15 px-4 py-3 text-left">
                        Description
                      </th>
                      <th className="w-[260px] px-4 py-3 text-center">
                        Picture
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNpdItems.map((item, idx) => {
                      const desc = getEffectiveMenuDescription(store, item.id);
                      const criticalLines = (desc?.criticalPoint ?? '')
                        .split('\n')
                        .map((l) => l.trim())
                        .filter(Boolean);
                      const alatSajiLines = (desc?.alatSaji ?? '')
                        .split('\n')
                        .map((l) => l.trim())
                        .filter(Boolean);
                      return (
                        <tr
                          key={item.id}
                          className={`border-b border-slate-200 transition-colors last:border-b-0 hover:bg-[#F5F2FF]/45 ${
                            idx % 2 === 0 ? 'bg-white' : 'bg-[#F8F9FC]'
                          }`}
                        >
                          <td className="border-r border-slate-200 px-3 py-4 text-center align-middle font-mono text-xs font-black text-[#1E2A8A] tabular-nums">
                            {idx + 1}
                          </td>

                          <td className="border-r border-slate-200 px-4 py-4 align-middle">
                            <p className="text-[13px] leading-snug font-black text-[#1E2A8A]">
                              {item.name}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {item.remark && (
                                <span className="rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                                  {item.remark}
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-slate-500">
                                {item.category}
                              </span>
                            </div>
                            <p className="mt-1.5 font-mono text-[11px] font-extrabold text-slate-700 tabular-nums">
                              {formatRupiah(item.price)}
                            </p>
                            <button
                              type="button"
                              onClick={() => openMenuDescEditor(item)}
                              className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-[#6C3BFF]/30 bg-[#F5F2FF] px-2.5 py-1 text-[10px] font-extrabold text-[#6C3BFF] transition-colors hover:bg-[#EDE9FE]"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          </td>

                          <td className="border-r border-slate-200 px-4 py-4 align-middle leading-relaxed text-slate-800">
                            {desc?.description ? (
                              <p className="text-[12.5px] font-medium text-slate-800">
                                {desc.description}
                              </p>
                            ) : (
                              <p className="text-xs text-slate-400 italic">
                                Belum ada deskripsi — klik Edit untuk melengkapi.
                              </p>
                            )}

                            {desc?.tasteNote && (
                              <p className="mt-1.5 text-[12px] text-slate-700">
                                <span className="font-extrabold text-[#6C3BFF]">
                                  Taste Note :
                                </span>{' '}
                                {desc.tasteNote}
                              </p>
                            )}

                            {alatSajiLines.length > 0 && (
                              <div className="mt-1.5 text-[12px] text-slate-700">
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
                                    <ul className="mt-0.5 space-y-0.5 pl-4 text-slate-700">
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
                              <div className="mt-2 rounded-xl border border-rose-200/80 bg-rose-50/60 px-3 py-2">
                                <p className="text-[11px] font-extrabold text-rose-700">
                                  Critical Point :
                                </p>
                                <ul className="mt-0.5 space-y-0.5 pl-4 text-[11.5px] font-medium text-rose-700">
                                  {criticalLines.map((line, cIdx) => (
                                    <li key={cIdx} className="list-disc">
                                      {line}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {desc?.ingredients && (
                              <p className="mt-1.5 text-[11.5px] text-slate-600">
                                <span className="font-bold text-slate-700">
                                  Bahan Utama :
                                </span>{' '}
                                {desc.ingredients}
                              </p>
                            )}

                            {desc?.sellingPoint && (
                              <p className="mt-1 text-[11.5px] font-medium text-emerald-700">
                                <span className="font-bold">
                                  Selling Point / Pairing :
                                </span>{' '}
                                {desc.sellingPoint}
                              </p>
                            )}

                            {desc?.allergenNotes && (
                              <p className="mt-1 text-[11.5px] text-amber-800">
                                <span className="font-bold">
                                  Alergen / Catatan :
                                </span>{' '}
                                {desc.allergenNotes}
                              </p>
                            )}
                          </td>

                          <td className="px-3 py-3 text-center align-middle">
                            {desc?.photoDataUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxUrl(desc.photoDataUrl ?? null)
                                }
                                title={`Perbesar foto ${item.name}`}
                                className="group block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs transition-all hover:border-[#6C3BFF] hover:shadow-md"
                              >
                                <img
                                  src={desc.photoDataUrl}
                                  alt={item.name}
                                  loading="lazy"
                                  className="aspect-[3/2] w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                />
                              </button>
                            ) : (
                              <div className="flex aspect-[3/2] w-full items-center justify-center rounded-xl border border-dashed border-[#6C3BFF]/30 bg-[#EEF2FF]/70 text-[#6C3BFF]/60">
                                <Sparkles className="h-6 w-6" />
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-slate-200 md:hidden">
                {filteredNpdItems.map((item, idx) => {
                  const desc = getEffectiveMenuDescription(store, item.id);
                  const criticalLines = (desc?.criticalPoint ?? '')
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const alatSajiLines = (desc?.alatSaji ?? '')
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  return (
                    <article key={item.id} className="space-y-3 bg-white p-4">
                      {desc?.photoDataUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxUrl(desc.photoDataUrl ?? null)
                          }
                          className="block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={desc.photoDataUrl}
                            alt={item.name}
                            loading="lazy"
                            className="aspect-[3/2] w-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="flex h-28 w-full items-center justify-center rounded-xl bg-gradient-to-br from-[#EEF2FF] to-[#F5F2FF] text-[#6C3BFF]/60">
                          <Sparkles className="h-7 w-7" />
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1E2A8A] font-mono text-[11px] font-black text-white">
                            {idx + 1}
                          </span>
                          <div>
                            <h3 className="text-sm font-black text-[#1E2A8A]">
                              {item.name}
                            </h3>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              {item.remark && (
                                <span className="rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                                  {item.remark}
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-slate-500">
                                {item.category}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-black text-slate-900 tabular-nums">
                          {formatRupiah(item.price)}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs leading-relaxed">
                        <p className="text-slate-800">
                          {desc?.description || (
                            <span className="text-slate-400 italic">
                              Belum diisi.
                            </span>
                          )}
                        </p>

                        {desc?.tasteNote && (
                          <p className="text-slate-700">
                            <span className="font-extrabold text-[#6C3BFF]">
                              Taste Note :
                            </span>{' '}
                            {desc.tasteNote}
                          </p>
                        )}

                        {alatSajiLines.length > 0 && (
                          <div className="text-slate-700">
                            <p className="font-extrabold text-[#1E2A8A]">
                              Alat Saji :
                            </p>
                            {alatSajiLines.length === 1 ? (
                              <p>{alatSajiLines[0]}</p>
                            ) : (
                              <ul className="mt-0.5 space-y-0.5 pl-4">
                                {alatSajiLines.map((line, lIdx) => (
                                  <li key={lIdx} className="list-disc">
                                    {line}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {criticalLines.length > 0 && (
                          <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-rose-700">
                            <p className="text-[11px] font-extrabold">
                              Critical Point :
                            </p>
                            <ul className="mt-0.5 space-y-0.5 pl-4 text-[11.5px] font-medium">
                              {criticalLines.map((line, cIdx) => (
                                <li key={cIdx} className="list-disc">
                                  {line}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openMenuDescEditor(item)}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#6C3BFF]/30 bg-[#F5F2FF] px-3 py-2 text-xs font-extrabold text-[#6C3BFF] hover:bg-[#EDE9FE]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {desc?.description ? 'Edit Description' : 'Isi Description'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 3: SOS (GENERAL SERVICE PROCEDURE) */}
      {activeTab === 'sos' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-950">
                <ClipboardList className="h-4 w-4 text-emerald-700" />
                General Service Procedure — Justus Steakhouse (SOS)
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-emerald-800">
                UPDATE : 13 Oktober 2026 · {store.sosSteps.length} langkah standar pelayanan · Dapat diubah sesuai SOP outlet.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetSos(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>
              <button
                type="button"
                onClick={openCreateSos}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Tambah Langkah SOS
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {store.sosSteps.map((step, idx) => {
              const prevGroup = idx > 0 ? (store.sosSteps[idx - 1].group ?? '') : '';
              const currentGroup = step.group ?? '';
              const showGroupHeader = Boolean(currentGroup && currentGroup !== prevGroup);

              return (
                <div key={step.id} className="space-y-2.5">
                  {showGroupHeader && (
                    <div className="mt-2 flex items-center gap-2 rounded-xl bg-[#1E2A8A] px-3.5 py-2 text-white shadow-xs">
                      <span className="text-xs font-black tracking-wide">
                        {currentGroup}
                      </span>
                    </div>
                  )}
                  <article className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1E2A8A] font-mono text-xs font-black text-white">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-black text-slate-900">
                              {step.title}
                            </h3>
                            {step.targetTime && (
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                SLA: {step.targetTime}
                              </span>
                            )}
                          </div>
                          {step.standard && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-[13px]">
                              {step.standard}
                            </p>
                          )}
                          {step.keyPoints && (
                            <p className="mt-2 rounded-lg bg-[#F4F5F9] px-3 py-2 text-[11px] font-medium text-slate-600">
                              <b className="text-[#1E2A8A]">Poin Penting:</b>{' '}
                              {step.keyPoints}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditSos(step)}
                          aria-label={`Edit langkah ${step.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSos(step.id)}
                          aria-label={`Hapus langkah ${step.title}`}
                          className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Modal Edit Menu Description */}
      {editingMenu && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setEditingMenu(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">
                    {editingMenu.category}
                  </span>
                  {isNpdOrEnhancement(editingMenu) && (
                    <span className="rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6C3BFF]">
                      {editingMenu.remark}
                    </span>
                  )}
                </div>
                <h3 className="mt-0.5 text-base font-black text-[#1E2A8A]">
                  {editingMenu.name}
                </h3>
                <p className="font-mono text-xs font-bold text-slate-600">
                  {formatRupiah(editingMenu.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMenu(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Deskripsi Menu
                </label>
                <textarea
                  rows={3}
                  value={descText}
                  onChange={(e) => setDescText(e.target.value)}
                  placeholder="Jelaskan profil rasa, teknik masak, dan cara penyajian menu..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Taste Note (Opsional)
                </label>
                <input
                  type="text"
                  value={tasteNoteText}
                  onChange={(e) => setTasteNoteText(e.target.value)}
                  placeholder="Contoh: Medium sweet, creamy..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Alat Saji (Opsional, pisahkan baris jika lebih dari satu)
                </label>
                <textarea
                  rows={2}
                  value={alatSajiText}
                  onChange={(e) => setAlatSajiText(e.target.value)}
                  placeholder="Contoh: Oval Plate, Cutleries (Fork, Spoon)..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-rose-700">
                  Critical Point (Opsional, 1 poin per baris)
                </label>
                <textarea
                  rows={3}
                  value={criticalPointText}
                  onChange={(e) => setCriticalPointText(e.target.value)}
                  placeholder={'Contoh:\nPastikan keju meleleh sempurna.\nSajikan hangat.'}
                  className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Bahan Utama / Ingredients
                </label>
                <textarea
                  rows={2}
                  value={ingredientsText}
                  onChange={(e) => setIngredientsText(e.target.value)}
                  placeholder="Contoh: Wagyu MB5+, saus yakiniku, baby cos, parmesan..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Selling Point / Rekomendasi Pairing
                </label>
                <input
                  type="text"
                  value={sellingPointText}
                  onChange={(e) => setSellingPointText(e.target.value)}
                  placeholder="Contoh: Cocok dipadukan dengan Yuzu Breeze..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Alergen / Catatan Penyajian
                </label>
                <input
                  type="text"
                  value={allergenText}
                  onChange={(e) => setAllergenText(e.target.value)}
                  placeholder="Contoh: Mengandung dairy / kacang / seafood..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Foto Menu (Opsional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200/70">
                    <ImagePlus className="h-4 w-4 text-[#6C3BFF]" />
                    Upload Foto
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handlePhotoUpload(e.target.files?.[0])
                      }
                    />
                  </label>
                  {DEFAULT_NPD_SEED_MAP[editingMenu.id]?.entry.photoDataUrl &&
                    photoDataUrl !==
                      DEFAULT_NPD_SEED_MAP[editingMenu.id]?.entry
                        .photoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoDataUrl(
                            DEFAULT_NPD_SEED_MAP[editingMenu.id]?.entry
                              .photoDataUrl ?? '',
                          )
                        }
                        className="text-xs font-bold text-[#1E2A8A] hover:underline"
                      >
                        Pakai Foto Standar
                      </button>
                    )}
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl('')}
                      className="text-xs font-bold text-rose-600 hover:underline"
                    >
                      Hapus Foto
                    </button>
                  )}
                </div>
                {photoError && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    {photoError}
                  </p>
                )}
                {photoDataUrl && (
                  <img
                    src={photoDataUrl}
                    alt="Preview menu"
                    className="mt-2 h-36 w-full rounded-xl border border-slate-200 object-cover"
                  />
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMenu(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveMenuDesc}
                className="rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5A2EE0]"
              >
                Simpan Materi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Add / Edit SOS Step */}
      {(creatingSos || editingSos) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={closeSosModal}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">
                {creatingSos ? 'Tambah Langkah SOS' : 'Edit Langkah SOS'}
              </h3>
              <button
                type="button"
                onClick={closeSosModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Bagian / Tahap (Opsional)
                </label>
                <input
                  type="text"
                  value={sosGroup}
                  onChange={(e) => setSosGroup(e.target.value)}
                  placeholder="Contoh: A. KEDATANGAN & PENYAMBUTAN TAMU"
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Judul Tahapan <span className="text-[#FF4D2E]">*</span>
                </label>
                <input
                  type="text"
                  value={sosTitle}
                  onChange={(e) => setSosTitle(e.target.value)}
                  placeholder="Contoh: Menyambut Tamu"
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Target Waktu / SLA (Opsional)
                </label>
                <input
                  type="text"
                  value={sosTargetTime}
                  onChange={(e) => setSosTargetTime(e.target.value)}
                  placeholder="Contoh: ≤ 30 detik"
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Standar Pelayanan &amp; Script (Opsional)
                </label>
                <textarea
                  rows={4}
                  value={sosStandard}
                  onChange={(e) => setSosStandard(e.target.value)}
                  placeholder="Jelaskan standar pelayanan dan contoh ucapan ke tamu..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-600">
                  Poin Penting (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={sosKeyPoints}
                  onChange={(e) => setSosKeyPoints(e.target.value)}
                  placeholder="Do's & Don'ts atau hal yang wajib diperhatikan..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeSosModal}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveSos}
                disabled={!sosTitle.trim()}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Simpan SOS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reset SOS Modal */}
      {confirmResetSos && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setConfirmResetSos(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              Reset SOS ke Standar Awal?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Semua perubahan pada langkah SOS akan diganti dengan 42 langkah General Service Procedure (Update: 13 Oktober 2026).
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetSos(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmResetSos}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-amber-700"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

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
            alt="Foto menu"
            className="max-h-[86vh] max-w-full rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
