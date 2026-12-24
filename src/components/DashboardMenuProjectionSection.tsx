import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  FileCode2,
  Image as ImageIcon,
  Send,
  Target,
  X,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import {
  formatDateRangeLabelID,
  formatRupiah,
  matchesReportDateRange,
  type ReportDateRange,
} from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import {
  MENU_PROJECTION_UPDATED_EVENT,
  aggregateStaffProjectionRanking,
  computeAchievementStats,
  formatProjectionDateID,
  getAchievementToneClasses,
  loadMenuProjectionForOutlets,
} from '../utils/menuProjection';
import {
  buildMenuProjectionRecapWaText,
  copyMenuProjectionImageToClipboard,
  downloadMenuProjectionHtmlFile,
  downloadMenuProjectionImagePng,
  renderMenuProjectionCanvasDataUrl,
  type MenuProjectionExportData,
} from '../utils/menuProjectionImageExport';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';

interface DashboardMenuProjectionSectionProps {
  selectedOutlet: string;
  todayISO: string;
  dateRange?: ReportDateRange | null;
  onOpenMenuReport: (menuId: string) => void;
}

export function DashboardMenuProjectionSection({
  selectedOutlet,
  todayISO,
  dateRange = null,
  onOpenMenuReport,
}: DashboardMenuProjectionSectionProps) {
  const [dataVersion, setDataVersion] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [exportData, setExportData] = useState<MenuProjectionExportData | null>(null);
  const [imgUrl, setImgUrl] = useState('');
  const [waText, setWaText] = useState('');
  const [copiedImg, setCopiedImg] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [copyImgFailed, setCopyImgFailed] = useState(false);

  useEffect(() => {
    const bump = () => setDataVersion((v) => v + 1);
    window.addEventListener(MENU_PROJECTION_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    window.addEventListener('manpower-updated', bump);
    return () => {
      window.removeEventListener(MENU_PROJECTION_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
      window.removeEventListener('manpower-updated', bump);
    };
  }, []);

  const targetOutlets = useMemo(
    () => (selectedOutlet === 'ALL' ? [...OUTLETS] : [selectedOutlet]),
    [selectedOutlet],
  );
  const isAllOutlets = selectedOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : selectedOutlet;
  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const dateLabel = hasDateRange
    ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
    : formatProjectionDateID(todayISO);
  const fileDateSlug = hasDateRange
    ? `${dateRange!.start}_${dateRange!.end}`
    : todayISO;

  const projectionData = useMemo(() => {
    void dataVersion;
    const all = loadMenuProjectionForOutlets(targetOutlets);
    const filtered = all.filter((row) =>
      hasDateRange
        ? matchesReportDateRange(row.date, dateRange)
        : row.date === todayISO,
    );
    const staffRows = aggregateStaffProjectionRanking(filtered);
    const totals = computeAchievementStats(
      filtered.flatMap((row) => row.daily.staffEntries.flatMap((s) => s.items)),
    );
    return { staffRows, totals, entryCount: filtered.length };
  }, [targetOutlets, hasDateRange, dateRange, todayISO, dataVersion]);

  const handleOpenGambarHtml = () => {
    const data: MenuProjectionExportData = {
      outletLabel,
      dateLabel,
      fileDateSlug,
      totalTargetQty: projectionData.totals.targetQty,
      totalActualQty: projectionData.totals.actualQty,
      totalQtyPct: projectionData.totals.qtyPct,
      totalTargetValue: projectionData.totals.targetValue,
      totalActualValue: projectionData.totals.actualValue,
      staffRows: projectionData.staffRows,
      showOutletCol: isAllOutlets,
    };
    const generatedUrl = renderMenuProjectionCanvasDataUrl(data);
    const txt = buildMenuProjectionRecapWaText(data);
    setExportData(data);
    setImgUrl(generatedUrl);
    setWaText(txt);
    setCopiedImg(false);
    setCopiedWa(false);
    setCopyImgFailed(false);
    setModalOpen(true);
  };

  const overallTone = getAchievementToneClasses(projectionData.totals.qtyPct);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 bg-[#F4F5F9]/70 px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Target className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 sm:text-base">
              Menu Projection {hasDateRange ? '' : 'Hari Ini'}
            </h2>
            <p className="text-[11px] font-medium text-slate-500">
              {outletLabel} · {dateLabel} · {projectionData.staffRows.length} staff
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenGambarHtml}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3 py-1.5 text-xs font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100 whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Gambar HTML
          </button>
          <button
            type="button"
            onClick={() => onOpenMenuReport('menuProjection')}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700 whitespace-nowrap"
          >
            <Award className="h-3.5 w-3.5" />
            Achievement Report
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 border-b border-slate-100 px-4 py-3 sm:grid-cols-4 sm:px-5">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Total Target
          </p>
          <p className="mt-0.5 font-mono text-base font-black text-slate-900 tabular-nums">
            {projectionData.totals.targetQty.toLocaleString('id-ID')} Qty
          </p>
        </div>
        <div className="rounded-xl border border-[#C7D2FE]/80 bg-[#EEF2FF]/60 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#3B5BDB]">
            Total Actual
          </p>
          <p className="mt-0.5 font-mono text-base font-black text-[#1E2A8A] tabular-nums">
            {projectionData.totals.actualQty.toLocaleString('id-ID')} Qty
          </p>
        </div>
        <div className={`rounded-xl border px-3 py-2 ${overallTone.badge}`}>
          <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
            Achievement
          </p>
          <p className="mt-0.5 font-mono text-base font-black tabular-nums">
            {projectionData.totals.qtyPct.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-[#6C3BFF]/20 bg-[#F5F2FF]/60 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6C3BFF]">
            Nilai Penjualan
          </p>
          <p className="mt-0.5 font-mono text-base font-black text-[#1E2A8A] tabular-nums">
            {formatRupiah(projectionData.totals.actualValue)}
          </p>
        </div>
      </div>

      {/* Staff & Targets */}
      <div className="p-4 sm:p-5">
        {projectionData.staffRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center">
            <Target className="mx-auto mb-2 h-7 w-7 text-slate-300" />
            <p className="text-xs font-bold text-slate-600">
              Belum ada data Menu Projection untuk {hasDateRange ? dateLabel : 'hari ini'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Input target staff melalui menu Input Data → Achievement Menu Projection atau Menu Strategi → Menu Projection Harian.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {projectionData.staffRows.map((st, idx) => {
              const tone = getAchievementToneClasses(st.qtyPct);
              return (
                <div
                  key={st.key}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                >
                  <div className="h-1 w-full bg-slate-100">
                    <div
                      className={`h-full transition-all ${tone.bar}`}
                      style={{ width: `${Math.min(100, st.qtyPct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#1E2A8A] font-mono text-[10px] font-black text-white">
                          {idx + 1}
                        </span>
                        <h3 className="truncate text-xs font-black text-[#1E2A8A] sm:text-sm">
                          {st.staffName}
                        </h3>
                      </div>
                      <p className="mt-0.5 truncate pl-7 text-[10px] font-medium text-slate-500">
                        {[
                          st.staffRole,
                          st.staffDepartment,
                          isAllOutlets ? st.outlet : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || '-'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-xs font-black text-slate-900 tabular-nums">
                        {st.actualQty}/{st.targetQty} Qty
                      </p>
                      <span
                        className={`mt-0.5 inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-extrabold tabular-nums ${tone.badge}`}
                      >
                        {st.qtyPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 px-3.5 py-1.5">
                    {st.menus.map((m) => {
                      const mt = getAchievementToneClasses(m.qtyPct);
                      return (
                        <div
                          key={`${st.key}-${m.menuId}`}
                          className="flex items-center justify-between gap-2 py-1.5 text-[11px]"
                        >
                          <span className="truncate font-semibold text-slate-700">
                            {m.menuName}
                          </span>
                          <span className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                            <b className="text-[#1E2A8A]">
                              {m.actualQty}/{m.targetQty}
                            </b>
                            <span className={`font-extrabold ${mt.text}`}>
                              {m.qtyPct.toFixed(0)}%
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Gambar HTML Export Modal */}
      {modalOpen && exportData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Export Gambar HTML Menu Projection"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#F4F5F9] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-black text-[#1E2A8A]">
                  Gambar HTML — Menu Projection &amp; Achievement
                </h3>
                <p className="text-[11px] font-medium text-slate-500">
                  {exportData.outletLabel} · {exportData.dateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {imgUrl && (
                <img
                  src={imgUrl}
                  alt="Preview Gambar Menu Projection"
                  className="mx-auto w-full rounded-xl border border-slate-200 shadow-sm"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3.5">
              {copyImgFailed && (
                <p className="w-full text-[11px] font-semibold text-amber-700">
                  Browser tidak mengizinkan salin gambar langsung. Gunakan tombol Download PNG atau Download HTML.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadMenuProjectionImagePng(
                      imgUrl,
                      exportData.outletLabel,
                      exportData.fileDateSlug,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#17206B]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => downloadMenuProjectionHtmlFile(exportData)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3.5 py-2 text-xs font-extrabold text-[#1E2A8A] hover:bg-indigo-100"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Download HTML
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyMenuProjectionImageToClipboard(imgUrl);
                    if (ok) {
                      setCopiedImg(true);
                      setCopyImgFailed(false);
                      window.setTimeout(() => setCopiedImg(false), 2200);
                    } else {
                      setCopyImgFailed(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  {copiedImg ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedImg ? 'Gambar Tersalin' : 'Copy Gambar'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    copyPlainTextSyncOrAsync(waText);
                    setCopiedWa(true);
                    window.setTimeout(() => setCopiedWa(false), 2200);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  {copiedWa ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedWa ? 'WA Tersalin' : 'Copy WA'}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  <Send className="h-3.5 w-3.5" />
                  Buka WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
