import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import { MENUS, OUTLETS, type MenuDefinition } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  computeAnalytics,
  computeOutletPeriodData,
  extractDailyRevenueDiscountBreakdown,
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
import {
  buildMenuBasePriceLookup,
  getSpecialMenuRecordNominal,
  isSpecialMenuWithTax,
} from './specialMenuPricing';
import { loadMtdBudgetPeriod } from './mtdBudgetPeriod';
import { loadGoogleReviewEntries } from '../components/GoogleReviewInputBox';
import { getManpowerSummary, loadManpowerData } from '../components/ManpowerTableSection';
import {
  getOvertimeCutOffPeriod,
  loadOvertimeSummary,
} from '../components/WeeklyOvertimeSection';
import {
  RESERVASI_CHECKIN_LOCK_MS,
  classifyWaktuReservasi,
  format24hFromEpoch,
  formatWaktuReservasiDisplay,
  getReservasiStatus,
} from '../components/ReservasiFormFields';
import { loadReservasiShowPhonePref } from './reservasiImageExport';
import {
  formatLostFoundDateID,
  getLostFoundExpiryDate,
  getLostFoundStatus,
  getLostFoundSummary,
  loadLostFoundItems,
} from './lostFound';
import {
  formatGuestComplaintDateID,
  loadGuestComplaintItemsForOutlets,
} from './guestComplaintReport';
import {
  NPD_CATEGORY_NAME,
  getEffectiveMenuCatalog,
  getMenuReportCategory,
  getMenuSalesAggregated,
} from '../data/menuStrategiCatalog';
import {
  buildQaMonthlyRows,
  buildQaQuarterlyRows,
  formatQaPercent,
  getQaGrade,
  loadQualityAssuranceItemsForOutlets,
} from './qualityAssurance';
import {
  buildAssetReportRows,
  formatAssetDateID,
  getAssetStockStats,
  loadListAssetStoresForOutlets,
} from './listAsset';
import {
  COMPETENCY_TEST_TYPES,
  buildCompetencyStaffSummary,
  formatCompetencyDateID,
  formatCompetencyScore,
  getCompetencyTestTypeShortLabel,
  loadCompetencyTestItemsForOutlets,
} from './competencyTest';
import {
  aggregateStaffProjectionRanking,
  computeAchievementStats,
  loadMenuProjectionForOutlets,
} from './menuProjection';
import {
  formatTableVisitDateID,
  getTableVisitJenisDisplayLabel,
  loadManagerTableVisitItemsForOutlets,
  type ManagerTableVisitItem,
} from './managerTableVisit';
import {
  OPERATIONAL_ISSUE_KATEGORI_OPTIONS,
  buildSosStaffMonthlyRecap,
  buildSosViolationCountMap,
  getSosViolationGroupKey,
  loadOperationalIssueItemsForOutlets,
  type OperationalIssueItem,
  type OperationalIssueKategori,
} from './operationalIssue';

export interface PdfExportContext {
  menu: MenuDefinition;
  allRecords: SubmissionRecord[];
  outletFilter: string;
  effectiveToday: Date;
  period: EyeReportPeriod;
  dateFilter?: string;
  dateRange: ReportDateRange | null;
  includePhone?: boolean;
}

export interface AllMenusPdfExportContext {
  allRecords: SubmissionRecord[];
  outletFilter: string;
  effectiveToday: Date;
  period?: EyeReportPeriod;
  dateRange: ReportDateRange | null;
  includePhone?: boolean;
}

interface PdfDocState {
  doc: jsPDF | null;
  htmlBlocks?: string[];
  y: number;
  pageWidth: number;
  pageHeight: number;
  marginX: number;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtmlCell(
  cell: unknown,
  tag: 'th' | 'td',
  defaultAlign?: 'left' | 'center' | 'right',
): string {
  if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
    const obj = cell as {
      content?: unknown;
      colSpan?: number;
      rowSpan?: number;
      styles?: { halign?: 'left' | 'center' | 'right'; fontStyle?: string };
    };
    const attrs: string[] = [];
    if (obj.colSpan && obj.colSpan > 1) attrs.push(`colspan="${obj.colSpan}"`);
    if (obj.rowSpan && obj.rowSpan > 1) attrs.push(`rowspan="${obj.rowSpan}"`);
    const align = obj.styles?.halign || defaultAlign;
    const styleParts: string[] = [];
    if (align) styleParts.push(`text-align:${align}`);
    if (obj.styles?.fontStyle === 'bold') styleParts.push('font-weight:700');
    if (styleParts.length > 0) attrs.push(`style="${styleParts.join(';')}"`);
    const text = escapeHtml(obj.content ?? '').replace(/\n/g, '<br>');
    return `<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>${text}</${tag}>`;
  }
  const alignAttr = defaultAlign ? ` style="text-align:${defaultAlign}"` : '';
  const text = escapeHtml(cell ?? '').replace(/\n/g, '<br>');
  return `<${tag}${alignAttr}>${text}</${tag}>`;
}

function buildStandaloneHtmlDocument(params: {
  title: string;
  subtitle: string;
  footerTitle: string;
  blocks: string[];
}): string {
  const printedAt = formatNow24h();
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    :root { --navy: #1E2A8A; --violet: #6C3BFF; --tint: #EEF2FF; --line: #E2E8F0; --bg: #F4F5F9; --text: #0F172A; --muted: #64748B; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif; background: var(--bg); color: var(--text); line-height: 1.45; }
    .toolbar { position: sticky; top: 0; z-index: 20; display: flex; justify-content: flex-end; gap: 8px; padding: 10px 20px; background: rgba(255,255,255,0.92); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px); }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 10px; border: 1px solid #C7D2FE; background: var(--navy); color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn:hover { background: #172170; }
    .sheet { max-width: 1240px; margin: 18px auto 32px; background: #fff; border-radius: 16px; border: 1px solid var(--line); box-shadow: 0 4px 20px rgba(15,23,42,0.06); overflow: hidden; }
    .hero { background: linear-gradient(135deg, #1E2A8A 0%, #2F3FB8 100%); color: #fff; padding: 22px 24px; display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .hero h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.02em; }
    .hero .sub { margin: 6px 0 0; font-size: 12px; color: #E0E7FF; }
    .hero .meta { font-size: 11px; color: #C7D2FE; font-weight: 600; white-space: nowrap; }
    .content { padding: 20px 24px 26px; }
    .sec-head { margin: 18px 0 8px; padding: 8px 12px; border-radius: 10px; background: var(--tint); color: var(--navy); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 800; border-left: 4px solid var(--navy); }
    .sec-head .sec-meta { font-size: 11px; font-weight: 600; color: #475569; }
    .summary { margin: 6px 0 10px; font-size: 12px; color: #334155; background: #F8FAFC; border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; }
    .tbl-wrap { width: 100%; overflow-x: auto; margin-bottom: 14px; border: 1px solid var(--line); border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    thead th { background: var(--navy); color: #fff; padding: 8px 10px; font-weight: 700; text-align: left; border-bottom: 1px solid var(--navy); white-space: nowrap; }
    tbody td { padding: 7px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
    tbody tr:nth-child(even) { background: #F8FAFC; }
    tbody tr:last-child td { border-bottom: none; }
    tfoot td, tfoot th { background: var(--tint); color: var(--navy); font-weight: 800; padding: 8px 10px; border-top: 2px solid #C7D2FE; }
    .footer { padding: 12px 24px; border-top: 1px solid var(--line); background: #F8FAFC; color: var(--muted); font-size: 11px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .sheet { margin: 0; border: none; box-shadow: none; border-radius: 0; max-width: none; }
      .tbl-wrap { overflow: visible; break-inside: auto; }
      .sec-head { break-after: avoid; }
      tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn" type="button" onclick="window.print()">Cetak / Simpan PDF</button>
  </div>
  <div class="sheet">
    <header class="hero">
      <div>
        <h1>${escapeHtml(params.title)}</h1>
        <p class="sub">${escapeHtml(params.subtitle)}</p>
      </div>
      <div class="meta">Dicetak: ${escapeHtml(printedAt)}</div>
    </header>
    <main class="content">
      ${params.blocks.join('\n      ')}
    </main>
    <footer class="footer">
      <span>${escapeHtml(params.footerTitle)}</span>
      <span>Format HTML Laporan · Outlet Report V2</span>
    </footer>
  </div>
</body>
</html>`;
}

function triggerHtmlDownload(htmlContent: string, fileName: string): void {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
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
  if (!state.doc) return;
  if (state.y + neededHeight > state.pageHeight - 14) {
    state.doc.addPage();
    state.y = 14;
  }
}

function addSectionHeading(state: PdfDocState, heading: string, meta?: string): void {
  if (state.htmlBlocks) {
    state.htmlBlocks.push(
      `<div class="sec-head"><span>${escapeHtml(heading)}</span>${
        meta ? `<span class="sec-meta">${escapeHtml(meta)}</span>` : ''
      }</div>`,
    );
    return;
  }
  if (!state.doc) return;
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
  if (state.htmlBlocks) {
    state.htmlBlocks.push(
      `<div class="summary">${escapeHtml(text).replace(/\n/g, '<br>')}</div>`,
    );
    return;
  }
  if (!state.doc) return;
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
  body: RowInput[],
  options?: {
    foot?: RowInput[];
    columnStyles?: Record<number, { halign?: 'left' | 'center' | 'right'; cellWidth?: number }>;
    fontSize?: number;
    cellPadding?: number;
  },
): void {
  if (state.htmlBlocks) {
    const colAlign = (ci: number) => options?.columnStyles?.[ci]?.halign;
    const theadHtml = head
      .map(
        (row) =>
          `<tr>${row.map((cell, ci) => renderHtmlCell(cell, 'th', colAlign(ci))).join('')}</tr>`,
      )
      .join('');
    const tbodyHtml = body
      .map((row) => {
        const arr = Array.isArray(row) ? row : [];
        return `<tr>${arr.map((cell, ci) => renderHtmlCell(cell, 'td', colAlign(ci))).join('')}</tr>`;
      })
      .join('');
    const tfootHtml = options?.foot
      ? `<tfoot>${options.foot
          .map((row) => {
            const arr = Array.isArray(row) ? row : [];
            return `<tr>${arr.map((cell, ci) => renderHtmlCell(cell, 'td', colAlign(ci))).join('')}</tr>`;
          })
          .join('')}</tfoot>`
      : '';
    state.htmlBlocks.push(
      `<div class="tbl-wrap"><table><thead>${theadHtml}</thead><tbody>${tbodyHtml}</tbody>${tfootHtml}</table></div>`,
    );
    return;
  }
  if (!state.doc) return;
  ensureSpace(state, 18);
  const fSize = options?.fontSize ?? 7.5;
  const cPad = options?.cellPadding ?? 1.8;
  autoTable(state.doc, {
    startY: state.y,
    margin: { left: state.marginX, right: state.marginX, bottom: 14 },
    head,
    body,
    foot: options?.foot,
    showFoot: options?.foot ? 'lastPage' : undefined,
    styles: {
      fontSize: fSize,
      cellPadding: cPad,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 42, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: fSize,
    },
    footStyles: {
      fillColor: [238, 242, 255],
      textColor: [30, 42, 138],
      fontStyle: 'bold',
      fontSize: fSize,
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

function normalizeKategoriReservasiLabel(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  const lower = trimmed.toLowerCase();
  if (!lower) return '-';
  if (lower.includes('sales')) return 'Sales Manager';
  if (lower.includes('regular') || lower === 'reguler') return 'Regular';
  return trimmed;
}

function summarizeReservasi(list: SubmissionRecord[]) {
  let activeCount = 0;
  let cancelCount = 0;
  let totalPax = 0;
  let lunchCount = 0;
  let lunchPax = 0;
  let dinnerCount = 0;
  let dinnerPax = 0;
  let salesManagerCount = 0;
  let salesManagerPax = 0;
  let salesLunchCount = 0;
  let salesDinnerCount = 0;
  let regularCount = 0;
  let regularPax = 0;
  let regularLunchCount = 0;
  let regularDinnerCount = 0;

  for (const r of list) {
    if (getReservasiStatus(r) === 'cancel') {
      cancelCount += 1;
      continue;
    }
    const vals = r.vals ?? [];
    const pax = parseNumericInput(vals[3]);
    const slot = classifyWaktuReservasi(vals[2], vals[7]);
    const kategori = normalizeKategoriReservasiLabel(vals[13]);

    activeCount += 1;
    totalPax += pax;
    if (slot === 'lunch') {
      lunchCount += 1;
      lunchPax += pax;
    } else if (slot === 'dinner') {
      dinnerCount += 1;
      dinnerPax += pax;
    }

    if (kategori === 'Sales Manager') {
      salesManagerCount += 1;
      salesManagerPax += pax;
      if (slot === 'lunch') salesLunchCount += 1;
      else if (slot === 'dinner') salesDinnerCount += 1;
    } else if (kategori === 'Regular') {
      regularCount += 1;
      regularPax += pax;
      if (slot === 'lunch') regularLunchCount += 1;
      else if (slot === 'dinner') regularDinnerCount += 1;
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
    salesManagerCount,
    salesManagerPax,
    salesLunchCount,
    salesDinnerCount,
    regularCount,
    regularPax,
    regularLunchCount,
    regularDinnerCount,
  };
}

function getFullMonthRange(refDate: Date): ReportDateRange {
  const yr = refDate.getFullYear();
  const mo = refDate.getMonth();
  const lastDay = new Date(yr, mo + 1, 0).getDate();
  const mm = String(mo + 1).padStart(2, '0');
  return {
    start: `${yr}-${mm}-01`,
    end: `${yr}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function appendReservasiSection(
  state: PdfDocState,
  allRecords: SubmissionRecord[],
  outletFilter: string,
  effectiveToday: Date,
  includePhone = true,
  customRange?: ReportDateRange | null,
): void {
  const nowMs = Date.now();
  const todayISO = getTodayDateISO(effectiveToday);
  const rangeStartISO = customRange?.start || todayISO;
  const rangeEndISO = customRange?.end || addDaysISO(effectiveToday, 7);

  const scoped = allRecords.filter(
    (r) =>
      r.menu === 'reservasi' &&
      (!outletFilter || (r.outlet ?? '').trim() === outletFilter),
  );

  const combinedWeekList = sortReservasiList(
    scoped.filter((r) => r.date >= rangeStartISO && r.date <= rangeEndISO),
  );
  const combinedStats = summarizeReservasi(combinedWeekList);
  const includeOutletCol = !outletFilter;

  const buildReservasiHeadCols = (): string[][] => {
    const headCols = ['No'];
    if (includeOutletCol) headCols.push('Outlet');
    headCols.push('Nama Tamu', 'Kategori Reservasi');
    if (includePhone) headCols.push('No. Telp');
    headCols.push(
      'Cover',
      'Table',
      'Waktu / Jam',
      'Area',
      'Menu',
      'Penerima',
      'Guest Request',
      'Remark',
    );
    return [headCols];
  };

  const buildReservasiRows = (list: SubmissionRecord[]): RowInput[] =>
    list.map((rec, idx) => {
      const vals = rec.vals ?? [];
      const row: Array<string | number> = [idx + 1];
      if (includeOutletCol) row.push(rec.outlet || '-');
      row.push(vals[0]?.trim() || '-', normalizeKategoriReservasiLabel(vals[13]));
      if (includePhone) row.push(vals[8]?.trim() || '-');
      row.push(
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

  const formatStatsLine = (st: ReturnType<typeof summarizeReservasi>) =>
    `Lunch: ${st.lunchCount} Group (${st.lunchPax} Pax)  |  Dinner: ${st.dinnerCount} Group (${st.dinnerPax} Pax)  |  Sales Manager: ${st.salesManagerCount} Group (${st.salesManagerPax} Pax)  |  Regular: ${st.regularCount} Group (${st.regularPax} Pax)  |  Total Aktif: ${st.activeCount} Group (${st.totalPax} Pax)${st.cancelCount > 0 ? `  |  Cancel: ${st.cancelCount}` : ''}`;

  // Ringkasan Kategori Reservasi (Sales Manager & Regular)
  addSectionHeading(
    state,
    `RINGKASAN KATEGORI RESERVASI (${formatShortDateID(rangeStartISO)} - ${formatShortDateID(rangeEndISO)})`,
    `${combinedStats.activeCount} Aktif · ${combinedStats.totalPax} Pax`,
  );
  renderAutoTable(
    state,
    [['Kategori Reservasi', 'Jumlah Group', 'Total Cover', 'Lunch', 'Dinner']],
    [
      [
        'Sales Manager',
        `${combinedStats.salesManagerCount} Group`,
        `${combinedStats.salesManagerPax} Pax`,
        `${combinedStats.salesLunchCount} Group`,
        `${combinedStats.salesDinnerCount} Group`,
      ],
      [
        'Regular',
        `${combinedStats.regularCount} Group`,
        `${combinedStats.regularPax} Pax`,
        `${combinedStats.regularLunchCount} Group`,
        `${combinedStats.regularDinnerCount} Group`,
      ],
    ],
    {
      foot: [
        [
          'TOTAL RESERVASI AKTIF',
          `${combinedStats.activeCount} Group`,
          `${combinedStats.totalPax} Pax`,
          `${combinedStats.lunchCount} Group`,
          `${combinedStats.dinnerCount} Group`,
        ],
      ],
    },
  );

  // Tabel terpisah untuk setiap tanggal
  const headCols = buildReservasiHeadCols();
  const dateList: string[] = [];
  if (customRange?.start && customRange?.end) {
    const uniqueDates = Array.from(
      new Set(combinedWeekList.map((r) => r.date).filter(Boolean)),
    ).sort();
    dateList.push(...uniqueDates);
  } else {
    for (let offset = 0; offset <= 7; offset += 1) {
      dateList.push(addDaysISO(effectiveToday, offset));
    }
  }

  if (dateList.length === 0 && customRange?.start && customRange?.end) {
    addSectionHeading(
      state,
      `RESERVASI (${formatShortDateID(rangeStartISO)} - ${formatShortDateID(rangeEndISO)})`,
      '0 Reservasi',
    );
    renderAutoTable(state, headCols, [
      [
        {
          content: `Belum ada data reservasi pada periode ${formatShortDateID(rangeStartISO)} - ${formatShortDateID(rangeEndISO)}.`,
          colSpan: headCols[0].length,
          styles: {
            halign: 'center',
            textColor: [100, 116, 139],
            fontStyle: 'italic',
          },
        },
      ],
    ]);
  }

  for (const dayISO of dateList) {
    const dayList = sortReservasiList(scoped.filter((r) => r.date === dayISO));
    const dayStats = summarizeReservasi(dayList);
    const dateTitle =
      dayISO === todayISO
        ? `HARI INI · ${formatShortDateID(dayISO).toUpperCase()}`
        : `TANGGAL: ${formatShortDateID(dayISO).toUpperCase()}`;

    addSectionHeading(
      state,
      dateTitle,
      `${dayStats.activeCount} Aktif · ${dayStats.totalPax} Pax`,
    );
    addSummaryLine(state, formatStatsLine(dayStats));

    if (dayList.length === 0) {
      renderAutoTable(state, headCols, [
        [
          {
            content: `Belum ada data reservasi untuk tanggal ${formatShortDateID(dayISO)}.`,
            colSpan: headCols[0].length,
            styles: {
              halign: 'center',
              textColor: [100, 116, 139],
              fontStyle: 'italic',
            },
          },
        ],
      ]);
    } else {
      const lunchList = dayList.filter(
        (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'lunch',
      );
      const dinnerList = dayList.filter(
        (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'dinner',
      );
      const otherList = dayList.filter(
        (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'other',
      );

      const groupedBody: RowInput[] = [
        [
          {
            content: `LUNCH — ${dayStats.lunchCount} Group Aktif (${dayStats.lunchPax} Pax)`,
            colSpan: headCols[0].length,
            styles: {
              fillColor: [254, 243, 199],
              textColor: [146, 64, 14],
              fontStyle: 'bold',
              halign: 'left',
            },
          },
        ],
      ];

      if (lunchList.length > 0) {
        groupedBody.push(...buildReservasiRows(lunchList));
      } else {
        groupedBody.push([
          {
            content: 'Belum ada reservasi Lunch.',
            colSpan: headCols[0].length,
            styles: {
              halign: 'center',
              textColor: [100, 116, 139],
              fontStyle: 'italic',
            },
          },
        ]);
      }

      groupedBody.push([
        {
          content: `DINNER — ${dayStats.dinnerCount} Group Aktif (${dayStats.dinnerPax} Pax)`,
          colSpan: headCols[0].length,
          styles: {
            fillColor: [224, 231, 255],
            textColor: [55, 48, 163],
            fontStyle: 'bold',
            halign: 'left',
          },
        },
      ]);

      if (dinnerList.length > 0) {
        groupedBody.push(...buildReservasiRows(dinnerList));
      } else {
        groupedBody.push([
          {
            content: 'Belum ada reservasi Dinner.',
            colSpan: headCols[0].length,
            styles: {
              halign: 'center',
              textColor: [100, 116, 139],
              fontStyle: 'italic',
            },
          },
        ]);
      }

      if (otherList.length > 0) {
        groupedBody.push([
          {
            content: `SESI LAINNYA (${otherList.length} Group)`,
            colSpan: headCols[0].length,
            styles: {
              fillColor: [241, 245, 249],
              textColor: [51, 65, 85],
              fontStyle: 'bold',
              halign: 'left',
            },
          },
        ]);
        groupedBody.push(...buildReservasiRows(otherList));
      }

      renderAutoTable(state, headCols, groupedBody);
    }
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
    includePhone?: boolean;
  },
): void {
  if (menu.id === 'reservasi') {
    appendReservasiSection(
      state,
      ctx.allRecords,
      ctx.outletFilter,
      ctx.effectiveToday,
      ctx.includePhone ?? loadReservasiShowPhonePref(),
      ctx.dateRange,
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
    const sortedDaily = [...filtered].sort(
      (a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts,
    );

    let sumLunchRev = 0;
    let sumLunchCov = 0;
    let sumLunchDisc = 0;
    let sumDinnerRev = 0;
    let sumDinnerCov = 0;
    let sumDinnerDisc = 0;
    let sumTotalRev = 0;
    let sumTotalCov = 0;
    let sumTotalDisc = 0;
    let sumPatty = 0;
    let sumSetor = 0;

    const csByDateOutlet = new Map<string, number>();
    const csMenuPriceLookup = buildMenuBasePriceLookup();
    for (const csRec of ctx.allRecords) {
      if (csRec.menu !== 'customerSatisfaction') continue;
      if (ctx.outletFilter && (csRec.outlet ?? '').trim() !== ctx.outletFilter) continue;
      const key = `${(csRec.date ?? '').trim()}||${(csRec.outlet ?? '').trim().toLowerCase()}`;
      csByDateOutlet.set(
        key,
        (csByDateOutlet.get(key) ?? 0) +
          getSpecialMenuRecordNominal(csRec, csMenuPriceLookup),
      );
    }

    const body = sortedDaily.map((r, idx) => {
      const vals = r.vals ?? [];
      const target = parseNumericInput(vals[0]);
      const lRev = parseNumericInput(vals[1]);
      const lCov = parseNumericInput(vals[2]);
      const closingRev = parseNumericInput(vals[11]);
      const closingCov = parseNumericInput(vals[12]);

      const dRev =
        (vals[4] ?? '').trim() !== ''
          ? parseNumericInput(vals[4])
          : closingRev > 0
            ? Math.max(0, closingRev - lRev)
            : 0;
      const dCov =
        (vals[5] ?? '').trim() !== ''
          ? parseNumericInput(vals[5])
          : closingCov > 0
            ? Math.max(0, closingCov - lCov)
            : 0;

      const csKey = `${(r.date ?? '').trim()}||${(r.outlet ?? '').trim().toLowerCase()}`;
      const liveCs = csByDateOutlet.get(csKey);
      const discBreakdown = extractDailyRevenueDiscountBreakdown(
        r,
        liveCs !== undefined && liveCs > 0 ? liveCs : undefined,
      );
      const lDisc = discBreakdown.lunchTotal;
      const dDisc = discBreakdown.dinnerTotal;
      const totRev = closingRev > 0 ? closingRev : lRev + dRev;
      const totCov = closingCov > 0 ? closingCov : lCov + dCov;
      const totDisc = discBreakdown.total;
      const patty = parseNumericInput(vals[7]);
      const setor = parseNumericInput(vals[8]);

      sumLunchRev += lRev;
      sumLunchCov += lCov;
      sumLunchDisc += lDisc;
      sumDinnerRev += dRev;
      sumDinnerCov += dCov;
      sumDinnerDisc += dDisc;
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
        formatRupiah(lDisc),
        formatRupiah(dRev),
        `${dCov} Pax`,
        formatRupiah(dDisc),
        formatRupiah(totRev),
        `${totCov} Pax`,
        formatRupiah(totDisc),
        formatRupiah(patty),
        formatRupiah(setor),
        (vals[9] ?? '').trim() || '-',
      );
      return row;
    });

    addSectionHeading(
      state,
      'DAILY REVENUE',
      `${sortedDaily.length} Data · MTD Rev ${formatRupiah(analytics.mtdRevenue)} · Total Disc ${formatRupiah(sumTotalDisc)}`,
    );
    addSummaryLine(
      state,
      `MTD Revenue: ${formatRupiah(analytics.mtdRevenue)}  |  MTD Budget: ${formatRupiah(analytics.mtdBudget)}  |  Forecast: ${formatRupiah(analytics.mtdForecastRevenue)}  |  MTD Cover: ${analytics.mtdCover} Pax  |  Avg Spend: ${formatRupiah(analytics.mtdAvgCheck)}  |  Total Discount Periode: ${formatRupiah(sumTotalDisc)}`,
    );
    if (sortedDaily.length === 0) {
      addSummaryLine(state, 'Belum ada data Daily Revenue pada periode ini.');
      return;
    }

    const head = ['No', 'Tanggal'];
    if (includeOutletCol) head.push('Outlet');
    head.push(
      'Target',
      'Lunch Rev',
      'L. Cov',
      'Lunch Disc',
      'Dinner Rev',
      'D. Cov',
      'Dinner Disc',
      'Total Rev',
      'Tot Cov',
      'Total Disc',
      'Patty Cash',
      'Setor Tunai',
      'Notes',
    );

    const foot: Array<string | number> = ['TOTAL', `${sortedDaily.length} Hari`];
    if (includeOutletCol) foot.push('-');
    foot.push(
      '-',
      formatRupiah(sumLunchRev),
      `${sumLunchCov} Pax`,
      formatRupiah(sumLunchDisc),
      formatRupiah(sumDinnerRev),
      `${sumDinnerCov} Pax`,
      formatRupiah(sumDinnerDisc),
      formatRupiah(sumTotalRev),
      `${sumTotalCov} Pax`,
      formatRupiah(sumTotalDisc),
      formatRupiah(sumPatty),
      formatRupiah(sumSetor),
      '-',
    );

    renderAutoTable(state, [head], body, {
      foot: [foot],
      fontSize: 6.5,
      cellPadding: 1.4,
    });

    // Rekap Discount Lengkap (CEO, Investor, Justus Member, DBS, Mega, Banking Programs, Backup/Custom Discounts)
    const normalizeKey = (val: string) =>
      val.trim().replace(/\s+/g, ' ').toLowerCase();
    const bankCols: string[] = [];
    const seenBankKeys = new Set<string>();
    const investorCols: string[] = [];
    const seenInvestorKeys = new Set<string>();
    const backupCols: string[] = [];
    const seenBackupKeys = new Set<string>();

    for (const r of sortedDaily) {
      const bd = extractDailyRevenueDiscountBreakdown(r);
      for (const inv of bd.investorItems) {
        if (inv.amount > 0 || inv.lunch > 0 || inv.closing > 0) {
          const k = normalizeKey(inv.name);
          if (!seenInvestorKeys.has(k)) {
            seenInvestorKeys.add(k);
            investorCols.push(inv.name);
          }
        }
      }
      for (const bk of bd.bankDiscounts) {
        if (
          bk.discClosing > 0 ||
          bk.coverClosing > 0 ||
          bk.hasDiscLunch ||
          bk.hasDiscClosing
        ) {
          const k = normalizeKey(bk.bankName);
          if (!seenBankKeys.has(k)) {
            seenBankKeys.add(k);
            bankCols.push(bk.bankName);
          }
        }
      }
      for (const bItem of bd.backupDiscounts) {
        if (bItem.closing > 0 || bItem.hasLunch || bItem.hasClosing) {
          const k = normalizeKey(bItem.name);
          if (!seenBackupKeys.has(k)) {
            seenBackupKeys.add(k);
            backupCols.push(bItem.name);
          }
        }
      }
    }

    let totalCeo = 0;
    let totalInvestor = 0;
    const totalInvestors = investorCols.map(() => 0);
    let totalJustus = 0;
    let totalDbs = 0;
    let totalMega = 0;
    let totalSatisfaction = 0;
    const totalBanks = bankCols.map(() => 0);
    const totalBankCovers = bankCols.map(() => 0);
    const totalBackups = backupCols.map(() => 0);
    let grandTotalDisc = 0;

    const discBody = sortedDaily.map((r, idx) => {
      const csKey = `${(r.date ?? '').trim()}||${(r.outlet ?? '').trim().toLowerCase()}`;
      const liveCs = csByDateOutlet.get(csKey);
      const bd = extractDailyRevenueDiscountBreakdown(
        r,
        liveCs !== undefined && liveCs > 0 ? liveCs : undefined,
      );

      totalCeo += bd.ceo;
      totalInvestor += bd.investor;
      totalJustus += bd.justusMember;
      totalDbs += bd.dbs;
      totalMega += bd.mega;
      totalSatisfaction += bd.satisfaction;
      grandTotalDisc += bd.total;

      const investorMap = new Map<string, number>();
      for (const inv of bd.investorItems) {
        const k = normalizeKey(inv.name);
        investorMap.set(k, (investorMap.get(k) ?? 0) + inv.amount);
      }

      const bankMap = new Map<string, { amount: number; cover: number }>();
      for (const bk of bd.bankDiscounts) {
        const k = normalizeKey(bk.bankName);
        const prev = bankMap.get(k) ?? { amount: 0, cover: 0 };
        bankMap.set(k, {
          amount: prev.amount + bk.discClosing,
          cover: prev.cover + bk.coverClosing,
        });
      }
      const backupMap = new Map<string, number>();
      for (const bItem of bd.backupDiscounts) {
        const k = normalizeKey(bItem.name);
        backupMap.set(k, (backupMap.get(k) ?? 0) + bItem.closing);
      }

      const ceoCell =
        bd.ceo > 0
          ? bd.ceoRecipient
            ? `${formatRupiah(bd.ceo)}\n(${bd.ceoRecipient})`
            : formatRupiah(bd.ceo)
          : '-';

      const row: Array<string | number> = [idx + 1, r.date || '-'];
      if (includeOutletCol) row.push(r.outlet || '-');
      row.push(ceoCell);

      if (investorCols.length > 0) {
        investorCols.forEach((invName, ii) => {
          const amt = investorMap.get(normalizeKey(invName)) ?? 0;
          totalInvestors[ii] += amt;
          row.push(amt > 0 ? formatRupiah(amt) : '-');
        });
      } else {
        row.push(bd.investor > 0 ? formatRupiah(bd.investor) : '-');
      }

      row.push(
        bd.justusMember > 0 ? formatRupiah(bd.justusMember) : '-',
        bd.dbs > 0 ? formatRupiah(bd.dbs) : '-',
        bd.mega > 0 ? formatRupiah(bd.mega) : '-',
        bd.satisfaction > 0 ? formatRupiah(bd.satisfaction) : '-',
      );

      bankCols.forEach((bName, bi) => {
        const info = bankMap.get(normalizeKey(bName));
        const amt = info?.amount ?? 0;
        const cov = info?.cover ?? 0;
        totalBanks[bi] += amt;
        totalBankCovers[bi] += cov;
        if (amt > 0) {
          row.push(
            cov > 0 ? `${formatRupiah(amt)}\n(${cov} Pax)` : formatRupiah(amt),
          );
        } else if (cov > 0) {
          row.push(`Rp 0\n(${cov} Pax)`);
        } else {
          row.push('-');
        }
      });

      backupCols.forEach((dName, bi) => {
        const amt = backupMap.get(normalizeKey(dName)) ?? 0;
        totalBackups[bi] += amt;
        row.push(amt > 0 ? formatRupiah(amt) : '-');
      });

      row.push(bd.total > 0 ? formatRupiah(bd.total) : '-');
      return row;
    });

    addSectionHeading(
      state,
      'REKAP DISCOUNT — DAILY REVENUE',
      `${sortedDaily.length} Data · Total Discount ${formatRupiah(grandTotalDisc)}`,
    );

    const discHead = ['No', 'Tanggal'];
    if (includeOutletCol) discHead.push('Outlet');
    discHead.push('CEO');
    if (investorCols.length > 0) {
      for (const invName of investorCols) discHead.push(`Investor · ${invName}`);
    } else {
      discHead.push('Investor');
    }
    discHead.push('Justus Member', 'DBS', 'Mega', 'Satisfaction');
    for (const bName of bankCols) discHead.push(bName);
    for (const dName of backupCols) discHead.push(dName);
    discHead.push('Total Discount');

    const discFoot: Array<string | number> = [
      'TOTAL',
      `${sortedDaily.length} Data`,
    ];
    if (includeOutletCol) discFoot.push('-');
    discFoot.push(formatRupiah(totalCeo));
    if (investorCols.length > 0) {
      totalInvestors.forEach((amt) => {
        discFoot.push(formatRupiah(amt));
      });
    } else {
      discFoot.push(formatRupiah(totalInvestor));
    }
    discFoot.push(
      formatRupiah(totalJustus),
      formatRupiah(totalDbs),
      formatRupiah(totalMega),
      formatRupiah(totalSatisfaction),
    );
    totalBanks.forEach((amt, bi) => {
      const cov = totalBankCovers[bi];
      discFoot.push(
        cov > 0 ? `${formatRupiah(amt)}\n(${cov} Pax)` : formatRupiah(amt),
      );
    });
    totalBackups.forEach((amt) => {
      discFoot.push(formatRupiah(amt));
    });
    discFoot.push(formatRupiah(grandTotalDisc));

    const discFontSize =
      discHead.length > 15 ? 6.0 : discHead.length > 11 ? 6.5 : 7.0;
    const discCellPad = discHead.length > 15 ? 1.1 : 1.4;

    renderAutoTable(state, [discHead], discBody, {
      foot: [discFoot],
      fontSize: discFontSize,
      cellPadding: discCellPad,
    });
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

  if (menu.id === 'lostFound') {
    const todayISO = getTodayDateISO(ctx.effectiveToday);
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    for (const outName of outletsToExport) {
      const rawItems = loadLostFoundItems(outName);
      const items = ctx.dateRange
        ? rawItems.filter((it) =>
            matchesReportDateRange(
              it.tanggalTemuan || it.tanggalInput,
              ctx.dateRange,
            ),
          )
        : rawItems;
      const sum = items.reduce(
        (acc, it) => {
          acc.total += 1;
          const st = getLostFoundStatus(it, todayISO);
          if (st === 'sudah_diambil') acc.sudahDiambil += 1;
          else if (st === 'expired') acc.expired += 1;
          else acc.belumDiambil += 1;
          return acc;
        },
        { total: 0, sudahDiambil: 0, belumDiambil: 0, expired: 0 },
      );
      addSectionHeading(
        state,
        `LOST & FOUND — ${outName}`,
        `Total: ${sum.total} · Sudah Diambil: ${sum.sudahDiambil} · Belum Diambil (-): ${sum.belumDiambil} · Expired (x): ${sum.expired}`,
      );
      if (items.length === 0) {
        renderAutoTable(
          state,
          [['Status']],
          [[`Belum ada data Lost & Found untuk outlet ${outName}.`]],
        );
        continue;
      }
      const body = items.map((item, i) => {
        const status = getLostFoundStatus(item, todayISO);
        const expiryDate = getLostFoundExpiryDate(item.tanggalInput);
        const statusText =
          status === 'sudah_diambil'
            ? `Sudah diambil (${formatLostFoundDateID(item.tanggalPengambilan)})`
            : status === 'expired'
              ? `x Expired (Exp: ${formatLostFoundDateID(expiryDate)})`
              : `- Belum diambil (Exp: ${formatLostFoundDateID(expiryDate)})`;
        return [
          i + 1,
          formatLostFoundDateID(item.tanggalTemuan),
          item.jenisBarang,
          item.picTemuan,
          item.namaTamu
            ? item.jaminanPengambilan
              ? `${item.namaTamu} (${item.jaminanPengambilan})`
              : item.namaTamu
            : '-',
          item.picPengambilan || '-',
          statusText,
        ];
      });
      renderAutoTable(
        state,
        [
          [
            'No',
            'Tgl Temuan',
            'Jenis Barang',
            'PIC Temuan',
            'Nama Tamu / Jaminan',
            'PIC Pengambilan',
            'Status Barang',
          ],
        ],
        body,
      );
    }
    return;
  }

  if (menu.id === 'qualityAssurance') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const targetYear = ctx.effectiveToday.getFullYear();
    const items = loadQualityAssuranceItemsForOutlets(outletsToExport);
    const yearItems = items.filter(
      (it) => Number((it.tanggalVisit || '').slice(0, 4)) === targetYear,
    );
    const monthlyRows = buildQaMonthlyRows(yearItems, targetYear);
    const quarterlyRows = buildQaQuarterlyRows(
      monthlyRows,
      outletsToExport,
      targetYear,
      'ALL',
      'ALL',
    );
    const avgOverall =
      yearItems.length > 0
        ? yearItems.reduce((s, it) => s + it.percentage, 0) / yearItems.length
        : null;

    addSectionHeading(
      state,
      `QUALITY ASSURANCE — ${ctx.outletFilter || 'Semua Outlet'} (${targetYear})`,
      avgOverall !== null
        ? `Total Visit: ${yearItems.length} · Rata-rata: ${formatQaPercent(avgOverall)} (${getQaGrade(avgOverall)})`
        : 'Belum ada data visit QA pada tahun ini.',
    );

    if (monthlyRows.length > 0) {
      renderAutoTable(
        state,
        [['No', 'Outlet', 'Divisi', 'Bulan', 'Visit', 'Percentage', 'Nilai']],
        monthlyRows.map((row, idx) => [
          idx + 1,
          row.outlet,
          row.divisi,
          row.monthLabel,
          `${row.visitCount}x`,
          formatQaPercent(row.avgPercentage),
          row.grade,
        ]),
      );
    }

    addSectionHeading(
      state,
      `LAPORAN PER 3 PERIODE (RATA-RATA 3 BULAN) — ${targetYear}`,
      'P1: Jan-Mar · P2: Apr-Jun · P3: Jul-Sep · P4: Okt-Des',
    );
    if (quarterlyRows.length > 0) {
      renderAutoTable(
        state,
        [['Outlet', 'Divisi', 'Periode', 'Bln 1', 'Bln 2', 'Bln 3', 'Rata-Rata', 'Nilai']],
        quarterlyRows.map((row) => [
          row.outlet,
          row.divisi,
          `${row.period.label} (${row.period.shortRange})`,
          formatQaPercent(row.monthPercentages[0]),
          formatQaPercent(row.monthPercentages[1]),
          formatQaPercent(row.monthPercentages[2]),
          formatQaPercent(row.avgPercentage),
          row.grade ?? '-',
        ]),
      );
    } else {
      renderAutoTable(
        state,
        [['Status']],
        [[`Belum ada data periode Quality Assurance untuk tahun ${targetYear}.`]],
      );
    }
    return;
  }

  if (menu.id === 'listAsset') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const { assets, logs } = loadListAssetStoresForOutlets(outletsToExport);
    const rows = buildAssetReportRows(assets, logs);
    const totalGood = assets.reduce(
      (s, a) => s + getAssetStockStats(a, logs).qtyGoodRemaining,
      0,
    );
    const totalRusak = assets.reduce(
      (s, a) => s + getAssetStockStats(a, logs).totalQtyRusak,
      0,
    );

    addSectionHeading(
      state,
      `LIST ASSET — ${ctx.outletFilter || 'Semua Outlet'}`,
      `Total Jenis Barang: ${assets.length} · Sisa Qty Good: ${totalGood} · Total Rusak: ${totalRusak}`,
    );

    if (rows.length === 0) {
      renderAutoTable(
        state,
        [['Status']],
        [['Belum ada data List Asset untuk ditampilkan.']],
      );
      return;
    }

    renderAutoTable(
      state,
      [
        [
          'No',
          'Outlet',
          'Nama Barang',
          'Sisa Good',
          'Stok Awal / Rusak',
          'Kondisi',
          'Tanggal',
          'Temuan Masalah',
        ],
      ],
      rows.map((row, idx) => [
        idx + 1,
        row.outlet,
        row.namaBarang,
        `${row.qtyGoodRemaining}`,
        `${row.qtyStockAwal} / ${row.totalQtyRusak}`,
        row.kondisi === 'Not Good' && row.qtyRusakRow > 0
          ? `Not Good (-${row.qtyRusakRow})`
          : row.kondisi,
        row.tanggal ? formatAssetDateID(row.tanggal) : '-',
        row.temuanMasalah || (row.kondisi === 'Good' ? 'Kondisi baik' : '-'),
      ]),
    );
    return;
  }

  if (menu.id === 'menuProjection') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const datePredicate = (d: string) =>
      ctx.dateRange
        ? matchesReportDateRange(d, ctx.dateRange)
        : ctx.dateFilter
          ? d === ctx.dateFilter
          : matchesReportPeriod(d, ctx.period, ctx.effectiveToday);
    const entries = loadMenuProjectionForOutlets(outletsToExport).filter((row) =>
      datePredicate(row.date),
    );
    const staffRanking = aggregateStaffProjectionRanking(entries);
    const totals = computeAchievementStats(
      entries.flatMap((r) => r.daily.staffEntries.flatMap((s) => s.items)),
    );

    addSectionHeading(
      state,
      `ACHIEVEMENT MENU PROJECTION — ${ctx.outletFilter || 'Semua Outlet'}`,
      `Actual ${totals.actualQty}/${totals.targetQty} Qty (${totals.qtyPct.toFixed(1)}%) · ${formatRupiah(totals.actualValue)}`,
    );

    if (staffRanking.length === 0) {
      addSummaryLine(state, 'Belum ada data Menu Projection pada periode ini.');
      return;
    }

    renderAutoTable(
      state,
      [
        [
          'No',
          'Outlet',
          'Nama Staff',
          'Menu & Target (Actual/Target)',
          'Hari',
          'Actual/Target',
          'Nilai Actual',
          'Achievement',
        ],
      ],
      staffRanking.map((st, idx) => [
        idx + 1,
        st.outlet,
        st.staffName,
        st.menus.map((m) => `${m.menuName} (${m.actualQty}/${m.targetQty})`).join(', ') || '-',
        st.daysActive,
        `${st.actualQty}/${st.targetQty}`,
        formatRupiah(st.actualValue),
        `${st.qtyPct.toFixed(1)}%`,
      ]),
      {
        foot: [
          [
            '',
            'TOTAL',
            `${staffRanking.length} Staff`,
            '-',
            '-',
            `${totals.actualQty}/${totals.targetQty}`,
            formatRupiah(totals.actualValue),
            `${totals.qtyPct.toFixed(1)}%`,
          ],
        ],
      },
    );
    return;
  }

  if (menu.id === 'managerTableVisit') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const datePredicate = (d: string) =>
      ctx.dateRange
        ? matchesReportDateRange(d, ctx.dateRange)
        : ctx.dateFilter
          ? d === ctx.dateFilter
          : matchesReportPeriod(d, ctx.period, ctx.effectiveToday);
    const items = loadManagerTableVisitItemsForOutlets(outletsToExport).filter((it) =>
      datePredicate(it.tanggal),
    );
    const complaintCount = items.filter((it) => it.jenis === 'Complaint').length;
    const masukanCount = items.filter((it) => it.jenis === 'Masukan').length;
    const commentCount = items.filter((it) => it.jenis === 'Comment').length;
    const validatedCount = items.filter((it) => Boolean(it.validated)).length;

    addSectionHeading(
      state,
      `MANAGER TABLE VISIT — ${ctx.outletFilter || 'Semua Outlet'}`,
      `Total ${items.length} Visit (Bad: ${complaintCount} · Masukan: ${masukanCount} · Good: ${commentCount} · Tervalidasi: ${validatedCount})`,
    );

    if (items.length === 0) {
      addSummaryLine(state, 'Belum ada data Manager Table Visit pada periode ini.');
      return;
    }

    renderAutoTable(
      state,
      [
        [
          'No',
          'Tanggal Kunjungan',
          'Jam Order',
          'Outlet',
          'Nomor Table',
          'Nama Staff (Leader)',
          'Staff Order',
          'Kategori',
          'Hasil Visit',
          'Action Plan',
          'Status Tamu',
          'PIC',
          'Validasi',
        ],
      ],
      items.map((it, idx) => [
        idx + 1,
        formatTableVisitDateID(it.tanggal),
        it.waktu || '-',
        it.outlet || '-',
        it.nomorTable || '-',
        it.handleBy || '-',
        it.staffOrder || '-',
        getTableVisitJenisDisplayLabel(it.jenis),
        it.detailKeluhan || '-',
        it.actionPlan || '-',
        it.statusTamu || '-',
        it.picLeader || '-',
        it.validated ? 'Tervalidasi' : 'Draft',
      ]),
    );
    return;
  }

  if (menu.id === 'operationalIssue') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const datePredicate = (d: string) =>
      ctx.dateRange
        ? matchesReportDateRange(d, ctx.dateRange)
        : ctx.dateFilter
          ? d === ctx.dateFilter
          : matchesReportPeriod(d, ctx.period, ctx.effectiveToday);
    const items = loadOperationalIssueItemsForOutlets(outletsToExport).filter((it) =>
      datePredicate(it.tanggal),
    );
    appendOperationalIssuePdfSections(state, {
      items,
      outletLabel: ctx.outletFilter || 'Semua Outlet',
      isAllOutlets: !ctx.outletFilter,
    });
    return;
  }

  if (menu.id === 'guestComplaintReport') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const datePredicate = (d: string) =>
      ctx.dateRange
        ? matchesReportDateRange(d, ctx.dateRange)
        : ctx.dateFilter
          ? d === ctx.dateFilter
          : matchesReportPeriod(d, ctx.period, ctx.effectiveToday);
    const items = loadGuestComplaintItemsForOutlets(outletsToExport).filter((it) =>
      datePredicate(it.tanggalKunjungan),
    );
    const resolvedCount = items.filter((it) =>
      (it.statusAkhirTamu || '').toLowerCase().includes('resolved'),
    ).length;
    const completedCount = items.filter((it) => Boolean(it.validated)).length;

    addSectionHeading(
      state,
      `GUEST EXPERIENCE COMPLAINT REPORT — ${ctx.outletFilter || 'Semua Outlet'}`,
      `Total ${items.length} Laporan (Selesai: ${completedCount} · Draft: ${items.length - completedCount} · Resolved: ${resolvedCount})`,
    );

    if (items.length === 0) {
      addSummaryLine(
        state,
        'Belum ada data Guest Experience Complaint Report pada periode ini.',
      );
      return;
    }

    renderAutoTable(
      state,
      [
        [
          'No',
          'Tanggal & Waktu',
          'Outlet',
          'Sumber Keluhan',
          'Informasi Tamu',
          'Detail Keluhan',
          'Kronologi Kejadian',
          'Hasil Investigasi & Analisa',
          'Action Plan',
          'Langkah Preventif',
          'Status Akhir Tamu',
          'Status Laporan',
        ],
      ],
      items.map((it, idx) => [
        idx + 1,
        `${formatGuestComplaintDateID(it.tanggalKunjungan)}${it.waktuKunjungan ? ` · ${it.waktuKunjungan}` : ''}`,
        it.outlet || '-',
        it.sumberKeluhan || '-',
        [
          it.namaTamu || '-',
          it.nomorTable ? `Table: ${it.nomorTable}` : '',
          it.nomorTelepon ? `Telp: ${it.nomorTelepon}` : '',
          it.jumlahTamu ? `${it.jumlahTamu} Tamu` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        it.detailKeluhan || '-',
        it.kronologiKejadian || '-',
        it.hasilInvestigasi || '-',
        it.actionPlan || '-',
        it.langkahPreventif || '-',
        it.statusAkhirTamu || '-',
        it.validated ? 'Selesai' : 'Draft',
      ]),
    );
    return;
  }

  if (menu.id === 'menuStrategi') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const datePredicate = (d: string) =>
      ctx.dateRange
        ? matchesReportDateRange(d, ctx.dateRange)
        : ctx.dateFilter
          ? d === ctx.dateFilter
          : matchesReportPeriod(d, ctx.period, ctx.effectiveToday);
    const salesMap = getMenuSalesAggregated(outletsToExport, datePredicate);
    const catalog = getEffectiveMenuCatalog(ctx.outletFilter || OUTLETS[0]);
    const todayRevenue = ctx.allRecords
      .filter(
        (r) =>
          r.menu === 'dailyRevenue' &&
          outletsToExport.includes((r.outlet ?? '').trim()) &&
          datePredicate(r.date || ''),
      )
      .reduce((sum, r) => {
        const lunchRev = parseNumericInput(r.vals?.[1]);
        const dinnerRev = parseNumericInput(r.vals?.[4]);
        const closingRev = parseNumericInput(r.vals?.[11]);
        return sum + (closingRev > 0 ? closingRev : lunchRev + dinnerRev);
      }, 0);

    const rows = catalog
      .map((item) => {
        const qty = Math.max(0, Number(salesMap[item.id]) || 0);
        const total = qty * item.price;
        const pct = todayRevenue > 0 ? (total / todayRevenue) * 100 : 0;
        return {
          name: item.name,
          category: getMenuReportCategory(item),
          price: item.price,
          qty,
          total,
          pct,
        };
      })
      .filter((r) => r.qty > 0)
      .sort((a, b) => b.total - a.total);

    const totalQty = rows.reduce((s, r) => s + r.qty, 0);
    const totalSales = rows.reduce((s, r) => s + r.total, 0);
    const totalPct = todayRevenue > 0 ? (totalSales / todayRevenue) * 100 : 0;

    addSectionHeading(
      state,
      `MENU STRATEGI — ${ctx.outletFilter || 'Semua Outlet'}`,
      `Today Revenue: ${formatRupiah(todayRevenue)} · Terjual: ${totalQty} Qty (${formatRupiah(totalSales)}) · NPD & Enhancment = ${NPD_CATEGORY_NAME}`,
    );

    if (rows.length === 0) {
      renderAutoTable(
        state,
        [['Status']],
        [['Belum ada data Qty Penjualan Menu Strategi pada periode ini.']],
      );
      return;
    }

    renderAutoTable(
      state,
      [
        [
          'No',
          'Nama Menu',
          'Kategori',
          'Harga',
          'Qty',
          'Total Penjualan',
          'Kontribusi %',
        ],
      ],
      rows.map((r, i) => [
        i + 1,
        r.name,
        r.category,
        formatRupiah(r.price),
        r.qty,
        formatRupiah(r.total),
        todayRevenue > 0 ? `${r.pct.toFixed(2)}%` : '-',
      ]),
      {
        foot: [
          [
            '',
            'TOTAL',
            `${rows.length} Menu`,
            '',
            totalQty,
            formatRupiah(totalSales),
            todayRevenue > 0 ? `${totalPct.toFixed(2)}%` : '-',
          ],
        ],
      },
    );
    return;
  }

  if (menu.id === 'competencyTest') {
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    const rawItems = loadCompetencyTestItemsForOutlets(outletsToExport);
    const items = ctx.dateRange
      ? rawItems.filter((it) => matchesReportDateRange(it.tanggal, ctx.dateRange))
      : rawItems;
    const staffSummary = buildCompetencyStaffSummary(items);
    const avg =
      items.length > 0
        ? items.reduce((s, it) => s + it.score, 0) / items.length
        : 0;

    addSectionHeading(
      state,
      `COMPETENCY TEST — ${ctx.outletFilter || 'Semua Outlet'}`,
      `Total Pengujian: ${items.length} · Staff Dinilai: ${staffSummary.length} · Rata-rata Skor: ${formatCompetencyScore(avg)}`,
    );

    if (items.length === 0) {
      renderAutoTable(
        state,
        [['Status']],
        [['Belum ada data Competency Test untuk ditampilkan.']],
      );
      return;
    }

    renderAutoTable(
      state,
      [['Kategori Test', 'Jumlah Tes', 'Rata-rata', 'Menguasai', 'Follow-up']],
      COMPETENCY_TEST_TYPES.map((t) => {
        const subset = items.filter((it) => it.testType === t);
        const subAvg =
          subset.length > 0
            ? subset.reduce((s, it) => s + it.score, 0) / subset.length
            : 0;
        const okCount = subset.filter((it) => it.status === 'Menguasai').length;
        return [
          t,
          subset.length,
          subset.length > 0 ? formatCompetencyScore(subAvg) : '-',
          okCount,
          subset.length - okCount,
        ];
      }),
    );

    addSectionHeading(
      state,
      'REKAP PENILAIAN PER STAFF',
      `${staffSummary.length} staff dinilai`,
    );

    renderAutoTable(
      state,
      [
        [
          'Outlet',
          'Nama Staff',
          'SOS',
          'NPD Desc',
          'Product Knowledge',
          'Total Diuji',
          'Rata-rata',
          'Status',
        ],
      ],
      staffSummary.map((s) => [
        s.outlet,
        s.staffName,
        s.sosAvg !== null
          ? `${formatCompetencyScore(s.sosAvg)} (${s.sosCount})`
          : '-',
        s.npdAvg !== null
          ? `${formatCompetencyScore(s.npdAvg)} (${s.npdCount})`
          : '-',
        s.pkAvg !== null
          ? `${formatCompetencyScore(s.pkAvg)} (${s.pkCount})`
          : '-',
        s.totalTests,
        formatCompetencyScore(s.avgScore),
        s.status,
      ]),
    );

    addSectionHeading(
      state,
      'DETAIL PENILAIAN COMPETENCY TEST',
      `${items.length} baris penilaian`,
    );

    renderAutoTable(
      state,
      [
        [
          'Tanggal',
          'Outlet',
          'Kategori Test',
          'Nama Staff',
          'PIC',
          'Item Dinilai',
          'Harga',
          'Skor',
          'Status',
          'Catatan',
        ],
      ],
      items.map((it) => [
        formatCompetencyDateID(it.tanggal),
        it.outlet,
        getCompetencyTestTypeShortLabel(it.testType),
        it.staffName,
        it.picName || '-',
        it.menuItemName,
        it.testType === 'SOS' ? '-' : formatRupiah(it.menuPrice),
        formatCompetencyScore(it.score),
        it.status,
        it.notes || '-',
      ]),
    );
    return;
  }

  if (menu.id === 'overtime') {
    const cutOff = getOvertimeCutOffPeriod(ctx.effectiveToday);
    const outletsToExport = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
    for (const outName of outletsToExport) {
      const ot = loadOvertimeSummary(outName, ctx.effectiveToday);
      const serviceHours = ot.weeks.reduce((s, w) => s + w.service, 0);
      const barHours = ot.weeks.reduce((s, w) => s + w.bar, 0);
      const kitchenHours = ot.weeks.reduce((s, w) => s + w.kitchen, 0);
      const totalHours = serviceHours + barHours + kitchenHours;
      const totalCost = totalHours * ot.rate;
      const totalBudget = ot.weeks.reduce((s, w) => s + w.budget, 0);

      addSectionHeading(
        state,
        `WEEKLY OVERTIME — ${outName} (Cut-Off ${cutOff.label})`,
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
  } else if (menu.id === 'thirdParty' || menu.id === 'voidBill') {
    grandTotalNominal = filtered.reduce(
      (sum, r) => sum + parseNumericInput(r.vals?.[2]),
      0,
    );
    hasNumericTotal = filtered.length > 0;
  } else if (isSpecialMenuWithTax(menu.id)) {
    const specialLookup = buildMenuBasePriceLookup();
    grandTotalNominal = filtered.reduce(
      (sum, r) => sum + getSpecialMenuRecordNominal(r, specialLookup),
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

  const specialPriceLookup = isSpecialMenuWithTax(menu.id)
    ? buildMenuBasePriceLookup()
    : undefined;
  const body = filtered.map((rec, idx) => {
    const row: Array<string | number> = [idx + 1, rec.date || '-'];
    if (includeOutletCol) row.push(rec.outlet || '-');
    fields.forEach((f, fi) => {
      const raw = (rec.vals?.[fi] ?? '').trim();
      if (!raw) {
        row.push('-');
      } else if (isSpecialMenuWithTax(menu.id) && fi === 2) {
        row.push(formatRupiah(getSpecialMenuRecordNominal(rec, specialPriceLookup)));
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
    ctx.menu.id === 'reservasi' && !(ctx.dateRange?.start && ctx.dateRange?.end)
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
    includePhone: ctx.includePhone,
  });

  if (state.doc) {
    finalizeFooters(state.doc, `OUTLET REPORT V2 · ${ctx.menu.label}`);
    const outletSlug = slugifyFilePart(ctx.outletFilter || 'Semua-Outlet');
    const menuSlug = slugifyFilePart(ctx.menu.label);
    state.doc.save(`Laporan-${menuSlug}-${outletSlug}-${todayISO}.pdf`);
  }
}

export interface ManagerTableVisitDashboardPdfParams {
  items: ManagerTableVisitItem[];
  outletLabel: string;
  dateLabel: string;
  kategoriLabel?: string;
  todayISO: string;
  summary?: {
    total: number;
    validated: number;
    draft: number;
    complaint: number;
    masukan: number;
    comment: number;
  };
}

export function downloadManagerTableVisitPdf(
  params: ManagerTableVisitDashboardPdfParams,
): void {
  const { items, outletLabel, dateLabel, kategoriLabel, todayISO } = params;
  const kategoriSuffix =
    kategoriLabel && kategoriLabel !== 'Semua' ? `  |  Kategori: ${kategoriLabel}` : '';
  const subtitle = `Outlet: ${outletLabel}  |  Periode: ${dateLabel}${kategoriSuffix}`;

  const state = createPdfDoc('LAPORAN MANAGER TABLE VISIT', subtitle);
  const doc = state.doc;
  if (!doc) return;

  const total = params.summary?.total ?? items.length;
  const validated =
    params.summary?.validated ?? items.filter((it) => Boolean(it.validated)).length;
  const draft = params.summary?.draft ?? Math.max(0, total - validated);
  const complaint =
    params.summary?.complaint ?? items.filter((it) => it.jenis === 'Complaint').length;
  const masukan =
    params.summary?.masukan ?? items.filter((it) => it.jenis === 'Masukan').length;
  const comment =
    params.summary?.comment ?? items.filter((it) => it.jenis === 'Comment').length;

  // Render 4 compact KPI summary cards matching the dashboard
  const contentWidth = state.pageWidth - state.marginX * 2;
  const gap = 4;
  const cardWidth = (contentWidth - gap * 3) / 4;
  const cardHeight = 16;
  const cards: Array<{
    title: string;
    value: string;
    sub: string;
    bg: [number, number, number];
    border: [number, number, number];
    accent: [number, number, number];
  }> = [
    {
      title: 'TOTAL VISIT',
      value: String(total),
      sub: `${validated} Tervalidasi · ${draft} Draft`,
      bg: [238, 242, 255],
      border: [199, 210, 254],
      accent: [30, 42, 138],
    },
    {
      title: 'BAD COMMENT',
      value: String(complaint),
      sub: 'Perlu Action Plan',
      bg: [255, 241, 242],
      border: [254, 205, 211],
      accent: [190, 18, 60],
    },
    {
      title: 'MASUKAN',
      value: String(masukan),
      sub: 'Saran perbaikan',
      bg: [255, 251, 235],
      border: [253, 230, 138],
      accent: [180, 83, 9],
    },
    {
      title: 'GOOD COMMENT',
      value: String(comment),
      sub: 'Apresiasi tamu',
      bg: [240, 249, 255],
      border: [186, 230, 253],
      accent: [3, 105, 161],
    },
  ];

  cards.forEach((card, idx) => {
    const x = state.marginX + idx * (cardWidth + gap);
    doc.setFillColor(card.bg[0], card.bg[1], card.bg[2]);
    doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, state.y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(card.accent[0], card.accent[1], card.accent[2]);
    doc.text(card.title, x + 3, state.y + 4.3);

    doc.setFontSize(12);
    doc.text(card.value, x + 3, state.y + 10.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(card.sub, x + 3, state.y + 14.1);
  });

  state.y += cardHeight + 5;

  const metaNote =
    kategoriLabel && kategoriLabel !== 'Semua'
      ? `Menampilkan ${items.length} data (Filter: ${kategoriLabel})`
      : `Menampilkan ${items.length} data`;
  addSectionHeading(state, `DETAIL MANAGER TABLE VISIT — ${outletLabel}`, metaNote);

  if (items.length === 0) {
    addSummaryLine(state, 'Belum ada data Manager Table Visit pada filter ini.');
  } else {
    renderAutoTable(
      state,
      [
        [
          'No',
          'Tanggal Kunjungan',
          'Jam Order',
          'Outlet',
          'Nomor Table',
          'Nama Staff (Leader)',
          'Staff Order',
          'Kategori',
          'Hasil Visit',
          'Action Plan',
          'Status Tamu',
          'PIC',
          'Validasi',
        ],
      ],
      items.map((it, idx) => [
        idx + 1,
        formatTableVisitDateID(it.tanggal),
        it.waktu || '-',
        it.outlet || '-',
        it.nomorTable || '-',
        it.handleBy || '-',
        it.staffOrder || '-',
        getTableVisitJenisDisplayLabel(it.jenis),
        it.detailKeluhan || '-',
        it.actionPlan || '-',
        it.statusTamu || '-',
        it.picLeader || '-',
        it.validated ? 'Tervalidasi' : 'Draft',
      ]),
      {
        fontSize: 7.2,
        cellPadding: 1.8,
        columnStyles: {
          0: { halign: 'center', cellWidth: 8 },
          2: { halign: 'center', cellWidth: 14 },
          4: { halign: 'center', cellWidth: 16 },
          7: { halign: 'center', cellWidth: 20 },
          10: { halign: 'center', cellWidth: 19 },
          12: { halign: 'center', cellWidth: 18 },
        },
      },
    );
  }

  finalizeFooters(doc, 'OUTLET REPORT V2 · Manager Table Visit');
  const outletSlug = slugifyFilePart(outletLabel);
  const katSlug =
    kategoriLabel && kategoriLabel !== 'Semua' ? `-${slugifyFilePart(kategoriLabel)}` : '';
  doc.save(`Laporan-Manager-Table-Visit-${outletSlug}${katSlug}-${todayISO}.pdf`);
}

function appendOperationalIssuePdfSections(
  state: PdfDocState,
  params: {
    items: OperationalIssueItem[];
    outletLabel: string;
    kategoriFilter?: OperationalIssueKategori;
    isAllOutlets?: boolean;
  },
): void {
  const { items, outletLabel, kategoriFilter, isAllOutlets = false } = params;
  const openCnt = items.filter((it) => it.status === 'Open').length;
  const closedCnt = items.length - openCnt;

  if (items.length === 0) {
    addSectionHeading(
      state,
      `OPERATIONAL ISSUE — ${outletLabel}`,
      'Total 0 Temuan',
    );
    addSummaryLine(state, 'Belum ada data Operational Issue pada periode ini.');
    return;
  }

  const sosItems = items.filter((it) => it.kategori === 'SOS');
  const sosCountMap = buildSosViolationCountMap(sosItems);
  const sosRecap = buildSosStaffMonthlyRecap(sosItems);

  if ((!kategoriFilter || kategoriFilter === 'SOS') && sosRecap.length > 0) {
    const repeatCount = sosRecap.filter((r) => r.count >= 2).length;
    addSectionHeading(
      state,
      `REKAP PELANGGARAN SOS PER STAFF (POINT SAMA / BULAN) — ${outletLabel}`,
      `${sosRecap.length} Kombinasi · ${repeatCount} Berulang (>=2x)`,
    );
    renderAutoTable(
      state,
      [
        [
          'No',
          'Bulan',
          ...(isAllOutlets ? ['Outlet'] : []),
          'Nama Staff',
          'Point Pelanggaran SOS',
          'Jumlah',
          'Tanggal Kejadian',
          'Catatan SOS',
          'Status',
        ],
      ],
      sosRecap.map((r, idx) => {
        const notes = r.items
          .filter((it) => Boolean(it.deskripsi?.trim()))
          .map((it) => `${it.tanggal}: ${it.deskripsi}`)
          .join('\n');
        return [
          idx + 1,
          r.monthLabel,
          ...(isAllOutlets ? [r.outlet] : []),
          r.staffName,
          r.pointTemuan,
          `${r.count}x`,
          r.dates.join(', '),
          notes || '-',
          r.count >= 2 ? 'Berulang' : '1 Kali',
        ];
      }),
      {
        fontSize: 7.4,
        cellPadding: 1.9,
        columnStyles: {
          0: { halign: 'center', cellWidth: 8 },
          [isAllOutlets ? 5 : 4]: { halign: 'center', cellWidth: 16 },
          [isAllOutlets ? 8 : 7]: { halign: 'center', cellWidth: 18 },
        },
      },
    );
  }

  const categories = kategoriFilter
    ? [kategoriFilter]
    : OPERATIONAL_ISSUE_KATEGORI_OPTIONS;

  for (const kat of categories) {
    const group = items.filter((it) => it.kategori === kat);
    if (group.length === 0) continue;
    const gOpen = group.filter((r) => r.status === 'Open').length;
    const gClosed = group.length - gOpen;
    addSectionHeading(
      state,
      `TEMUAN ${kat} — ${outletLabel}`,
      `Total: ${group.length} (Open: ${gOpen} · Closed: ${gClosed} · Keseluruhan Open: ${openCnt}, Closed: ${closedCnt})`,
    );
    if (kat === 'SOS') {
      renderAutoTable(
        state,
        [
          [
            'No',
            'Tanggal',
            ...(isAllOutlets ? ['Outlet'] : []),
            'Nama Staff',
            'Point Pelanggaran SOS',
            'Jml/Bln',
            'Catatan SOS',
            'Action Plan',
            'Status',
          ],
        ],
        group.map((it, idx) => {
          const cnt =
            sosCountMap.get(
              getSosViolationGroupKey({
                outlet: it.outlet,
                tanggal: it.tanggal,
                staffName: (it.staffName || '').trim() || 'Tidak Diketahui',
                pointTemuan: (it.pointTemuan || '').trim() || '-',
              }),
            ) ?? 1;
          return [
            idx + 1,
            it.tanggal,
            ...(isAllOutlets ? [it.outlet] : []),
            it.staffName || '-',
            it.pointTemuan || '-',
            `${cnt}x`,
            it.deskripsi || '-',
            it.actionPlan || '-',
            it.status,
          ];
        }),
        {
          fontSize: 7.4,
          cellPadding: 1.9,
          columnStyles: {
            0: { halign: 'center', cellWidth: 8 },
            [isAllOutlets ? 5 : 4]: { halign: 'center', cellWidth: 16 },
            [isAllOutlets ? 8 : 7]: { halign: 'center', cellWidth: 16 },
          },
        },
      );
    } else {
      renderAutoTable(
        state,
        [
          [
            'No',
            'Tanggal',
            ...(isAllOutlets ? ['Outlet'] : []),
            'Point / Temuan',
            'Keterangan',
            'Action Plan',
            'Status',
          ],
        ],
        group.map((it, idx) => [
          idx + 1,
          it.tanggal,
          ...(isAllOutlets ? [it.outlet] : []),
          it.pointTemuan || '-',
          it.deskripsi || '-',
          it.actionPlan || '-',
          it.status,
        ]),
        {
          fontSize: 7.5,
          cellPadding: 2,
          columnStyles: {
            0: { halign: 'center', cellWidth: 8 },
            [isAllOutlets ? 6 : 5]: { halign: 'center', cellWidth: 16 },
          },
        },
      );
    }
  }
}

export function downloadOperationalIssuePdf(params: {
  items: OperationalIssueItem[];
  outletLabel: string;
  periodLabel: string;
  kategoriFilter?: OperationalIssueKategori;
  todayISO: string;
  isAllOutlets?: boolean;
}): void {
  const { items, outletLabel, periodLabel, kategoriFilter, todayISO, isAllOutlets } = params;
  const katSuffix = kategoriFilter ? `  |  Kategori: ${kategoriFilter}` : '';
  const subtitle = `Outlet: ${outletLabel}  |  Periode: ${periodLabel}${katSuffix}`;
  const state = createPdfDoc('LAPORAN OPERATIONAL ISSUE', subtitle);
  if (!state.doc) return;
  appendOperationalIssuePdfSections(state, {
    items,
    outletLabel,
    kategoriFilter,
    isAllOutlets,
  });
  finalizeFooters(state.doc, 'OUTLET REPORT V2 · Operational Issue');
  const outletSlug = slugifyFilePart(outletLabel);
  const katSlug = kategoriFilter ? `-${slugifyFilePart(kategoriFilter)}` : '';
  state.doc.save(`Laporan-Operational-Issue-${outletSlug}${katSlug}-${todayISO}.pdf`);
}

export function downloadMenuReportHtml(ctx: PdfExportContext): void {
  const todayISO = getTodayDateISO(ctx.effectiveToday);
  const subtitle =
    ctx.menu.id === 'reservasi' && !(ctx.dateRange?.start && ctx.dateRange?.end)
      ? `Outlet: ${ctx.outletFilter || 'Semua Outlet'}  |  Hari Ini (${todayISO}) & 7 Hari Ke Depan`
      : getPeriodSubtitle(
          ctx.outletFilter,
          ctx.effectiveToday,
          ctx.period,
          ctx.dateFilter || '',
          ctx.dateRange,
        );

  const htmlBlocks: string[] = [];
  const state: PdfDocState = {
    doc: null,
    htmlBlocks,
    y: 0,
    pageWidth: 0,
    pageHeight: 0,
    marginX: 0,
  };
  appendMenuSection(state, ctx.menu, {
    allRecords: ctx.allRecords,
    outletFilter: ctx.outletFilter,
    effectiveToday: ctx.effectiveToday,
    period: ctx.period,
    dateFilter: ctx.dateFilter || '',
    dateRange: ctx.dateRange,
    includePhone: ctx.includePhone,
  });

  const html = buildStandaloneHtmlDocument({
    title: `LAPORAN ${ctx.menu.label}`,
    subtitle,
    footerTitle: `OUTLET REPORT V2 · ${ctx.menu.label}`,
    blocks: htmlBlocks,
  });
  const outletSlug = slugifyFilePart(ctx.outletFilter || 'Semua-Outlet');
  const menuSlug = slugifyFilePart(ctx.menu.label);
  triggerHtmlDownload(html, `Laporan-${menuSlug}-${outletSlug}-${todayISO}.html`);
}

function populateAllMenusReportState(
  state: PdfDocState,
  ctx: AllMenusPdfExportContext,
  monthRange: ReportDateRange,
  cutOff: ReturnType<typeof getOvertimeCutOffPeriod>,
): void {
  const monthLabel = `${formatShortDateID(monthRange.start)} - ${formatShortDateID(monthRange.end)}`;
  const todayISO = getTodayDateISO(ctx.effectiveToday);

  // Executive overview table of all menus
  addSectionHeading(
    state,
    'RINGKASAN SEMUA MENU',
    `${MENUS.length} Menu · ${ctx.outletFilter || 'Semua Outlet'} · ${monthLabel}`,
  );

  const overviewRows = MENUS.map((m, idx) => {
    if (m.id === 'reservasi') {
      const resRecs = ctx.allRecords.filter(
        (r) =>
          r.menu === 'reservasi' &&
          (!ctx.outletFilter || (r.outlet ?? '').trim() === ctx.outletFilter) &&
          r.date >= monthRange.start &&
          r.date <= monthRange.end &&
          getReservasiStatus(r) !== 'cancel',
      );
      const resSum = summarizeReservasi(resRecs);
      return [
        idx + 1,
        m.label,
        `${resSum.activeCount} Res (${resSum.totalPax} Pax) · SM: ${resSum.salesManagerCount} · Reg: ${resSum.regularCount}`,
        monthLabel,
      ];
    }
    if (m.id === 'manPower') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const totalAct = outlets.reduce((s, o) => s + getManpowerSummary(o).totalActual, 0);
      const totalBud = outlets.reduce((s, o) => s + getManpowerSummary(o).totalBudget, 0);
      return [idx + 1, m.label, `${totalAct} / ${totalBud} Staff`, 'Data Man Power'];
    }
    if (m.id === 'lostFound') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const items = outlets.flatMap((o) =>
        loadLostFoundItems(o).filter((it) =>
          matchesReportDateRange(it.tanggalTemuan || it.tanggalInput, monthRange),
        ),
      );
      const diambil = items.filter((it) => getLostFoundStatus(it, todayISO) === 'sudah_diambil').length;
      const expired = items.filter((it) => getLostFoundStatus(it, todayISO) === 'expired').length;
      const belum = items.length - diambil - expired;
      return [
        idx + 1,
        m.label,
        `${items.length} Barang`,
        `Diambil: ${diambil} · Belum (-): ${belum} · Expired (x): ${expired}`,
      ];
    }
    if (m.id === 'menuStrategi') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const datePredicate = (d: string) => matchesReportDateRange(d, monthRange);
      const salesMap = getMenuSalesAggregated(outlets, datePredicate);
      const catalog = getEffectiveMenuCatalog(ctx.outletFilter || OUTLETS[0]);
      let totalQty = 0;
      let totalSales = 0;
      for (const item of catalog) {
        const qty = Math.max(0, Number(salesMap[item.id]) || 0);
        if (qty > 0) {
          totalQty += qty;
          totalSales += qty * item.price;
        }
      }
      return [
        idx + 1,
        m.label,
        `${totalQty} Qty (${formatRupiah(totalSales)})`,
        monthLabel,
      ];
    }
    if (m.id === 'menuProjection') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const entries = loadMenuProjectionForOutlets(outlets).filter((row) =>
        matchesReportDateRange(row.date, monthRange),
      );
      const totals = computeAchievementStats(
        entries.flatMap((r) => r.daily.staffEntries.flatMap((s) => s.items)),
      );
      return [
        idx + 1,
        m.label,
        `${totals.actualQty}/${totals.targetQty} Qty (${totals.qtyPct.toFixed(1)}%)`,
        monthLabel,
      ];
    }
    if (m.id === 'operationalIssue') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const items = loadOperationalIssueItemsForOutlets(outlets).filter((it) =>
        matchesReportDateRange(it.tanggal, monthRange),
      );
      const sos = items.filter((it) => it.kategori === 'SOS').length;
      const spk3 = items.filter((it) => it.kategori === 'SPK 3').length;
      const defect = items.filter((it) => it.kategori === 'DEFECT').length;
      const project = items.filter((it) => it.kategori === 'PROJECT').length;
      return [
        idx + 1,
        m.label,
        `${items.length} Temuan`,
        `SOS: ${sos} · SPK 3: ${spk3} · DEFECT: ${defect} · PROJECT: ${project}`,
      ];
    }
    if (m.id === 'managerTableVisit') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const items = loadManagerTableVisitItemsForOutlets(outlets).filter((it) =>
        matchesReportDateRange(it.tanggal, monthRange),
      );
      const complaintCount = items.filter((it) => it.jenis === 'Complaint').length;
      const masukanCount = items.filter((it) => it.jenis === 'Masukan').length;
      const commentCount = items.filter((it) => it.jenis === 'Comment').length;
      return [
        idx + 1,
        m.label,
        `${items.length} Visit`,
        `Bad: ${complaintCount} · Masukan: ${masukanCount} · Good: ${commentCount}`,
      ];
    }
    if (m.id === 'guestComplaintReport') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const items = loadGuestComplaintItemsForOutlets(outlets).filter((it) =>
        matchesReportDateRange(it.tanggalKunjungan, monthRange),
      );
      const resolvedCount = items.filter((it) =>
        (it.statusAkhirTamu || '').toLowerCase().includes('resolved'),
      ).length;
      const completedCount = items.filter((it) => Boolean(it.validated)).length;
      return [
        idx + 1,
        m.label,
        `${items.length} Laporan`,
        `Selesai: ${completedCount} · Draft: ${items.length - completedCount} · Resolved: ${resolvedCount}`,
      ];
    }
    if (m.id === 'qualityAssurance') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const targetYear = ctx.effectiveToday.getFullYear();
      const items = loadQualityAssuranceItemsForOutlets(outlets).filter(
        (it) => Number((it.tanggalVisit || '').slice(0, 4)) === targetYear,
      );
      const avg =
        items.length > 0
          ? items.reduce((s, it) => s + it.percentage, 0) / items.length
          : null;
      return [
        idx + 1,
        m.label,
        `${items.length} Visit`,
        avg !== null
          ? `Rata-rata ${formatQaPercent(avg)} (${getQaGrade(avg)})`
          : 'Belum ada data',
      ];
    }
    if (m.id === 'listAsset') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const { assets, logs } = loadListAssetStoresForOutlets(outlets);
      const totalGood = assets.reduce(
        (s, a) => s + getAssetStockStats(a, logs).qtyGoodRemaining,
        0,
      );
      const totalRusak = assets.reduce(
        (s, a) => s + getAssetStockStats(a, logs).totalQtyRusak,
        0,
      );
      return [
        idx + 1,
        m.label,
        `${assets.length} Barang`,
        `Good: ${totalGood} · Rusak: ${totalRusak}`,
      ];
    }
    if (m.id === 'competencyTest') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const items = loadCompetencyTestItemsForOutlets(outlets).filter((it) =>
        matchesReportDateRange(it.tanggal, monthRange),
      );
      const avg =
        items.length > 0
          ? items.reduce((s, it) => s + it.score, 0) / items.length
          : 0;
      return [
        idx + 1,
        m.label,
        `${items.length} Pengujian`,
        items.length > 0
          ? `Rata-rata Skor: ${formatCompetencyScore(avg)}`
          : 'Belum ada data',
      ];
    }
    if (m.id === 'overtime') {
      const outlets = ctx.outletFilter ? [ctx.outletFilter] : [...OUTLETS];
      const totalHrs = outlets.reduce((s, o) => {
        const ot = loadOvertimeSummary(o, ctx.effectiveToday);
        return s + ot.weeks.reduce((ws, w) => ws + w.service + w.bar + w.kitchen, 0);
      }, 0);
      return [
        idx + 1,
        m.label,
        `${totalHrs} Jam Lembur`,
        `Cut-Off ${cutOff.label}`,
      ];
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
      'bulanan',
      '',
      monthRange,
    );
    if (m.id === 'dailyRevenue') {
      const totalDisc = recs.reduce(
        (sum, r) => sum + extractDailyRevenueDiscountBreakdown(r).total,
        0,
      );
      return [
        idx + 1,
        m.label,
        `${recs.length} Data · Disc ${formatRupiah(totalDisc)}`,
        monthLabel,
      ];
    }
    return [idx + 1, m.label, `${recs.length} Data`, monthLabel];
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
      period: 'bulanan',
      dateFilter: '',
      dateRange: monthRange,
      includePhone: ctx.includePhone,
    });
  }
}

export function downloadAllMenusReportPdf(ctx: AllMenusPdfExportContext): void {
  const effectiveRange =
    ctx.dateRange?.start && ctx.dateRange?.end
      ? ctx.dateRange
      : getFullMonthRange(ctx.effectiveToday);
  const cutOff = getOvertimeCutOffPeriod(ctx.effectiveToday);
  const todayISO = getTodayDateISO(ctx.effectiveToday);
  const subtitle = `Outlet: ${ctx.outletFilter || 'Semua Outlet'}  |  Periode: ${formatDateRangeLabelID(effectiveRange).replace(' to ', ' - ')}  |  Overtime: ${cutOff.label}`;
  const state = createPdfDoc(
    'LAPORAN LENGKAP SEMUA MENU OPERASIONAL',
    subtitle,
  );
  populateAllMenusReportState(state, ctx, effectiveRange, cutOff);
  if (state.doc) {
    finalizeFooters(state.doc, 'OUTLET REPORT V2 · Semua Laporan Menu');
    const outletSlug = slugifyFilePart(ctx.outletFilter || 'Semua-Outlet');
    state.doc.save(`Semua-Laporan-Menu-${outletSlug}-${todayISO}.pdf`);
  }
}

export function downloadAllMenusReportHtml(ctx: AllMenusPdfExportContext): void {
  const effectiveRange =
    ctx.dateRange?.start && ctx.dateRange?.end
      ? ctx.dateRange
      : getFullMonthRange(ctx.effectiveToday);
  const cutOff = getOvertimeCutOffPeriod(ctx.effectiveToday);
  const todayISO = getTodayDateISO(ctx.effectiveToday);
  const subtitle = `Outlet: ${ctx.outletFilter || 'Semua Outlet'}  |  Periode: ${formatDateRangeLabelID(effectiveRange).replace(' to ', ' - ')}  |  Overtime: ${cutOff.label}`;
  const htmlBlocks: string[] = [];
  const state: PdfDocState = {
    doc: null,
    htmlBlocks,
    y: 0,
    pageWidth: 0,
    pageHeight: 0,
    marginX: 0,
  };
  populateAllMenusReportState(state, ctx, effectiveRange, cutOff);
  const html = buildStandaloneHtmlDocument({
    title: 'LAPORAN LENGKAP SEMUA MENU OPERASIONAL',
    subtitle,
    footerTitle: 'OUTLET REPORT V2 · Semua Laporan Menu',
    blocks: htmlBlocks,
  });
  const outletSlug = slugifyFilePart(ctx.outletFilter || 'Semua-Outlet');
  triggerHtmlDownload(html, `Semua-Laporan-Menu-${outletSlug}-${todayISO}.html`);
}
