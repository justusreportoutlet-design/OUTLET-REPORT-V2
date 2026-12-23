import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  PackageSearch,
  Send,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  MENU_STRATEGI_UPDATED_EVENT,
  NPD_CATEGORY_NAME,
  getEffectiveMenuCatalog,
  getMenuReportCategory,
  getMenuSalesAggregated,
  isNpdOrEnhancement,
} from '../data/menuStrategiCatalog';
import { OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  formatDateRangeLabelID,
  formatRupiah,
  matchesReportDateRange,
  resolveEffectiveTodayDate,
  type ReportDateRange,
} from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import { ReportExportButtons } from './ReportExportButtons';
import {
  buildDailyPromoRecordData,
  buildDailyPromoWhatsAppText,
  copyPromoImageToClipboard,
  downloadPromoImagePng,
  renderDailyPromoCanvasDataUrl,
  type DailyPromoRecordData,
} from '../utils/dailyPromoExport';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
import {
  LOST_FOUND_UPDATED_EVENT,
  formatLostFoundDateID,
  getLostFoundExpiryDate,
  getLostFoundStatus,
  loadLostFoundItems,
  type LostFoundItem,
  type LostFoundStatus,
} from '../utils/lostFound';

interface DashboardMenuAndLostFoundSectionProps {
  records?: SubmissionRecord[];
  dateRange?: ReportDateRange | null;
  selectedOutlet: string;
  todayISO: string;
  todayRevenue: number;
  mtdRevenue: number;
  onOpenMenuReport: (menuId: string) => void;
}

type LostFoundDashTab = 'today' | 'all';

function formatPct(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0.00%';
  if (value < 0.01) return '<0.01%';
  return `${value.toFixed(2)}%`;
}

export function DashboardMenuAndLostFoundSection({
  records = [],
  dateRange = null,
  selectedOutlet,
  todayISO,
  todayRevenue,
  mtdRevenue,
  onOpenMenuReport,
}: DashboardMenuAndLostFoundSectionProps) {
  const effectiveToday = useMemo(
    () => resolveEffectiveTodayDate(new Date(), dateRange, todayISO),
    [dateRange, todayISO],
  );
  const [dataVersion, setDataVersion] = useState(0);
  const [lfTab, setLfTab] = useState<LostFoundDashTab>('today');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [promoData, setPromoData] = useState<DailyPromoRecordData | null>(null);
  const [promoImgUrl, setPromoImgUrl] = useState('');
  const [promoWaText, setPromoWaText] = useState('');
  const [copiedText, setCopiedText] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [copyImageFailed, setCopyImageFailed] = useState(false);

  const handleOpenPromoModal = () => {
    const data = buildDailyPromoRecordData(selectedOutlet, todayISO);
    const waText = buildDailyPromoWhatsAppText(data);
    const imgUrl = renderDailyPromoCanvasDataUrl(data);
    setPromoData(data);
    setPromoWaText(waText);
    setPromoImgUrl(imgUrl);
    setCopiedText(false);
    setCopiedImage(false);
    setCopyImageFailed(false);
    setPromoModalOpen(true);
  };

  const handleCopyPromoText = () => {
    if (!promoWaText) return;
    copyPlainTextSyncOrAsync(promoWaText);
    setCopiedText(true);
    window.setTimeout(() => setCopiedText(false), 2000);
  };

  const handleCopyPromoImage = async () => {
    if (!promoImgUrl) return;
    const ok = await copyPromoImageToClipboard(promoImgUrl);
    if (ok) {
      setCopyImageFailed(false);
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 2000);
    } else {
      setCopyImageFailed(true);
      window.setTimeout(() => setCopyImageFailed(false), 3000);
    }
  };

  const handleDownloadPromoImage = () => {
    if (!promoImgUrl || !promoData) return;
    downloadPromoImagePng(promoImgUrl, promoData.outletLabel, promoData.dateISO);
  };

  useEffect(() => {
    const bump = () => setDataVersion((v) => v + 1);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
    window.addEventListener(LOST_FOUND_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    return () => {
      window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
      window.removeEventListener(LOST_FOUND_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    };
  }, []);

  const targetOutlets = useMemo(
    () => (selectedOutlet === 'ALL' ? [...OUTLETS] : [selectedOutlet]),
    [selectedOutlet],
  );

  // Month prefix for MTD (e.g. "2026-12-")
  const monthPrefix = todayISO.slice(0, 7);

  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const activeRangeLabel = hasDateRange
    ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
    : '';

  // Menu Strategi Today (or active date filter) + MTD calculation
  const menuSoldData = useMemo(() => {
    void dataVersion;
    const catalog = getEffectiveMenuCatalog();
    const todaySalesMap = getMenuSalesAggregated(
      targetOutlets,
      hasDateRange
        ? (d) => matchesReportDateRange(d, dateRange)
        : (d) => d === todayISO,
    );
    const mtdSalesMap = getMenuSalesAggregated(
      targetOutlets,
      (d) => d.startsWith(monthPrefix) && d <= todayISO,
    );

    const rows = catalog
      .map((item) => {
        const qtyToday = Math.max(0, Math.round(Number(todaySalesMap[item.id]) || 0));
        const totalSalesToday = qtyToday * item.price;
        const pctToday = todayRevenue > 0 ? (totalSalesToday / todayRevenue) * 100 : 0;

        const mtdQty = Math.max(0, Math.round(Number(mtdSalesMap[item.id]) || 0));
        const mtdSales = mtdQty * item.price;
        const pctMtd = mtdRevenue > 0 ? (mtdSales / mtdRevenue) * 100 : 0;

        return {
          item,
          category: getMenuReportCategory(item),
          isNpd: isNpdOrEnhancement(item),
          qtyToday,
          totalSalesToday,
          pctToday,
          mtdQty,
          mtdSales,
          pctMtd,
        };
      })
      .filter((r) => r.qtyToday > 0)
      .sort((a, b) => b.totalSalesToday - a.totalSalesToday || b.mtdQty - a.mtdQty);

    const totalQtyToday = rows.reduce((s, r) => s + r.qtyToday, 0);
    const totalSalesToday = rows.reduce((s, r) => s + r.totalSalesToday, 0);
    const totalPctToday = todayRevenue > 0 ? (totalSalesToday / todayRevenue) * 100 : 0;

    // Group sold rows by report category (NPD & ENHANCMENT -> New Product Development)
    const groupMap = new Map<
      string,
      {
        category: string;
        isNpd: boolean;
        rows: typeof rows;
        totalQtyToday: number;
        totalSalesToday: number;
        pctToday: number;
        totalMtdQty: number;
        totalMtdSales: number;
        pctMtd: number;
      }
    >();

    for (const row of rows) {
      const existing = groupMap.get(row.category) ?? {
        category: row.category,
        isNpd: row.category === NPD_CATEGORY_NAME,
        rows: [],
        totalQtyToday: 0,
        totalSalesToday: 0,
        pctToday: 0,
        totalMtdQty: 0,
        totalMtdSales: 0,
        pctMtd: 0,
      };
      existing.rows.push(row);
      existing.totalQtyToday += row.qtyToday;
      existing.totalSalesToday += row.totalSalesToday;
      existing.totalMtdQty += row.mtdQty;
      existing.totalMtdSales += row.mtdSales;
      groupMap.set(row.category, existing);
    }

    const categoryGroups = Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        pctToday: todayRevenue > 0 ? (g.totalSalesToday / todayRevenue) * 100 : 0,
        pctMtd: mtdRevenue > 0 ? (g.totalMtdSales / mtdRevenue) * 100 : 0,
      }))
      .sort(
        (a, b) =>
          b.totalSalesToday - a.totalSalesToday ||
          (a.isNpd ? -1 : b.isNpd ? 1 : a.category.localeCompare(b.category)),
      );

    return {
      rows,
      categoryGroups,
      totalQtyToday,
      totalSalesToday,
      totalPctToday,
    };
  }, [targetOutlets, todayISO, monthPrefix, todayRevenue, mtdRevenue, dataVersion, hasDateRange, dateRange]);

  const activeMenuCategory = useMemo(() => {
    if (selectedCategory === 'ALL') return 'ALL';
    const exists = menuSoldData.categoryGroups.some(
      (g) => g.category === selectedCategory,
    );
    return exists ? selectedCategory : 'ALL';
  }, [selectedCategory, menuSoldData.categoryGroups]);

  const visibleCategoryGroups = useMemo(() => {
    if (activeMenuCategory === 'ALL') return menuSoldData.categoryGroups;
    return menuSoldData.categoryGroups.filter(
      (g) => g.category === activeMenuCategory,
    );
  }, [activeMenuCategory, menuSoldData.categoryGroups]);

  // Lost & Found Today + All Period calculation
  const lostFoundData = useMemo(() => {
    void dataVersion;
    const allItems: Array<{
      item: LostFoundItem;
      status: LostFoundStatus;
      expiryDate: string;
    }> = [];

    for (const outName of targetOutlets) {
      const list = loadLostFoundItems(outName);
      for (const item of list) {
        allItems.push({
          item,
          status: getLostFoundStatus(item, todayISO),
          expiryDate: getLostFoundExpiryDate(item.tanggalInput),
        });
      }
    }

    allItems.sort(
      (a, b) =>
        (b.item.tanggalTemuan || '').localeCompare(a.item.tanggalTemuan || '') ||
        (b.item.createdAt || 0) - (a.item.createdAt || 0),
    );

    const todayItems = allItems.filter(({ item }) =>
      hasDateRange
        ? matchesReportDateRange(item.tanggalInput, dateRange) ||
          matchesReportDateRange(item.tanggalTemuan, dateRange) ||
          matchesReportDateRange(item.tanggalPengambilan, dateRange)
        : item.tanggalInput === todayISO ||
          item.tanggalTemuan === todayISO ||
          item.tanggalPengambilan === todayISO,
    );

    const countStatus = (list: typeof allItems) => {
      let sudah = 0;
      let belum = 0;
      let expired = 0;
      for (const row of list) {
        if (row.status === 'sudah_diambil') sudah += 1;
        else if (row.status === 'expired') expired += 1;
        else belum += 1;
      }
      return { total: list.length, sudah, belum, expired };
    };

    return {
      allItems,
      todayItems,
      allSummary: countStatus(allItems),
      todaySummary: countStatus(todayItems),
    };
  }, [targetOutlets, todayISO, dataVersion, hasDateRange, dateRange]);

  const activeLfRows =
    lfTab === 'today' ? lostFoundData.todayItems : lostFoundData.allItems;
  const activeLfSummary =
    lfTab === 'today' ? lostFoundData.todaySummary : lostFoundData.allSummary;

  return (
    <div className="space-y-5">
      {/* MENU TERJUAL HARI INI */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/60 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#1E2A8A]">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                {hasDateRange ? 'Menu Terjual' : 'Menu Terjual Hari Ini'}
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                {selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet} ·{' '}
                {hasDateRange ? activeRangeLabel : formatLostFoundDateID(todayISO)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportExportButtons
              menuId="menuStrategi"
              records={records}
              outletFilter={selectedOutlet}
              effectiveToday={effectiveToday}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              type="button"
              onClick={handleOpenPromoModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              HTML GAMBAR - WA
            </button>
            <button
              type="button"
              onClick={() => onOpenMenuReport('menuStrategi')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#E0E7FF]"
            >
              Lihat Laporan
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 px-4 py-2.5 text-xs sm:px-5">
          <div>
            <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              Total Qty Today
            </p>
            <p className="font-mono font-black text-slate-900 tabular-nums">
              {menuSoldData.totalQtyToday.toLocaleString('id-ID')}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              Total Sales Today
            </p>
            <p className="font-mono font-black text-[#1E2A8A] tabular-nums">
              {formatRupiah(menuSoldData.totalSalesToday)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              Kontribusi Today
            </p>
            <p className="font-mono font-black text-[#3B5BDB] tabular-nums">
              {todayRevenue > 0 ? formatPct(menuSoldData.totalPctToday) : '-'}
            </p>
          </div>
        </div>

        {menuSoldData.rows.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs font-bold text-slate-600">
              Belum ada input menu terjual hari ini ({formatLostFoundDateID(todayISO)})
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Isi Qty penjualan pada menu Menu Strategi untuk menampilkan performa harian &amp; MTD di sini.
            </p>
          </div>
        ) : (
          <>
            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-white px-4 py-2.5 sm:px-5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors ${
                  activeMenuCategory === 'ALL'
                    ? 'bg-[#1E2A8A] text-white shadow-xs'
                    : 'bg-[#F4F5F9] text-slate-600 hover:bg-[#E8EBF4] hover:text-slate-900'
                }`}
              >
                Semua Kategori ({menuSoldData.categoryGroups.length})
              </button>
              {menuSoldData.categoryGroups.map((group) => {
                const isSelected = activeMenuCategory === group.category;
                return (
                  <button
                    key={group.category}
                    type="button"
                    onClick={() => setSelectedCategory(group.category)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      isSelected
                        ? group.isNpd
                          ? 'bg-[#6C3BFF] text-white shadow-xs'
                          : 'bg-[#1E2A8A] text-white shadow-xs'
                        : group.isNpd
                          ? 'bg-[#F5F2FF] text-[#6C3BFF] hover:bg-[#EDE9FE]'
                          : 'bg-[#F4F5F9] text-slate-600 hover:bg-[#E8EBF4] hover:text-slate-900'
                    }`}
                  >
                    {group.isNpd && <Sparkles className="h-3 w-3 shrink-0" />}
                    <span>{group.category}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        isSelected ? 'text-white/85' : 'text-slate-400'
                      }`}
                    >
                      ({group.totalQtyToday})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-[540px] overflow-auto">
              <table className="w-full min-w-[740px] border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5 text-left">Nama Menu</th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">Qty</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      Total Sales
                    </th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      Kontribusi to Revenue Today
                    </th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">
                      MTD Qty Sales
                    </th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">
                      Kontribusi MTD
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCategoryGroups.map((group, gIdx) => (
                    <Fragment key={group.category}>
                      {/* Category Header Row with Subtotals */}
                      <tr
                        className={`${
                          gIdx > 0 ? 'border-t-2 border-slate-200' : ''
                        } border-b ${
                          group.isNpd
                            ? 'border-[#6C3BFF]/20 bg-[#F5F2FF]'
                            : 'border-[#1E2A8A]/12 bg-[#EEF2FF]/80'
                        }`}
                      >
                        <td
                          className={`border-l-4 px-3.5 py-2 ${
                            group.isNpd ? 'border-l-[#6C3BFF]' : 'border-l-[#1E2A8A]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            {group.isNpd && (
                              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#6C3BFF]" />
                            )}
                            <span
                              className={`text-[11px] font-black tracking-wide uppercase ${
                                group.isNpd ? 'text-[#5B21B6]' : 'text-[#1E2A8A]'
                              }`}
                            >
                              {group.category}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">
                              · {group.rows.length} menu
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-[11px] font-black text-slate-900 tabular-nums">
                          {group.totalQtyToday.toLocaleString('id-ID')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[11px] font-black text-[#1E2A8A] tabular-nums whitespace-nowrap">
                          {formatRupiah(group.totalSalesToday)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[11px] font-black text-[#3B5BDB] tabular-nums whitespace-nowrap">
                          {todayRevenue > 0 ? formatPct(group.pctToday) : '-'}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-[11px] font-black text-slate-800 tabular-nums">
                          {group.totalMtdQty.toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-[11px] font-black text-[#6C3BFF] tabular-nums whitespace-nowrap">
                          {mtdRevenue > 0 ? formatPct(group.pctMtd) : '-'}
                        </td>
                      </tr>

                      {/* Menu Rows inside this Category */}
                      {group.rows.map((row) => (
                        <tr
                          key={row.item.id}
                          className={`border-b border-slate-100 last:border-b-0 hover:bg-[#F4F5F9]/60 ${
                            row.isNpd ? 'bg-[#F5F2FF]/25' : 'bg-white'
                          }`}
                        >
                          <td className="py-2.5 pr-4 pl-5">
                            <p className="font-bold text-slate-900">{row.item.name}</p>
                            {row.isNpd && (
                              <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                                <span>{row.item.category}</span>
                                {row.item.remark && (
                                  <span className="rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 font-bold text-[#6C3BFF]">
                                    {row.item.remark}
                                  </span>
                                )}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-black text-slate-900 tabular-nums">
                            {row.qtyToday.toLocaleString('id-ID')}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                            {formatRupiah(row.totalSalesToday)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-extrabold text-[#3B5BDB] tabular-nums whitespace-nowrap">
                            {todayRevenue > 0 ? formatPct(row.pctToday) : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-800 tabular-nums">
                            {row.mtdQty.toLocaleString('id-ID')}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-extrabold text-[#6C3BFF] tabular-nums whitespace-nowrap">
                            {mtdRevenue > 0 ? formatPct(row.pctMtd) : '-'}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* LOST & FOUND DASHBOARD (TODAY & SEMUA PERIODE) */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/60 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <PackageSearch className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                Lost &amp; Found
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                {selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet} ·{' '}
                {hasDateRange
                  ? `${activeRangeLabel} & Semua Periode`
                  : 'Today & Semua Periode'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportExportButtons
              menuId="lostFound"
              records={records}
              outletFilter={selectedOutlet}
              effectiveToday={effectiveToday}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              type="button"
              onClick={() => onOpenMenuReport('lostFound')}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 transition-colors hover:bg-teal-100"
            >
              Lihat Laporan
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Toggle Today vs Semua Periode + Status Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div className="inline-flex rounded-xl bg-[#F4F5F9] p-1">
            <button
              type="button"
              onClick={() => setLfTab('today')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                lfTab === 'today'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {hasDateRange
                ? `Sesuai Filter (${lostFoundData.todaySummary.total})`
                : `Today (${lostFoundData.todaySummary.total})`}
            </button>
            <button
              type="button"
              onClick={() => setLfTab('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                lfTab === 'all'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Periode ({lostFoundData.allSummary.total})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold tabular-nums">
            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-800">
              Diambil: {activeLfSummary.sudah}
            </span>
            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-800">
              Belum (-): {activeLfSummary.belum}
            </span>
            <span className="rounded-md bg-red-100 px-2 py-0.5 text-red-700">
              Expired (x): {activeLfSummary.expired}
            </span>
          </div>
        </div>

        {activeLfRows.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs font-bold text-slate-600">
              {lfTab === 'today'
                ? `Tidak ada catatan Lost & Found pada tanggal ${formatLostFoundDateID(todayISO)}`
                : `Belum ada data Lost & Found untuk ${selectedOutlet === 'ALL' ? 'semua outlet' : selectedOutlet}`}
            </p>
            {lfTab === 'today' && lostFoundData.allSummary.total > 0 && (
              <button
                type="button"
                onClick={() => setLfTab('all')}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#EEF2FF] px-3 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-[#E0E7FF]"
              >
                Lihat Semua Periode ({lostFoundData.allSummary.total})
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-[380px] overflow-auto">
            <table className="w-full min-w-[680px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5 text-left whitespace-nowrap">
                    Tgl Temuan
                  </th>
                  {selectedOutlet === 'ALL' && (
                    <th className="px-3 py-2.5 text-left whitespace-nowrap">Outlet</th>
                  )}
                  <th className="px-3 py-2.5 text-left">Jenis Barang</th>
                  <th className="px-3 py-2.5 text-left">PIC Temuan</th>
                  <th className="px-3 py-2.5 text-left">Nama Tamu</th>
                  <th className="px-4 py-2.5 text-left whitespace-nowrap">
                    Status Barang
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeLfRows.map(({ item, status, expiryDate }) => (
                  <tr
                    key={`${item.outlet}-${item.id}`}
                    className={`hover:bg-[#F4F5F9]/60 ${
                      status === 'expired'
                        ? 'bg-red-50/25'
                        : status === 'belum_diambil'
                          ? 'bg-amber-50/15'
                          : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatLostFoundDateID(item.tanggalTemuan)}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                        Input: {formatLostFoundDateID(item.tanggalInput)}
                      </p>
                    </td>
                    {selectedOutlet === 'ALL' && (
                      <td className="px-3 py-2.5 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                        {item.outlet}
                      </td>
                    )}
                    <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">
                      {item.jenisBarang}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700">
                      {item.picTemuan}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {item.namaTamu || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {status === 'sudah_diambil' ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            Sudah diambil
                          </span>
                          <p className="mt-0.5 font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                            {formatLostFoundDateID(item.tanggalPengambilan)}
                          </p>
                        </div>
                      ) : status === 'expired' ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                            <span className="font-mono font-black">x</span>
                            Expired
                          </span>
                          <p className="mt-0.5 font-mono text-[10px] text-red-600 tabular-nums">
                            Exp: {formatLostFoundDateID(expiryDate)}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                            <span className="font-mono font-black">-</span>
                            Belum diambil
                          </span>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                            Exp: {formatLostFoundDateID(expiryDate)}
                          </p>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODAL PREVIEW HTML GAMBAR - WA (DAILY PROMO RECORD) */}
      {promoModalOpen && promoData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-5"
          onClick={() => setPromoModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Daily Promo Record HTML Gambar dan WhatsApp"
        >
          <div
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-[#1E2A8A] via-[#3B5BDB] to-[#6C3BFF] px-4 py-3.5 text-white sm:px-5">
              <div>
                <h3 className="text-sm font-black tracking-wide sm:text-base">
                  DAILY PROMO RECORD — HTML GAMBAR &amp; WA
                </h3>
                <p className="text-[11px] font-semibold text-indigo-100">
                  {promoData.outletLabel} · {promoData.dateFormattedEN}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white transition-colors hover:bg-white/25"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12 sm:p-5">
              {/* Image Preview */}
              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                    Preview Gambar (PNG)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyPromoImage}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      {copiedImage ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Gambar Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin Gambar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPromoImage}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E2A8A] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#17216D]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PNG
                    </button>
                  </div>
                </div>
                {copyImageFailed && (
                  <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                    Browser memblokir salin gambar langsung. Silakan klik &ldquo;Download PNG&rdquo; lalu lampirkan ke WhatsApp.
                  </p>
                )}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#F4F5F9] p-2">
                  {promoImgUrl ? (
                    <img
                      src={promoImgUrl}
                      alt={`Daily Promo Record ${promoData.outletLabel} ${promoData.dateISO}`}
                      className="h-auto w-full rounded-lg shadow-xs"
                    />
                  ) : (
                    <div className="flex h-64 items-center justify-center text-xs font-semibold text-slate-500">
                      Gagal membuat pratinjau gambar.
                    </div>
                  )}
                </div>
              </div>

              {/* WhatsApp Text Preview */}
              <div className="flex flex-col space-y-2.5 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                    Format Pesan WhatsApp
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyPromoText}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    {copiedText ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Teks Disalin
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Salin Teks WA
                      </>
                    )}
                  </button>
                </div>

                <textarea
                  readOnly
                  value={promoWaText}
                  rows={22}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800 focus:border-[#3B5BDB] focus:bg-white focus:outline-hidden"
                />

                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(promoWaText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCopyPromoText}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700"
                >
                  <Send className="h-4 w-4" />
                  Kirim ke WhatsApp
                </a>
                <p className="text-center text-[10px] font-medium text-slate-500">
                  Klik &ldquo;Download PNG&rdquo; untuk melampirkan gambar ke chat WhatsApp. Teks juga otomatis disalin saat membuka WA.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
