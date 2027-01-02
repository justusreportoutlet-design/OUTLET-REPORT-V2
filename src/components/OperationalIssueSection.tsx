import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FileText,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import {
  formatDateRangeLabelID,
  getTodayDateISO,
  matchesReportDateRange,
  type ReportDateRange,
} from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import {
  COMPETENCY_MATERI_UPDATED_EVENT,
  loadCompetencyMateriStore,
  type SosStepItem,
} from '../utils/competencyMateri';
import {
  OPERATIONAL_ISSUE_KATEGORI_OPTIONS,
  OPERATIONAL_ISSUE_UPDATED_EVENT,
  addOperationalIssueItems,
  buildOperationalIssueWaText,
  buildSosStaffMonthlyRecap,
  buildSosViolationCountMap,
  countExistingSosViolationInMonth,
  deleteOperationalIssueItem,
  formatOperationalIssueDateID,
  formatOperationalIssueMonthID,
  getDistinctPointsForKategori,
  getDistinctSosPoints,
  getOperationalIssueKategoriMeta,
  getOperationalIssueStatusBadgeClasses,
  getSosViolationGroupKey,
  loadOperationalIssueItems,
  loadOperationalIssueItemsForOutlets,
  normalizeTextMatchKey,
  updateOperationalIssueItem,
  type OperationalIssueItem,
  type OperationalIssueKategori,
  type OperationalIssueStatus,
} from '../utils/operationalIssue';
import { downloadOperationalIssuePdf } from '../utils/pdfReport';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
import { getManpowerStaffOptions } from './ManpowerTableSection';

interface OperationalIssueSectionProps {
  outlet: string;
  date?: string;
  mode: 'input' | 'report';
  editable?: boolean;
  dateRange?: ReportDateRange | null;
  onDataChange?: () => void;
}

interface DraftFindingRow {
  localId: string;
  kategori: OperationalIssueKategori;
  staffName: string;
  manualStaffMode: boolean;
  pointTemuan: string;
  manualPointMode: boolean;
  deskripsi: string;
  actionPlan: string;
  status: OperationalIssueStatus;
}

function createDraftRow(
  kategori: OperationalIssueKategori,
  partial?: Partial<Omit<DraftFindingRow, 'localId' | 'kategori'>>,
): DraftFindingRow {
  return {
    localId: `draft_${kategori}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kategori,
    staffName: partial?.staffName ?? '',
    manualStaffMode: partial?.manualStaffMode ?? false,
    pointTemuan: partial?.pointTemuan ?? '',
    manualPointMode: partial?.manualPointMode ?? false,
    deskripsi: partial?.deskripsi ?? '',
    actionPlan: partial?.actionPlan ?? '',
    status: partial?.status ?? 'Open',
  };
}

export function OperationalIssueSection({
  outlet,
  date,
  mode,
  editable = true,
  dateRange = null,
  onDataChange,
}: OperationalIssueSectionProps) {
  const normalizedOutlet = outlet.trim();
  const isAllOutlets = !normalizedOutlet || normalizedOutlet === 'ALL';
  const defaultDate = (date || '').trim() || getTodayDateISO();

  const inputDateRef = useRef<HTMLInputElement>(null);

  const [revision, setRevision] = useState(0);
  const [innerTab, setInnerTab] = useState<'input' | 'report'>(
    mode === 'input' && editable ? 'input' : 'report',
  );

  // Input form state
  const [selectedFormOutlet, setSelectedFormOutlet] = useState<string>(
    isAllOutlets ? '' : normalizedOutlet,
  );
  const [tanggal, setTanggal] = useState(defaultDate);
  const [drafts, setDrafts] = useState<DraftFindingRow[]>(() => [createDraftRow('SOS')]);
  const [editingItem, setEditingItem] = useState<{ id: string; outlet: string } | null>(null);

  const [formNotice, setFormNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  // Report filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [kategoriFilter, setKategoriFilter] = useState<'ALL' | OperationalIssueKategori>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OperationalIssueStatus>('ALL');
  const [bypassDateRange, setBypassDateRange] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Action plan quick modal
  const [actionPlanTarget, setActionPlanTarget] = useState<OperationalIssueItem | null>(null);
  const [actionPlanDraft, setActionPlanDraft] = useState('');

  const reload = useCallback(() => setRevision((n) => n + 1), []);

  useEffect(() => {
    setInnerTab(mode === 'input' && editable ? 'input' : 'report');
  }, [mode, editable]);

  useEffect(() => {
    setBypassDateRange(false);
  }, [dateRange?.start, dateRange?.end]);

  useEffect(() => {
    if (!isAllOutlets) {
      setSelectedFormOutlet(normalizedOutlet);
    }
  }, [isAllOutlets, normalizedOutlet]);

  useEffect(() => {
    if (date && date.trim() && !editingItem) {
      setTanggal(date.trim());
    }
  }, [date, editingItem]);

  useEffect(() => {
    const bump = () => reload();
    window.addEventListener(OPERATIONAL_ISSUE_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    window.addEventListener(COMPETENCY_MATERI_UPDATED_EVENT, bump);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(OPERATIONAL_ISSUE_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
      window.removeEventListener(COMPETENCY_MATERI_UPDATED_EVENT, bump);
      window.removeEventListener('manpower-updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, [reload]);

  const activeFormOutlet =
    editingItem?.outlet || (isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet);
  const outletLabel = isAllOutlets ? 'Semua Outlet' : normalizedOutlet;

  const targetOutlets = useMemo(
    () => (isAllOutlets ? [...OUTLETS] : [normalizedOutlet]),
    [isAllOutlets, normalizedOutlet],
  );

  const manpowerStaff = useMemo(() => {
    void revision;
    return activeFormOutlet ? getManpowerStaffOptions(activeFormOutlet) : [];
  }, [activeFormOutlet, revision]);

  const allItems = useMemo(() => {
    void revision;
    return isAllOutlets
      ? loadOperationalIssueItemsForOutlets(targetOutlets)
      : loadOperationalIssueItems(normalizedOutlet);
  }, [isAllOutlets, targetOutlets, normalizedOutlet, revision]);

  const formOutletItems = useMemo(() => {
    void revision;
    return activeFormOutlet ? loadOperationalIssueItems(activeFormOutlet) : [];
  }, [activeFormOutlet, revision]);

  // 42 Poin SOS otomatis diambil dari Materi SOS (Competency Materi)
  const sosMateriSteps = useMemo(() => {
    void revision;
    return loadCompetencyMateriStore().sosSteps;
  }, [revision]);

  const sosMateriGroups = useMemo(() => {
    const map = new Map<string, SosStepItem[]>();
    for (const step of sosMateriSteps) {
      const grp = (step.group || 'MATERI SOS').trim();
      const arr = map.get(grp) ?? [];
      arr.push(step);
      map.set(grp, arr);
    }
    return Array.from(map.entries());
  }, [sosMateriSteps]);

  const sosStepLabel = useCallback(
    (step: SosStepItem) => `${step.stepNumber}. ${step.title}`,
    [],
  );

  const sosMateriByLabel = useMemo(() => {
    const map = new Map<string, SosStepItem>();
    for (const step of sosMateriSteps) {
      map.set(normalizeTextMatchKey(sosStepLabel(step)), step);
      map.set(normalizeTextMatchKey(step.title), step);
    }
    return map;
  }, [sosMateriSteps, sosStepLabel]);

  // Suggestions per category so repeated points stay consistent
  const pointSuggestionsByKategori = useMemo(() => {
    return {
      SOS: getDistinctSosPoints(formOutletItems),
      'SPK 3': getDistinctPointsForKategori(formOutletItems, 'SPK 3'),
      DEFECT: getDistinctPointsForKategori(formOutletItems, 'DEFECT'),
      PROJECT: getDistinctPointsForKategori(formOutletItems, 'PROJECT'),
    } as Record<OperationalIssueKategori, string[]>;
  }, [formOutletItems]);

  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const isDateRangeApplied = hasDateRange && !bypassDateRange && !monthFilter;

  const hiddenByDateRangeCount = useMemo(() => {
    if (!isDateRangeApplied) return 0;
    return allItems.filter((it) => !matchesReportDateRange(it.tanggal, dateRange)).length;
  }, [isDateRangeApplied, allItems, dateRange]);

  const periodLabel = monthFilter
    ? formatOperationalIssueMonthID(monthFilter)
    : isDateRangeApplied
      ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
      : 'Semua Periode';

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((it) => {
      if (monthFilter && !it.tanggal.startsWith(monthFilter)) return false;
      if (isDateRangeApplied && !matchesReportDateRange(it.tanggal, dateRange)) return false;
      if (kategoriFilter !== 'ALL' && it.kategori !== kategoriFilter) return false;
      if (statusFilter !== 'ALL' && it.status !== statusFilter) return false;
      if (!q) return true;
      const hay =
        `${it.outlet} ${it.tanggal} ${it.kategori} ${it.staffName ?? ''} ${it.pointTemuan} ${it.deskripsi ?? ''} ${it.actionPlan ?? ''} ${it.status}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, monthFilter, isDateRangeApplied, dateRange, kategoriFilter, statusFilter, searchQuery]);

  // For SOS monthly repeat recap, ignore status/search slightly? Better: match the active period + search so report stays exact
  const sosMonthlyRecap = useMemo(() => {
    const sosItems = filteredItems.filter((it) => it.kategori === 'SOS');
    return buildSosStaffMonthlyRecap(sosItems);
  }, [filteredItems]);

  // Overall count map for badge inside the SOS table (always reflects full month count across outlet/period)
  const sosCountMap = useMemo(() => {
    const monthScoped = allItems.filter((it) => {
      if (it.kategori !== 'SOS') return false;
      if (monthFilter && !it.tanggal.startsWith(monthFilter)) return false;
      if (isDateRangeApplied && !matchesReportDateRange(it.tanggal, dateRange)) return false;
      return true;
    });
    return buildSosViolationCountMap(monthScoped);
  }, [allItems, monthFilter, isDateRangeApplied, dateRange]);

  const itemsByKategori = useMemo(() => {
    const grouped: Record<OperationalIssueKategori, OperationalIssueItem[]> = {
      SOS: [],
      'SPK 3': [],
      DEFECT: [],
      PROJECT: [],
    };
    for (const it of filteredItems) {
      grouped[it.kategori].push(it);
    }
    return grouped;
  }, [filteredItems]);

  const summary = useMemo(() => {
    const open = filteredItems.filter((it) => it.status === 'Open').length;
    const closed = filteredItems.length - open;
    const sosRepeatGroups = sosMonthlyRecap.filter((r) => r.count >= 2).length;
    return {
      total: filteredItems.length,
      open,
      closed,
      sos: itemsByKategori.SOS.length,
      sosRepeatGroups,
      spk3: itemsByKategori['SPK 3'].length,
      defect: itemsByKategori.DEFECT.length,
      project: itemsByKategori.PROJECT.length,
    };
  }, [filteredItems, itemsByKategori, sosMonthlyRecap]);

  const openDatePicker = () => {
    const el = inputDateRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
        return;
      }
    } catch {
      // Fallback below
    }
    el.focus();
    el.click();
  };

  const handleAddDraftRow = (kategori: OperationalIssueKategori) => {
    setDrafts((prev) => [...prev, createDraftRow(kategori)]);
    if (formNotice?.tone === 'error') setFormNotice(null);
  };

  const handleUpdateDraft = (
    localId: string,
    patch: Partial<Omit<DraftFindingRow, 'localId'>>,
  ) => {
    setDrafts((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row)),
    );
    if (formNotice?.tone === 'error') setFormNotice(null);
  };

  const handleRemoveDraft = (localId: string) => {
    setDrafts((prev) => prev.filter((row) => row.localId !== localId));
  };

  const resetForm = (keepDate?: string) => {
    setTanggal(keepDate || (date || '').trim() || getTodayDateISO());
    setDrafts([createDraftRow('SOS')]);
    setEditingItem(null);
  };

  const handleStartEdit = (item: OperationalIssueItem) => {
    setEditingItem({ id: item.id, outlet: item.outlet });
    setTanggal(item.tanggal);
    setDrafts([
      createDraftRow(item.kategori, {
        staffName: item.staffName ?? '',
        manualStaffMode: false,
        pointTemuan: item.pointTemuan,
        deskripsi: item.deskripsi ?? '',
        actionPlan: item.actionPlan ?? '',
        status: item.status,
      }),
    ]);
    setFormNotice(null);
    setReportNotice(null);
    setInnerTab('input');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const ensureDateVisibleInReport = (savedDate: string) => {
    const savedMonth = savedDate.slice(0, 7);
    if (monthFilter && monthFilter !== savedMonth) {
      setMonthFilter('');
    }
    if (hasDateRange && !matchesReportDateRange(savedDate, dateRange)) {
      setBypassDateRange(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetOutlet =
      editingItem?.outlet || (isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet);
    const cleanTanggal = tanggal.trim() || getTodayDateISO();

    if (!targetOutlet) {
      setFormNotice({
        tone: 'error',
        text: 'Pilih Nama Outlet terlebih dahulu.',
      });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanTanggal)) {
      setFormNotice({
        tone: 'error',
        text: 'Pilih Tanggal temuan yang valid.',
      });
      return;
    }

    if (drafts.length === 0) {
      setFormNotice({
        tone: 'error',
        text: 'Tambahkan minimal 1 temuan (SOS, SPK 3, DEFECT, atau PROJECT).',
      });
      return;
    }

    // Validate every row
    for (let i = 0; i < drafts.length; i += 1) {
      const row = drafts[i];
      const hasPoint = Boolean(row.pointTemuan.trim());
      if (!hasPoint) {
        setFormNotice({
          tone: 'error',
          text: `Lengkapi Point / Judul Temuan pada baris ${row.kategori} #${i + 1}.`,
        });
        return;
      }
      if (row.kategori === 'SOS' && !row.staffName.trim()) {
        setFormNotice({
          tone: 'error',
          text: `Pilih Nama Staff yang melanggar pada temuan SOS ("${row.pointTemuan.trim()}").`,
        });
        return;
      }
    }

    if (editingItem) {
      const row = drafts[0];
      const ok = updateOperationalIssueItem(editingItem.outlet, editingItem.id, {
        tanggal: cleanTanggal,
        kategori: row.kategori,
        staffName: row.kategori === 'SOS' ? row.staffName.trim() : '',
        pointTemuan: row.pointTemuan.trim(),
        deskripsi: row.deskripsi.trim(),
        actionPlan: row.actionPlan.trim(),
        status: row.status,
      });
      if (ok) {
        ensureDateVisibleInReport(cleanTanggal);
        setReportNotice(
          `Perubahan disimpan — ${row.kategori}: "${row.pointTemuan.trim()}" (${formatOperationalIssueDateID(cleanTanggal)}).`,
        );
        setFormNotice(null);
        resetForm(cleanTanggal);
        reload();
        setInnerTab('report');
        onDataChange?.();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setFormNotice({
          tone: 'error',
          text: 'Gagal memperbarui data Operational Issue.',
        });
      }
      return;
    }

    const saved = addOperationalIssueItems(
      targetOutlet,
      drafts.map((row) => ({
        tanggal: cleanTanggal,
        kategori: row.kategori,
        staffName: row.kategori === 'SOS' ? row.staffName.trim() : undefined,
        pointTemuan: row.pointTemuan.trim(),
        deskripsi: row.deskripsi.trim(),
        actionPlan: row.actionPlan.trim(),
        status: row.status,
      })),
    );

    if (saved.length === 0) {
      setFormNotice({
        tone: 'error',
        text: 'Gagal menyimpan temuan Operational Issue. Pastikan data sudah lengkap.',
      });
      return;
    }

    ensureDateVisibleInReport(cleanTanggal);
    resetForm(cleanTanggal);
    reload();
    onDataChange?.();
    const breakdown = OPERATIONAL_ISSUE_KATEGORI_OPTIONS.map((k) => {
      const cnt = saved.filter((s) => s.kategori === k).length;
      return cnt > 0 ? `${k}: ${cnt}` : '';
    })
      .filter(Boolean)
      .join(', ');
    setFormNotice({
      tone: 'success',
      text: `${saved.length} temuan berhasil disimpan (${breakdown})!`,
    });
  };

  const handleToggleStatus = (item: OperationalIssueItem) => {
    const nextStatus: OperationalIssueStatus = item.status === 'Closed' ? 'Open' : 'Closed';
    const ok = updateOperationalIssueItem(item.outlet, item.id, { status: nextStatus });
    if (ok) {
      setReportNotice(
        `Status ${item.kategori} "${item.pointTemuan}" diubah menjadi ${nextStatus}.`,
      );
      reload();
      onDataChange?.();
    }
  };

  const handleDelete = (item: OperationalIssueItem) => {
    deleteOperationalIssueItem(item.outlet, item.id);
    setConfirmDeleteId(null);
    if (editingItem?.id === item.id) {
      resetForm();
    }
    reload();
    onDataChange?.();
  };

  const handleSaveActionPlan = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!actionPlanTarget) return;
    const trimmed = actionPlanDraft.trim();
    const ok = updateOperationalIssueItem(actionPlanTarget.outlet, actionPlanTarget.id, {
      actionPlan: trimmed,
    });
    if (ok) {
      setReportNotice(
        trimmed
          ? `Action Plan untuk "${actionPlanTarget.pointTemuan}" berhasil disimpan.`
          : `Action Plan untuk "${actionPlanTarget.pointTemuan}" dikosongkan.`,
      );
      reload();
      onDataChange?.();
    }
    setActionPlanTarget(null);
    setActionPlanDraft('');
  };

  const handleCopyWa = (kategori?: OperationalIssueKategori) => {
    const target = kategori ? itemsByKategori[kategori] : filteredItems;
    if (target.length === 0) return;
    const text = buildOperationalIssueWaText({
      outletLabel,
      periodLabel,
      items: target,
      kategoriFilter: kategori,
    });
    copyPlainTextSyncOrAsync(text);
    const key = kategori || 'ALL';
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
  };

  const handleDownloadPdf = () => {
    downloadOperationalIssuePdf({
      items: filteredItems,
      outletLabel,
      periodLabel,
      kategoriFilter: kategoriFilter === 'ALL' ? undefined : kategoriFilter,
      todayISO: getTodayDateISO(),
      isAllOutlets,
    });
  };

  const renderDraftRowCard = (row: DraftFindingRow, indexInKategori: number) => {
    const meta = getOperationalIssueKategoriMeta(row.kategori);
    const suggestions = pointSuggestionsByKategori[row.kategori];
    const datalistId = `opi-points-${row.kategori.replace(/\s+/g, '-')}`;

    // Compute live SOS repeat count for this month (saved + earlier duplicate rows in this form)
    let existingSosMonthCount = 0;
    let duplicateInDraftCount = 0;
    if (row.kategori === 'SOS' && row.staffName.trim() && row.pointTemuan.trim()) {
      existingSosMonthCount = countExistingSosViolationInMonth(formOutletItems, {
        outlet: activeFormOutlet,
        tanggal,
        staffName: row.staffName,
        pointTemuan: row.pointTemuan,
        excludeId: editingItem?.id,
      });
      const targetStaffKey = normalizeTextMatchKey(row.staffName);
      const targetPointKey = normalizeTextMatchKey(row.pointTemuan);
      for (const other of drafts) {
        if (other.localId === row.localId) break;
        if (
          other.kategori === 'SOS' &&
          normalizeTextMatchKey(other.staffName) === targetStaffKey &&
          normalizeTextMatchKey(other.pointTemuan) === targetPointKey
        ) {
          duplicateInDraftCount += 1;
        }
      }
    }
    const totalPrevMonth = existingSosMonthCount + duplicateInDraftCount;
    const monthLabel = formatOperationalIssueMonthID(tanggal.slice(0, 7));

    return (
      <div
        key={row.localId}
        className={`rounded-xl border ${meta.borderClass} bg-white p-3 shadow-2xs`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${meta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${meta.dotColor}`} />
            {row.kategori} #{indexInKategori + 1}
          </span>
          <div className="flex items-center gap-1.5">
            <select
              aria-label={`Status temuan ${row.kategori} ${indexInKategori + 1}`}
              value={row.status}
              onChange={(e) =>
                handleUpdateDraft(row.localId, {
                  status: e.target.value as OperationalIssueStatus,
                })
              }
              className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold focus:outline-none ${getOperationalIssueStatusBadgeClasses(
                row.status,
              )}`}
            >
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
            </select>
            {!editingItem && drafts.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveDraft(row.localId)}
                title="Hapus baris temuan ini"
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {/* SOS: Pilihan Nama Staff yang Melanggar */}
          {row.kategori === 'SOS' && (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold tracking-wider text-rose-700 uppercase">
                  Nama Staff Yang Melanggar <span className="text-[#FF4D2E]">*</span>
                </label>
                {activeFormOutlet && manpowerStaff.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateDraft(row.localId, {
                        manualStaffMode: !row.manualStaffMode,
                        staffName: '',
                      })
                    }
                    className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
                  >
                    {row.manualStaffMode ? 'Pilih dari daftar' : 'Ketik manual'}
                  </button>
                )}
              </div>
              {!activeFormOutlet ? (
                <div className="flex min-h-[42px] items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-[11px] font-medium text-slate-400">
                  Pilih Outlet agar daftar staff muncul...
                </div>
              ) : manpowerStaff.length > 0 && !row.manualStaffMode ? (
                <select
                  value={row.staffName}
                  onChange={(e) => handleUpdateDraft(row.localId, { staffName: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 text-xs font-bold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Pilih Nama Staff --</option>
                  {manpowerStaff.map((s) => (
                    <option key={`sos-${row.localId}-${s.department}-${s.name}`} value={s.name}>
                      {s.name}
                      {s.role ? ` — ${s.role}` : ''}
                    </option>
                  ))}
                  {row.staffName &&
                    !manpowerStaff.some(
                      (s) => s.name.toLowerCase() === row.staffName.toLowerCase(),
                    ) && <option value={row.staffName}>{row.staffName}</option>}
                </select>
              ) : (
                <input
                  type="text"
                  value={row.staffName}
                  onChange={(e) => handleUpdateDraft(row.localId, { staffName: e.target.value })}
                  placeholder="Ketik nama staff yang melanggar..."
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none"
                />
              )}
            </div>
          )}

          {/* Point / Judul Temuan */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                {row.kategori === 'SOS'
                  ? `Point Pelanggaran SOS (${sosMateriSteps.length} Poin Materi)`
                  : `Point / Judul Temuan ${row.kategori}`}{' '}
                <span className="text-[#FF4D2E]">*</span>
              </label>
              {row.kategori === 'SOS' && (
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateDraft(row.localId, {
                      manualPointMode: !row.manualPointMode,
                      pointTemuan: '',
                    })
                  }
                  className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
                >
                  {row.manualPointMode ? 'Pilih dari Materi SOS' : 'Ketik manual'}
                </button>
              )}
            </div>

            {row.kategori === 'SOS' && !row.manualPointMode ? (
              <>
                <select
                  value={row.pointTemuan}
                  onChange={(e) => handleUpdateDraft(row.localId, { pointTemuan: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 text-xs font-bold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Pilih Poin SOS (1–{sosMateriSteps.length}) --</option>
                  {sosMateriGroups.map(([groupName, steps]) => (
                    <optgroup key={groupName} label={groupName}>
                      {steps.map((step) => {
                        const label = sosStepLabel(step);
                        return (
                          <option key={step.id} value={label}>
                            {label}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                  {row.pointTemuan &&
                    !sosMateriByLabel.has(normalizeTextMatchKey(row.pointTemuan)) && (
                      <option value={row.pointTemuan}>{row.pointTemuan}</option>
                    )}
                </select>

                {/* Preview standar / target waktu / key points jika tersedia di Materi SOS */}
                {(() => {
                  const matched = row.pointTemuan
                    ? sosMateriByLabel.get(normalizeTextMatchKey(row.pointTemuan))
                    : undefined;
                  if (
                    !matched ||
                    (!matched.targetTime && !matched.standard && !matched.keyPoints)
                  ) {
                    return null;
                  }
                  return (
                    <div className="mt-1.5 rounded-lg border border-indigo-200 bg-[#EEF2FF]/70 px-2.5 py-1.5 text-[10px] leading-snug text-[#1E2A8A]">
                      {matched.targetTime && (
                        <div>
                          <span className="font-extrabold">Target Waktu:</span>{' '}
                          {matched.targetTime}
                        </div>
                      )}
                      {matched.standard && (
                        <div>
                          <span className="font-extrabold">Standar:</span> {matched.standard}
                        </div>
                      )}
                      {matched.keyPoints && (
                        <div>
                          <span className="font-extrabold">Key Points:</span> {matched.keyPoints}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <input
                type="text"
                list={suggestions.length > 0 ? datalistId : undefined}
                value={row.pointTemuan}
                onChange={(e) => handleUpdateDraft(row.localId, { pointTemuan: e.target.value })}
                placeholder={
                  row.kategori === 'SOS'
                    ? 'Ketik point pelanggaran SOS manual...'
                    : row.kategori === 'SPK 3'
                      ? 'Contoh: Ketidaksesuaian standar SPK 3 area...'
                      : row.kategori === 'DEFECT'
                        ? 'Contoh: AC bocor / Chiller tidak dingin / Keramik pecah'
                        : 'Contoh: Renovasi area outdoor / Pemasangan exhaust'
                }
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            )}

            {suggestions.length > 0 && row.kategori === 'SOS' && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-medium text-slate-400">Point sebelumnya:</span>
                {suggestions.slice(0, 6).map((pt) => (
                  <button
                    key={`chip-${row.localId}-${pt}`}
                    type="button"
                    onClick={() =>
                      handleUpdateDraft(row.localId, {
                        pointTemuan: pt,
                        manualPointMode: false,
                      })
                    }
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                      normalizeTextMatchKey(row.pointTemuan) === normalizeTextMatchKey(pt)
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    {pt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live SOS Repeat-Violation Alert */}
          {row.kategori === 'SOS' && row.staffName.trim() && row.pointTemuan.trim() && (
            <div
              className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${
                totalPrevMonth >= 1
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-sky-200 bg-sky-50 text-sky-700'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                {totalPrevMonth >= 1
                  ? `${row.staffName.trim()} sudah ${totalPrevMonth}× pelanggaran "${row.pointTemuan.trim()}" di ${monthLabel} — akan tercatat ke-${totalPrevMonth + 1}×.`
                  : `Pelanggaran pertama "${row.pointTemuan.trim()}" untuk ${row.staffName.trim()} di ${monthLabel}.`}
              </span>
            </div>
          )}

          {/* Catatan SOS / Detail & Action Plan */}
          {row.kategori === 'SOS' ? (
            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold tracking-wider text-rose-700 uppercase">
                  Catatan SOS / Point dari SOS
                </label>
                <textarea
                  rows={2}
                  value={row.deskripsi}
                  onChange={(e) => handleUpdateDraft(row.localId, { deskripsi: e.target.value })}
                  placeholder="Tuliskan catatan / detail kejadian terkait point SOS tersebut..."
                  className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-[11px] font-medium text-slate-900 placeholder-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={row.actionPlan}
                onChange={(e) => handleUpdateDraft(row.localId, { actionPlan: e.target.value })}
                placeholder="Action plan / tindak lanjut (opsional)"
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[11px] font-medium text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={row.deskripsi}
                onChange={(e) => handleUpdateDraft(row.localId, { deskripsi: e.target.value })}
                placeholder="Catatan / keterangan / lokasi (opsional)"
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[11px] font-medium text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={row.actionPlan}
                onChange={(e) => handleUpdateDraft(row.localId, { actionPlan: e.target.value })}
                placeholder="Action plan / tindak lanjut (opsional)"
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[11px] font-medium text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  // --- LOGIN-STYLE INPUT VIEW (mirrors ManagerTableVisitSection) ---
  const renderInputView = () => (
    <div className="flex min-h-[640px] items-center justify-center rounded-[26px] bg-gradient-to-b from-[#1E2A8A] to-[#3B5BDB] p-4 shadow-[0_12px_36px_rgba(30,42,138,0.22)] sm:p-8">
      <div className="w-full max-w-[540px] rounded-[22px] bg-white px-5 py-7 text-center shadow-[0_10px_30px_rgba(0,0,0,0.2)] sm:px-7">
        {/* Centered Badge Icon */}
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>

        {/* Title & Subtitle */}
        <h1 className="text-[24px] font-black leading-tight tracking-tight text-[#1E2A8A] sm:text-[26px]">
          OPERATIONAL <span className="text-[#EF4444]">ISSUE</span>
        </h1>
        <p className="mt-1 text-[13px] font-medium text-slate-500">
          {editingItem
            ? `Mode Edit · ${editingItem.outlet}`
            : activeFormOutlet
              ? `Temuan Operasional · ${activeFormOutlet}`
              : 'Pilih outlet & tambahkan temuan SOS, SPK 3, DEFECT, atau PROJECT'}
        </p>

        {/* Compact Date Switcher Pill */}
        <div className="relative mt-3 mb-5 flex justify-center">
          <button
            type="button"
            onClick={openDatePicker}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3 py-1.5 text-[11px] font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#3B5BDB]" />
            <span>{tanggal ? formatOperationalIssueDateID(tanggal) : 'Pilih Tanggal'}</span>
          </button>
          <input
            ref={inputDateRef}
            id="opi-tanggal"
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            tabIndex={-1}
            aria-label="Tanggal temuan operational issue"
            className="pointer-events-none absolute top-0 left-1/2 h-8 w-44 -translate-x-1/2 opacity-0"
          />
        </div>

        {/* Notice Banner */}
        {formNotice && (
          <div
            role={formNotice.tone === 'error' ? 'alert' : 'status'}
            className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold ${
              formNotice.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {formNotice.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{formNotice.text}</span>
          </div>
        )}

        {/* Datalists for point autocomplete per category */}
        {OPERATIONAL_ISSUE_KATEGORI_OPTIONS.map((kat) => (
          <datalist key={`dl-${kat}`} id={`opi-points-${kat.replace(/\s+/g, '-')}`}>
            {pointSuggestionsByKategori[kat].map((pt) => (
              <option key={pt} value={pt} />
            ))}
          </datalist>
        ))}

        <form onSubmit={handleSubmit} noValidate className="space-y-4 text-left">
          {/* 1. OUTLET */}
          <div>
            <label
              htmlFor="opi-outlet-select"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              1. Outlet <span className="text-[#FF4D2E]">*</span>
            </label>
            {isAllOutlets && !editingItem ? (
              <select
                id="opi-outlet-select"
                value={selectedFormOutlet}
                onChange={(e) => {
                  setSelectedFormOutlet(e.target.value);
                  setDrafts((prev) => prev.map((r) => ({ ...r, staffName: '' })));
                }}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              >
                <option value="">-- Pilih Outlet Terlebih Dahulu --</option>
                {OUTLETS.map((outName) => (
                  <option key={outName} value={outName}>
                    {outName}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex min-h-[46px] items-center rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 text-sm font-bold text-[#1E2A8A]">
                {activeFormOutlet || '-'}
              </div>
            )}
          </div>

          {/* 2. TEMUAN (MULTI-ITEM PER KATEGORI) */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                2. Temuan <span className="text-[#FF4D2E]">*</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-400">
                Setiap temuan dapat ditambahkan lebih dari satu
              </span>
            </div>

            {editingItem ? (
              <div className="space-y-2.5">
                {drafts.map((row, idx) => renderDraftRowCard(row, idx))}
              </div>
            ) : (
              <div className="space-y-3">
                {OPERATIONAL_ISSUE_KATEGORI_OPTIONS.map((kat) => {
                  const meta = getOperationalIssueKategoriMeta(kat);
                  const katRows = drafts.filter((r) => r.kategori === kat);
                  return (
                    <div
                      key={`kat-block-${kat}`}
                      className={`rounded-2xl border ${meta.borderClass} ${meta.headerBgClass} p-3`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`h-2 w-2 rounded-full ${meta.dotColor}`} />
                            <span className={`text-xs font-black tracking-wide uppercase ${meta.accentTextClass}`}>
                              {meta.label}
                            </span>
                            <span className="rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-slate-700">
                              {katRows.length}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                            {meta.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddDraftRow(kat)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-slate-800 shadow-2xs transition-colors hover:border-[#1E2A8A] hover:text-[#1E2A8A] whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Tambah {meta.shortLabel}
                        </button>
                      </div>

                      {katRows.length > 0 && (
                        <div className="mt-2.5 space-y-2.5">
                          {katRows.map((row, idx) => renderDraftRowCard(row, idx))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary Submit Button */}
          <button
            type="submit"
            className="mt-4 flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold tracking-wide text-white shadow-sm transition-all hover:bg-[#17206B] active:scale-[0.99] whitespace-nowrap"
          >
            {editingItem ? <Save className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            <span>
              {editingItem ? 'SIMPAN PERUBAHAN' : `SUBMIT TEMUAN (${drafts.length})`}
            </span>
          </button>

          {editingItem && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormNotice(null);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
              <span>BATAL EDIT</span>
            </button>
          )}

          {/* Divider "atau" */}
          <div className="relative my-2 flex items-center justify-center">
            <div className="w-full border-t border-slate-200" />
            <span className="bg-white px-2.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              atau
            </span>
            <div className="w-full border-t border-slate-200" />
          </div>

          {/* Secondary Action Button */}
          <button
            type="button"
            onClick={() => setInnerTab('report')}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-4 py-2.5 text-sm font-extrabold tracking-wide text-[#1E2A8A] transition-all hover:border-[#3B5BDB] hover:bg-indigo-100 active:scale-[0.99] whitespace-nowrap"
          >
            <FileText className="h-4 w-4 text-[#1E2A8A]" />
            <span>LIHAT LAPORAN ({allItems.length})</span>
          </button>
        </form>

        <div className="mt-4 border-t border-dashed border-slate-200 pt-3.5 text-xs text-slate-400">
          Pelanggaran SOS dengan point sama otomatis direkap per staff setiap bulan
        </div>
      </div>
    </div>
  );

  // --- REPORT VIEW ---
  const renderKategoriTable = (kat: OperationalIssueKategori) => {
    const meta = getOperationalIssueKategoriMeta(kat);
    const rows = itemsByKategori[kat];
    const openCnt = rows.filter((r) => r.status === 'Open').length;
    const closedCnt = rows.length - openCnt;

    return (
      <section
        key={`sec-${kat}`}
        className={`overflow-hidden rounded-2xl border ${meta.borderClass} bg-white shadow-xs`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b ${meta.borderClass} ${meta.headerBgClass} px-4 py-3`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${meta.dotColor}`} />
            <h3 className={`text-sm font-black tracking-wide uppercase ${meta.accentTextClass}`}>
              Kategori: {meta.label}
            </h3>
            <span className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-extrabold text-slate-700">
              {rows.length} Temuan
            </span>
            <span className="text-[11px] font-bold text-rose-700">Open: {openCnt}</span>
            <span className="text-[11px] font-bold text-emerald-700">Closed: {closedCnt}</span>
          </div>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() => handleCopyWa(kat)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                copiedKey === kat
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              {copiedKey === kat ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedKey === kat ? 'WA Tersalin' : `Copy WA ${meta.shortLabel}`}
            </button>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs font-medium text-slate-400">
            Belum ada temuan kategori <b>{meta.shortLabel}</b> pada filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                  <th className="px-3 py-2.5 text-center">No</th>
                  <th className="px-3 py-2.5 text-left">Tanggal</th>
                  {isAllOutlets && <th className="px-3 py-2.5 text-left">Outlet</th>}
                  {kat === 'SOS' && <th className="px-3 py-2.5 text-left">Nama Staff</th>}
                  <th className="px-3 py-2.5 text-left">
                    {kat === 'SOS' ? 'Point Pelanggaran SOS' : 'Point / Temuan'}
                  </th>
                  {kat === 'SOS' && (
                    <th className="px-3 py-2.5 text-center">Jumlah / Bulan</th>
                  )}
                  <th className="px-3 py-2.5 text-left">
                    {kat === 'SOS' ? 'Catatan SOS' : 'Keterangan'}
                  </th>
                  <th className="px-3 py-2.5 text-left">Action Plan</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  {editable && <th className="px-3 py-2.5 text-center">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((item, idx) => {
                  const sosRepeatCount =
                    kat === 'SOS'
                      ? (sosCountMap.get(
                          getSosViolationGroupKey({
                            outlet: item.outlet,
                            tanggal: item.tanggal,
                            staffName: (item.staffName || '').trim() || 'Tidak Diketahui',
                            pointTemuan: (item.pointTemuan || '').trim() || '-',
                          }),
                        ) ?? 1)
                      : 0;

                  return (
                    <tr key={item.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap tabular-nums">
                        {item.tanggal}
                      </td>
                      {isAllOutlets && (
                        <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          {item.outlet}
                        </td>
                      )}
                      {kat === 'SOS' && (
                        <td className="px-3 py-2.5 font-extrabold text-[#1E2A8A] whitespace-nowrap">
                          {item.staffName || '-'}
                        </td>
                      )}
                      <td className="max-w-[230px] px-3 py-2.5 font-bold text-slate-900 whitespace-pre-wrap">
                        {item.pointTemuan}
                      </td>
                      {kat === 'SOS' && (
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-black tabular-nums ${
                              sosRepeatCount >= 2
                                ? 'border-rose-300 bg-rose-100 text-rose-800'
                                : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {sosRepeatCount}×
                          </span>
                        </td>
                      )}
                      <td className="max-w-[220px] px-3 py-2.5 text-slate-600 whitespace-pre-wrap">
                        {item.deskripsi || '-'}
                      </td>
                      <td className="max-w-[220px] px-3 py-2.5 text-slate-700 whitespace-pre-wrap">
                        {item.actionPlan || (
                          editable ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActionPlanTarget(item);
                                setActionPlanDraft(item.actionPlan ?? '');
                              }}
                              className="text-[11px] font-bold text-[#3B5BDB] hover:underline"
                            >
                              + Isi Action Plan
                            </button>
                          ) : (
                            '-'
                          )
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        {editable ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(item)}
                            title="Klik untuk ubah status Open / Closed"
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold transition-opacity hover:opacity-80 ${getOperationalIssueStatusBadgeClasses(
                              item.status,
                            )}`}
                          >
                            {item.status}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getOperationalIssueStatusBadgeClasses(
                              item.status,
                            )}`}
                          >
                            {item.status}
                          </span>
                        )}
                      </td>
                      {editable && (
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="rounded-md bg-rose-600 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-rose-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(item)}
                                title="Edit temuan"
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-[#3B5BDB] hover:text-[#3B5BDB]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                title="Hapus temuan"
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  };

  const renderReportView = () => (
    <div className="space-y-4">
      {reportNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{reportNotice}</span>
          </div>
          <div className="flex items-center gap-2">
            {editable && (
              <button
                type="button"
                onClick={() => {
                  setReportNotice(null);
                  setInnerTab('input');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-100"
              >
                <Plus className="h-3 w-3" />
                Input Lagi
              </button>
            )}
            <button
              type="button"
              onClick={() => setReportNotice(null)}
              aria-label="Tutup notifikasi"
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {hiddenByDateRangeCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Ada {hiddenByDateRangeCount} data Operational Issue di luar filter tanggal aktif (
              {formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBypassDateRange(true)}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
          >
            Tampilkan Semua Tanggal
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
            Total Temuan
          </p>
          <p className="mt-1 font-mono text-xl font-black text-[#1E2A8A] tabular-nums">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
            Open: {summary.open} · Closed: {summary.closed}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            SOS
          </p>
          <p className="mt-1 font-mono text-xl font-black text-rose-700 tabular-nums">
            {summary.sos}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-rose-600/80">
            {summary.sosRepeatGroups} berulang (≥2×/bln)
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-amber-700 uppercase">
            SPK 3
          </p>
          <p className="mt-1 font-mono text-xl font-black text-amber-800 tabular-nums">
            {summary.spk3}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-amber-700/80">Temuan SPK 3</p>
        </div>
        <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-orange-700 uppercase">
            DEFECT
          </p>
          <p className="mt-1 font-mono text-xl font-black text-orange-700 tabular-nums">
            {summary.defect}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-orange-600/80">Kerusakan / cacat</p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-indigo-700 uppercase">
            PROJECT
          </p>
          <p className="mt-1 font-mono text-xl font-black text-[#1E2A8A] tabular-nums">
            {summary.project}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-indigo-600/80">Progres project</p>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari staff, point temuan, keterangan..."
            className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] pr-3 pl-9 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="month"
            aria-label="Filter bulan operational issue"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 font-mono text-xs font-bold text-slate-800 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
          />
          {monthFilter && (
            <button
              type="button"
              onClick={() => setMonthFilter('')}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
            >
              Reset Bulan
            </button>
          )}
        </div>
        <select
          aria-label="Filter kategori operational issue"
          value={kategoriFilter}
          onChange={(e) =>
            setKategoriFilter(e.target.value as 'ALL' | OperationalIssueKategori)
          }
          className="min-h-[38px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 text-xs font-bold text-slate-800 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
        >
          <option value="ALL">Semua Kategori</option>
          {OPERATIONAL_ISSUE_KATEGORI_OPTIONS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter status operational issue"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'ALL' | OperationalIssueStatus)
          }
          className="min-h-[38px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-2.5 text-xs font-bold text-slate-800 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
        >
          <option value="ALL">Semua Status</option>
          <option value="Open">Open</option>
          <option value="Closed">Closed</option>
        </select>
        <button
          type="button"
          disabled={filteredItems.length === 0}
          onClick={() => handleCopyWa()}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
            copiedKey === 'ALL'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
              : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50'
          }`}
        >
          {copiedKey === 'ALL' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedKey === 'ALL' ? 'WA Tersalin' : 'Copy WA'}
        </button>
        <button
          type="button"
          disabled={filteredItems.length === 0}
          onClick={handleDownloadPdf}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[11px] font-extrabold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
        >
          <FileDown className="h-3.5 w-3.5" />
          Download PDF
        </button>
        {editable && (
          <button
            type="button"
            onClick={() => setInnerTab('input')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-3 text-[11px] font-extrabold text-white transition-colors hover:bg-[#17206B] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Input Temuan
          </button>
        )}
      </div>

      {/* Rekap Pelanggaran SOS Per Staff & Point (Periode Bulan) */}
      {(kategoriFilter === 'ALL' || kategoriFilter === 'SOS') && (
        <section className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-black tracking-wide text-rose-800 uppercase">
                <AlertTriangle className="h-4 w-4" />
                Rekap Pelanggaran SOS Per Staff (Point Sama / Bulan)
              </h3>
              <p className="mt-0.5 text-[11px] font-medium text-rose-700/80">
                Menghitung berapa kali setiap staff melakukan pelanggaran SOS dengan point yang sama pada periode bulan tersebut
              </p>
            </div>
            <span className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-rose-700">
              {sosMonthlyRecap.length} Kombinasi · {summary.sosRepeatGroups} Berulang (≥2×)
            </span>
          </div>

          {sosMonthlyRecap.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs font-medium text-slate-400">
              Belum ada data pelanggaran SOS pada periode ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                    <th className="px-3 py-2.5 text-center">No</th>
                    <th className="px-3 py-2.5 text-left">Periode Bulan</th>
                    {isAllOutlets && <th className="px-3 py-2.5 text-left">Outlet</th>}
                    <th className="px-3 py-2.5 text-left">Nama Staff</th>
                    <th className="px-3 py-2.5 text-left">Point Pelanggaran SOS</th>
                    <th className="px-3 py-2.5 text-center">Jumlah Pelanggaran</th>
                    <th className="px-3 py-2.5 text-left">Tanggal Kejadian</th>
                    <th className="px-3 py-2.5 text-left">Catatan SOS</th>
                    <th className="px-3 py-2.5 text-center">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sosMonthlyRecap.map((row, idx) => {
                    const notedItems = row.items.filter((it) => Boolean(it.deskripsi?.trim()));
                    return (
                    <tr
                      key={row.key}
                      className={row.count >= 2 ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                        {row.monthLabel}
                      </td>
                      {isAllOutlets && (
                        <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          {row.outlet}
                        </td>
                      )}
                      <td className="px-3 py-2.5 font-extrabold text-[#1E2A8A] whitespace-nowrap">
                        {row.staffName}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-900">
                        {row.pointTemuan}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2.5 py-0.5 font-mono text-xs font-black tabular-nums ${
                            row.count >= 3
                              ? 'border-rose-400 bg-rose-600 text-white'
                              : row.count === 2
                                ? 'border-rose-300 bg-rose-100 text-rose-800'
                                : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.count}×
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                        {row.dates.join(', ')}
                      </td>
                      <td className="max-w-[240px] px-3 py-2.5 text-[11px] text-slate-600">
                        {notedItems.length > 0 ? (
                          <ul className="space-y-1">
                            {notedItems.map((it) => (
                              <li key={it.id} className="leading-snug whitespace-pre-wrap">
                                <span className="font-mono text-[10px] font-bold text-slate-400">
                                  {it.tanggal}:
                                </span>{' '}
                                {it.deskripsi}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        {row.count >= 2 ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            Berulang
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            1 Kali
                          </span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Separated Report Tables Per Category */}
      <div className="space-y-4">
        {OPERATIONAL_ISSUE_KATEGORI_OPTIONS.filter((kat) =>
          kategoriFilter === 'ALL' ? true : kat === kategoriFilter,
        ).map((kat) => renderKategoriTable(kat))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Switcher when editable */}
      {editable && (
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setInnerTab('input')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              innerTab === 'input'
                ? 'bg-[#1E2A8A] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Input Form
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('report')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              innerTab === 'report'
                ? 'bg-[#1E2A8A] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Laporan ({allItems.length})
          </button>
        </div>
      )}

      {innerTab === 'input' && editable ? renderInputView() : renderReportView()}

      {/* Action Plan Modal */}
      {actionPlanTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveActionPlan}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#1E2A8A] uppercase">
                  Isi Action Plan
                </h3>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {actionPlanTarget.kategori}
                  {actionPlanTarget.staffName ? ` · ${actionPlanTarget.staffName}` : ''} —{' '}
                  {actionPlanTarget.pointTemuan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionPlanTarget(null);
                  setActionPlanDraft('');
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={actionPlanDraft}
              onChange={(e) => setActionPlanDraft(e.target.value)}
              placeholder="Tuliskan tindakan perbaikan atau follow-up..."
              className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-3 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setActionPlanTarget(null);
                  setActionPlanDraft('');
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#17206B]"
              >
                <Save className="h-3.5 w-3.5" />
                Simpan Action Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
