import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  User,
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
import {
  COMPLAINT_FINAL_STATUS_OPTIONS,
  COMPLAINT_SOURCE_OPTIONS,
  GUEST_COMPLAINT_UPDATED_EVENT,
  addGuestComplaintItem,
  buildGuestComplaintWaText,
  deleteGuestComplaintItem,
  formatGuestComplaintDateID,
  getGuestComplaintMissingFields,
  getGuestComplaintStatusBadgeClasses,
  groupGuestComplaintsByDate,
  loadGuestComplaintItems,
  loadGuestComplaintItemsForOutlets,
  updateGuestComplaintItem,
  validateGuestComplaintItem,
  type GuestComplaintItem,
} from '../utils/guestComplaintReport';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';

interface GuestComplaintReportSectionProps {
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

export function GuestComplaintReportSection({
  outlet,
  date,
  mode,
  editable = true,
  dateRange = null,
  onDataChange,
}: GuestComplaintReportSectionProps) {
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

  // Form state
  const [selectedFormOutlet, setSelectedFormOutlet] = useState<string>(
    isAllOutlets ? '' : normalizedOutlet,
  );
  const [sumberKeluhan, setSumberKeluhan] = useState('');
  const [namaTamu, setNamaTamu] = useState('');
  const [nomorTable, setNomorTable] = useState('');
  const [nomorTelepon, setNomorTelepon] = useState('');
  const [tanggalKunjungan, setTanggalKunjungan] = useState(defaultDate);
  const [waktuKunjungan, setWaktuKunjungan] = useState<string>(() => getCurrentTimeHHMM());
  const [jumlahTamu, setJumlahTamu] = useState('');
  const [detailKeluhan, setDetailKeluhan] = useState('');
  const [kronologiKejadian, setKronologiKejadian] = useState('');
  const [hasilInvestigasi, setHasilInvestigasi] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [langkahPreventif, setLangkahPreventif] = useState('');
  const [statusAkhirTamu, setStatusAkhirTamu] = useState('');

  const [editingItem, setEditingItem] = useState<{
    id: string;
    outlet: string;
  } | null>(null);
  const [autoSavedAt, setAutoSavedAt] = useState<number | null>(null);
  const [formNotice, setFormNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  // Report state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [reportDateFilter, setReportDateFilter] = useState('');
  const [bypassDateRange, setBypassDateRange] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
      setTanggalKunjungan(date.trim());
    }
  }, [date, editingItem]);

  useEffect(() => {
    const bump = () => reload();
    window.addEventListener(GUEST_COMPLAINT_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    return () => {
      window.removeEventListener(GUEST_COMPLAINT_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    };
  }, [reload]);

  const activeFormOutlet =
    editingItem?.outlet || (isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet);

  const targetOutlets = useMemo(
    () => (isAllOutlets ? [...OUTLETS] : [normalizedOutlet]),
    [isAllOutlets, normalizedOutlet],
  );

  const allItems = useMemo(() => {
    void revision;
    return isAllOutlets
      ? loadGuestComplaintItemsForOutlets(targetOutlets)
      : loadGuestComplaintItems(normalizedOutlet);
  }, [isAllOutlets, targetOutlets, normalizedOutlet, revision]);

  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const isDateRangeApplied = hasDateRange && !bypassDateRange && !reportDateFilter;

  const hiddenByDateRangeCount = useMemo(() => {
    if (!isDateRangeApplied) return 0;
    return allItems.filter((it) => !matchesReportDateRange(it.tanggalKunjungan, dateRange)).length;
  }, [isDateRangeApplied, allItems, dateRange]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((it) => {
      if (reportDateFilter && it.tanggalKunjungan !== reportDateFilter) return false;
      if (isDateRangeApplied && !matchesReportDateRange(it.tanggalKunjungan, dateRange)) {
        return false;
      }
      if (statusFilter !== 'ALL') {
        const s = (it.statusAkhirTamu || '').toLowerCase();
        if (statusFilter === 'Resolved' && !s.includes('puas') && !s.includes('resolved')) {
          return false;
        }
        if (statusFilter === 'Follow-Up' && !s.includes('follow')) return false;
        if (
          statusFilter === 'Escalated' &&
          !s.includes('tidak puas') &&
          !s.includes('escalat')
        ) {
          return false;
        }
      }
      if (!q) return true;
      const hay = `${it.outlet} ${it.sumberKeluhan} ${it.namaTamu} ${it.nomorTable} ${it.nomorTelepon} ${it.tanggalKunjungan} ${it.detailKeluhan} ${it.kronologiKejadian} ${it.hasilInvestigasi} ${it.actionPlan} ${it.langkahPreventif} ${it.statusAkhirTamu}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, reportDateFilter, isDateRangeApplied, dateRange, statusFilter, searchQuery]);

  const dayGroups = useMemo(
    () => groupGuestComplaintsByDate(filteredItems),
    [filteredItems],
  );

  const summary = useMemo(() => {
    let resolved = 0;
    let followUp = 0;
    let escalated = 0;
    let validated = 0;
    for (const it of filteredItems) {
      const s = (it.statusAkhirTamu || '').toLowerCase();
      if (s.includes('tidak puas') || s.includes('escalat')) escalated += 1;
      else if (s.includes('follow')) followUp += 1;
      else if (s.includes('puas') || s.includes('resolved')) resolved += 1;
      if (it.validated) validated += 1;
    }
    return {
      total: filteredItems.length,
      resolved,
      followUp,
      escalated,
      validated,
      draft: filteredItems.length - validated,
    };
  }, [filteredItems]);

  // Auto-save new report entries as Draft while typing so data is never lost
  // and the Submit button strictly marks that the report is complete & validated.
  useEffect(() => {
    if (!editable || editingItem) return;
    const targetOutlet = isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet;
    if (!targetOutlet) return;
    const hasContent = Boolean(
      namaTamu.trim() ||
        nomorTable.trim() ||
        detailKeluhan.trim() ||
        kronologiKejadian.trim() ||
        hasilInvestigasi.trim() ||
        actionPlan.trim() ||
        langkahPreventif.trim(),
    );
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      const cleanTanggal = tanggalKunjungan.trim() || getTodayDateISO();
      const draftPayload = {
        sumberKeluhan,
        namaTamu,
        nomorTable,
        nomorTelepon,
        tanggalKunjungan: cleanTanggal,
        waktuKunjungan,
        jumlahTamu,
        detailKeluhan,
        kronologiKejadian,
        hasilInvestigasi,
        actionPlan,
        langkahPreventif,
        statusAkhirTamu,
        validated: false,
      };
      const draft = activeDraftRef.current;
      if (draft && draft.outlet === targetOutlet) {
        const ok = updateGuestComplaintItem(draft.outlet, draft.id, draftPayload);
        if (ok) {
          setAutoSavedAt(Date.now());
          reload();
          onDataChange?.();
          return;
        }
      }
      const created = addGuestComplaintItem(targetOutlet, draftPayload);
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
    sumberKeluhan,
    namaTamu,
    nomorTable,
    nomorTelepon,
    tanggalKunjungan,
    waktuKunjungan,
    jumlahTamu,
    detailKeluhan,
    kronologiKejadian,
    hasilInvestigasi,
    actionPlan,
    langkahPreventif,
    statusAkhirTamu,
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
      // Fallback for browsers restricting showPicker
    }
    el.focus();
    el.click();
  };

  const resetForm = (keepDate?: string) => {
    activeDraftRef.current = null;
    setAutoSavedAt(null);
    setSumberKeluhan('');
    setNamaTamu('');
    setNomorTable('');
    setNomorTelepon('');
    setTanggalKunjungan(keepDate || (date || '').trim() || getTodayDateISO());
    setWaktuKunjungan(getCurrentTimeHHMM());
    setJumlahTamu('');
    setDetailKeluhan('');
    setKronologiKejadian('');
    setHasilInvestigasi('');
    setActionPlan('');
    setLangkahPreventif('');
    setStatusAkhirTamu('');
    setEditingItem(null);
  };

  const handleStartEdit = (item: GuestComplaintItem, showMissingNotice = false) => {
    activeDraftRef.current = null;
    setAutoSavedAt(null);
    setEditingItem({ id: item.id, outlet: item.outlet });
    setSumberKeluhan(item.sumberKeluhan);
    setNamaTamu(item.namaTamu);
    setNomorTable(item.nomorTable || '');
    setNomorTelepon(item.nomorTelepon);
    setTanggalKunjungan(item.tanggalKunjungan);
    setWaktuKunjungan(item.waktuKunjungan || getCurrentTimeHHMM());
    setJumlahTamu(item.jumlahTamu);
    setDetailKeluhan(item.detailKeluhan);
    setKronologiKejadian(item.kronologiKejadian);
    setHasilInvestigasi(item.hasilInvestigasi);
    setActionPlan(item.actionPlan);
    setLangkahPreventif(item.langkahPreventif);
    setStatusAkhirTamu(item.statusAkhirTamu);
    if (showMissingNotice) {
      const missing = getGuestComplaintMissingFields(item);
      setFormNotice(
        missing.length > 0
          ? {
              tone: 'error',
              text: `Lengkapi field berikut untuk menandai laporan selesai: ${missing.join(', ')}.`,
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

  const handleQuickValidateRow = (item: GuestComplaintItem) => {
    const missing = getGuestComplaintMissingFields(item);
    if (missing.length > 0) {
      handleStartEdit(item, true);
      return;
    }
    const ok = validateGuestComplaintItem(item.outlet, item.id);
    if (ok) {
      setLastSavedId(item.id);
      setReportNotice(
        `Laporan selesai & tervalidasi — ${item.namaTamu}${item.nomorTable ? ` (Table ${item.nomorTable})` : ''}.`,
      );
      reload();
      onDataChange?.();
    }
  };

  const ensureDateVisible = (savedDate: string) => {
    if (reportDateFilter && reportDateFilter !== savedDate) setReportDateFilter('');
    if (hasDateRange && !matchesReportDateRange(savedDate, dateRange)) {
      setBypassDateRange(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetOutlet =
      editingItem?.outlet || (isAllOutlets ? selectedFormOutlet.trim() : normalizedOutlet);
    const cleanTanggal = tanggalKunjungan.trim() || getTodayDateISO();

    const basePayload = {
      sumberKeluhan,
      namaTamu,
      nomorTable,
      nomorTelepon,
      tanggalKunjungan: cleanTanggal,
      waktuKunjungan,
      jumlahTamu,
      detailKeluhan,
      kronologiKejadian,
      hasilInvestigasi,
      actionPlan,
      langkahPreventif,
      statusAkhirTamu,
    };

    // Submit strictly acts as validation & completion marker ("Laporan Sudah Selesai").
    const missing = getGuestComplaintMissingFields({
      outlet: targetOutlet,
      ...basePayload,
    });

    if (missing.length > 0) {
      if (
        targetOutlet &&
        (namaTamu.trim() ||
          nomorTable.trim() ||
          detailKeluhan.trim() ||
          kronologiKejadian.trim() ||
          hasilInvestigasi.trim() ||
          actionPlan.trim() ||
          langkahPreventif.trim())
      ) {
        const draft = activeDraftRef.current;
        if (editingItem) {
          updateGuestComplaintItem(editingItem.outlet, editingItem.id, {
            ...basePayload,
            validated: false,
          });
        } else if (draft && draft.outlet === targetOutlet) {
          updateGuestComplaintItem(draft.outlet, draft.id, {
            ...basePayload,
            validated: false,
          });
        } else {
          const created = addGuestComplaintItem(targetOutlet, {
            ...basePayload,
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
        text: `Laporan belum selesai — lengkapi data berikut: ${missing.join(', ')}. (Progres otomatis tersimpan sebagai Draft di Laporan.)`,
      });
      return;
    }

    const finalPayload = {
      ...basePayload,
      validated: true,
    };

    if (editingItem) {
      const ok = updateGuestComplaintItem(editingItem.outlet, editingItem.id, finalPayload);
      if (!ok) {
        setFormNotice({ tone: 'error', text: 'Gagal menyimpan validasi laporan.' });
        return;
      }
      setLastSavedId(editingItem.id);
      setReportNotice(
        `Laporan selesai & tervalidasi — ${namaTamu.trim()} (Table ${nomorTable.trim()}) sudah ditandai selesai.`,
      );
      setFormNotice(null);
      ensureDateVisible(finalPayload.tanggalKunjungan);
      setSearchQuery('');
      setStatusFilter('ALL');
      resetForm(finalPayload.tanggalKunjungan);
      reload();
      setInnerTab('report');
      onDataChange?.();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const draft = activeDraftRef.current;
    if (draft && draft.outlet === targetOutlet) {
      const ok = updateGuestComplaintItem(draft.outlet, draft.id, finalPayload);
      if (ok) {
        setLastSavedId(draft.id);
        setReportNotice(
          `Laporan selesai & tervalidasi — ${namaTamu.trim()} (Table ${nomorTable.trim()} · ${targetOutlet}) sudah ditandai selesai.`,
        );
        setFormNotice(null);
        ensureDateVisible(finalPayload.tanggalKunjungan);
        setSearchQuery('');
        setStatusFilter('ALL');
        resetForm(finalPayload.tanggalKunjungan);
        reload();
        setInnerTab('report');
        onDataChange?.();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    const saved = addGuestComplaintItem(targetOutlet, finalPayload);
    if (!saved) {
      setFormNotice({ tone: 'error', text: 'Gagal menyimpan laporan keluhan.' });
      return;
    }
    setLastSavedId(saved.id);
    setReportNotice(
      `Laporan selesai & tervalidasi — ${saved.namaTamu} (Table ${saved.nomorTable} · ${saved.outlet}) sudah ditandai selesai.`,
    );
    setFormNotice(null);
    ensureDateVisible(saved.tanggalKunjungan);
    setSearchQuery('');
    setStatusFilter('ALL');
    resetForm(saved.tanggalKunjungan);
    reload();
    setInnerTab('report');
    onDataChange?.();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (item: GuestComplaintItem) => {
    deleteGuestComplaintItem(item.outlet, item.id);
    setConfirmDeleteId(null);
    if (editingItem?.id === item.id) resetForm();
    if (lastSavedId === item.id) setLastSavedId(null);
    reload();
    onDataChange?.();
  };

  const renderInputView = () => (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-black tracking-wide text-[#1E2A8A] uppercase sm:text-base">
              {editingItem
                ? 'Edit Guest Experience Complaint Report'
                : 'Guest Experience Complaint Report'}
            </h2>
            <p className="text-[11px] font-medium text-slate-500">
              Outlet:{' '}
              <b className="text-[#1E2A8A]">
                {activeFormOutlet || 'Pilih Outlet terlebih dahulu'}
              </b>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!editingItem && autoSavedAt && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <Save className="h-3 w-3" />
              Draft tersimpan{' '}
              {new Date(autoSavedAt).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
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

      {/* Outlet & Sumber Keluhan */}
      <div className="space-y-3.5">
        {isAllOutlets && !editingItem && (
          <div>
            <label
              htmlFor="gecr-outlet"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Outlet <span className="text-rose-500">*</span>
            </label>
            <select
              id="gecr-outlet"
              value={selectedFormOutlet}
              onChange={(e) => setSelectedFormOutlet(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Outlet --</option>
              {OUTLETS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="gecr-sumber"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Sumber Keluhan <span className="text-rose-500">*</span>
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {COMPLAINT_SOURCE_OPTIONS.map((opt) => {
              const active = sumberKeluhan.trim().toLowerCase() === opt.toLowerCase();
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSumberKeluhan(opt)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs'
                      : 'border-slate-200 bg-[#F4F5F9] text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <input
            id="gecr-sumber"
            type="text"
            value={sumberKeluhan}
            onChange={(e) => setSumberKeluhan(e.target.value)}
            placeholder="Pilih sumber keluhan di atas atau ketik manual..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* 1. INFORMASI TAMU */}
      <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-[#F8F9FC] p-4">
        <h3 className="flex items-center gap-2 text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
          <User className="h-4 w-4 text-[#6C3BFF]" />
          1. Informasi Tamu
        </h3>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="gecr-nama"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Nama Tamu <span className="text-rose-500">*</span>
            </label>
            <input
              id="gecr-nama"
              type="text"
              value={namaTamu}
              onChange={(e) => setNamaTamu(e.target.value)}
              placeholder="Nama lengkap tamu"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="gecr-table"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Nomor Table <span className="text-rose-500">*</span>
            </label>
            <input
              id="gecr-table"
              type="text"
              value={nomorTable}
              onChange={(e) => setNomorTable(e.target.value)}
              placeholder="Contoh: T12 / VIP 2"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="gecr-telp"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Nomor Telepon
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="gecr-telp"
                type="tel"
                value={nomorTelepon}
                onChange={(e) => setNomorTelepon(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 font-mono text-xs font-bold text-slate-900 placeholder-slate-400 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="gecr-pax"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Jumlah Tamu <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Users className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="gecr-pax"
                type="number"
                min={1}
                inputMode="numeric"
                value={jumlahTamu}
                onChange={(e) => setJumlahTamu(e.target.value)}
                placeholder="Contoh: 4"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 font-mono text-xs font-bold text-slate-900 placeholder-slate-400 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="gecr-tanggal"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Tanggal Kunjungan <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => openDatePicker(inputDateRef)}
                className="flex min-h-[42px] w-full items-center gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2 text-left text-xs font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
              >
                <CalendarDays className="h-4 w-4 shrink-0 text-[#6C3BFF]" />
                <span className="min-w-0 flex-1 truncate">
                  {tanggalKunjungan ? formatGuestComplaintDateID(tanggalKunjungan) : 'Pilih Tanggal'}
                </span>
                <span className="rounded-md border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-black text-[#6C3BFF] whitespace-nowrap">
                  Pilih Tanggal
                </span>
              </button>
              <input
                ref={inputDateRef}
                id="gecr-tanggal"
                type="date"
                value={tanggalKunjungan}
                onChange={(e) => setTanggalKunjungan(e.target.value)}
                tabIndex={-1}
                aria-label="Input tanggal kunjungan keluhan tamu"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: 'Kemarin', offset: -1 },
                { label: 'Hari Ini', offset: 0 },
                { label: 'Besok', offset: 1 },
              ].map((q) => {
                const iso = getOffsetDateISO(q.offset);
                return (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setTanggalKunjungan(iso)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      tanggalKunjungan === iso
                        ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="gecr-waktu"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Waktu Kunjungan <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Clock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="gecr-waktu"
                  type="time"
                  value={waktuKunjungan}
                  onChange={(e) => setWaktuKunjungan(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setWaktuKunjungan(getCurrentTimeHHMM())}
                className="min-h-[42px] rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-indigo-100 whitespace-nowrap"
              >
                Sekarang
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. DETAIL KELUHAN */}
      <div>
        <label
          htmlFor="gecr-detail"
          className="mb-1.5 block text-xs font-black tracking-wide text-[#1E2A8A] uppercase"
        >
          2. Detail Keluhan <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="gecr-detail"
          rows={3}
          value={detailKeluhan}
          onChange={(e) => setDetailKeluhan(e.target.value)}
          placeholder="Jelaskan secara jelas keluhan yang disampaikan tamu..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* 3. KRONOLOGI KEJADIAN */}
      <div>
        <label
          htmlFor="gecr-kronologi"
          className="mb-1.5 block text-xs font-black tracking-wide text-[#1E2A8A] uppercase"
        >
          3. Kronologi Kejadian <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="gecr-kronologi"
          rows={3}
          value={kronologiKejadian}
          onChange={(e) => setKronologiKejadian(e.target.value)}
          placeholder="Urutan waktu dan kejadian secara lengkap dari awal hingga selesai..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* 4. HASIL INVESTIGASI DAN ANALISA */}
      <div>
        <label
          htmlFor="gecr-investigasi"
          className="mb-1.5 block text-xs font-black tracking-wide text-[#1E2A8A] uppercase"
        >
          4. Hasil Investigasi dan Analisa <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="gecr-investigasi"
          rows={3}
          value={hasilInvestigasi}
          onChange={(e) => setHasilInvestigasi(e.target.value)}
          placeholder="Temuan penyebab utama (root cause) dari hasil pengecekan tim..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* 5. ACTION PLAN / TINDAKAN PERBAIKAN */}
      <div>
        <label
          htmlFor="gecr-action"
          className="mb-1.5 block text-xs font-black tracking-wide text-[#1E2A8A] uppercase"
        >
          5. Action Plan / Tindakan Perbaikan <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="gecr-action"
          rows={3}
          value={actionPlan}
          onChange={(e) => setActionPlan(e.target.value)}
          placeholder="Service recovery atau tindakan perbaikan yang langsung dilakukan..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* 6. LANGKAH PREVENTIF */}
      <div>
        <label
          htmlFor="gecr-preventif"
          className="mb-1.5 block text-xs font-black tracking-wide text-[#1E2A8A] uppercase"
        >
          6. Langkah Preventif <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="gecr-preventif"
          rows={3}
          value={langkahPreventif}
          onChange={(e) => setLangkahPreventif(e.target.value)}
          placeholder="Pencegahan agar kejadian serupa tidak terulang kembali..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* 7. STATUS AKHIR TAMU */}
      <div>
        <label
          htmlFor="gecr-status"
          className="mb-1.5 block text-xs font-black tracking-wide text-[#1E2A8A] uppercase"
        >
          7. Status Akhir Tamu <span className="text-rose-500">*</span>
        </label>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {COMPLAINT_FINAL_STATUS_OPTIONS.map((opt) => {
            const active = statusAkhirTamu.trim().toLowerCase() === opt.toLowerCase();
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setStatusAkhirTamu(opt)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  active
                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs'
                    : 'border-slate-200 bg-[#F4F5F9] text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        <input
          id="gecr-status"
          type="text"
          value={statusAkhirTamu}
          onChange={(e) => setStatusAkhirTamu(e.target.value)}
          placeholder="Pilih status di atas atau tuliskan keterangan akhir tamu..."
          className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* Submit */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-[11px] font-medium text-slate-500">
          Data otomatis tersimpan sebagai <b className="text-amber-700">Draft</b> di Laporan saat
          diisi. Tombol Submit menandai laporan{' '}
          <b className="text-emerald-700">sudah selesai &amp; lengkap</b>.
        </p>
        <button
          type="submit"
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E2A8A] px-6 py-2.5 text-sm font-black tracking-wide text-white uppercase shadow-sm transition-colors hover:bg-[#17206B] sm:w-auto"
        >
          <CheckCircle2 className="h-4 w-4" />
          {editingItem ? 'Submit (Validasi Selesai)' : 'Submit (Laporan Selesai)'}
        </button>
      </div>
    </form>
  );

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
              Ada {hiddenByDateRangeCount} laporan di luar filter tanggal aktif (
              {formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBypassDateRange(true)}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
          >
            Tampilkan Semua Tanggal
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
            Total Laporan
          </p>
          <p className="mt-1 font-mono text-xl font-black text-[#1E2A8A] tabular-nums">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
            {summary.validated} Selesai · {summary.draft} Draft
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-emerald-700 uppercase">
            Puas / Resolved
          </p>
          <p className="mt-1 font-mono text-xl font-black text-emerald-700 tabular-nums">
            {summary.resolved}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-emerald-600/80">Selesai baik</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-amber-700 uppercase">
            Masih Follow-Up
          </p>
          <p className="mt-1 font-mono text-xl font-black text-amber-800 tabular-nums">
            {summary.followUp}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-amber-700/80">Perlu pemantauan</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            Escalated
          </p>
          <p className="mt-1 font-mono text-xl font-black text-rose-700 tabular-nums">
            {summary.escalated}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-rose-600/80">Tidak puas</p>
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
            placeholder="Cari nama tamu, nomor table, telepon, sumber, keluhan, atau action plan..."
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
              {reportDateFilter
                ? formatGuestComplaintDateID(reportDateFilter)
                : 'Pilih Tanggal'}
            </span>
          </button>
          <input
            ref={reportDateRef}
            type="date"
            value={reportDateFilter}
            onChange={(e) => setReportDateFilter(e.target.value)}
            tabIndex={-1}
            aria-label="Filter tanggal laporan keluhan tamu"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          />
          {reportDateFilter && (
            <button
              type="button"
              onClick={() => setReportDateFilter('')}
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F4F5F9] p-1">
          {(['ALL', 'Resolved', 'Follow-Up', 'Escalated'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setStatusFilter(opt)}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all ${
                statusFilter === opt
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt === 'ALL' ? 'Semua' : opt}
            </button>
          ))}
        </div>
      </div>

      {/* Report Cards Grouped by Date */}
      {dayGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
          <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-bold text-slate-600">
            {allItems.length > 0
              ? 'Tidak ada laporan yang cocok dengan filter'
              : 'Belum ada Guest Experience Complaint Report'}
          </p>
          {editable && (
            <button
              type="button"
              onClick={() => setInnerTab('input')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5B2FE0]"
            >
              <Plus className="h-3.5 w-3.5" />
              Buat Laporan Keluhan
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {dayGroups.map((group) => (
            <div key={`gecr-day-${group.tanggal}`} className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Calendar className="h-4 w-4 text-[#1E2A8A]" />
                <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase sm:text-sm">
                  {group.label}
                </h3>
                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                  {group.items.length} Laporan
                </span>
              </div>

              {group.items.map((item) => (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-4 shadow-xs transition-colors sm:p-5 ${
                    lastSavedId === item.id
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-black text-[#1E2A8A]">
                          {item.namaTamu || 'Tanpa Nama'}
                        </h4>
                        <span className="rounded-md border border-indigo-200 bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-extrabold text-[#1E2A8A]">
                          {item.outlet}
                        </span>
                        {item.sumberKeluhan && (
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {item.sumberKeluhan}
                          </span>
                        )}
                        {item.statusAkhirTamu && (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getGuestComplaintStatusBadgeClasses(
                              item.statusAkhirTamu,
                            )}`}
                          >
                            {item.statusAkhirTamu}
                          </span>
                        )}
                        {item.validated ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Selesai
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                            <AlertCircle className="h-3 w-3" />
                            Draft
                          </span>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                        <span>
                          Table:{' '}
                          <b className="font-mono text-slate-700">{item.nomorTable || '-'}</b>
                        </span>
                        <span>·</span>
                        <span>{item.nomorTelepon || 'No. Telp -'}</span>
                        <span>·</span>
                        <span>Jam: {item.waktuKunjungan || '-'}</span>
                        <span>·</span>
                        <span>{item.jumlahTamu ? `${item.jumlahTamu} Tamu` : 'Pax -'}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          copyPlainTextSyncOrAsync(buildGuestComplaintWaText(item));
                          setCopiedId(item.id);
                          window.setTimeout(
                            () => setCopiedId((p) => (p === item.id ? null : p)),
                            2200,
                          );
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                          copiedId === item.id
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === item.id ? 'WA Tersalin' : 'Copy WA'}
                      </button>

                      {editable &&
                        (confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-rose-700"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            {!item.validated && (
                              <button
                                type="button"
                                onClick={() => handleQuickValidateRow(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Tandai Selesai
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label="Hapus laporan"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ))}
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                    <div className="rounded-xl bg-rose-50/50 p-3 border border-rose-100">
                      <dt className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
                        2. Detail Keluhan
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-slate-800">
                        {item.detailKeluhan || '-'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#F4F5F9] p-3">
                      <dt className="text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                        3. Kronologi Kejadian
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-slate-800">
                        {item.kronologiKejadian || '-'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#F4F5F9] p-3">
                      <dt className="text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                        4. Hasil Investigasi & Analisa
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-slate-800">
                        {item.hasilInvestigasi || '-'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-indigo-50/50 p-3 border border-indigo-100">
                      <dt className="text-[10px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                        5. Action Plan / Tindakan Perbaikan
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-slate-800">
                        {item.actionPlan || '-'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-emerald-50/50 p-3 border border-emerald-100 md:col-span-2">
                      <dt className="text-[10px] font-extrabold tracking-wide text-emerald-800 uppercase">
                        6. Langkah Preventif
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-slate-800">
                        {item.langkahPreventif || '-'}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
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
