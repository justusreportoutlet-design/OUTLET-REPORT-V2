import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MENUS, OUTLETS, type MenuDefinition } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  BACKUP_DISCOUNT_VAL_INDEX,
  computeAnalytics,
  computeBackupDiscountTotals,
  computeOutletPeriodData,
  formatDateRangeLabelID,
  formatRupiah,
  getReportPeriodBadgeText,
  getTodayDateISO,
  matchesReportDateRange,
  matchesReportPeriod,
  parseNumericInput,
  type EyeReportPeriod,
  type ReportDateRange,
} from './analytics';
import { loadMtdBudgetPeriod } from './mtdBudgetPeriod';
import { loadGoogleReviewEntries } from '../components/GoogleReviewInputBox';
import { getManpowerSummary, loadManpowerData } from '../components/ManpowerTableSection';
import { loadOvertimeSummary } from '../components/WeeklyOvertimeSection';
import {
  RESERVASI_CHECKIN_LOCK_MS,
  classifyWaktuReservasi,
  format24hFromEpoch,
  formatWaktuReservasiDisplay,
  getReservasiStatus,
} from '../components/ReservasiFormFields';

export interface PdfExportContext {
  menu: MenuDefinition;
  allRecords: SubmissionRecord[];
  outletFilter: string;
  effectiveToday: Date;
  period: EyeReportPeriod;
  dateFilter?: string;
  dateRange: ReportDateRange | null;
}

export interface AllMenusPdfExportContext {
  allRecords: SubmissionRecord[];
  outletFilter: string;
  effectiveToday: Date;
  period?: EyeReportPeriod;
  dateRange: ReportDateRange | null;
}

interface PdfDocState {
  doc: jsPDF;
  y: number;
  pageWidth: number;
  pageHeight: number;
  marginX: number;
}

function slugifyFilePart(text: string): string {
  return (text || 'semua-outlet')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatNow24h(): string {
  const d = new Date();
  const dateStr = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${dateStr}, ${hh}.${mm}`;
}

function formatShortDateID(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function addDaysISO(baseDate: Date, offsetDays: number): string {
  const dt = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + offsetDays,
  );
  return getTodayDateISO(dt);
}

function createPdfDoc(title: string, subtitle: string): PdfDocState {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  doc.setFillColor(30, 42, 138);
  doc.rect(0, 0, pageWidth, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, marginX, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(subtitle, marginX, 16.5);

  doc.setFontSize(8);
  doc.text(`Dicetak: ${formatNow24h()}`, pageWidth - marginX, 10, {
    align: 'right',
  });

  return {
    doc,
    y: 28,
    pageWidth,
    pageHeight,
    marginX,
  };
}

function ensureSpace(state: PdfDocState, neededHeight: number): void {
  if (state.y + neededHeight > state.pageHeight - 14) {
    state.doc.addPage();
    state.y = 14;
  }
}

function addSectionHeading(state: PdfDocState, heading: string, meta?: string): void {
  ensureSpace(state, 14);
  state.doc.setFillColor(238, 242, 255);
  state.doc.roundedRect(
    state.marginX,
    state.y,
    state.pageWidth - state.marginX * 2,
    8,
    1.5,
    1.5,
    'F',
  );
  state.doc.setTextColor(30, 42, 138);
  state.doc.setFont('helvetica', 'bold');
  state.doc.setFontSize(10);
  state.doc.text(heading, state.marginX + 3, state.y + 5.4);
  if (meta) {
    state.doc.setFont('helvetica', 'normal');
    state.doc.setFontSize(8);
    state.doc.setTextColor(71, 85, 105);
    state.doc.text(meta, state.pageWidth - state.marginX - 3, state.y + 5.4, {
      align: 'right',
    });
  }
  state.y += 11;
}

function addSummaryLine(state: PdfDocState, text: string): void {
  ensureSpace(state, 7);
  state.doc.setFont('helvetica', 'normal');
  state.doc.setFontSize(8.5);
  state.doc.setTextColor(51, 65, 85);
  const lines = state.doc.splitTextToSize(
    text,
    state.pageWidth - state.marginX * 2,
  ) as string[];
  state.doc.text(lines, state.marginX, state.y);
  state.y += lines.length * 4.2 + 2;
}

function renderAutoTable(
  state: PdfDocState,
  head: string[][],
  body: Array<Array<string | number>>,
  options?: {
    foot?: Array<Array<string | number>>;
    columnStyles?: Record<number, { halign?: 'left' | 'center' | 'right'; cellWidth?: number }>;
  },
): void {
  ensureSpace(state, 18);
  autoTable(state.doc, {
    startY: state.y,
    margin: { left: state.marginX, right: state.marginX, bottom: 14 },
    head,
    body,
    foot: options?.foot,
    showFoot: options?.foot ? 'lastPage' : undefined,
    styles: {
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 42, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    footStyles: {
      fillColor: [238, 242, 255],
      textColor: [30, 42, 138],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: options?.columnStyles,
  });

  const finalY = (
    state.doc as jsPDF & { lastAutoTable?: { finalY: number } }
  ).lastAutoTable?.finalY;
  state.y = (typeof finalY === 'number' ? finalY : state.y + 12) + 6;
}

function finalizeFooters(doc: jsPDF, footerTitle: string): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(footerTitle, 12, pageHeight - 6);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - 12, pageHeight - 6, {
      align: 'right',
    });
  }
}

function formatReservasiRemarkPlain(rec: SubmissionRecord, nowMs: number): string {
  const status = getReservasiStatus(rec);
  const note = (rec.vals?.[12] ?? '').trim();
  if (status === 'cancel') {
    return note ? `[X] Cancel (${note})` : '[X] Cancel';
  }
  if (status === 'reschedule') {
    return note ? `[->] Reschedule (${note})` : '[->] Reschedule';
  }
  if (status === 'checkin') {
    const checkedInAtMs = Number(rec.vals?.[11] ?? 0);
    const unlockAtMs = checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;
    if (Number.isFinite(checkedInAtMs) && checkedInAtMs > 0) {
      if (nowMs < unlockAtMs) {
        return `[OK] Check in (Kunci s/d ${format24hFromEpoch(unlockAtMs)})`;
      }
      return '[OK] Check in (Table terbuka)';
    }
    return note ? `[OK] Check in (${note})` : '[OK] Check in';
  }
  return '-';
}

function sortReservasiList(list: SubmissionRecord[]): SubmissionRecord[] {
  return list.slice().sort((a, b) => {
    const dateCmp = (a.date || '').localeCompare(b.date || '');
    if (dateCmp !== 0) return dateCmp;
    const slotWeight = (rec: SubmissionRecord) => {
      const k = classifyWaktuReservasi(rec.vals?.[2], rec.vals?.[7]);
      return k === 'lunch' ? 0 : k === 'dinner' ? 1 : 2;
    };
    const sw = slotWeight(a) - slotWeight(b);
    if (sw !== 0) return sw;
    const jamA = (a.vals?.[7] ?? '').trim();
    const jamB = (b.vals?.[7] ?? '').trim();
    if (jamA !== jamB) return jamA.localeCompare(jamB);
    return a.ts - b.ts;
  });
}

function summarizeReservasi(list: SubmissionRecord[]) {
  let activeCount = 0;
  let cancelCount = 0;
  let totalPax = 0;
  let lunchCount = 0;
  let lunchPax = 0;
  let dinnerCount = 0;
  let dinnerPax = 0;

  for (const r of list) {
    if (getReservasiStatus(r) === 'cancel') {
      cancelCount += 1;
      continue;
    }
    const vals = r.vals ?? [];
    const pax = parseNumericInput(vals[3]);
    const slot = classifyWaktuReservasi(vals[2], vals[7]);
    activeCount += 1;
    totalPax += pax;
    if (slot === 'lunch') {
      lunchCount += 1;
      lunchPax += pax;
    } else if (slot === 'dinner') {
      dinnerCount += 1;
      dinnerPax += pax;
    }
  }
  return {
    activeCount,
    cancelCount,
    totalPax,
    lunchCount,
    lunchPax,
    dinnerCount,
    dinnerPax,
  };
}

function appendReservasiSection(
  state: PdfDocState,
  allRecords: SubmissionRecord[],
  outletFilter: string,
  effectiveToday: Date,
): void {
  const nowMs = Date.now();
  const todayISO = getTodayDateISO(effectiveToday);
  const weekEndISO = addDaysISO(effectiveToday, 7);
  const nextWeekStartISO = addDaysISO(effectiveToday, 1);

  const scoped = allRecords.filter(
    (r) =>
      r.menu === 'reservasi' &&
      (!outletFilter || (r.outlet ?? '').trim() === outletFilter),
  );

  const todayList = sortReservasiList(scoped.filter((r) => r.date === todayISO));
  const nextWeekList = sortReservasiList(
    scoped.filter((r) => r.date >= nextWeekStartISO && r.date <= weekEndISO),
  );

  const todayStats = summarizeReservasi(todayList);
  const weekStats = summarizeReservasi(nextWeekList);

  const includeOutletCol = !outletFilter;

  const buildRows = (list: SubmissionRecord[], includeDateCol: boolean) =>
    list.map((rec, idx) => {
      const vals = rec.vals ?? [];
      const row: Array<string | number> = [idx + 1];
      if (includeDateCol) row.push(formatShortDateID(rec.date));
      if (includeOutletCol) row.push(rec.outlet || '-');
      row.push(
        vals[0]?.trim() || '-',
        vals[8]?.trim() || '-',
        `${parseNumericInput(vals[3])} Pax`,
        vals[1]?.trim() || '-',
        formatWaktuReservasiDisplay(vals[2], vals[7]),
        vals[4]?.trim() || '-',
        vals[9]?.trim() || '-',
        vals[6]?.trim() || '-',
        vals[5]?.trim() || '-',
        formatReservasiRemarkPlain(rec, nowMs),
      );
      return row;
    });

  // 1. Reservasi Hari Ini
  addSectionHeading(
    state,
    `RESERVASI HARI INI (${formatShortDateID(todayISO)})`,
    `${todayStats.activeCount} Aktif · ${todayStats.totalPax} Pax`,
  );
  addSummaryLine(
    state,
    `Lunch: ${todayStats.lunchCount} Group (${todayStats.lunchPax} Pax)  |  Dinner: ${todayStats.dinnerCount} Group (${todayStats.dinnerPax} Pax)  |  Total Aktif: ${todayStats.activeCount} Group (${todayStats.totalPax} Pax)${todayStats.cancelCount > 0 ? `  |  Cancel: ${todayStats.cancelCount}` : ''}`,
  );
  if (todayList.length === 0) {
    addSummaryLine(state, 'Belum ada data reservasi untuk hari ini.');
    state.y += 2;
  } else {
    const headCols = ['No'];
    if (includeOutletCol) headCols.push('Outlet');
    headCols.push(
      'Nama Tamu',
      'No. Telp',
      'Cover',
      'Table',
      'Waktu / Jam',
      'Area',
      'Menu',
      'Penerima',
      'Guest Request',
      'Remark',
    );
    renderAutoTable(state, [headCols], buildRows(todayList, false));
  }

  // 2. Reservasi Seminggu Ke Depan
  addSectionHeading(
    state,
    `RESERVASI SEMINGGU KE DEPAN (${formatShortDateID(nextWeekStartISO)} - ${formatShortDateID(weekEndISO)})`,
    `${weekStats.activeCount} Aktif · ${weekStats.totalPax} Pax`,
  );
  addSummaryLine(
    state,
    `Lunch: ${weekStats.lunchCount} Group (${weekStats.lunchPax} Pax)  |  Dinner: ${weekStats.dinnerCount} Group (${weekStats.dinnerPax} Pax)  |  Total Aktif: ${weekStats.activeCount} Group (${weekStats.totalPax} Pax)${weekStats.cancelCount > 0 ? `  |  Cancel: ${weekStats.cancelCount}` : ''}`,
  );
  if (nextWeekList.length === 0) {
    addSummaryLine(
      state,
      `Belum ada data reservasi untuk 7 hari ke depan (${nextWeekStartISO} s/d ${weekEndISO}).`,
    );
    state.y += 2;
  } else {
    const headCols = ['No', 'Tanggal'];
    if (includeOutletCol) headCols.push('Outlet');
    headCols.push(
      'Nama Tamu',
      'No. Telp',
      'Cover',
      'Table',
      'Waktu / Jam',
      'Area',
      'Menu',
      'Penerima',
      'Guest Request',
      'Remark',
    );
    renderAutoTable(state, [headCols], buildRows(nextWeekList, true));
  }
}

function filterMenuRecords(
  allRecords: SubmissionRecord[],
  menuId: string,
  outletFilter: string,
  effectiveToday: Date,
  period: EyeReportPeriod,
  dateFilter: string,
  dateRange: ReportDateRange | null,
): SubmissionRecord[] {
  const monthPrefix = getTodayDateISO(effectiveToday).slice(0, 7);
  return allRecords
    .filter((r) => {
      if (r.menu !== menuId) return false;
      if (outletFilter && (r.outlet ?? '').trim() !== outletFilter) return false;
      if (dateRange) return matchesReportDateRange(r.date, dateRange);
      if (dateFilter) return r.date === dateFilter;
      if (menuId === 'reservasi' && period === 'harian') {
        return Boolean(r.date?.startsWith(monthPrefix));
      }
      return matchesReportPeriod(r.date, period, effectiveToday);
    })
    .slice()
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts);
}

function appendMenuSection(
  state: PdfDocState,
  menu: MenuDefinition,
  ctx: {
    allRecords: SubmissionRecord[];
    outletFilter: string;
    effectiveToday: Date;
    period: EyeReportPeriod;
    dateFilter: string;
    dateRange: ReportDateRange | null;
  },
): void {
  if (menu.id === 'reservasi') {
    appendReservasiSection(
      state,
      ctx.allRecords,
      ctx.outletFilter,
      ctx.effectiveToday,
    );
    return;
  }

  const scopedOutletAll = ctx.outletFilter
    ? ctx.allRecords.filter((r) => (r.outlet ?? '').trim() === ctx.outletFilter)
    : ctx.allRecords;

  const filtered = filterMenuRecords(
    ctx.allRecords,
    menu.id,
    ctx.outletFilter,
    ctx.effectiveToday,
    ctx.period,
    ctx.dateFilter,
    ctx.dateRange,
  );

  const includeOutletCol = !ctx.outletFilter;

  if (menu.id === 'dailyRevenue') {
    const analytics = computeAnalytics(
      ctx.allRecords,
      ctx.outletFilter || 'ALL',
      ctx.effectiveToday,
      ctx.dateRange,
    );
    addSectionHeading(
      state,
      'DAILY REVENUE',
      `${filtered.length} Data · MTD Rev ${formatRupiah(analytics.mtdRevenue)}`,
    );
    addSummaryLine(
      state,
      `MTD Revenue: ${formatRupiah(analytics.mtdRevenue)}  |  MTD Budget: ${formatRupiah(analytics.mtdBudget)}  |  Forecast: ${formatRupiah(analytics.mtdForecastRevenue)}  |  MTD Cover: ${analytics.mtdCover} Pax  |  Avg Spend: ${formatRupiah(analytics.mtdAvgCheck)}`,
    );
    if (filtered.length === 0) {
      addSummaryLine(state, 'Belum ada data Daily Revenue pada periode ini.');
      return;
    }

    let sumLunchRev = 0;
    let sumLunchCov = 0;
    let sumDinnerRev = 0;
    let sumDinnerCov = 0;
    let sumTotalRev = 0;
    let sumTotalCov = 0;
    let sumTotalDisc = 0;
    let sumPatty = 0;
    let sumSetor = 0;

    const body = filtered.map((r, idx) => {
      const vals = r.vals ?? [];
      const target = parseNumericInput(vals[0]);
      const lRev = parseNumericInput(vals[1]);
      const lCov = parseNumericInput(vals[2]);
      const lDsc = parseNumericInput(vals[3]);
      const dRev = parseNumericInput(vals[4]);
      const dCov = parseNumericInput(vals[5]);
      const dDsc = parseNumericInput(vals[6]);
      const cRev = parseNumericInput(vals[11]);
      const cCov = parseNumericInput(vals[12]);
      const cDsc = parseNumericInput(vals[13]);
      const backup = computeBackupDiscountTotals(vals[BACKUP_DISCOUNT_VAL_INDEX]);
      const totRev = cRev > 0 ? cRev : lRev + dRev;
      const totCov = cCov > 0 ? cCov : lCov + dCov;
      const totDisc = Math.max(0, (cDsc > 0 ? cDsc : lDsc + dDsc) - backup.closingTotal);
      const patty = parseNumericInput(vals[7]);
      const setor = parseNumericInput(vals[8]);

      sumLunchRev += lRev;
      sumLunchCov += lCov;
      sumDinnerRev += dRev;
      sumDinnerCov += dCov;
      sumTotalRev += totRev;
      sumTotalCov += totCov;
      sumTotalDisc += totDisc;
      sumPatty += patty;
      sumSetor += setor;

      const row: Array<string | number> = [idx + 1, r.date || '-'];
      if (includeOutletCol) row.push(r.outlet || '-');
      row.push(
        formatRupiah(target),
        formatRupiah(lRev),
        `${lCov} Pax`,
        formatRupiah(dRev),
        `${dCov} Pax`,
        formatRupiah(totRev),
        `${totCov} Pax`,
        formatRupiah(totDisc),
        formatRupiah(patty),
        formatRupiah(setor),
        (vals[9] ?? '').trim() || '-',
      );
      return row;
    });

    const head = ['No', 'Tanggal'];
    if (includeOutletCol) head.push('Outlet');
    head.push(
      'Target',
      'Lunch Rev',
      'Lunch Cov',
      'Dinner Rev',
      'Dinner Cov',
      'Total Rev',
      'Total Cov',
      'Total Disc',
      'Patty Cash',
      'Setor Tunai',
      'Notes',
    );

    const foot: Array<string | number> = ['TOTAL', `${filtered.length} Hari`];
    if (includeOutletCol) foot.push('-');
    foot.push(
      '-',
      formatRupiah(sumLunchRev),
      `${sumLunchCov} Pax`,
      formatRupiah(sumDinnerRev),
      `${sumDinnerCov} Pax`,
      formatRupiah(sumTotalRev),
      `${sumTotalCov} Pax`,
      formatRupiah(sumTotalDisc),
      formatRupiah(sumPatty),
      formatRupiah(sumSetor),
      '-',
    );

    renderAutoTable(state, [head], body, { foot: [foot] });
    return;
  }

  if (menu.id === 'mtdBudgetMenu') {
    const mtdPeriod = loadMtdBudgetPeriod(ctx.effectiveToday, ctx.outletFilter);
    const mtdBudget = parseNumericInput(mtdPeriod.mtdBudget);
    const dailyEntries = Object.entries(mtdPeriod.daily || {})
      .map(([day, val]) => ({ day: Number(day), val: parseNumericInput(String(val ?? '')) }))
      .filter((e) => Number.isFinite(e.day) && e.val > 0)
      .sort((a, b) => a.day - b.day);
    const totalDaily = dailyEntries.reduce((s, e) => s + e.val, 0);

    addSectionHeading(
      state,
      'MTD BUDGET & TARGET',
      `Periode ${mtdPeriod.period} · ${ctx.outletFilter || 'Semua Outlet'}`,
    );
    addSummaryLine(
      state,
      `MTD Budget Revenue: ${formatRupiah(mtdBudget)}  |  Target Harian Terisi: ${dailyEntries.length} Hari (Total ${formatRupiah(totalDaily)})  |  Patty Cash %: ${mtdPeriod.pattyCashPercent || '-'}%`,
    );
    if (dailyEntries.length === 0) {
      addSummaryLine(state, 'Belum ada target harian yang diisi pada periode ini.');
      return;
    }
    const body = dailyEntries.map((e) => [
      `Tanggal ${e.day}`,
      formatRupiah(e.val),
    ]);
    renderAutoTable(state, [['Tanggal', 'Target Revenue Harian']], body, {
      foot: [['TOTAL TARGET HARIAN', formatRupiah(totalDaily)]],
    });
    return;
  }

  if (menu.id === 'manPower') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    for (const outName of outletsToExport) {
      const mp = loadManpowerData(outName);
      const mpSum = getManpowerSummary(outName);
      addSectionHeading(
        state,
        `MAN POWER OUTLET — ${outName}`,
        `Actual ${mpSum.totalActual} / Budget ${mpSum.totalBudget} Staff`,
      );
      const body = mp.departments.map((d) => [
        d.name,
        d.budget,
        d.staff.length,
        d.staff.length - d.budget,
        d.staff.map((s) => (s[1] ? `${s[0]} (${s[1]})` : s[0])).join(', ') || '-',
      ]);
      renderAutoTable(
        state,
        [['Departemen', 'Budget', 'Actual', 'Selisih', 'Daftar Staff']],
        body,
        {
          foot: [
            [
              'TOTAL',
              mpSum.totalBudget,
              mpSum.totalActual,
              mpSum.totalActual - mpSum.totalBudget,
              `${mp.departments.length} Departemen`,
            ],
          ],
        },
      );
    }
    return;
  }

  if (menu.id === 'overtime') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    for (const outName of outletsToExport) {
      const ot = loadOvertimeSummary(outName);
      const serviceHours = ot.weeks.reduce((s, w) => s + w.service, 0);
      const barHours = ot.weeks.reduce((s, w) => s + w.bar, 0);
      const kitchenHours = ot.weeks.reduce((s, w) => s + w.kitchen, 0);
      const totalHours = serviceHours + barHours + kitchenHours;
      const totalCost = totalHours * ot.rate;
      const totalBudget = ot.weeks.reduce((s, w) => s + w.budget, 0);

      addSectionHeading(
        state,
        `WEEKLY OVERTIME — ${outName}`,
        `Rate ${formatRupiah(ot.rate)}/Jam · Total ${totalHours} Jam (${formatRupiah(totalCost)})`,
      );
      const body = ot.weeks.map((w) => {
        const hrs = w.service + w.bar + w.kitchen;
        return [
          w.label,
          w.range,
          w.service,
          w.bar,
          w.kitchen,
          hrs,
          formatRupiah(hrs * ot.rate),
          formatRupiah(w.budget),
          w.note || '-',
        ];
      });
      renderAutoTable(
        state,
        [
          [
            'Week',
            'Rentang Cut-Off',
            'Service',
            'Bar',
            'Kitchen',
            'Total Jam',
            'Total Biaya',
            'Budget',
            'Catatan',
          ],
        ],
        body,
        {
          foot: [
            [
              'TOTAL',
              '-',
              serviceHours,
              barHours,
              kitchenHours,
              totalHours,
              formatRupiah(totalCost),
              formatRupiah(totalBudget),
              '-',
            ],
          ],
        },
      );
    }
    return;
  }

  if (menu.id === 'googleReview') {
    const targetOutlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const effectivePeriodRecords = ctx.dateRange
      ? scopedOutletAll.filter((r) => matchesReportDateRange(r.date, ctx.dateRange))
      : ctx.dateFilter
        ? scopedOutletAll.filter((r) => r.date === ctx.dateFilter)
        : scopedOutletAll;
    const pData = computeOutletPeriodData(
      effectivePeriodRecords,
      targetOutlets,
      ctx.dateRange || ctx.dateFilter ? 'tahunan' : ctx.period,
      ctx.effectiveToday,
      0,
      ctx.dateRange,
    );
    addSectionHeading(
      state,
      'GOOGLE REVIEW',
      `${pData.cards.length} Outlet`,
    );
    renderAutoTable(
      state,
      [['Outlet', 'Rating Today', 'Review Today', 'Rating Periode', 'Total Review']],
      pData.cards.map((c) => [
        c.name,
        c.grTodayRating !== null ? c.grTodayRating.toFixed(1) : '-',
        c.grTodayCount,
        c.grMtdRating !== null ? c.grMtdRating.toFixed(1) : '-',
        c.grMtdCount,
      ]),
    );

    const grEntries = loadGoogleReviewEntries().filter((e) => {
      if (ctx.outletFilter && (e.outlet ?? '') !== ctx.outletFilter) return false;
      if (ctx.dateRange) return matchesReportDateRange(e.date, ctx.dateRange);
      if (ctx.dateFilter) return e.date === ctx.dateFilter;
      return matchesReportPeriod(e.date, ctx.period, ctx.effectiveToday);
    });
    if (grEntries.length > 0) {
      renderAutoTable(
        state,
        [['Tanggal', 'Outlet', '5 ★', '4 ★', '3 ★', '2 ★', '1 ★', 'Total Review']],
        grEntries.map((e) => [
          e.date,
          e.outlet ?? '-',
          e.s5,
          e.s4,
          e.s3,
          e.s2,
          e.s1,
          e.s5 + e.s4 + e.s3 + e.s2 + e.s1,
        ]),
      );
    }
    return;
  }

  if (menu.id === 'gsi') {
    const targetOutlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const effectivePeriodRecords = ctx.dateRange
      ? scopedOutletAll.filter((r) => matchesReportDateRange(r.date, ctx.dateRange))
      : ctx.dateFilter
        ? scopedOutletAll.filter((r) => r.date === ctx.dateFilter)
        : scopedOutletAll;
    const pData = computeOutletPeriodData(
      effectivePeriodRecords,
      targetOutlets,
      ctx.dateRange || ctx.dateFilter ? 'tahunan' : ctx.period,
      ctx.effectiveToday,
      0,
      ctx.dateRange,
    );
    addSectionHeading(
      state,
      'GSI (GUEST SATISFACTION INDEX)',
      `${filtered.length} Data Matrik`,
    );
    renderAutoTable(
      state,
      [['Outlet', 'Today %', 'Resp Today', 'Periode %', 'Total Resp']],
      pData.cards.map((c) => [
        c.name,
        c.gsiTodayScore !== null ? `${c.gsiTodayScore.toFixed(1)}%` : '-',
        c.gsiTodayResp,
        c.gsiMtdScore !== null ? `${c.gsiMtdScore.toFixed(1)}%` : '-',
        c.gsiMtdResp,
      ]),
    );
    if (filtered.length > 0 && menu.matrix) {
      const matBody: Array<Array<string | number>> = [];
      for (const rec of filtered) {
        const rows = rec.matrix?.rows ?? menu.matrix.rows;
        const vals = rec.matrix?.values ?? [];
        rows.forEach((rowLabel, ri) => {
          const rVals = vals[ri] ?? [];
          matBody.push([
            rec.date,
            rec.outlet,
            rowLabel,
            rVals[0] ?? 0,
            rVals[1] ?? 0,
            rVals[2] ?? 0,
            rVals[3] ?? 0,
            rVals[4] ?? 0,
          ]);
        });
      }
      renderAutoTable(
        state,
        [['Tanggal', 'Outlet', 'Indikator', ...menu.matrix.cols]],
        matBody,
      );
    }
    return;
  }

  // Generic / Field-based menus (Petty Cash, Third Party, Void Bill, Customer Satisfaction, City Ledger, Complimentary, Energy Cost, Operational Issue, Menu Strategi)
  const fields = menu.fields ?? [];
  let grandTotalNominal = 0;
  let hasNumericTotal = false;

  if (menu.id === 'pettyCash') {
    grandTotalNominal = filtered.reduce(
      (sum, r) => sum + parseNumericInput(r.vals?.[2]),
      0,
    );
    hasNumericTotal = filtered.length > 0;
  } else if (
    menu.id === 'thirdParty' ||
    menu.id === 'voidBill' ||
    menu.id === 'customerSatisfaction' ||
    menu.id === 'cityLedger' ||
    menu.id === 'complimentary'
  ) {
    grandTotalNominal = filtered.reduce(
      (sum, r) => sum + parseNumericInput(r.vals?.[2]),
      0,
    );
    hasNumericTotal = filtered.length > 0;
  } else if (menu.id === 'energyCost') {
    grandTotalNominal = filtered.reduce(
      (sum, r) => sum + parseNumericInput(r.vals?.[3]),
      0,
    );
    hasNumericTotal = filtered.length > 0;
  }

  addSectionHeading(
    state,
    menu.label,
    `${filtered.length} Data${hasNumericTotal ? ` · Total ${formatRupiah(grandTotalNominal)}` : ''}`,
  );

  if (filtered.length === 0) {
    addSummaryLine(state, `Belum ada data ${menu.label} pada periode ini.`);
    return;
  }

  const head = ['No', 'Tanggal'];
  if (includeOutletCol) head.push('Outlet');
  for (const f of fields) {
    head.push(f.label);
  }
  head.push('Staff Input');

  const body = filtered.map((rec, idx) => {
    const row: Array<string | number> = [idx + 1, rec.date || '-'];
    if (includeOutletCol) row.push(rec.outlet || '-');
    fields.forEach((f, fi) => {
      const raw = (rec.vals?.[fi] ?? '').trim();
      if (!raw) {
        row.push('-');
      } else if (f.inputMode === 'numeric' && (f.placeholder.includes('Rp') || f.label.toLowerCase().includes('nominal') || f.label.toLowerCase().includes('biaya') || f.label.toLowerCase().includes('harga'))) {
        row.push(formatRupiah(parseNumericInput(raw)));
      } else {
        row.push(raw);
      }
    });
    row.push(rec.submittedByName?.trim() || '-');
    return row;
  });

  renderAutoTable(state, [head], body);
}

function getPeriodSubtitle(
  outletFilter: string,
  effectiveToday: Date,
  period: EyeReportPeriod,
  dateFilter: string,
  dateRange: ReportDateRange | null,
): string {
  const outletLabel = outletFilter || 'Semua Outlet';
  const periodLabel = dateRange
    ? `Rentang: ${formatDateRangeLabelID(dateRange)}`
    : dateFilter
      ? `Tanggal: ${dateFilter}`
      : getReportPeriodBadgeText(period, effectiveToday);
  return `Outlet: ${outletLabel}  |  ${periodLabel}`;
}

export function downloadMenuReportPdf(ctx: PdfExportContext): void {
  const todayISO = getTodayDateISO(ctx.effectiveToday);
  const subtitle =
    ctx.menu.id === 'reservasi'
      ? `Outlet: ${ctx.outletFilter || 'Semua Outlet'}  |  Hari Ini (${todayISO}) & 7 Hari Ke Depan`
      : getPeriodSubtitle(
          ctx.outletFilter,
          ctx.effectiveToday,
          ctx.period,
          ctx.dateFilter || '',
          ctx.dateRange,
        );

  const state = createPdfDoc(`LAPORAN ${ctx.menu.label}`, subtitle);
  appendMenuSection(state, ctx.menu, {
    allRecords: ctx.allRecords,
    outletFilter: ctx.outletFilter,
    effectiveToday: ctx.effectiveToday,
    period: ctx.period,
    dateFilter: ctx.dateFilter || '',
    dateRange: ctx.dateRange,
  });

  finalizeFooters(state.doc, `OUTLET REPORT V2 · ${ctx.menu.label}`);
  const outletSlug = slugifyFilePart(ctx.outletFilter || 'Semua-Outlet');
  const menuSlug = slugifyFilePart(ctx.menu.label);
  state.doc.save(`Laporan-${menuSlug}-${outletSlug}-${todayISO}.pdf`);
}

export function downloadAllMenusReportPdf(ctx: AllMenusPdfExportContext): void {
  const period = ctx.period ?? 'bulanan';
  const todayISO = getTodayDateISO(ctx.effectiveToday);
  const subtitle = getPeriodSubtitle(
    ctx.outletFilter,
    ctx.effectiveToday,
    period,
    '',
    ctx.dateRange,
  );

  const state = createPdfDoc(
    'LAPORAN LENGKAP SEMUA MENU OPERASIONAL',
    subtitle,
  );

  // Executive overview table of all 16 menus
  addSectionHeading(
    state,
    'RINGKASAN SEMUA MENU',
    `${MENUS.length} Menu · ${ctx.outletFilter || 'Semua Outlet'}`,
  );

  const nextWeekEnd = addDaysISO(ctx.effectiveToday, 7);
  const overviewRows = MENUS.map((m, idx) => {
    if (m.id === 'reservasi') {
      const resRecs = ctx.allRecords.filter(
        (r) =>
          r.menu === 'reservasi' &&
          (!ctx.outletFilter || (r.outlet ?? '').trim() === ctx.outletFilter) &&
          r.date >= todayISO &&
          r.date <= nextWeekEnd &&
          getReservasiStatus(r) !== 'cancel',
      );
      const pax = resRecs.reduce((s, r) => s + parseNumericInput(r.vals?.[3]), 0);
      return [
        idx + 1,
        m.label,
        `${resRecs.length} Reservasi (${pax} Pax)`,
        'Hari Ini + 7 Hari Ke Depan',
      ];
    }
    if (m.id === 'manPower') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const totalAct = outlets.reduce((s, o) => s + getManpowerSummary(o).totalActual, 0);
      const totalBud = outlets.reduce((s, o) => s + getManpowerSummary(o).totalBudget, 0);
      return [idx + 1, m.label, `${totalAct} / ${totalBud} Staff`, 'Data Man Power'];
    }
    if (m.id === 'overtime') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const totalHrs = outlets.reduce((s, o) => {
        const ot = loadOvertimeSummary(o);
        return s + ot.weeks.reduce((ws, w) => ws + w.service + w.bar + w.kitchen, 0);
      }, 0);
      return [idx + 1, m.label, `${totalHrs} Jam Lembur`, 'Cut-Off Bulanan'];
    }
    if (m.id === 'mtdBudgetMenu') {
      const mtd = loadMtdBudgetPeriod(ctx.effectiveToday, ctx.outletFilter);
      return [
        idx + 1,
        m.label,
        formatRupiah(parseNumericInput(mtd.mtdBudget)),
        `Periode ${mtd.period}`,
      ];
    }
    const recs = filterMenuRecords(
      ctx.allRecords,
      m.id,
      ctx.outletFilter,
      ctx.effectiveToday,
      period,
      '',
      ctx.dateRange,
    );
    return [idx + 1, m.label, `${recs.length} Data`, 'Periode Aktif'];
  });

  renderAutoTable(
    state,
    [['No', 'Nama Menu', 'Ringkasan', 'Cakupan']],
    overviewRows,
  );

  for (const menu of MENUS) {
    appendMenuSection(state, menu, {
      allRecords: ctx.allRecords,
      outletFilter: ctx.outletFilter,
      effectiveToday: ctx.effectiveToday,
      period,
      dateFilter: '',
      dateRange: ctx.dateRange,
    });
  }

  finalizeFooters(state.doc, 'OUTLET REPORT V2 · Semua Laporan Menu');
  const outletSlug = slugifyFilePart(ctx.outletFilter || 'Semua-Outlet');
  state.doc.save(`Semua-Laporan-Menu-${outletSlug}-${todayISO}.pdf`);
}
