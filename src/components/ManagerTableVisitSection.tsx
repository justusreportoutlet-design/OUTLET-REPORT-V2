import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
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
  addManagerTableVisitItem,
  buildManagerTableVisitWaText,
  deleteManagerTableVisitItem,
  formatTableVisitDateID,
  getTableVisitJenisBadgeClasses,
  getTableVisitJenisButtonActiveClasses,
  groupManagerTableVisitsByDate,
  loadManagerTableVisitItems,
  loadManagerTableVisitItemsForOutlets,
  updateManagerTableVisitItem,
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

  const [revision, setRevision] = useState(0);
  const [innerTab, setInnerTab] = useState<'input' | 'report'>(
    mode === 'input' && editable ? 'input' : 'report',
  );

  // Input form state
  const [tanggal, setTanggal] = useState(defaultDate);
  const [waktu, setWaktu] = useState<string>(() => getCurrentTimeHHMM());
  const [nomorTable, setNomorTable] = useState('');
  const [jenis, setJenis] = useState<TableVisitJenis>('Complaint');
  const [detailKeluhan, setDetailKeluhan] = useState('');
  const [handleBy, setHandleBy] = useState('');
  const [picLeader, setPicLeader] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [editingItem, setEditingItem] = useState<{
    id: string;
    outlet: string;
  } | null>(null);
  const [formNotice, setFormNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Report filter & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [jenisFilter, setJenisFilter] = useState<'ALL' | TableVisitJenis>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedDateKey, setCopiedDateKey] = useState<string | null>(null);

  const reload = useCallback(() => setRevision((n) => n + 1), []);

  useEffect(() => {
    setInnerTab(mode === 'input' && editable ? 'input' : 'report');
  }, [mode, editable]);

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

  const activeFormOutlet = editingItem?.outlet || (isAllOutlets ? '' : normalizedOutlet);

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

  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((it) => {
      if (hasDateRange && !matchesReportDateRange(it.tanggal, dateRange)) {
        return false;
      }
      if (jenisFilter !== 'ALL' && it.jenis !== jenisFilter) return false;
      if (!q) return true;
      const hay = `${it.outlet} ${it.tanggal} ${it.waktu} ${it.nomorTable} ${it.jenis} ${it.detailKeluhan} ${it.handleBy} ${it.picLeader} ${it.actionPlan}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, hasDateRange, dateRange, jenisFilter, searchQuery]);

  const dayGroups = useMemo(
    () => groupManagerTableVisitsByDate(filteredItems),
    [filteredItems],
  );

  const summary = useMemo(() => {
    let complaint = 0;
    let masukan = 0;
    let comment = 0;
    for (const it of filteredItems) {
      if (it.jenis === 'Complaint') complaint += 1;
      else if (it.jenis === 'Masukan') masukan += 1;
      else comment += 1;
    }
    return {
      total: filteredItems.length,
      complaint,
      masukan,
      comment,
      days: dayGroups.length,
    };
  }, [filteredItems, dayGroups.length]);

  const resetForm = () => {
    setTanggal((date || '').trim() || getTodayDateISO());
    setWaktu(getCurrentTimeHHMM());
    setNomorTable('');
    setJenis('Complaint');
    setDetailKeluhan('');
    setHandleBy('');
    setPicLeader('');
    setActionPlan('');
    setEditingItem(null);
  };

  const handleStartEdit = (item: ManagerTableVisitItem) => {
    setEditingItem({ id: item.id, outlet: item.outlet });
    setTanggal(item.tanggal);
    setWaktu(item.waktu || getCurrentTimeHHMM());
    setNomorTable(item.nomorTable);
    setJenis(item.jenis);
    setDetailKeluhan(item.detailKeluhan);
    setHandleBy(item.handleBy);
    setPicLeader(item.picLeader);
    setActionPlan(item.actionPlan);
    setFormNotice(null);
    setInnerTab('input');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetOutlet = editingItem?.outlet || (isAllOutlets ? '' : normalizedOutlet);
    if (!targetOutlet) {
      setFormNotice({
        tone: 'error',
        text: 'Pilih Nama Outlet terlebih dahulu sebelum submit.',
      });
      return;
    }
    if (!nomorTable.trim()) {
      setFormNotice({
        tone: 'error',
        text: 'Nomor Table wajib diisi.',
      });
      return;
    }
    if (!detailKeluhan.trim()) {
      setFormNotice({
        tone: 'error',
        text: 'Detail Keluhan / Masukan / Comment wajib diisi.',
      });
      return;
    }

    if (editingItem) {
      const ok = updateManagerTableVisitItem(editingItem.outlet, editingItem.id, {
        tanggal,
        waktu,
        nomorTable,
        jenis,
        detailKeluhan,
        handleBy,
        picLeader,
        actionPlan,
      });
      if (ok) {
        setFormNotice({
          tone: 'success',
          text: `Data Table Visit tanggal ${formatTableVisitDateID(tanggal)} berhasil diperbarui.`,
        });
        resetForm();
        onDataChange?.();
      } else {
        setFormNotice({
          tone: 'error',
          text: 'Gagal memperbarui data Table Visit.',
        });
      }
      return;
    }

    addManagerTableVisitItem(targetOutlet, {
      tanggal,
      waktu,
      nomorTable,
      jenis,
      detailKeluhan,
      handleBy,
      picLeader,
      actionPlan,
    });
    setFormNotice({
      tone: 'success',
      text: `Manager Table Visit (Table ${nomorTable.trim()} · ${jenis}) berhasil disimpan.`,
    });
    resetForm();
    onDataChange?.();
  };

  const handleDelete = (item: ManagerTableVisitItem) => {
    deleteManagerTableVisitItem(item.outlet, item.id);
    setConfirmDeleteId(null);
    if (editingItem?.id === item.id) {
      resetForm();
    }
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

      {/* Tanggal, Waktu, Nomor Table */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div>
          <label
            htmlFor="mtv-tanggal"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Tanggal <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="mtv-tanggal"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-2 pr-3 pl-9 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="mtv-waktu"
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Waktu <span className="text-rose-500">*</span>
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

        <div>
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

      {/* Jenis: Complaint / Masukan / Comment */}
      <div>
        <span className="mb-1.5 block text-xs font-bold text-slate-700">
          Jenis / Complaint / Masukan / Comment <span className="text-rose-500">*</span>
        </span>
        <div className="grid grid-cols-3 gap-2">
          {TABLE_VISIT_JENIS_OPTIONS.map((opt) => {
            const active = jenis === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setJenis(opt)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold transition-all sm:text-sm ${
                  active
                    ? getTableVisitJenisButtonActiveClasses(opt)
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      {/* Detail Keluhan */}
      <div>
        <label
          htmlFor="mtv-detail"
          className="mb-1.5 block text-xs font-bold text-slate-700"
        >
          Detail Keluhan / Masukan / Comment <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="mtv-detail"
          rows={3}
          value={detailKeluhan}
          onChange={(e) => setDetailKeluhan(e.target.value)}
          placeholder="Tuliskan detail keluhan, masukan, atau komentar dari tamu..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* Handle By & PIC / Leader */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="mtv-handle"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
          >
            <Users className="h-3.5 w-3.5 text-[#3B5BDB]" />
            <span>Handle By (Staff Man Power)</span>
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
              placeholder="Ketik nama staff (data Man Power kosong)"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          )}
        </div>

        <div>
          <label
            htmlFor="mtv-pic"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#6C3BFF]" />
            <span>PIC / Leader</span>
          </label>
          {leaderOptions.leaders.length > 0 || leaderOptions.others.length > 0 ? (
            <select
              id="mtv-pic"
              value={picLeader}
              onChange={(e) => setPicLeader(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Leader / Man Power --</option>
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
              placeholder="Ketik nama PIC / Leader"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Action Plan */}
      <div>
        <label
          htmlFor="mtv-action"
          className="mb-1.5 block text-xs font-bold text-slate-700"
        >
          Action Plan
        </label>
        <textarea
          id="mtv-action"
          rows={3}
          value={actionPlan}
          onChange={(e) => setActionPlan(e.target.value)}
          placeholder="Tindakan perbaikan / tindak lanjut yang dilakukan..."
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>

      {/* Submit */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
        <button
          type="submit"
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E2A8A] px-6 py-2.5 text-sm font-black tracking-wide text-white uppercase shadow-sm transition-colors hover:bg-[#17206B] sm:w-auto"
        >
          {editingItem ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {editingItem ? 'Simpan Perubahan' : 'Submit'}
        </button>
      </div>
    </form>
  );

  const renderReportView = () => (
    <div className="space-y-4">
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
            {summary.days} tanggal tercatat
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            Complaint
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
            Comment
          </p>
          <p className="mt-1 font-mono text-xl font-black text-sky-800 tabular-nums">
            {summary.comment}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-sky-700/80">
            Apresiasi / catatan tamu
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
              {opt === 'ALL' ? 'Semua' : opt}
            </button>
          ))}
        </div>
        {hasDateRange && (
          <span className="rounded-lg border border-indigo-200 bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A]">
            Filter: {formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}
          </span>
        )}
      </div>

      {/* Daily Grouped Recap Tables (Editable per row) */}
      {dayGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
          <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-bold text-slate-600">
            Belum ada data Manager Table Visit
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Gunakan tab Input untuk mencatat hasil table visit, keluhan, masukan, atau komentar tamu.
          </p>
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
                      Complaint: {group.complaintCount}
                    </span>
                  )}
                  {group.masukanCount > 0 && (
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                      Masukan: {group.masukanCount}
                    </span>
                  )}
                  {group.commentCount > 0 && (
                    <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                      Comment: {group.commentCount}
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
                      <th className="w-20 px-3 py-2.5 text-center">Waktu</th>
                      <th className="w-24 px-3 py-2.5 text-left">Table</th>
                      {isAllOutlets && (
                        <th className="px-3 py-2.5 text-left">Outlet</th>
                      )}
                      <th className="w-28 px-3 py-2.5 text-center">Jenis</th>
                      <th className="px-3 py-2.5 text-left">Detail Keluhan / Masukan</th>
                      <th className="px-3 py-2.5 text-left">Handle By</th>
                      <th className="px-3 py-2.5 text-left">PIC / Leader</th>
                      <th className="px-3 py-2.5 text-left">Action Plan</th>
                      {editable && (
                        <th className="w-28 px-3 py-2.5 text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map((item) => (
                      <tr key={item.id} className="align-top hover:bg-slate-50/70">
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
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getTableVisitJenisBadgeClasses(
                              item.jenis,
                            )}`}
                          >
                            {item.jenis}
                          </span>
                        </td>
                        <td className="max-w-[260px] px-3 py-2.5 whitespace-pre-wrap text-slate-800">
                          {item.detailKeluhan || '-'}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          {item.handleBy || '-'}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#1E2A8A] whitespace-nowrap">
                          {item.picLeader || '-'}
                        </td>
                        <td className="max-w-[240px] px-3 py-2.5 whitespace-pre-wrap text-slate-700">
                          {item.actionPlan || '-'}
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
