import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import { getTodayDateISO } from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import {
  QA_DIVISI_OPTIONS,
  QA_PERIODS,
  QUALITY_ASSURANCE_UPDATED_EVENT,
  addQualityAssuranceItem,
  buildQaMonthlyRows,
  buildQaQuarterlyRows,
  deleteQualityAssuranceItem,
  formatQaDateID,
  formatQaPercent,
  getAvailableQaYears,
  getQaGrade,
  getQaGradeBadgeClasses,
  loadQualityAssuranceItemsForOutlets,
  updateQualityAssuranceItem,
  type QaGrade,
  type QualityAssuranceItem,
} from '../utils/qualityAssurance';

interface QualityAssuranceSectionProps {
  outlet: string;
  mode: 'input' | 'report';
  editable?: boolean;
  onDataChange?: () => void;
}

type PeriodFilter = 'ALL' | 1 | 2 | 3 | 4;

export function QualityAssuranceSection({
  outlet,
  mode,
  editable = true,
  onDataChange,
}: QualityAssuranceSectionProps) {
  const normalizedOutlet = outlet.trim();
  const targetOutlets = useMemo(
    () => (normalizedOutlet ? [normalizedOutlet] : [...OUTLETS]),
    [normalizedOutlet],
  );

  const [revision, setRevision] = useState(0);
  const [divisi, setDivisi] = useState('Service');
  const [tanggalVisit, setTanggalVisit] = useState(() => getTodayDateISO());
  const [percentageInput, setPercentageInput] = useState('');
  const [notes, setNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOutlet, setEditingOutlet] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Report filters
  const [yearFilter, setYearFilter] = useState<number>(() => new Date().getFullYear());
  const [divisiFilter, setDivisiFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');

  const reload = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  useEffect(() => {
    const onUpdate = () => reload();
    window.addEventListener(QUALITY_ASSURANCE_UPDATED_EVENT, onUpdate);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onUpdate);
    return () => {
      window.removeEventListener(QUALITY_ASSURANCE_UPDATED_EVENT, onUpdate);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onUpdate);
    };
  }, [reload]);

  const allItems = useMemo(() => {
    void revision;
    return loadQualityAssuranceItemsForOutlets(targetOutlets);
  }, [targetOutlets, revision]);

  const availableYears = useMemo(() => getAvailableQaYears(allItems), [allItems]);

  const filteredItems = useMemo(() => {
    return allItems.filter((it) => {
      const y = Number((it.tanggalVisit || '').slice(0, 4));
      if (mode === 'report' && yearFilter && y !== yearFilter) return false;
      if (mode === 'report' && divisiFilter !== 'ALL' && it.divisi !== divisiFilter) {
        return false;
      }
      return true;
    });
  }, [allItems, mode, yearFilter, divisiFilter]);

  const monthlyRows = useMemo(
    () => buildQaMonthlyRows(filteredItems, mode === 'report' ? yearFilter : undefined),
    [filteredItems, mode, yearFilter],
  );

  const quarterlyRows = useMemo(
    () =>
      buildQaQuarterlyRows(
        monthlyRows,
        targetOutlets,
        yearFilter,
        divisiFilter,
        periodFilter,
      ),
    [monthlyRows, targetOutlets, yearFilter, divisiFilter, periodFilter],
  );

  const periodSummaryCards = useMemo(() => {
    return QA_PERIODS.map((period) => {
      const relevantMonths = monthlyRows.filter(
        (r) => r.year === yearFilter && period.months.includes(r.month),
      );
      const avg =
        relevantMonths.length > 0
          ? Math.round(
              (relevantMonths.reduce((sum, r) => sum + r.avgPercentage, 0) /
                relevantMonths.length) *
                100,
            ) / 100
          : null;
      return {
        period,
        avg,
        grade: avg !== null ? getQaGrade(avg) : null,
        monthCount: relevantMonths.length,
      };
    });
  }, [monthlyRows, yearFilter]);

  const overallStats = useMemo(() => {
    const visitCount = filteredItems.length;
    const avgOverall =
      visitCount > 0
        ? Math.round(
            (filteredItems.reduce((s, it) => s + it.percentage, 0) / visitCount) * 100,
          ) / 100
        : null;
    let excellent = 0;
    let satisfactory = 0;
    let toImprove = 0;
    for (const row of monthlyRows) {
      if (row.grade === 'Excellent') excellent += 1;
      else if (row.grade === 'Satisfactory') satisfactory += 1;
      else toImprove += 1;
    }
    return {
      visitCount,
      avgOverall,
      overallGrade: avgOverall !== null ? getQaGrade(avgOverall) : null,
      excellent,
      satisfactory,
      toImprove,
    };
  }, [filteredItems, monthlyRows]);

  const availableDivisions = useMemo(() => {
    const set = new Set<string>(QA_DIVISI_OPTIONS);
    for (const it of allItems) {
      if (it.divisi) set.add(it.divisi);
    }
    return Array.from(set);
  }, [allItems]);

  const parsedInputPct = useMemo(() => {
    const clean = percentageInput.replace(',', '.').trim();
    if (!clean) return null;
    const num = Number(clean);
    if (!Number.isFinite(num) || num < 0 || num > 100) return null;
    return Math.round(num * 100) / 100;
  }, [percentageInput]);

  const previewGrade: QaGrade | null =
    parsedInputPct !== null ? getQaGrade(parsedInputPct) : null;

  const resetForm = () => {
    setDivisi('Service');
    setTanggalVisit(getTodayDateISO());
    setPercentageInput('');
    setNotes('');
    setEditingId(null);
    setEditingOutlet('');
  };

  const handleSubmit = () => {
    const targetOutlet = editingId ? editingOutlet : normalizedOutlet;
    if (!targetOutlet) {
      setFormNotice({
        type: 'error',
        message: 'Pilih nama outlet terlebih dahulu.',
      });
      return;
    }
    if (!tanggalVisit.trim()) {
      setFormNotice({
        type: 'error',
        message: 'Tanggal Visit wajib diisi.',
      });
      return;
    }
    if (parsedInputPct === null) {
      setFormNotice({
        type: 'error',
        message: 'Masukkan nilai Percentage yang valid antara 0 sampai 100.',
      });
      return;
    }

    if (editingId) {
      const ok = updateQualityAssuranceItem({
        outlet: targetOutlet,
        id: editingId,
        divisi,
        tanggalVisit,
        percentage: parsedInputPct,
        notes,
      });
      if (ok) {
        setFormNotice({
          type: 'success',
          message: `Penilaian QA ${targetOutlet} (${formatQaPercent(parsedInputPct)} - ${getQaGrade(parsedInputPct)}) berhasil diperbarui dan disinkronkan ke Supabase.`,
        });
        resetForm();
        onDataChange?.();
      }
      return;
    }

    const created = addQualityAssuranceItem({
      outlet: targetOutlet,
      divisi,
      tanggalVisit,
      percentage: parsedInputPct,
      notes,
    });
    if (created) {
      setFormNotice({
        type: 'success',
        message: `Penilaian QA ${targetOutlet} (${formatQaPercent(created.percentage)} - ${getQaGrade(created.percentage)}) berhasil disimpan ke Supabase.`,
      });
      resetForm();
      onDataChange?.();
    }
  };

  const handleStartEdit = (item: QualityAssuranceItem) => {
    setEditingId(item.id);
    setEditingOutlet(item.outlet);
    setDivisi(item.divisi || 'Service');
    setTanggalVisit(item.tanggalVisit || getTodayDateISO());
    setPercentageInput(String(item.percentage));
    setNotes(item.notes || '');
    setFormNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (item: QualityAssuranceItem) => {
    const ok = deleteQualityAssuranceItem(item.outlet, item.id);
    setConfirmDeleteId(null);
    if (ok) {
      if (editingId === item.id) resetForm();
      onDataChange?.();
    }
  };

  const renderGradeLegend = () => (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-[#F4F5F9]/80 px-3.5 py-2.5 text-xs">
      <span className="font-extrabold text-[#1E2A8A]">Kategori Penilaian Perbulan:</span>
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-bold text-rose-800">
        To Improve: 0% – 84%
      </span>
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">
        Satisfactory: 85% – 90%
      </span>
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800">
        Excellent: 91% – 100%
      </span>
    </div>
  );

  const renderGradeBadge = (grade: QaGrade | null) => {
    if (!grade) return <span className="text-slate-400">-</span>;
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${getQaGradeBadgeClasses(grade)}`}
      >
        {grade === 'Excellent' ? (
          <Award className="h-3 w-3" />
        ) : (
          <ShieldCheck className="h-3 w-3" />
        )}
        {grade}
      </span>
    );
  };

  const renderInputForm = () => (
    <div className="space-y-4 rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E2A8A] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-[#1E2A8A]">
              {editingId ? 'Edit Penilaian Quality Assurance' : 'Input Visit Quality Assurance'}
            </h3>
            <p className="text-[11px] font-medium text-slate-600">
              Outlet: <strong>{editingId ? editingOutlet : normalizedOutlet || 'Belum dipilih'}</strong> · Divisi Service
            </p>
          </div>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            Batal Edit
          </button>
        )}
      </div>

      {renderGradeLegend()}

      {formNotice && (
        <div
          role={formNotice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            formNotice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{formNotice.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div>
          <label
            htmlFor="qa-divisi"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Divisi Service <span className="text-[#FF4D2E]">*</span>
          </label>
          <select
            id="qa-divisi"
            value={divisi}
            onChange={(e) => setDivisi(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
          >
            {QA_DIVISI_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'Service' ? 'Service (Utama)' : opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="qa-tanggal-visit"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Tanggal Visit <span className="text-[#FF4D2E]">*</span>
          </label>
          <input
            id="qa-tanggal-visit"
            type="date"
            value={tanggalVisit}
            onChange={(e) => setTanggalVisit(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="qa-percentage"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Input Percentage (%) <span className="text-[#FF4D2E]">*</span>
          </label>
          <div className="relative">
            <input
              id="qa-percentage"
              type="text"
              inputMode="decimal"
              value={percentageInput}
              onChange={(e) => setPercentageInput(e.target.value)}
              placeholder="Contoh: 88 atau 92.5"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-9 pl-3 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-[#3B5BDB] focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-extrabold text-slate-400">
              %
            </span>
          </div>
          {previewGrade && (
            <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              <span>Kategori otomatis:</span>
              {renderGradeBadge(previewGrade)}
            </div>
          )}
        </div>

        <div className="sm:col-span-3">
          <label
            htmlFor="qa-notes"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Catatan / Keterangan Visit (Opsional)
          </label>
          <textarea
            id="qa-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Grooming rapi, kecepatan greeting baik, area toilet perlu peningkatan..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={handleSubmit}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1E2A8A] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-[#17206B]"
        >
          {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {editingId ? 'Simpan Perubahan QA' : 'Simpan Penilaian QA'}
        </button>
      </div>
    </div>
  );

  const renderVisitHistoryTable = (items: QualityAssuranceItem[], title: string) => (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-[#1E2A8A]" />
          <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
            {title} ({items.length})
          </h3>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs font-semibold text-slate-400">
          Belum ada data visit Quality Assurance.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead className="bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
              <tr className="border-b border-slate-200">
                <th className="w-10 px-3 py-2.5 text-center">No</th>
                <th className="px-3 py-2.5 text-left">Outlet</th>
                <th className="px-3 py-2.5 text-left">Divisi</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Tanggal Visit</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Percentage</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Nilai / Kategori</th>
                <th className="px-3 py-2.5 text-left">Catatan</th>
                {editable && <th className="w-24 px-3 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item, idx) => {
                const grade = getQaGrade(item.percentage);
                return (
                  <tr key={item.id} className="hover:bg-[#F4F5F9]/60">
                    <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">{item.outlet}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700">
                      {item.divisi}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700 whitespace-nowrap">
                      {formatQaDateID(item.tanggalVisit)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                      {formatQaPercent(item.percentage)}
                    </td>
                    <td className="px-3 py-2.5">{renderGradeBadge(grade)}</td>
                    <td className="max-w-[240px] truncate px-3 py-2.5 text-slate-600">
                      {item.notes || '-'}
                    </td>
                    {editable && (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="rounded-md bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-700"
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
                              title="Edit penilaian"
                              onClick={() => handleStartEdit(item)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Hapus penilaian"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
    </div>
  );

  if (mode === 'input') {
    return (
      <div className="space-y-5">
        {editable && renderInputForm()}
        {renderVisitHistoryTable(
          filteredItems,
          normalizedOutlet
            ? `Riwayat Visit QA — ${normalizedOutlet}`
            : 'Riwayat Visit QA',
        )}
      </div>
    );
  }

  // REPORT MODE
  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[#1E2A8A]" />
            <label htmlFor="qa-year-filter" className="text-xs font-bold text-slate-600">
              Tahun:
            </label>
            <select
              id="qa-year-filter"
              value={yearFilter}
              onChange={(e) => setYearFilter(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-extrabold text-[#1E2A8A] focus:border-[#3B5BDB] focus:outline-none"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <label htmlFor="qa-divisi-filter" className="text-xs font-bold text-slate-600">
              Divisi:
            </label>
            <select
              id="qa-divisi-filter"
              value={divisiFilter}
              onChange={(e) => setDivisiFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:border-[#3B5BDB] focus:outline-none"
            >
              <option value="ALL">Semua Divisi</option>
              {availableDivisions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
        <span className="text-xs font-bold text-slate-500">
          Outlet: <strong className="text-[#1E2A8A]">{normalizedOutlet || 'Semua Outlet'}</strong>
        </span>
      </div>

      {renderGradeLegend()}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#C7D2FE] bg-gradient-to-br from-[#EEF2FF] to-white p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
            Rata-Rata QA ({yearFilter})
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-[#1E2A8A] tabular-nums">
            {formatQaPercent(overallStats.avgOverall)}
          </p>
          <div className="mt-1.5">{renderGradeBadge(overallStats.overallGrade)}</div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-emerald-700 uppercase">
            Bulan Excellent (91–100%)
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-emerald-800 tabular-nums">
            {overallStats.excellent}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-emerald-700">
            dari {monthlyRows.length} bulan tercatat
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-amber-700 uppercase">
            Bulan Satisfactory (85–90%)
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-amber-800 tabular-nums">
            {overallStats.satisfactory}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-amber-700">
            dari {monthlyRows.length} bulan tercatat
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            Bulan To Improve (0–84%)
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-rose-800 tabular-nums">
            {overallStats.toImprove}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-rose-700">
            Total visit: {overallStats.visitCount}
          </p>
        </div>
      </div>

      {/* Inline edit form if user clicks Edit inside Report */}
      {editable && editingId && renderInputForm()}

      {/* TABLE 1: LAPORAN PERBULAN */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1E2A8A]" />
            <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
              Tabel Laporan Perbulan ({monthlyRows.length})
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Outlet · Bulan · Percentage dan Nilai
          </span>
        </div>

        {monthlyRows.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs font-semibold text-slate-400">
            Belum ada penilaian Quality Assurance untuk tahun {yearFilter}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-xs">
              <thead className="bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="w-10 px-3 py-2.5 text-center">No</th>
                  <th className="px-3 py-2.5 text-left">Outlet</th>
                  <th className="px-3 py-2.5 text-left">Divisi</th>
                  <th className="px-3 py-2.5 text-left">Bulan</th>
                  <th className="px-3 py-2.5 text-center">Visit</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Percentage</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.map((row, idx) => (
                  <tr key={row.key} className="hover:bg-[#F4F5F9]/60">
                    <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">{row.outlet}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700">
                      {row.divisi}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-800 whitespace-nowrap">
                      {row.monthLabel}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-slate-600 tabular-nums">
                      {row.visitCount}x
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-sm font-black text-slate-900 tabular-nums">
                      {formatQaPercent(row.avgPercentage)}
                    </td>
                    <td className="px-3 py-2.5">{renderGradeBadge(row.grade)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Ringkasan 4 Kartu Periode */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {periodSummaryCards.map(({ period, avg, grade, monthCount }) => (
          <button
            key={`p-card-${period.id}`}
            type="button"
            onClick={() =>
              setPeriodFilter((prev) => (prev === period.id ? 'ALL' : period.id))
            }
            className={`rounded-2xl border p-3.5 text-left transition-colors ${
              periodFilter === period.id
                ? 'border-[#3B5BDB] bg-[#EEF2FF] ring-2 ring-[#C7D2FE]'
                : 'border-slate-200 bg-white hover:border-[#C7D2FE]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-[#1E2A8A]">{period.label}</span>
              <span className="text-[10px] font-bold text-slate-500">
                {period.shortRange}
              </span>
            </div>
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              {period.monthLabels.join(', ')}
            </p>
            <div className="mt-2.5 flex items-end justify-between gap-2">
              <span className="font-mono text-xl font-black text-slate-900 tabular-nums">
                {formatQaPercent(avg)}
              </span>
              {grade ? (
                renderGradeBadge(grade)
              ) : (
                <span className="text-[10px] font-semibold text-slate-400">
                  Belum ada data
                </span>
              )}
            </div>
            <p className="mt-1 text-[10px] font-semibold text-slate-400">
              {monthCount > 0 ? `${monthCount} bulan terhitung` : 'Klik untuk filter'}
            </p>
          </button>
        ))}
      </div>

      {/* TABLE 2: LAPORAN PER 3 PERIODE (RATA-RATA 3 BULAN) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#6C3BFF]" />
            <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
              Tabel Laporan Per 3 Periode — Rata-Rata 3 Bulan ({yearFilter})
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 1, label: 'P1' },
                { id: 2, label: 'P2' },
                { id: 3, label: 'P3' },
                { id: 4, label: 'P4' },
              ] as const
            ).map((opt) => (
              <button
                key={String(opt.id)}
                type="button"
                onClick={() => setPeriodFilter(opt.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  periodFilter === opt.id
                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead className="bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
              <tr className="border-b border-slate-200">
                <th className="px-3 py-2.5 text-left">Outlet</th>
                <th className="px-3 py-2.5 text-left">Divisi</th>
                <th className="px-3 py-2.5 text-left">Periode (3 Bulan)</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Bulan 1</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Bulan 2</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Bulan 3</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  Rata-Rata (%)
                </th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Nilai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quarterlyRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs font-semibold text-slate-400"
                  >
                    Belum ada data periode Quality Assurance untuk tahun {yearFilter}.
                  </td>
                </tr>
              ) : (
                quarterlyRows.map((row) => (
                  <tr key={row.key} className="hover:bg-[#F4F5F9]/60">
                    <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">{row.outlet}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700">
                      {row.divisi}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-bold text-slate-800">{row.period.label}</span>
                      <span className="ml-1.5 text-[11px] text-slate-500">
                        ({row.period.monthLabels.join(', ')})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      <span className="mr-1 text-[10px] font-sans text-slate-400">
                        {row.period.monthLabels[0].slice(0, 3)}:
                      </span>
                      {formatQaPercent(row.monthPercentages[0])}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      <span className="mr-1 text-[10px] font-sans text-slate-400">
                        {row.period.monthLabels[1].slice(0, 3)}:
                      </span>
                      {formatQaPercent(row.monthPercentages[1])}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      <span className="mr-1 text-[10px] font-sans text-slate-400">
                        {row.period.monthLabels[2].slice(0, 3)}:
                      </span>
                      {formatQaPercent(row.monthPercentages[2])}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-sm font-black text-[#1E2A8A] tabular-nums whitespace-nowrap">
                      {formatQaPercent(row.avgPercentage)}
                    </td>
                    <td className="px-3 py-2.5">{renderGradeBadge(row.grade)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Visit List */}
      {renderVisitHistoryTable(
        filteredItems,
        `Detail Visit Quality Assurance (${yearFilter})`,
      )}
    </div>
  );
}
