import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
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
import { getManpowerLeaderOptions } from '../utils/lostFound';
import {
  MANAGER_TABLE_VISIT_UPDATED_EVENT,
  TABLE_VISIT_JENIS_OPTIONS,
  addManagerTableVisitItem,
  buildManagerTableVisitWaText,
  deleteManagerTableVisitItem,
  formatTableVisitDateID,
  getManagerTableVisitMissingFields,
  getTableVisitJenisBadgeClasses,
  getTableVisitJenisButtonActiveClasses,
  getTableVisitJenisDisplayLabel,
  groupManagerTableVisitsByDate,
  loadManagerTableVisitItems,
  loadManagerTableVisitItemsForOutlets,
  updateManagerTableVisitItem,
  validateManagerTableVisitItem,
  type ManagerTableVisitItem,
  type TableVisitJenis,
} from '../utils/managerTableVisit';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
import {
  TABLE_CAPACITY_UPDATED_EVENT,
  getAllOutletTables,
  loadTableCapacity,
} from '../utils/tableCapacity';
import { getManpowerStaffOptions } from './ManpowerTableSection';

interface ManagerTableVisitSectionProps {
  outlet: string;
  date?: string;
  mode: 'input' | 'report';
  editable?: boolean;
  dateRange?: ReportDateRange | null;
  onDataChange?: () => void;
}

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getDefaultStatusForJenis(jenis: TableVisitJenis): string {
  if (jenis === 'Complaint') return 'Perlu Follow-Up';
  if (jenis === 'Masukan') return 'Biasa / Netral';
  return 'Puas';
}

const OTHER_TABLE_OPTION_VALUE = '__OTHER__';

export function ManagerTableVisitSection({
  outlet,
  date,
  mode,
  editable = true,
  dateRange = null,
  onDataChange,
}: ManagerTableVisitSectionProps) {
  const normalizedOutlet = outlet.trim();
  const isAllOutlets = !normalizedOutlet || normalizedOutlet === 'ALL';
  const defaultDate = (date || '').trim() || getTodayDateISO();

  const inputDateRef = useRef<HTMLInputElement>(null);
  const reportDateRef = useRef<HTMLInputElement>(null);
  const customTableInputRef = useRef<HTMLInputElement>(null);

  const [revision, setRevision] = useState(0);
  const [innerTab, setInnerTab] = useState<'input' | 'report'>(
    mode === 'input' && editable ? 'input' : 'report',
  );

  // Input form state (5 fields matching Login-style card)
  const [selectedFormOutlet, setSelectedFormOutlet] = useState<string>(
    isAllOutlets ? '' : normalizedOutlet,
  );
  const [tanggal, setTanggal] = useState(defaultDate);
  const [nomorTable, setNomorTable] = useState('');
  const [manualTableMode, setManualTableMode] = useState(false);
  const [handleBy, setHandleBy] = useState('');
  const [staffOrder, setStaffOrder] = useState('');
  const [manualStaffOrderMode, setManualStaffOrderMode] = useState(false);
  const [waktu, setWaktu] = useState<string>(() => getCurrentTimeHHMM());
  const [jenis, setJenis] = useState<TableVisitJenis>('Comment');
  const [detailKeluhan, setDetailKeluhan] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [statusTamu, setStatusTamu] = useState('');

  const [editingItem, setEditingItem] = useState<{
    id: string;
    outlet: string;
  } | null>(null);
  const [formNotice, setFormNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  // Report filter & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [jenisFilter, setJenisFilter] = useState<'ALL' | TableVisitJenis>('ALL');
  const [reportDateFilter, setReportDateFilter] = useState('');
  const [bypassDateRange, setBypassDateRange] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedDateKey, setCopiedDateKey] = useState<string | null>(null);
  const [actionPlanTarget, setActionPlanTarget] =
    useState<ManagerTableVisitItem | null>(null);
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
    window.addEventListener(MANAGER_TABLE_VISIT_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener(TABLE_CAPACITY_UPDATED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(MANAGER_TABLE_VISIT_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
      window.removeEventListener('manpower-updated', bump);
      window.removeEventListener(TABLE_CAPACITY_UPDATED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, [reload]);

  const activeFormOutlet =
    editingItem?.outlet || (isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet);

  const manpowerStaff = useMemo(() => {
    void revision;
    return activeFormOutlet ? getManpowerStaffOptions(activeFormOutlet) : [];
  }, [activeFormOutlet, revision]);

  // STRICTLY ONLY role Leader (Leader / SPV / Captain / Manager / etc.)
  const onlyLeaderOptions = useMemo(() => {
    void revision;
    return activeFormOutlet ? getManpowerLeaderOptions(activeFormOutlet).leaders : [];
  }, [activeFormOutlet, revision]);

  const targetOutlets = useMemo(
    () => (isAllOutlets ? [...OUTLETS] : [normalizedOutlet]),
    [isAllOutlets, normalizedOutlet],
  );

  const allItems = useMemo(() => {
    void revision;
    return isAllOutlets
      ? loadManagerTableVisitItemsForOutlets(targetOutlets)
      : loadManagerTableVisitItems(normalizedOutlet);
  }, [isAllOutlets, targetOutlets, normalizedOutlet, revision]);

  // Submitted items specifically for the active form outlet (used to count & offer re-selectable table chips)
  const formOutletItems = useMemo(() => {
    void revision;
    return activeFormOutlet ? loadManagerTableVisitItems(activeFormOutlet) : [];
  }, [activeFormOutlet, revision]);

  const submittedTableCounts = useMemo(() => {
    const map = new Map<string, { label: string; count: number; totalCount: number }>();
    for (const it of formOutletItems) {
      const clean = (it.nomorTable || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const prev = map.get(key);
      const isSameDate = it.tanggal === tanggal;
      if (prev) {
        prev.totalCount += 1;
        if (isSameDate) prev.count += 1;
      } else {
        map.set(key, {
          label: clean,
          count: isSameDate ? 1 : 0,
          totalCount: 1,
        });
      }
    }
    return map;
  }, [formOutletItems, tanggal]);

  // Always include EVERY outlet table + any previously submitted custom table (never locked or removed)
  const selectableTableOptions = useMemo(() => {
    void revision;
    const baseTables = activeFormOutlet
      ? getAllOutletTables(loadTableCapacity(activeFormOutlet))
      : getAllOutletTables(null);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of baseTables) {
      const low = t.trim().toLowerCase();
      if (!low || seen.has(low)) continue;
      seen.add(low);
      out.push(t.trim());
    }
    for (const info of submittedTableCounts.values()) {
      const low = info.label.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      out.push(info.label);
    }
    return out;
  }, [activeFormOutlet, submittedTableCounts, revision]);

  // Previously submitted table numbers shown as 1-tap re-selectable chips
  const previouslySubmittedTables = useMemo(() => {
    const list = Array.from(submittedTableCounts.values());
    list.sort((a, b) => b.count - a.count || b.totalCount - a.totalCount || a.label.localeCompare(b.label));
    return list.slice(0, 12);
  }, [submittedTableCounts]);

  const selectedTableHistory = useMemo(() => {
    const key = nomorTable.trim().toLowerCase();
    if (!key) return null;
    return submittedTableCounts.get(key) ?? null;
  }, [nomorTable, submittedTableCounts]);

  const otherOutletsWithData = useMemo(() => {
    void revision;
    if (isAllOutlets || allItems.length > 0) return [] as Array<{ outlet: string; count: number }>;
    const summary: Array<{ outlet: string; count: number }> = [];
    for (const outName of OUTLETS) {
      if (outName === normalizedOutlet) continue;
      const cnt = loadManagerTableVisitItems(outName).length;
      if (cnt > 0) summary.push({ outlet: outName, count: cnt });
    }
    return summary;
  }, [isAllOutlets, allItems.length, normalizedOutlet, revision]);

  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const isDateRangeApplied = hasDateRange && !bypassDateRange && !reportDateFilter;

  const hiddenByDateRangeCount = useMemo(() => {
    if (!isDateRangeApplied) return 0;
    return allItems.filter((it) => !matchesReportDateRange(it.tanggal, dateRange)).length;
  }, [isDateRangeApplied, allItems, dateRange]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((it) => {
      if (reportDateFilter && it.tanggal !== reportDateFilter) {
        return false;
      }
      if (isDateRangeApplied && !matchesReportDateRange(it.tanggal, dateRange)) {
        return false;
      }
      if (jenisFilter !== 'ALL' && it.jenis !== jenisFilter) return false;
      if (!q) return true;
      const hay = `${it.outlet} ${it.tanggal} ${it.waktu} ${it.nomorTable} ${it.jenis} ${it.detailKeluhan} ${it.handleBy} ${it.staffOrder ?? ''} ${it.picLeader} ${it.actionPlan}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, reportDateFilter, isDateRangeApplied, dateRange, jenisFilter, searchQuery]);

  const dayGroups = useMemo(
    () => groupManagerTableVisitsByDate(filteredItems),
    [filteredItems],
  );

  const summary = useMemo(() => {
    let complaint = 0;
    let masukan = 0;
    let comment = 0;
    let validated = 0;
    for (const it of filteredItems) {
      if (it.jenis === 'Complaint') complaint += 1;
      else if (it.jenis === 'Masukan') masukan += 1;
      else comment += 1;
      if (it.validated) validated += 1;
    }
    return {
      total: filteredItems.length,
      complaint,
      masukan,
      comment,
      validated,
      draft: filteredItems.length - validated,
      days: dayGroups.length,
    };
  }, [filteredItems, dayGroups.length]);

  const openDatePicker = (ref: React.RefObject<HTMLInputElement | null>) => {
    const el = ref.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
        return;
      }
    } catch {
      // Fallback below for browsers restricting showPicker
    }
    el.focus();
    el.click();
  };

  const resetForm = (keepDate?: string) => {
    setTanggal(keepDate || (date || '').trim() || getTodayDateISO());
    setNomorTable('');
    setManualTableMode(false);
    setHandleBy('');
    setStaffOrder('');
    setManualStaffOrderMode(false);
    setWaktu(getCurrentTimeHHMM());
    setJenis('Comment');
    setDetailKeluhan('');
    setActionPlan('');
    setStatusTamu('');
    setEditingItem(null);
  };

  const handleStartEdit = (item: ManagerTableVisitItem) => {
    setEditingItem({ id: item.id, outlet: item.outlet });
    setTanggal(item.tanggal);
    setNomorTable(item.nomorTable);
    setManualTableMode(false);
    setHandleBy(item.handleBy || item.picLeader || '');
    setStaffOrder(item.staffOrder ?? '');
    setManualStaffOrderMode(false);
    setWaktu(item.waktu || getCurrentTimeHHMM());
    setJenis(item.jenis);
    setDetailKeluhan(item.detailKeluhan);
    setActionPlan(item.actionPlan);
    setStatusTamu(item.statusTamu ?? '');
    setFormNotice(null);
    setReportNotice(null);
    setInnerTab('input');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickValidateRow = (item: ManagerTableVisitItem) => {
    const missing = getManagerTableVisitMissingFields(item);
    if (missing.length > 0) {
      handleStartEdit(item);
      setFormNotice({
        tone: 'error',
        text: `Lengkapi field berikut: ${missing.join(', ')}.`,
      });
      return;
    }
    const ok = validateManagerTableVisitItem(item.outlet, item.id);
    if (ok) {
      setLastSavedId(item.id);
      setReportNotice(
        `Validasi selesai — Table ${item.nomorTable} (${getTableVisitJenisDisplayLabel(item.jenis)}) tervalidasi.`,
      );
      reload();
      onDataChange?.();
    }
  };

  const ensureDateVisibleInReport = (savedDate: string) => {
    if (reportDateFilter && reportDateFilter !== savedDate) {
      setReportDateFilter('');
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
    const cleanTable = nomorTable.trim();
    const cleanLeader = handleBy.trim();
    const cleanStaffOrder = staffOrder.trim();
    const cleanWaktu = waktu.trim();
    const cleanHasil = detailKeluhan.trim();
    const resolvedStatus = statusTamu.trim() || getDefaultStatusForJenis(jenis);

    const missing = getManagerTableVisitMissingFields({
      outlet: targetOutlet,
      tanggal: cleanTanggal,
      nomorTable: cleanTable,
      handleBy: cleanLeader,
      staffOrder: cleanStaffOrder,
      waktu: cleanWaktu,
      detailKeluhan: cleanHasil,
      jenis,
    });

    if (missing.length > 0) {
      setFormNotice({
        tone: 'error',
        text: `Lengkapi data berikut: ${missing.join(', ')}.`,
      });
      return;
    }

    if (editingItem) {
      const ok = updateManagerTableVisitItem(editingItem.outlet, editingItem.id, {
        tanggal: cleanTanggal,
        waktu: cleanWaktu,
        nomorTable: cleanTable,
        jenis,
        detailKeluhan: cleanHasil,
        handleBy: cleanLeader,
        staffOrder: cleanStaffOrder,
        picLeader: cleanLeader,
        actionPlan: actionPlan.trim(),
        statusTamu: resolvedStatus,
        validated: true,
      });
      if (ok) {
        setLastSavedId(editingItem.id);
        setFormNotice(null);
        setReportNotice(
          `Perubahan disimpan — Table ${cleanTable} (${formatTableVisitDateID(cleanTanggal)}).`,
        );
        ensureDateVisibleInReport(cleanTanggal);
        resetForm(cleanTanggal);
        reload();
        setInnerTab('report');
        onDataChange?.();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setFormNotice({
          tone: 'error',
          text: 'Gagal memperbarui data Table Visit.',
        });
      }
      return;
    }

    const saved = addManagerTableVisitItem(targetOutlet, {
      tanggal: cleanTanggal,
      waktu: cleanWaktu,
      nomorTable: cleanTable,
      jenis,
      detailKeluhan: cleanHasil,
      handleBy: cleanLeader,
      staffOrder: cleanStaffOrder,
      picLeader: cleanLeader,
      actionPlan: actionPlan.trim(),
      statusTamu: resolvedStatus,
      validated: true,
    });

    if (!saved) {
      setFormNotice({
        tone: 'error',
        text: 'Gagal menyimpan data Table Visit. Pastikan Nama Outlet sudah dipilih.',
      });
      return;
    }

    setLastSavedId(saved.id);
    ensureDateVisibleInReport(saved.tanggal);
    resetForm(saved.tanggal);
    reload();
    onDataChange?.();
    setFormNotice({
      tone: 'success',
      text: `Table ${saved.nomorTable} berhasil disubmit! Nomor meja ${saved.nomorTable} tetap bisa dipilih kembali.`,
    });
  };

  const handleDelete = (item: ManagerTableVisitItem) => {
    deleteManagerTableVisitItem(item.outlet, item.id);
    setConfirmDeleteId(null);
    if (editingItem?.id === item.id) {
      resetForm();
    }
    if (lastSavedId === item.id) {
      setLastSavedId(null);
    }
    reload();
    onDataChange?.();
  };

  const handleOpenActionPlan = (item: ManagerTableVisitItem) => {
    setActionPlanTarget(item);
    setActionPlanDraft(item.actionPlan ?? '');
  };

  const handleSaveActionPlan = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!actionPlanTarget) return;
    const trimmed = actionPlanDraft.trim();
    const ok = updateManagerTableVisitItem(
      actionPlanTarget.outlet,
      actionPlanTarget.id,
      {
        tanggal: actionPlanTarget.tanggal,
        waktu: actionPlanTarget.waktu,
        nomorTable: actionPlanTarget.nomorTable,
        jenis: actionPlanTarget.jenis,
        detailKeluhan: actionPlanTarget.detailKeluhan,
        handleBy: actionPlanTarget.handleBy,
        staffOrder: actionPlanTarget.staffOrder,
        picLeader: actionPlanTarget.picLeader,
        actionPlan: trimmed,
        statusTamu: actionPlanTarget.statusTamu,
        validated: actionPlanTarget.validated,
      },
    );
    if (ok) {
      setLastSavedId(actionPlanTarget.id);
      setReportNotice(
        trimmed
          ? `Action Plan untuk Table ${actionPlanTarget.nomorTable} berhasil disimpan.`
          : `Action Plan untuk Table ${actionPlanTarget.nomorTable} dikosongkan.`,
      );
      reload();
      onDataChange?.();
    }
    setActionPlanTarget(null);
    setActionPlanDraft('');
  };

  // --- LOGIN-STYLE INPUT VIEW ---
  const renderInputView = () => (
    <div className="flex min-h-[640px] items-center justify-center rounded-[26px] bg-gradient-to-b from-[#1E2A8A] to-[#3B5BDB] p-4 shadow-[0_12px_36px_rgba(30,42,138,0.22)] sm:p-8">
      <div className="w-full max-w-[440px] rounded-[22px] bg-white px-6 py-7 text-center shadow-[0_10px_30px_rgba(0,0,0,0.2)] sm:px-7">
        {/* Centered Badge Icon (matches LoginView) */}
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#1E2A8A]">
          <ClipboardCheck className="h-6 w-6 text-[#3B5BDB]" />
        </div>

        {/* Title & Subtitle (matches LoginView) */}
        <h1 className="text-[26px] font-black leading-tight tracking-tight text-[#1E2A8A]">
          TABLE <span className="text-[#3B5BDB]">VISIT</span>
        </h1>
        <p className="mt-1 text-[13px] font-medium text-slate-500">
          {editingItem
            ? `Mode Edit · ${editingItem.outlet}`
            : activeFormOutlet
              ? `Manager Table Visit · ${activeFormOutlet}`
              : 'Pilih outlet & lengkapi form kunjungan meja'}
        </p>

        {/* Compact Date Switcher Pill */}
        <div className="relative mt-3 mb-5 flex justify-center">
          <button
            type="button"
            onClick={() => openDatePicker(inputDateRef)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3 py-1.5 text-[11px] font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#3B5BDB]" />
            <span>{tanggal ? formatTableVisitDateID(tanggal) : 'Pilih Tanggal'}</span>
          </button>
          <input
            ref={inputDateRef}
            id="mtv-tanggal"
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            tabIndex={-1}
            aria-label="Tanggal kunjungan table visit"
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

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5 text-left">
          {/* Optional Outlet selector when in Semua Outlet mode */}
          {isAllOutlets && !editingItem && (
            <div>
              <label
                htmlFor="mtv-outlet-select"
                className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                0. Nama Outlet <span className="text-[#FF4D2E]">*</span>
              </label>
              <select
                id="mtv-outlet-select"
                value={selectedFormOutlet}
                onChange={(e) => {
                  setSelectedFormOutlet(e.target.value);
                  setHandleBy('');
                  setStaffOrder('');
                  setNomorTable('');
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
            </div>
          )}

          {/* 1. NOMOR TABLE YANG DI VISIT (always re-selectable even after submit) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="mtv-table"
                className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                1. Nomor Table Yang Di Visit <span className="text-[#FF4D2E]">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setManualTableMode((v) => {
                    const next = !v;
                    if (next) {
                      setNomorTable('');
                      window.setTimeout(() => customTableInputRef.current?.focus(), 0);
                    }
                    return next;
                  });
                }}
                className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
              >
                {manualTableMode ? 'Pilih dari daftar' : '+ Other Number Table'}
              </button>
            </div>

            <select
              id="mtv-table"
              value={manualTableMode ? OTHER_TABLE_OPTION_VALUE : nomorTable}
              onChange={(e) => {
                const val = e.target.value;
                if (val === OTHER_TABLE_OPTION_VALUE) {
                  setManualTableMode(true);
                  setNomorTable('');
                  window.setTimeout(() => customTableInputRef.current?.focus(), 0);
                } else {
                  setManualTableMode(false);
                  setNomorTable(val);
                }
                if (formNotice?.tone === 'error') setFormNotice(null);
              }}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Nomor Table --</option>
              {selectableTableOptions.map((tbl) => {
                const info = submittedTableCounts.get(tbl.toLowerCase());
                const suffix =
                  info && info.count > 0
                    ? ` (Sudah visit ${info.count}× — bisa dipilih kembali)`
                    : info && info.totalCount > 0
                      ? ` (Pernah visit ${info.totalCount}×)`
                      : '';
                return (
                  <option key={`tbl-${tbl}`} value={tbl}>
                    {tbl}
                    {suffix}
                  </option>
                );
              })}
              {!manualTableMode &&
                nomorTable &&
                !selectableTableOptions.some(
                  (t) => t.toLowerCase() === nomorTable.trim().toLowerCase(),
                ) && <option value={nomorTable}>{nomorTable}</option>}
              <option value={OTHER_TABLE_OPTION_VALUE}>
                Other Number Table (Ketik Nomor Lain)
              </option>
            </select>

            {manualTableMode && (
              <div className="mt-2">
                <input
                  ref={customTableInputRef}
                  id="mtv-table-other"
                  type="text"
                  maxLength={32}
                  value={nomorTable}
                  onChange={(e) => {
                    setNomorTable(e.target.value);
                    if (formNotice?.tone === 'error') setFormNotice(null);
                  }}
                  placeholder="Ketik nomor table lain (contoh: T45 / VIP 3 / Outdoor 1)"
                  className="min-h-[48px] w-full rounded-xl border border-[#3B5BDB]/50 bg-[#EEF2FF]/60 p-[13px] text-sm font-bold text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[10px] font-medium text-slate-500">
                  Nomor meja baru ini otomatis tersimpan &amp; muncul di pilihan setelah disubmit.
                </p>
              </div>
            )}

            {/* Quick re-select chips for tables already submitted */}
            {previouslySubmittedTables.length > 0 && (
              <div className="mt-1.5">
                <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                  Pilih kembali meja yang sudah disubmit:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {previouslySubmittedTables.map((info) => {
                    const active =
                      nomorTable.trim().toLowerCase() === info.label.toLowerCase();
                    return (
                      <button
                        key={`prev-tbl-${info.label}`}
                        type="button"
                        onClick={() => {
                          setNomorTable(info.label);
                          setManualTableMode(false);
                          if (formNotice?.tone === 'error') setFormNotice(null);
                        }}
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition-colors ${
                          active
                            ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                            : 'border-indigo-200 bg-[#EEF2FF] text-[#1E2A8A] hover:bg-indigo-100'
                        }`}
                      >
                        {info.label}
                        {info.count > 0 ? ` (${info.count}×)` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedTableHistory && (
              <p className="mt-1 text-[10px] font-semibold text-indigo-700">
                Meja <b>{selectedTableHistory.label}</b> sudah tercatat{' '}
                {selectedTableHistory.count > 0
                  ? `${selectedTableHistory.count}× di tanggal ini`
                  : `${selectedTableHistory.totalCount}× sebelumnya`}{' '}
                — tetap bisa dipilih &amp; disubmit kembali.
              </p>
            )}
          </div>

          {/* 2. NAMA STAFF (ONLY PILIHAN NAMA DI ROLE LEADER) */}
          <div>
            <label
              htmlFor="mtv-handle"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              2. Nama Staff <span className="text-[#3B5BDB]">(Role Leader)</span>{' '}
              <span className="text-[#FF4D2E]">*</span>
            </label>
            {!activeFormOutlet ? (
              <div className="flex min-h-[48px] w-full items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 text-xs font-medium text-slate-400">
                Pilih Outlet agar daftar Leader muncul...
              </div>
            ) : onlyLeaderOptions.length > 0 ? (
              <select
                id="mtv-handle"
                value={handleBy}
                onChange={(e) => {
                  setHandleBy(e.target.value);
                  if (formNotice?.tone === 'error') setFormNotice(null);
                }}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              >
                <option value="">-- Pilih Nama Leader --</option>
                {onlyLeaderOptions.map((s) => (
                  <option key={`ld-${s.department}-${s.name}`} value={s.name}>
                    {s.name}
                    {s.role ? ` — ${s.role}` : ''}
                  </option>
                ))}
                {handleBy &&
                  !onlyLeaderOptions.some(
                    (s) => s.name.toLowerCase() === handleBy.toLowerCase(),
                  ) && <option value={handleBy}>{handleBy}</option>}
              </select>
            ) : (
              <>
                <input
                  id="mtv-handle"
                  type="text"
                  value={handleBy}
                  onChange={(e) => {
                    setHandleBy(e.target.value);
                    if (formNotice?.tone === 'error') setFormNotice(null);
                  }}
                  placeholder="Ketik nama Leader / SPV / Manager"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[10px] font-medium text-amber-700">
                  Belum ada staff berjabatan Leader/SPV/Manager di Data Man Power {activeFormOutlet}.
                </p>
              </>
            )}
          </div>

          {/* 3. NAMA STAFF ORDER */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="mtv-staff-order"
                className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                3. Nama Staff Order <span className="text-[#FF4D2E]">*</span>
              </label>
              {activeFormOutlet && manpowerStaff.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setManualStaffOrderMode((v) => !v);
                    setStaffOrder('');
                  }}
                  className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
                >
                  {manualStaffOrderMode ? 'Pilih dari daftar' : 'Ketik manual'}
                </button>
              )}
            </div>
            {!activeFormOutlet ? (
              <div className="flex min-h-[48px] w-full items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 text-xs font-medium text-slate-400">
                Pilih Outlet agar daftar staff muncul...
              </div>
            ) : manpowerStaff.length > 0 && !manualStaffOrderMode ? (
              <select
                id="mtv-staff-order"
                value={staffOrder}
                onChange={(e) => {
                  setStaffOrder(e.target.value);
                  if (formNotice?.tone === 'error') setFormNotice(null);
                }}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              >
                <option value="">-- Pilih Nama Staff Order --</option>
                {manpowerStaff.map((s) => (
                  <option key={`so-${s.department}-${s.name}`} value={s.name}>
                    {s.name}
                    {s.role ? ` — ${s.role}` : ''}
                  </option>
                ))}
                {staffOrder &&
                  !manpowerStaff.some(
                    (s) => s.name.toLowerCase() === staffOrder.toLowerCase(),
                  ) && <option value={staffOrder}>{staffOrder}</option>}
              </select>
            ) : (
              <input
                id="mtv-staff-order"
                type="text"
                value={staffOrder}
                onChange={(e) => {
                  setStaffOrder(e.target.value);
                  if (formNotice?.tone === 'error') setFormNotice(null);
                }}
                placeholder="Ketik nama staff order"
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            )}
          </div>

          {/* 4. JAM ORDER */}
          <div>
            <label
              htmlFor="mtv-waktu"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              4. Jam Order <span className="text-[#FF4D2E]">*</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Clock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="mtv-waktu"
                  type="time"
                  value={waktu}
                  onChange={(e) => {
                    setWaktu(e.target.value);
                    if (formNotice?.tone === 'error') setFormNotice(null);
                  }}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-2.5 pr-3 pl-10 font-mono text-sm font-bold text-slate-900 tabular-nums transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setWaktu(getCurrentTimeHHMM())}
                className="min-h-[48px] shrink-0 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3.5 text-xs font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100 whitespace-nowrap"
              >
                Sekarang
              </button>
            </div>
          </div>

          {/* 5. HASIL VISIT */}
          <div>
            <label
              htmlFor="mtv-detail"
              className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              5. Hasil Visit <span className="text-[#FF4D2E]">*</span>
            </label>
            <div className="mb-2 grid grid-cols-3 gap-1.5">
              {TABLE_VISIT_JENIS_OPTIONS.map((opt) => {
                const active = jenis === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setJenis(opt)}
                    className={`min-h-[38px] rounded-xl border px-2 py-1.5 text-[11px] font-extrabold transition-all ${
                      active
                        ? getTableVisitJenisButtonActiveClasses(opt)
                        : 'border-slate-200 bg-[#F4F5F9] text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {getTableVisitJenisDisplayLabel(opt)}
                  </button>
                );
              })}
            </div>
            <textarea
              id="mtv-detail"
              rows={3}
              value={detailKeluhan}
              onChange={(e) => {
                setDetailKeluhan(e.target.value);
                if (formNotice?.tone === 'error') setFormNotice(null);
              }}
              placeholder="Tuliskan hasil visit meja (respon tamu, komentar, masukan, atau keluhan)..."
              className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-medium text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            />
            {jenis === 'Complaint' && (
              <div className="mt-2">
                <label
                  htmlFor="mtv-action"
                  className="mb-1 block text-[10px] font-bold tracking-wider text-rose-700 uppercase"
                >
                  Action Plan (Opsional)
                </label>
                <input
                  id="mtv-action"
                  type="text"
                  value={actionPlan}
                  onChange={(e) => setActionPlan(e.target.value)}
                  placeholder="Tindakan perbaikan / follow-up..."
                  className="min-h-[42px] w-full rounded-xl border border-rose-200 bg-rose-50/50 px-3 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-rose-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Primary Submit Button (matches LoginView) */}
          <button
            type="submit"
            className="mt-4 flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold tracking-wide text-white shadow-sm transition-all hover:bg-[#17206B] active:scale-[0.99] whitespace-nowrap"
          >
            {editingItem ? (
              <Save className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>{editingItem ? 'SIMPAN PERUBAHAN' : 'SUBMIT HASIL VISIT'}</span>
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

          {/* Divider "atau" (matches LoginView) */}
          <div className="relative my-2 flex items-center justify-center">
            <div className="w-full border-t border-slate-200" />
            <span className="bg-white px-2.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              atau
            </span>
            <div className="w-full border-t border-slate-200" />
          </div>

          {/* Secondary Action Button (matches LoginView Guest Button) */}
          <button
            type="button"
            onClick={() => setInnerTab('report')}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-4 py-2.5 text-sm font-extrabold tracking-wide text-[#1E2A8A] transition-all hover:border-[#3B5BDB] hover:bg-indigo-100 active:scale-[0.99] whitespace-nowrap"
          >
            <FileText className="h-4 w-4 text-[#1E2A8A]" />
            <span>LIHAT LAPORAN ({allItems.length})</span>
          </button>
        </form>

        {/* Dashed Footer (matches LoginView) */}
        <div className="mt-4 border-t border-dashed border-slate-200 pt-3.5 text-xs text-slate-400">
          Setiap nomor meja dapat dipilih &amp; disubmit kembali kapan saja
        </div>
      </div>
    </div>
  );

  // --- REPORT VIEW ---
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
              Ada {hiddenByDateRangeCount} data Manager Table Visit di luar filter tanggal aktif (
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
            Total Table Visit
          </p>
          <p className="mt-1 font-mono text-xl font-black text-[#1E2A8A] tabular-nums">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
            {summary.validated} Tervalidasi · {summary.draft} Draft
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            Bad Comment
          </p>
          <p className="mt-1 font-mono text-xl font-black text-rose-700 tabular-nums">
            {summary.complaint}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-rose-600/80">
            Perlu tindak lanjut
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-amber-700 uppercase">
            Masukan
          </p>
          <p className="mt-1 font-mono text-xl font-black text-amber-800 tabular-nums">
            {summary.masukan}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-amber-700/80">
            Saran perbaikan tamu
          </p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-sky-700 uppercase">
            Good Comment
          </p>
          <p className="mt-1 font-mono text-xl font-black text-sky-800 tabular-nums">
            {summary.comment}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-sky-700/80">
            Apresiasi tamu
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor table, leader, staff order, atau hasil visit..."
            className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
          />
        </div>

        <div className="relative inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openDatePicker(reportDateRef)}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition-colors whitespace-nowrap ${
              reportDateFilter
                ? 'border-[#6C3BFF] bg-[#EEF2FF] text-[#1E2A8A]'
                : 'border-slate-200 bg-[#F4F5F9] text-slate-700 hover:bg-slate-100'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#6C3BFF]" />
            <span>
              {reportDateFilter ? formatTableVisitDateID(reportDateFilter) : 'Pilih Tanggal'}
            </span>
          </button>
          <input
            ref={reportDateRef}
            type="date"
            value={reportDateFilter}
            onChange={(e) => setReportDateFilter(e.target.value)}
            tabIndex={-1}
            aria-label="Filter tanggal laporan table visit"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          />
          {reportDateFilter && (
            <button
              type="button"
              onClick={() => setReportDateFilter('')}
              title="Hapus filter tanggal"
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F4F5F9] p-1">
          {(['ALL', ...TABLE_VISIT_JENIS_OPTIONS] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setJenisFilter(opt)}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all ${
                jenisFilter === opt
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt === 'ALL' ? 'Semua' : getTableVisitJenisDisplayLabel(opt)}
            </button>
          ))}
        </div>

        {hasDateRange && !reportDateFilter && (
          <button
            type="button"
            onClick={() => setBypassDateRange((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap ${
              bypassDateRange
                ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'border-indigo-200 bg-[#EEF2FF] text-[#1E2A8A] hover:bg-indigo-100'
            }`}
          >
            {bypassDateRange
              ? 'Semua Tanggal (Klik utk Filter)'
              : `Filter: ${formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}`}
          </button>
        )}
      </div>

      {/* Daily Grouped Recap Tables */}
      {dayGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
          <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-bold text-slate-600">
            {allItems.length > 0
              ? 'Tidak ada data yang cocok dengan filter saat ini'
              : 'Belum ada data Manager Table Visit'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {allItems.length > 0
              ? `Total tersimpan ${allItems.length} data di ${isAllOutlets ? 'semua outlet' : normalizedOutlet}. Ubah atau reset filter untuk menampilkannya.`
              : 'Gunakan halaman Input Table Visit untuk mencatat kunjungan meja.'}
          </p>
          {otherOutletsWithData.length > 0 && (
            <p className="mt-2 text-xs font-bold text-[#1E2A8A]">
              Info: Data sudah tersimpan di outlet lain —{' '}
              {otherOutletsWithData.map((o) => `${o.outlet} (${o.count})`).join(', ')}.
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {(searchQuery || jenisFilter !== 'ALL' || reportDateFilter || isDateRangeApplied) &&
              allItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setJenisFilter('ALL');
                    setReportDateFilter('');
                    setBypassDateRange(true);
                  }}
                  className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-4 py-2 text-xs font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
                >
                  Tampilkan Semua Data
                </button>
              )}
            {editable && (
              <button
                type="button"
                onClick={() => setInnerTab('input')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#17206B]"
              >
                <Plus className="h-3.5 w-3.5" />
                Input Table Visit
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {dayGroups.map((group) => (
            <div
              key={`mtv-day-${group.tanggal}`}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#1E2A8A]" />
                  <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase sm:text-sm">
                    {group.label}
                  </h3>
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                    {group.items.length} Visit
                  </span>
                  {group.complaintCount > 0 && (
                    <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                      Bad Comment: {group.complaintCount}
                    </span>
                  )}
                  {group.masukanCount > 0 && (
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                      Masukan: {group.masukanCount}
                    </span>
                  )}
                  {group.commentCount > 0 && (
                    <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                      Good Comment: {group.commentCount}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const outletLabel = isAllOutlets ? 'Semua Outlet' : normalizedOutlet;
                    const txt = buildManagerTableVisitWaText(outletLabel, group);
                    copyPlainTextSyncOrAsync(txt);
                    setCopiedDateKey(group.tanggal);
                    window.setTimeout(
                      () => setCopiedDateKey((p) => (p === group.tanggal ? null : p)),
                      2200,
                    );
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    copiedDateKey === group.tanggal
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  {copiedDateKey === group.tanggal ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedDateKey === group.tanggal ? 'WA Tersalin' : 'Copy WA'}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                      <th className="w-24 px-3 py-2.5 text-center">Jam Order</th>
                      <th className="w-24 px-3 py-2.5 text-left">Nomor Table</th>
                      {isAllOutlets && (
                        <th className="px-3 py-2.5 text-left">Outlet</th>
                      )}
                      <th className="px-3 py-2.5 text-left">Nama Staff (Leader)</th>
                      <th className="px-3 py-2.5 text-left">Nama Staff Order</th>
                      <th className="w-28 px-3 py-2.5 text-center">Kategori</th>
                      <th className="px-3 py-2.5 text-left">Hasil Visit</th>
                      <th className="px-3 py-2.5 text-left">Action Plan</th>
                      <th className="w-28 px-3 py-2.5 text-center">Status</th>
                      {editable && (
                        <th className="w-36 px-3 py-2.5 text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map((item) => (
                      <tr
                        key={item.id}
                        className={`align-top transition-colors ${
                          lastSavedId === item.id
                            ? 'bg-emerald-50/70 hover:bg-emerald-50'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-700 tabular-nums whitespace-nowrap">
                          {item.waktu || '-'}
                        </td>
                        <td className="px-3 py-2.5 font-extrabold text-[#1E2A8A] whitespace-nowrap">
                          {item.nomorTable || '-'}
                        </td>
                        {isAllOutlets && (
                          <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                            {item.outlet}
                          </td>
                        )}
                        <td className="px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                          {item.handleBy || item.picLeader || '-'}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          {item.staffOrder || '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getTableVisitJenisBadgeClasses(
                              item.jenis,
                            )}`}
                          >
                            {getTableVisitJenisDisplayLabel(item.jenis)}
                          </span>
                        </td>
                        <td className="max-w-[280px] px-3 py-2.5 whitespace-pre-wrap text-slate-800">
                          {item.detailKeluhan || '-'}
                        </td>
                        <td className="max-w-[240px] px-3 py-2.5 text-slate-700">
                          {item.actionPlan ? (
                            <div className="space-y-1.5">
                              <p className="whitespace-pre-wrap">{item.actionPlan}</p>
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenActionPlan(item)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Edit Action Plan
                                </button>
                              )}
                            </div>
                          ) : editable ? (
                            <button
                              type="button"
                              onClick={() => handleOpenActionPlan(item)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap transition-colors ${
                                item.jenis === 'Complaint'
                                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'border-indigo-200 bg-[#EEF2FF] text-[#1E2A8A] hover:bg-indigo-100'
                              }`}
                            >
                              <Plus className="h-3 w-3" />
                              Isi Action Plan
                            </button>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          {item.validated ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Tervalidasi
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              <AlertCircle className="h-3 w-3" />
                              Draft
                            </span>
                          )}
                        </td>
                        {editable && (
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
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
                                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                {!item.validated && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickValidateRow(item)}
                                    title="Validasi kelengkapan data"
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-800 hover:bg-emerald-100"
                                  >
                                    <Check className="h-3 w-3" />
                                    Validasi
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(item)}
                                  title="Edit data table visit"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-1 text-[10px] font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  title="Hapus data table visit"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Pengisian Action Plan Langsung dari Laporan */}
      {actionPlanTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mtv-action-plan-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          onClick={() => {
            setActionPlanTarget(null);
            setActionPlanDraft('');
          }}
        >
          <form
            onSubmit={handleSaveActionPlan}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3
                  id="mtv-action-plan-modal-title"
                  className="text-sm font-black tracking-wide text-[#1E2A8A] uppercase"
                >
                  {actionPlanTarget.actionPlan ? 'Edit Action Plan' : 'Isi Action Plan'}
                </h3>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                  Table <b className="text-[#1E2A8A]">{actionPlanTarget.nomorTable}</b> ·{' '}
                  {actionPlanTarget.outlet}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal Action Plan"
                onClick={() => {
                  setActionPlanTarget(null);
                  setActionPlanDraft('');
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3.5 space-y-1.5 rounded-xl border border-slate-200 bg-[#F8F9FC] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-slate-600 tabular-nums">
                  {formatTableVisitDateID(actionPlanTarget.tanggal)}
                  {actionPlanTarget.waktu ? ` · ${actionPlanTarget.waktu}` : ''}
                </span>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getTableVisitJenisBadgeClasses(
                    actionPlanTarget.jenis,
                  )}`}
                >
                  {getTableVisitJenisDisplayLabel(actionPlanTarget.jenis)}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-slate-800">
                {actionPlanTarget.detailKeluhan || '-'}
              </p>
            </div>

            <div className="mb-4">
              <label
                htmlFor="mtv-modal-action-plan"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-600 uppercase"
              >
                Action Plan / Tindak Lanjut
              </label>
              <textarea
                id="mtv-modal-action-plan"
                rows={4}
                autoFocus
                value={actionPlanDraft}
                onChange={(e) => setActionPlanDraft(e.target.value)}
                placeholder="Tuliskan tindakan perbaikan, recovery tamu, atau follow-up leader..."
                className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-3 text-sm font-medium text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setActionPlanTarget(null);
                  setActionPlanDraft('');
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#17206B]"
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

  // In input mode, render the pure Login-style experience directly without a cluttered tab header.
  if (innerTab === 'input' && editable) {
    return renderInputView();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#F4F5F9] p-1">
          {editable && (
            <button
              type="button"
              onClick={() => setInnerTab('input')}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold text-slate-600 transition-all hover:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              {editingItem ? 'Edit Data' : 'Input Table Visit'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setInnerTab('report')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-all"
          >
            <FileText className="h-3.5 w-3.5" />
            Laporan ({allItems.length})
          </button>
        </div>
      </div>

      {renderReportView()}
    </div>
  );
}
