import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  PackageSearch,
  Sparkles,
  UtensilsCrossed,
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
import { formatRupiah } from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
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
  selectedOutlet,
  todayISO,
  todayRevenue,
  mtdRevenue,
  onOpenMenuReport,
}: DashboardMenuAndLostFoundSectionProps) {
  const [dataVersion, setDataVersion] = useState(0);
  const [lfTab, setLfTab] = useState<LostFoundDashTab>('today');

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

  // Menu Strategi Today + MTD calculation
  const menuSoldData = useMemo(() => {
    void dataVersion;
    const catalog = getEffectiveMenuCatalog();
    const todaySalesMap = getMenuSalesAggregated(
      targetOutlets,
      (d) => d === todayISO,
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

    return {
      rows,
      totalQtyToday,
      totalSalesToday,
      totalPctToday,
    };
  }, [targetOutlets, todayISO, monthPrefix, todayRevenue, mtdRevenue, dataVersion]);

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

    const todayItems = allItems.filter(
      ({ item }) =>
        item.tanggalInput === todayISO ||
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
  }, [targetOutlets, todayISO, dataVersion]);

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
                Menu Terjual Hari Ini
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                {selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet} ·{' '}
                {formatLostFoundDateID(todayISO)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenMenuReport('menuStrategi')}
            className="inline-flex items-center gap-1 rounded-lg bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#E0E7FF]"
          >
            Lihat Laporan
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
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
          <div className="max-h-[400px] overflow-auto">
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
              <tbody className="divide-y divide-slate-100">
                {menuSoldData.rows.map((row) => (
                  <tr
                    key={row.item.id}
                    className={`hover:bg-[#F4F5F9]/60 ${
                      row.isNpd ? 'bg-[#F5F2FF]/45' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-[#1E2A8A]">{row.item.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                        {row.isNpd ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#6C3BFF]/12 px-1.5 py-0.5 font-bold text-[#6C3BFF]">
                            <Sparkles className="h-2.5 w-2.5" />
                            {NPD_CATEGORY_NAME}
                          </span>
                        ) : (
                          <span>{row.category}</span>
                        )}
                      </p>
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
              </tbody>
            </table>
          </div>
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
                {selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet} · Today &amp; Semua Periode
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenMenuReport('lostFound')}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 transition-colors hover:bg-teal-100"
          >
            Lihat Laporan
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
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
              Today ({lostFoundData.todaySummary.total})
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
    </div>
  );
}
