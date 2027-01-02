import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FileText,
  MessageSquare,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import {
  formatDateRangeLabelID,
  matchesReportDateRange,
  type ReportDateRange,
} from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import {
  MANAGER_TABLE_VISIT_UPDATED_EVENT,
  TABLE_VISIT_JENIS_OPTIONS,
  buildManagerTableVisitWaText,
  formatTableVisitDateID,
  getTableVisitJenisBadgeClasses,
  getTableVisitJenisDisplayLabel,
  getTableVisitStatusTamuBadgeClasses,
  groupManagerTableVisitsByDate,
  loadManagerTableVisitItemsForOutlets,
  type TableVisitJenis,
} from '../utils/managerTableVisit';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
import { downloadManagerTableVisitPdf } from '../utils/pdfReport';

interface DashboardManagerTableVisitSectionProps {
  selectedOutlet: string;
  todayISO: string;
  dateRange?: ReportDateRange | null;
  onOpenMenuReport: (menuId: string) => void;
}

export function DashboardManagerTableVisitSection({
  selectedOutlet,
  todayISO,
  dateRange = null,
  onOpenMenuReport,
}: DashboardManagerTableVisitSectionProps) {
  const [dataVersion, setDataVersion] = useState(0);
  const [jenisFilter, setJenisFilter] = useState<'ALL' | TableVisitJenis>('ALL');
  const [showAllDates, setShowAllDates] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);

  useEffect(() => {
    const bump = () => setDataVersion((v) => v + 1);
    window.addEventListener(MANAGER_TABLE_VISIT_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    return () => {
      window.removeEventListener(MANAGER_TABLE_VISIT_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    };
  }, []);

  useEffect(() => {
    setShowAllDates(false);
  }, [dateRange?.start, dateRange?.end, todayISO]);

  const targetOutlets = useMemo(
    () => (selectedOutlet === 'ALL' ? [...OUTLETS] : [selectedOutlet]),
    [selectedOutlet],
  );
  const isAllOutlets = selectedOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : selectedOutlet;
  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const dateLabel = showAllDates
    ? 'Semua Tanggal'
    : hasDateRange
      ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
      : formatTableVisitDateID(todayISO);

  const visitData = useMemo(() => {
    void dataVersion;
    const allForOutlets = loadManagerTableVisitItemsForOutlets(targetOutlets);
    const inPeriod = showAllDates
      ? allForOutlets
      : allForOutlets.filter((it) =>
          hasDateRange
            ? matchesReportDateRange(it.tanggal, dateRange)
            : it.tanggal === todayISO,
        );
    const filtered = inPeriod.filter((it) =>
      jenisFilter === 'ALL' ? true : it.jenis === jenisFilter,
    );
    let complaint = 0;
    let masukan = 0;
    let comment = 0;
    let validated = 0;
    for (const it of inPeriod) {
      if (it.jenis === 'Complaint') complaint += 1;
      else if (it.jenis === 'Masukan') masukan += 1;
      else comment += 1;
      if (it.validated) validated += 1;
    }
    return {
      totalAll: allForOutlets.length,
      inPeriod,
      filtered,
      complaint,
      masukan,
      comment,
      validated,
      draft: inPeriod.length - validated,
    };
  }, [targetOutlets, showAllDates, hasDateRange, dateRange, todayISO, jenisFilter, dataVersion]);

  const handleCopyWa = () => {
    const groups = groupManagerTableVisitsByDate(visitData.filtered);
    if (groups.length === 0) return;
    const txt = groups
      .map((g) => buildManagerTableVisitWaText(outletLabel, g))
      .join('\n\n────────────────\n\n');
    copyPlainTextSyncOrAsync(txt);
    setCopiedWa(true);
    window.setTimeout(() => setCopiedWa(false), 2200);
  };

  const handleDownloadPdf = () => {
    if (visitData.filtered.length === 0) return;
    downloadManagerTableVisitPdf({
      items: visitData.filtered,
      outletLabel,
      dateLabel,
      kategoriLabel:
        jenisFilter === 'ALL' ? 'Semua' : getTableVisitJenisDisplayLabel(jenisFilter),
      todayISO,
      summary: {
        total: visitData.inPeriod.length,
        validated: visitData.validated,
        draft: visitData.draft,
        complaint: visitData.complaint,
        masukan: visitData.masukan,
        comment: visitData.comment,
      },
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F2FF] text-[#6C3BFF]">
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-black tracking-wide text-slate-900 uppercase sm:text-base">
              Manager Table Visit
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <span>{outletLabel}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#1E2A8A]">
                <Calendar className="h-3 w-3" />
                {dateLabel}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {visitData.totalAll > 0 && (
            <button
              type="button"
              onClick={() => setShowAllDates((v) => !v)}
              className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                showAllDates
                  ? 'border-[#6C3BFF] bg-[#F5F2FF] text-[#6C3BFF]'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {showAllDates ? 'Kembali ke Filter Tanggal' : `Semua (${visitData.totalAll})`}
            </button>
          )}
          <button
            type="button"
            disabled={visitData.filtered.length === 0}
            onClick={handleCopyWa}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
              copiedWa
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50'
            }`}
          >
            {copiedWa ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedWa ? 'WA Tersalin' : 'Copy WA'}
          </button>
          <button
            type="button"
            disabled={visitData.filtered.length === 0}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-extrabold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5" />
            Laporan PDF
          </button>
          <button
            type="button"
            onClick={() => onOpenMenuReport('managerTableVisit')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-3 py-1.5 text-[11px] font-extrabold text-white transition-colors hover:bg-[#17206B] whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            Laporan
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/70 px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
            Total Visit
          </p>
          <p className="mt-0.5 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
            {visitData.inPeriod.length}
          </p>
          <p className="text-[10px] font-semibold text-slate-500">
            {visitData.validated} Tervalidasi · {visitData.draft} Draft
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            Bad Comment
          </p>
          <p className="mt-0.5 font-mono text-lg font-black text-rose-700 tabular-nums">
            {visitData.complaint}
          </p>
          <p className="text-[10px] font-medium text-rose-600/80">Perlu Action Plan</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wide text-amber-700 uppercase">
            Masukan
          </p>
          <p className="mt-0.5 font-mono text-lg font-black text-amber-800 tabular-nums">
            {visitData.masukan}
          </p>
          <p className="text-[10px] font-medium text-amber-700/80">Saran perbaikan</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wide text-sky-700 uppercase">
            Good Comment
          </p>
          <p className="mt-0.5 font-mono text-lg font-black text-sky-800 tabular-nums">
            {visitData.comment}
          </p>
          <p className="text-[10px] font-medium text-sky-700/80">Apresiasi tamu</p>
        </div>
      </div>

      {/* Jenis Filter Tabs */}
      {visitData.inPeriod.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {(['ALL', ...TABLE_VISIT_JENIS_OPTIONS] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setJenisFilter(opt)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                jenisFilter === opt
                  ? 'bg-[#1E2A8A] text-white'
                  : 'bg-[#F4F5F9] text-slate-600 hover:bg-slate-200'
              }`}
            >
              {opt === 'ALL' ? 'Semua' : getTableVisitJenisDisplayLabel(opt)}
            </button>
          ))}
        </div>
      )}

      {/* Table or Empty State */}
      {visitData.filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-[#F4F5F9]/60 px-4 py-7 text-center">
          <p className="text-xs font-bold text-slate-600">
            {visitData.inPeriod.length > 0
              ? `Tidak ada data kategori ${jenisFilter} pada periode ini.`
              : `Belum ada laporan Manager Table Visit pada ${dateLabel}.`}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {!showAllDates && visitData.totalAll > 0 && (
              <button
                type="button"
                onClick={() => setShowAllDates(true)}
                className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-[11px] font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
              >
                Tampilkan {visitData.totalAll} Data Tersimpan
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenMenuReport('managerTableVisit')}
              className="rounded-lg bg-[#6C3BFF] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#5B2FE0]"
            >
              Buka Manager Table Visit
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[780px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                <th className="px-3 py-2 text-left">Tanggal & Jam Order</th>
                {isAllOutlets && <th className="px-3 py-2 text-left">Outlet</th>}
                <th className="px-3 py-2 text-left">Nomor Table</th>
                <th className="px-3 py-2 text-left">Nama Staff (Leader)</th>
                <th className="px-3 py-2 text-left">Staff Order</th>
                <th className="px-3 py-2 text-center">Kategori</th>
                <th className="px-3 py-2 text-left">Hasil Visit</th>
                <th className="px-3 py-2 text-left">Action Plan</th>
                <th className="px-3 py-2 text-center">Status Tamu</th>
                <th className="px-3 py-2 text-left">PIC</th>
                <th className="px-3 py-2 text-center">Validasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visitData.filtered.slice(0, 15).map((item) => (
                <tr key={item.id} className="align-top hover:bg-slate-50/70">
                  <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-700 tabular-nums whitespace-nowrap">
                    <div>{item.tanggal}</div>
                    <div className="text-[10px] font-medium text-slate-400">
                      {item.waktu || '-'}
                    </div>
                  </td>
                  {isAllOutlets && (
                    <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                      {item.outlet}
                    </td>
                  )}
                  <td className="px-3 py-2 font-extrabold text-[#1E2A8A] whitespace-nowrap">
                    {item.nomorTable || '-'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                    {item.handleBy || '-'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                    {item.staffOrder || '-'}
                  </td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getTableVisitJenisBadgeClasses(
                        item.jenis,
                      )}`}
                    >
                      {getTableVisitJenisDisplayLabel(item.jenis)}
                    </span>
                  </td>
                  <td className="max-w-[240px] px-3 py-2 whitespace-pre-wrap text-slate-800">
                    {item.detailKeluhan || '-'}
                  </td>
                  <td className="max-w-[220px] px-3 py-2 whitespace-pre-wrap text-slate-700">
                    {item.actionPlan || '-'}
                  </td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">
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
                  <td className="px-3 py-2 font-semibold text-[#1E2A8A] whitespace-nowrap">
                    {item.picLeader || '-'}
                  </td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">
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
                </tr>
              ))}
            </tbody>
          </table>
          {visitData.filtered.length > 15 && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">
              <span>Menampilkan 15 dari {visitData.filtered.length} laporan.</span>
              <button
                type="button"
                onClick={() => onOpenMenuReport('managerTableVisit')}
                className="font-extrabold text-[#1E2A8A] hover:underline"
              >
                Lihat Semua di Laporan →
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
