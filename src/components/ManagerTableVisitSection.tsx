import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UserCheck,
  Users,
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
  TABLE_VISIT_STATUS_TAMU_OPTIONS,
  addManagerTableVisitItem,
  buildManagerTableVisitWaText,
  deleteManagerTableVisitItem,
  formatTableVisitDateID,
  getManagerTableVisitMissingFields,
  getTableVisitJenisBadgeClasses,
  getTableVisitJenisButtonActiveClasses,
  getTableVisitJenisDisplayLabel,
  getTableVisitStatusTamuBadgeClasses,
  groupManagerTableVisitsByDate,
  loadManagerTableVisitItems,
  loadManagerTableVisitItemsForOutlets,
  updateManagerTableVisitItem,
  validateManagerTableVisitItem,
  type ManagerTableVisitItem,
  type TableVisitJenis,
} from '../utils/managerTableVisit';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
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

function getOffsetDateISO(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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
  const activeDraftRef = useRef<{ id: string; outlet: string } | null>(null);

  const [revision, setRevision] = useState(0);
  const [innerTab, setInnerTab] = useState<'input' | 'report'>(
    mode === 'input' && editable ? 'input' : 'report',
  );

  // Input form state
  const [selectedFormOutlet, setSelectedFormOutlet] = useState<string>(
    isAllOutlets ? '' : normalizedOutlet,
  );
  const [tanggal, setTanggal] = useState(defaultDate);
  const [waktu, setWaktu] = useState<string>(() => getCurrentTimeHHMM());
  const [nomorTable, setNomorTable] = useState('');
  const [jenis, setJenis] = useState<TableVisitJenis>('Complaint');
  const [detailKeluhan, setDetailKeluhan] = useState('');
  const [handleBy, setHandleBy] = useState('');
  const [staffOrder, setStaffOrder] = useState('');
  const [picLeader, setPicLeader] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [statusTamu, setStatusTamu] = useState('');
  const [autoSavedAt, setAutoSavedAt] = useState<number | null>(null);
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
    return () => {
      window.removeEventListener(MANAGER_TABLE_VISIT_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
      window.removeEventListener('manpower-updated', bump);
    };
  }, [reload]);

  const activeFormOutlet =
    editingItem?.outlet || (isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet);

  const manpowerStaff = useMemo(() => {
    void revision;
    return activeFormOutlet ? getManpowerStaffOptions(activeFormOutlet) : [];
  }, [activeFormOutlet, revision]);

  const leaderOptions = useMemo(() => {
    void revision;
    return activeFormOutlet
      ? getManpowerLeaderOptions(activeFormOutlet)
      : { leaders: [], others: [] };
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

  // Auto-save draft to Laporan whenever a new entry has outlet + content so data is never lost
  // and the Submit button strictly acts as final completeness validation.
  useEffect(() => {
    if (!editable || editingItem) return;
    const targetOutlet = isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet;
    if (!targetOutlet) return;
    const hasContent = Boolean(
      nomorTable.trim() || detailKeluhan.trim() || actionPlan.trim(),
    );
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      const cleanTanggal = tanggal.trim() || getTodayDateISO();
      const draft = activeDraftRef.current;
      if (draft && draft.outlet === targetOutlet) {
        const ok = updateManagerTableVisitItem(draft.outlet, draft.id, {
          tanggal: cleanTanggal,
          waktu,
          nomorTable,
          jenis,
          detailKeluhan,
          handleBy,
          staffOrder,
          picLeader,
          actionPlan,
          statusTamu,
          validated: false,
        });
        if (ok) {
          setAutoSavedAt(Date.now());
          reload();
          onDataChange?.();
          return;
        }
      }
      const created = addManagerTableVisitItem(targetOutlet, {
        tanggal: cleanTanggal,
        waktu,
        nomorTable,
        jenis,
        detailKeluhan,
        handleBy,
        staffOrder,
        picLeader,
        actionPlan,
        statusTamu,
        validated: false,
      });
      if (created) {
        activeDraftRef.current = { id: created.id, outlet: created.outlet };
        setAutoSavedAt(Date.now());
        reload();
        onDataChange?.();
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    editable,
    editingItem,
    isAllOutlets,
    selectedFormOutlet,
    normalizedOutlet,
    tanggal,
    waktu,
    nomorTable,
    jenis,
    detailKeluhan,
    handleBy,
    staffOrder,
    picLeader,
    actionPlan,
    statusTamu,
    reload,
    onDataChange,
  ]);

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
    activeDraftRef.current = null;
    setAutoSavedAt(null);
    setTanggal(keepDate || (date || '').trim() || getTodayDateISO());
    setWaktu(getCurrentTimeHHMM());
    setNomorTable('');
    setJenis('Complaint');
    setDetailKeluhan('');
    setHandleBy('');
    setStaffOrder('');
    setPicLeader('');
    setActionPlan('');
    setStatusTamu('');
    setEditingItem(null);
  };

  const handleStartEdit = (item: ManagerTableVisitItem, showMissingNotice = false) => {
    activeDraftRef.current = null;
    setAutoSavedAt(null);
    setEditingItem({ id: item.id, outlet: item.outlet });
    setTanggal(item.tanggal);
    setWaktu(item.waktu || getCurrentTimeHHMM());
    setNomorTable(item.nomorTable);
    setJenis(item.jenis);
    setDetailKeluhan(item.detailKeluhan);
    setHandleBy(item.handleBy);
    setStaffOrder(item.staffOrder ?? '');
    setPicLeader(item.picLeader);
    setActionPlan(item.actionPlan);
    setStatusTamu(item.statusTamu ?? '');
    if (showMissingNotice) {
      const missing = getManagerTableVisitMissingFields(item);
      setFormNotice(
        missing.length > 0
          ? {
              tone: 'error',
              text: `Lengkapi field berikut untuk validasi selesai: ${missing.join(', ')}.`,
            }
          : null,
      );
    } else {
      setFormNotice(null);
    }
    setReportNotice(null);
    setInnerTab('input');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickValidateRow = (item: ManagerTableVisitItem) => {
    const missing = getManagerTableVisitMissingFields(item);
    if (missing.length > 0) {
      handleStartEdit(item, true);
      return;
    }
    const ok = validateManagerTableVisitItem(item.outlet, item.id);
    if (ok) {
      setLastSavedId(item.id);
      setReportNotice(
        `Validasi selesai — Table ${item.nomorTable} (${item.jenis}) sudah lengkap dan tervalidasi.`,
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

    // Submit strictly validates that every field is completely filled in.
    const missing = getManagerTableVisitMissingFields({
      outlet: targetOutlet,
      tanggal: cleanTanggal,
      waktu,
      nomorTable,
      jenis,
      detailKeluhan,
      handleBy,
      picLeader,
      actionPlan,
      statusTamu,
    });

    if (missing.length > 0) {
      // Save progress as Draft in Laporan so data is never lost while completing fields.
      if (targetOutlet && (nomorTable.trim() || detailKeluhan.trim() || actionPlan.trim())) {
        const draft = activeDraftRef.current;
        if (editingItem) {
          updateManagerTableVisitItem(editingItem.outlet, editingItem.id, {
            tanggal: cleanTanggal,
            waktu,
            nomorTable,
            jenis,
            detailKeluhan,
            handleBy,
            staffOrder,
            picLeader,
            actionPlan,
            statusTamu,
            validated: false,
          });
        } else if (draft && draft.outlet === targetOutlet) {
          updateManagerTableVisitItem(draft.outlet, draft.id, {
            tanggal: cleanTanggal,
            waktu,
            nomorTable,
            jenis,
            detailKeluhan,
            handleBy,
            staffOrder,
            picLeader,
            actionPlan,
            statusTamu,
            validated: false,
          });
        } else {
          const created = addManagerTableVisitItem(targetOutlet, {
            tanggal: cleanTanggal,
            waktu,
            nomorTable,
            jenis,
            detailKeluhan,
            handleBy,
            staffOrder,
            picLeader,
            actionPlan,
            statusTamu,
            validated: false,
          });
          if (created) {
            activeDraftRef.current = { id: created.id, outlet: created.outlet };
          }
        }
        setAutoSavedAt(Date.now());
        reload();
        onDataChange?.();
      }
      setFormNotice({
        tone: 'error',
        text: `Validasi belum selesai — lengkapi data berikut: ${missing.join(', ')}. (Progres sudah tersimpan sebagai Draft di Laporan.)`,
      });
      return;
    }

    if (editingItem) {
      const ok = updateManagerTableVisitItem(editingItem.outlet, editingItem.id, {
        tanggal: cleanTanggal,
        waktu,
        nomorTable,
        jenis,
        detailKeluhan,
        handleBy,
        staffOrder,
        picLeader,
        actionPlan,
        statusTamu,
        validated: true,
      });
      if (ok) {
        setLastSavedId(editingItem.id);
        setFormNotice(null);
        setReportNotice(
          `Validasi selesai — Table ${nomorTable.trim()} (${formatTableVisitDateID(cleanTanggal)}) sudah lengkap dan tervalidasi di Laporan.`,
        );
        ensureDateVisibleInReport(cleanTanggal);
        setSearchQuery('');
        setJenisFilter('ALL');
        resetForm(cleanTanggal);
        reload();
        setInnerTab('report');
        onDataChange?.();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setFormNotice({
          tone: 'error',
          text: 'Gagal memvalidasi data Table Visit.',
        });
      }
      return;
    }

    const draft = activeDraftRef.current;
    if (draft && draft.outlet === targetOutlet) {
      const ok = updateManagerTableVisitItem(draft.outlet, draft.id, {
        tanggal: cleanTanggal,
        waktu,
        nomorTable,
        jenis,
        detailKeluhan,
        handleBy,
        staffOrder,
        picLeader,
        actionPlan,
        statusTamu,
        validated: true,
      });
      if (ok) {
        setLastSavedId(draft.id);
        setFormNotice(null);
        setReportNotice(
          `Validasi selesai — Table ${nomorTable.trim()} (${getTableVisitJenisDisplayLabel(jenis)} · ${targetOutlet}) sudah lengkap dan tervalidasi di Laporan.`,
        );
        ensureDateVisibleInReport(cleanTanggal);
        setSearchQuery('');
        setJenisFilter('ALL');
        resetForm(cleanTanggal);
        reload();
        setInnerTab('report');
        onDataChange?.();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    const saved = addManagerTableVisitItem(targetOutlet, {
      tanggal: cleanTanggal,
      waktu,
      nomorTable,
      jenis,
      detailKeluhan,
      handleBy,
      staffOrder,
      picLeader,
      actionPlan,
      statusTamu,
      validated: true,
    });
    if (!saved) {
      setFormNotice({
        tone: 'error',
        text: 'Gagal memvalidasi data Table Visit. Pastikan Nama Outlet sudah dipilih.',
      });
      return;
    }
    setLastSavedId(saved.id);
    setFormNotice(null);
    setReportNotice(
      `Validasi selesai — Table ${saved.nomorTable} (${saved.jenis} · ${saved.outlet}) sudah lengkap dan tervalidasi di Laporan.`,
    );
    ensureDateVisibleInReport(saved.tanggal);
    setSearchQuery('');
    setJenisFilter('ALL');
    resetForm(saved.tanggal);
    reload();
    setInnerTab('report');
    onDataChange?.();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (item: ManagerTableVisitItem) => {
    deleteManagerTableVisitItem(item.outlet, item.id);
    setConfirmDeleteId(null);
    if (editingItem?.id === item.id || activeDraftRef.current?.id === item.id) {
      resetForm();
    }
    if (lastSavedId === item.id) {
      setLastSavedId(null);
    }
    reload();
    onDataChange?.();
  };

  const renderInputView = () => (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F2FF] text-[#6C3BFF]">
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wide text-[#1E2A8A] sm:text-base">
              {editingItem ? 'Edit Manager Table Visit' : 'Input Manager Table Visit'}
            </h2>
            <p className="text-[11px] font-medium text-slate-500">
              Outlet: <b className="text-[#1E2A8A]">{activeFormOutlet || 'Pilih Outlet di atas'}</b>
              {editingItem ? ` · Mode Edit (${formatTableVisitDateID(tanggal)})` : ''}
            </p>
          </div>
        </div>
        {editingItem && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setFormNotice(null);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <X className="h-3.5 w-3.5" />
            Batal Edit
          </button>
        )}
      </div>

      {formNotice && (
        <div
          role="alert"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            formNotice.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {formNotice.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{formNotice.text}</span>
        </div>
      )}

      {/* Outlet selector when currently in Semua Outlet mode */}
      {isAllOutlets && !editingItem && (
        <div>
          <label
            htmlFor="mtv-outlet-select"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Nama Outlet <span className="text-rose-500">*</span>
          </label>
          <select
            id="mtv-outlet-select"
            value={selectedFormOutlet}
            onChange={(e) => {
              setSelectedFormOutlet(e.target.value);
              setHandleBy('');
              setPicLeader('');
            }}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          >
            <option value="">-- Pilih Nama Outlet --</option>
            {OUTLETS.map((outName) => (
              <option key={outName} value={outName}>
                {outName}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Tanggal Kunjungan, Jam Visit, Nomor Table */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <label
            htmlFor="mtv-tanggal"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Tanggal Kunjungan <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <button
                type="button"
                onClick={() => openDatePicker(inputDateRef)}
                className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2 text-left text-xs font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100"
              >
                <CalendarDays className="h-4 w-4 shrink-0 text-[#6C3BFF]" />
                <span className="min-w-0 flex-1 truncate">
                  {tanggal ? formatTableVisitDateID(tanggal) : 'Pilih Tanggal'}
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-black text-[#6C3BFF] border border-indigo-200 whitespace-nowrap">
                  Pilih Tanggal
                </span>
              </button>
              <input
                ref={inputDateRef}
                id="mtv-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                tabIndex={-1}
                aria-label="Input tanggal kunjungan table visit"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
              />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: 'Kemarin', offset: -1 },
              { label: 'Hari Ini', offset: 0 },
              { label: 'Besok', offset: 1 },
            ].map((q) => {
              const iso = getOffsetDateISO(q.offset);
              const active = tanggal === iso;
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setTanggal(iso)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white shadow-xs'
                      : 'border-slate-200 bg-[#F4F5F9] text-slate-600 hover:border-indigo-200 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]'
                  }`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4">
          <label
            htmlFor="mtv-waktu"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Jam Visit <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Clock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="mtv-waktu"
                type="time"
                value={waktu}
                onChange={(e) => setWaktu(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-2 pr-3 pl-9 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setWaktu(getCurrentTimeHHMM())}
              className="min-h-[44px] rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-indigo-100 whitespace-nowrap"
            >
              Sekarang
            </button>
          </div>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="mtv-table"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Nomor Table <span className="text-rose-500">*</span>
          </label>
          <input
            id="mtv-table"
            type="text"
            value={nomorTable}
            onChange={(e) => setNomorTable(e.target.value)}
            placeholder="Contoh: T12 / VIP 2"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Nama Staff (yang melakukan visit) & Staff Order */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="mtv-handle"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
          >
            <Users className="h-3.5 w-3.5 text-[#3B5BDB]" />
            <span>
              Nama Staff <span className="font-medium text-slate-500">(yang melakukan visit)</span>{' '}
              <span className="text-rose-500">*</span>
            </span>
          </label>
          {manpowerStaff.length > 0 ? (
            <select
              id="mtv-handle"
              value={handleBy}
              onChange={(e) => setHandleBy(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Nama Staff Man Power --</option>
              {manpowerStaff.map((s) => (
                <option key={`h-${s.department}-${s.name}`} value={s.name}>
                  {s.name}
                  {s.role ? ` — ${s.role}` : ''} ({s.department})
                </option>
              ))}
              {handleBy &&
                !manpowerStaff.some(
                  (s) => s.name.toLowerCase() === handleBy.toLowerCase(),
                ) && <option value={handleBy}>{handleBy}</option>}
            </select>
          ) : (
            <input
              id="mtv-handle"
              type="text"
              value={handleBy}
              onChange={(e) => setHandleBy(e.target.value)}
              placeholder="Ketik nama staff yang melakukan visit"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          )}
        </div>

        <div>
          <label
            htmlFor="mtv-staff-order"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
          >
            <Users className="h-3.5 w-3.5 text-[#6C3BFF]" />
            <span>
              Staff Order <span className="font-medium text-slate-400">(opsional)</span>
            </span>
          </label>
          {manpowerStaff.length > 0 ? (
            <select
              id="mtv-staff-order"
              value={staffOrder}
              onChange={(e) => setStaffOrder(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Nama Staff Order --</option>
              {manpowerStaff.map((s) => (
                <option key={`so-${s.department}-${s.name}`} value={s.name}>
                  {s.name}
                  {s.role ? ` — ${s.role}` : ''} ({s.department})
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
              onChange={(e) => setStaffOrder(e.target.value)}
              placeholder="Ketik nama staff order"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Feedback Tamu: kategori + detail */}
      <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-[#F8F9FC] p-3.5">
        <div>
          <span className="mb-1.5 block text-xs font-bold text-slate-700">
            Feedback Tamu <span className="text-rose-500">*</span>
          </span>
          <div className="grid grid-cols-3 gap-2">
            {TABLE_VISIT_JENIS_OPTIONS.map((opt) => {
              const active = jenis === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setJenis(opt)}
                  className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-extrabold transition-all sm:text-sm ${
                    active
                      ? getTableVisitJenisButtonActiveClasses(opt)
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {getTableVisitJenisDisplayLabel(opt)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="mtv-detail"
            className="sr-only"
          >
            Catatan Feedback Tamu
          </label>
          <textarea
            id="mtv-detail"
            rows={3}
            value={detailKeluhan}
            onChange={(e) => setDetailKeluhan(e.target.value)}
            placeholder="Tuliskan feedback tamu (komentar positif, masukan, atau bad comment/keluhan)..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:outline-none"
          />
        </div>
      </div>

      {/* Action Plan (Apabila Ada Bad Comment) */}
      <div>
        <label
          htmlFor="mtv-action"
          className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-700"
        >
          <span>Action Plan</span>
          <span className="font-medium text-slate-500">(apabila ada Bad Comment)</span>
          {jenis === 'Complaint' && (
            <span className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
              Wajib diisi
            </span>
          )}
        </label>
        <textarea
          id="mtv-action"
          rows={3}
          value={actionPlan}
          onChange={(e) => setActionPlan(e.target.value)}
          placeholder={
            jenis === 'Complaint'
              ? 'Wajib isi tindakan perbaikan / recovery untuk Bad Comment ini...'
              : 'Opsional — isi jika ada tindakan perbaikan atau follow-up...'
          }
          className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none ${
            jenis === 'Complaint'
              ? 'border-rose-200 bg-rose-50/40 focus:border-rose-500'
              : 'border-slate-200 bg-[#F4F5F9] focus:border-[#6C3BFF]'
          }`}
        />
      </div>

      {/* Status Tamu & PIC */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="mtv-status-tamu"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Status Tamu <span className="text-rose-500">*</span>
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {TABLE_VISIT_STATUS_TAMU_OPTIONS.map((opt) => {
              const active = statusTamu.trim().toLowerCase() === opt.toLowerCase();
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setStatusTamu(opt)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <input
            id="mtv-status-tamu"
            type="text"
            value={statusTamu}
            onChange={(e) => setStatusTamu(e.target.value)}
            placeholder="Pilih tombol di atas atau ketik status tamu..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="mtv-pic"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#6C3BFF]" />
            <span>
              PIC <span className="text-rose-500">*</span>
            </span>
          </label>
          {leaderOptions.leaders.length > 0 || leaderOptions.others.length > 0 ? (
            <select
              id="mtv-pic"
              value={picLeader}
              onChange={(e) => setPicLeader(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih PIC / Leader / Man Power --</option>
              {leaderOptions.leaders.length > 0 && (
                <optgroup label="Leader / Supervisor / Manager">
                  {leaderOptions.leaders.map((s) => (
                    <option key={`ld-${s.department}-${s.name}`} value={s.name}>
                      {s.name}
                      {s.role ? ` — ${s.role}` : ''} ({s.department})
                    </option>
                  ))}
                </optgroup>
              )}
              {leaderOptions.others.length > 0 && (
                <optgroup label="Staff Man Power Lainnya">
                  {leaderOptions.others.map((s) => (
                    <option key={`ot-${s.department}-${s.name}`} value={s.name}>
                      {s.name}
                      {s.role ? ` — ${s.role}` : ''} ({s.department})
                    </option>
                  ))}
                </optgroup>
              )}
              {picLeader &&
                ![...leaderOptions.leaders, ...leaderOptions.others].some(
                  (s) => s.name.toLowerCase() === picLeader.toLowerCase(),
                ) && <option value={picLeader}>{picLeader}</option>}
            </select>
          ) : (
            <input
              id="mtv-pic"
              type="text"
              value={picLeader}
              onChange={(e) => setPicLeader(e.target.value)}
              placeholder="Ketik nama PIC"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Submit = Validasi kelengkapan data */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="text-[11px] font-semibold text-slate-500">
          {autoSavedAt && !editingItem ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Otomatis masuk Laporan (Draft) · klik Submit untuk validasi selesai
            </span>
          ) : (
            <span>
              Data tersimpan otomatis saat diisi. Tombol Submit memvalidasi seluruh kolom sudah lengkap.
            </span>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E2A8A] px-6 py-2.5 text-sm font-black tracking-wide text-white uppercase shadow-sm transition-colors hover:bg-[#17206B] sm:w-auto"
        >
          {editingItem ? <Save className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          {editingItem ? 'Validasi & Simpan' : 'Submit (Validasi Selesai)'}
        </button>
      </div>
    </form>
  );

  const renderReportView = () => (
    <div className="space-y-4">
      {/* Success banner after submit/edit */}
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

      {/* Hidden by dateRange banner */}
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
            Wajib Action Plan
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
            placeholder="Cari nomor table, keluhan, handle by, PIC, atau action plan..."
            className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
          />
        </div>

        {/* Button Filter Tanggal */}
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

      {/* Daily Grouped Recap Tables (Editable per row) */}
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
              : 'Gunakan tab Input untuk mencatat hasil table visit, keluhan, masukan, atau komentar tamu.'}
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5B2FE0]"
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
              {/* Date Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#1E2A8A]" />
                  <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase sm:text-sm">
                    {group.label}
                  </h3>
                  <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600 border border-slate-200">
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

              {/* Rows Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                      <th className="w-20 px-3 py-2.5 text-center">Jam Visit</th>
                      <th className="w-24 px-3 py-2.5 text-left">Nomor Table</th>
                      {isAllOutlets && (
                        <th className="px-3 py-2.5 text-left">Outlet</th>
                      )}
                      <th className="px-3 py-2.5 text-left">Nama Staff</th>
                      <th className="px-3 py-2.5 text-left">Staff Order</th>
                      <th className="w-28 px-3 py-2.5 text-center">Kategori</th>
                      <th className="px-3 py-2.5 text-left">Feedback Tamu</th>
                      <th className="px-3 py-2.5 text-left">Action Plan</th>
                      <th className="w-28 px-3 py-2.5 text-center">Status Tamu</th>
                      <th className="px-3 py-2.5 text-left">PIC</th>
                      <th className="w-28 px-3 py-2.5 text-center">Validasi</th>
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
                        <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          {item.handleBy || '-'}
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
                        <td className="max-w-[260px] px-3 py-2.5 whitespace-pre-wrap text-slate-800">
                          {item.detailKeluhan || '-'}
                        </td>
                        <td className="max-w-[240px] px-3 py-2.5 whitespace-pre-wrap text-slate-700">
                          {item.actionPlan || '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          {item.statusTamu ? (
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getTableVisitStatusTamuBadgeClasses(
                                item.statusTamu,
                              )}`}
                            >
                              {item.statusTamu}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#1E2A8A] whitespace-nowrap">
                          {item.picLeader || '-'}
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
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#F4F5F9] p-1">
          {editable && (
            <button
              type="button"
              onClick={() => setInnerTab('input')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold transition-all ${
                innerTab === 'input'
                  ? 'bg-[#6C3BFF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              {editingItem ? 'Edit Data' : 'Input'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setInnerTab('report')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold transition-all ${
              innerTab === 'report'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Laporan ({allItems.length})
          </button>
        </div>
      </div>

      {innerTab === 'input' && editable ? renderInputView() : renderReportView()}
    </div>
  );
}
