import { OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import { getActiveSessionUser, getTodayDateISO, parseNumericInput } from './analytics';
import {
  RESERVASI_CHECKIN_LOCK_MS,
  buildWaReservasiTomorrowText,
  classifyWaktuReservasi,
  format24hFromEpoch,
  formatWaktuReservasiDisplay,
  getReservasiStatus,
} from '../components/ReservasiFormFields';

interface DateGroupSection {
  iso: string;
  heading: string;
  records: SubmissionRecord[];
  activeCount: number;
  totalPax: number;
  lunchCount: number;
  lunchPax: number;
  dinnerCount: number;
  dinnerPax: number;
  salesCount: number;
  salesPax: number;
  regularCount: number;
  regularPax: number;
}

function addDaysISO(isoDate: string, offsetDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + offsetDays);
  return getTodayDateISO(dt);
}

function formatDateHeadlineID(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatNow24h(): string {
  const d = new Date();
  const datePart = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${datePart}, ${hh}.${mm}`;
}

function normalizeKategori(raw?: string): string {
  const lower = (raw ?? '').trim().toLowerCase();
  if (!lower) return '-';
  if (lower.includes('sales')) return 'Sales Manager';
  if (lower.includes('regular') || lower === 'reguler') return 'Regular';
  return (raw ?? '').trim();
}

function formatRemarkText(rec: SubmissionRecord, nowMs: number): string {
  const status = getReservasiStatus(rec);
  const note = (rec.vals?.[12] ?? '').trim();
  if (status === 'cancel') return note ? `[X] Cancel (${note})` : '[X] Cancel';
  if (status === 'reschedule') {
    return note ? `[->] Reschedule (${note})` : '[->] Reschedule';
  }
  if (status === 'checkin') {
    const ts = Number(rec.vals?.[11] ?? 0);
    const unlock = ts + RESERVASI_CHECKIN_LOCK_MS;
    if (Number.isFinite(ts) && ts > 0) {
      return nowMs < unlock
        ? `[OK] Check in (s/d ${format24hFromEpoch(unlock)})`
        : '[OK] Check in (Terbuka)';
    }
    return note ? `[OK] Check in (${note})` : '[OK] Check in';
  }
  return '-';
}

function sortRecords(list: SubmissionRecord[]): SubmissionRecord[] {
  return list.slice().sort((a, b) => {
    const dc = (a.date || '').localeCompare(b.date || '');
    if (dc !== 0) return dc;
    const sw = (r: SubmissionRecord) => {
      const k = classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]);
      return k === 'lunch' ? 0 : k === 'dinner' ? 1 : 2;
    };
    const dSlot = sw(a) - sw(b);
    if (dSlot !== 0) return dSlot;
    const ja = (a.vals?.[7] ?? '').trim();
    const jb = (b.vals?.[7] ?? '').trim();
    if (ja !== jb) return ja.localeCompare(jb);
    return a.ts - b.ts;
  });
}

function summarizeGroup(list: SubmissionRecord[]) {
  let activeCount = 0;
  let totalPax = 0;
  let lunchCount = 0;
  let lunchPax = 0;
  let dinnerCount = 0;
  let dinnerPax = 0;
  let salesCount = 0;
  let salesPax = 0;
  let regularCount = 0;
  let regularPax = 0;

  for (const r of list) {
    if (getReservasiStatus(r) === 'cancel') continue;
    const vals = r.vals ?? [];
    const pax = parseNumericInput(vals[3]);
    const slot = classifyWaktuReservasi(vals[2], vals[7]);
    const kat = normalizeKategori(vals[13]);

    activeCount += 1;
    totalPax += pax;
    if (slot === 'lunch') {
      lunchCount += 1;
      lunchPax += pax;
    } else if (slot === 'dinner') {
      dinnerCount += 1;
      dinnerPax += pax;
    }
    if (kat === 'Sales Manager') {
      salesCount += 1;
      salesPax += pax;
    } else if (kat === 'Regular') {
      regularCount += 1;
      regularPax += pax;
    }
  }

  return {
    activeCount,
    totalPax,
    lunchCount,
    lunchPax,
    dinnerCount,
    dinnerPax,
    salesCount,
    salesPax,
    regularCount,
    regularPax,
  };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 25,
): string[] {
  const clean = (text || '-').replace(/\s+/g, ' ').trim() || '-';
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushWrappedWord = (word: string) => {
    let remaining = word;
    while (remaining.length > 0) {
      if (ctx.measureText(remaining).width <= maxWidth) {
        current = remaining;
        return;
      }
      let take = remaining.length;
      while (take > 1 && ctx.measureText(remaining.slice(0, take)).width > maxWidth) {
        take -= 1;
      }
      lines.push(remaining.slice(0, take));
      remaining = remaining.slice(take);
      if (lines.length >= maxLines) {
        current = '';
        return;
      }
    }
  };

  for (const word of words) {
    if (lines.length >= maxLines) break;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        current = '';
        break;
      }
      current = '';
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        pushWrappedWord(word);
      }
    } else {
      pushWrappedWord(word);
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : ['-'];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export interface ReservasiImageExportResult {
  dataUrl: string;
  fileName: string;
  waUrl: string;
  waText: string;
}

export function copyPlainTextSyncOrAsync(text: string): void {
  if (!text) return;
  try {
    if (navigator.clipboard && 'writeText' in navigator.clipboard) {
      void navigator.clipboard.writeText(text).catch(() => {
        fallbackExecCopy(text);
      });
      return;
    }
  } catch {
    // Fallback below
  }
  fallbackExecCopy(text);
}

function fallbackExecCopy(text: string): void {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    document.execCommand('copy');
    document.body.removeChild(textarea);
  } catch {
    // Ignore clipboard restriction
  }
}

export async function copyReservasiImageToClipboard(dataUrl: string): Promise<boolean> {
  try {
    if (
      typeof ClipboardItem === 'undefined' ||
      !navigator.clipboard ||
      !('write' in navigator.clipboard)
    ) {
      return false;
    }
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

const RESERVASI_PHONE_PREF_KEY = 'reservasi_report_show_phone';

export function loadReservasiShowPhonePref(): boolean {
  try {
    return localStorage.getItem(RESERVASI_PHONE_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveReservasiShowPhonePref(show: boolean): void {
  try {
    localStorage.setItem(RESERVASI_PHONE_PREF_KEY, show ? '1' : '0');
  } catch {
    // Ignore storage error
  }
}

export function exportReservasiRecapImageAndShare(params: {
  records: SubmissionRecord[];
  selectedOutlet: string;
  effectiveTodayISO: string;
  waText: string;
  includePhone?: boolean;
}): ReservasiImageExportResult {
  const {
    records,
    selectedOutlet,
    effectiveTodayISO,
    waText,
    includePhone = true,
  } = params;
  const nowMs = Date.now();
  const isAllOutlets = !selectedOutlet || selectedOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : selectedOutlet;
  const weekEndISO = addDaysISO(effectiveTodayISO, 7);

  const scoped = records.filter(
    (r) =>
      r.menu === 'reservasi' &&
      (isAllOutlets || (r.outlet ?? '').trim() === selectedOutlet),
  );

  const periodRecords = sortRecords(
    scoped.filter((r) => r.date >= effectiveTodayISO && r.date <= weekEndISO),
  );
  const overallStats = summarizeGroup(periodRecords);

  const sections: DateGroupSection[] = [];
  for (let offset = 0; offset <= 7; offset += 1) {
    const iso = addDaysISO(effectiveTodayISO, offset);
    const dayRecords = sortRecords(periodRecords.filter((r) => r.date === iso));
    // Always include Today & Tomorrow; include subsequent days when they have bookings
    if (offset >= 2 && dayRecords.length === 0) continue;
    const prefix =
      offset === 0 ? 'TODAY · ' : offset === 1 ? 'TOMORROW · ' : '';
    const stats = summarizeGroup(dayRecords);
    sections.push({
      iso,
      heading: `${prefix}${formatDateHeadlineID(iso).toUpperCase()}`,
      records: dayRecords,
      ...stats,
    });
  }

  const width = 1440;
  const marginX = 32;
  const innerWidth = width - marginX * 2;
  const scale = 2;

  const colDefs = isAllOutlets
    ? includePhone
      ? [
          { label: 'NO', w: 44, align: 'center' as const },
          { label: 'OUTLET', w: 130, align: 'left' as const },
          { label: 'NAMA TAMU', w: 170, align: 'left' as const },
          { label: 'KATEGORI', w: 120, align: 'left' as const },
          { label: 'COVER', w: 78, align: 'center' as const },
          { label: 'WAKTU / JAM', w: 124, align: 'left' as const },
          { label: 'TABLE', w: 80, align: 'left' as const },
          { label: 'AREA', w: 102, align: 'left' as const },
          { label: 'NO. TELP', w: 122, align: 'left' as const },
          { label: 'REQUEST', w: 210, align: 'left' as const },
          { label: 'REMARK', w: 196, align: 'left' as const },
        ]
      : [
          { label: 'NO', w: 44, align: 'center' as const },
          { label: 'OUTLET', w: 130, align: 'left' as const },
          { label: 'NAMA TAMU', w: 200, align: 'left' as const },
          { label: 'KATEGORI', w: 120, align: 'left' as const },
          { label: 'COVER', w: 78, align: 'center' as const },
          { label: 'WAKTU / JAM', w: 124, align: 'left' as const },
          { label: 'TABLE', w: 80, align: 'left' as const },
          { label: 'AREA', w: 102, align: 'left' as const },
          { label: 'REQUEST', w: 262, align: 'left' as const },
          { label: 'REMARK', w: 236, align: 'left' as const },
        ]
    : includePhone
      ? [
          { label: 'NO', w: 44, align: 'center' as const },
          { label: 'NAMA TAMU', w: 190, align: 'left' as const },
          { label: 'KATEGORI', w: 124, align: 'left' as const },
          { label: 'COVER', w: 78, align: 'center' as const },
          { label: 'WAKTU / JAM', w: 132, align: 'left' as const },
          { label: 'TABLE', w: 86, align: 'left' as const },
          { label: 'AREA', w: 112, align: 'left' as const },
          { label: 'NO. TELP', w: 126, align: 'left' as const },
          { label: 'MENU', w: 124, align: 'left' as const },
          { label: 'REQUEST', w: 188, align: 'left' as const },
          { label: 'REMARK', w: 172, align: 'left' as const },
        ]
      : [
          { label: 'NO', w: 44, align: 'center' as const },
          { label: 'NAMA TAMU', w: 220, align: 'left' as const },
          { label: 'KATEGORI', w: 124, align: 'left' as const },
          { label: 'COVER', w: 78, align: 'center' as const },
          { label: 'WAKTU / JAM', w: 132, align: 'left' as const },
          { label: 'TABLE', w: 86, align: 'left' as const },
          { label: 'AREA', w: 112, align: 'left' as const },
          { label: 'MENU', w: 124, align: 'left' as const },
          { label: 'REQUEST', w: 244, align: 'left' as const },
          { label: 'REMARK', w: 212, align: 'left' as const },
        ];

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Canvas 2D context tidak tersedia di browser.');
  }
  mCtx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';

  type PreparedTableItem =
    | {
        kind: 'groupHeader';
        label: string;
        meta: string;
        bg: string;
        textColor: string;
        borderColor: string;
        rowHeight: number;
      }
    | {
        kind: 'emptySlot';
        message: string;
        rowHeight: number;
      }
    | {
        kind: 'data';
        cells: string[][];
        isCancelled: boolean;
        status: string;
        kategori: string;
        zebraIndex: number;
        rowHeight: number;
      };

  interface PreparedSection {
    section: DateGroupSection;
    items: PreparedTableItem[];
    sectionHeight: number;
  }

  const buildDataRow = (
    rec: SubmissionRecord,
    idx: number,
  ): PreparedTableItem => {
    const vals = rec.vals ?? [];
    const guestName = vals[0]?.trim() || '-';
    const kategori = normalizeKategori(vals[13]);
    const pax = `${parseNumericInput(vals[3])} Pax`;
    const waktu = formatWaktuReservasiDisplay(vals[2], vals[7]);
    const tableNo = vals[1]?.trim() || '-';
    const area = vals[4]?.trim() || '-';
    const phone = vals[8]?.trim() || '-';
    const menuChoice = vals[9]?.trim() || '-';
    const req = vals[5]?.trim() || '-';
    const remark = formatRemarkText(rec, nowMs);
    const status = getReservasiStatus(rec);

    const rawCells = isAllOutlets
      ? [
          String(idx + 1),
          rec.outlet || '-',
          guestName,
          kategori,
          pax,
          waktu,
          tableNo,
          area,
          ...(includePhone ? [phone] : []),
          req,
          remark,
        ]
      : [
          String(idx + 1),
          guestName,
          kategori,
          pax,
          waktu,
          tableNo,
          area,
          ...(includePhone ? [phone] : []),
          menuChoice,
          req,
          remark,
        ];

    const wrapped = rawCells.map((val, cIdx) =>
      wrapText(mCtx, val, colDefs[cIdx].w - 14, 25),
    );
    const maxLineCount = Math.max(1, ...wrapped.map((lines) => lines.length));
    const rowHeight = Math.max(32, maxLineCount * 15 + 14);
    return {
      kind: 'data',
      cells: wrapped,
      isCancelled: status === 'cancel',
      status,
      kategori,
      zebraIndex: idx,
      rowHeight,
    };
  };

  const preparedSections: PreparedSection[] = sections.map((sec) => {
    const items: PreparedTableItem[] = [];

    if (sec.records.length > 0) {
      const lunchList = sec.records.filter(
        (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'lunch',
      );
      const dinnerList = sec.records.filter(
        (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'dinner',
      );
      const otherList = sec.records.filter(
        (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'other',
      );

      items.push({
        kind: 'groupHeader',
        label: 'LUNCH',
        meta: `${sec.lunchCount} Group Aktif · ${sec.lunchPax} Pax`,
        bg: '#FEF3C7',
        textColor: '#92400E',
        borderColor: '#FDE68A',
        rowHeight: 30,
      });
      if (lunchList.length > 0) {
        lunchList.forEach((rec, idx) => items.push(buildDataRow(rec, idx)));
      } else {
        items.push({
          kind: 'emptySlot',
          message: 'Belum ada reservasi Lunch.',
          rowHeight: 34,
        });
      }

      items.push({
        kind: 'groupHeader',
        label: 'DINNER',
        meta: `${sec.dinnerCount} Group Aktif · ${sec.dinnerPax} Pax`,
        bg: '#E0E7FF',
        textColor: '#3730A3',
        borderColor: '#C7D2FE',
        rowHeight: 30,
      });
      if (dinnerList.length > 0) {
        dinnerList.forEach((rec, idx) => items.push(buildDataRow(rec, idx)));
      } else {
        items.push({
          kind: 'emptySlot',
          message: 'Belum ada reservasi Dinner.',
          rowHeight: 34,
        });
      }

      if (otherList.length > 0) {
        items.push({
          kind: 'groupHeader',
          label: 'SESI LAINNYA',
          meta: `${otherList.length} Group`,
          bg: '#F1F5F9',
          textColor: '#334155',
          borderColor: '#CBD5E1',
          rowHeight: 30,
        });
        otherList.forEach((rec, idx) => items.push(buildDataRow(rec, idx)));
      }
    }

    const headerHeight = 48;
    const tableHeadHeight = 32;
    const bodyHeight =
      items.length > 0
        ? items.reduce((s, r) => s + r.rowHeight, 0)
        : 42;
    const sectionHeight = headerHeight + tableHeadHeight + bodyHeight + 18;
    return { section: sec, items, sectionHeight };
  });

  const bannerHeight = 88;
  const kpiHeight = 84;
  const footerHeight = 44;
  const totalHeight =
    24 +
    bannerHeight +
    16 +
    kpiHeight +
    20 +
    preparedSections.reduce((s, p) => s + p.sectionHeight, 0) +
    footerHeight +
    20;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }
  ctx.scale(scale, scale);

  // Page Background
  ctx.fillStyle = '#F4F5F9';
  ctx.fillRect(0, 0, width, totalHeight);

  // Top Header Banner
  let y = 24;
  const grad = ctx.createLinearGradient(marginX, y, width - marginX, y + bannerHeight);
  grad.addColorStop(0, '#1E2A8A');
  grad.addColorStop(1, '#4338CA');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, marginX, y, innerWidth, bannerHeight, 16);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('REKAPAN SELURUH RESERVASI', marginX + 24, y + 36);

  ctx.fillStyle = '#E0E7FF';
  ctx.font = '600 13px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Outlet: ${outletLabel}   |   Periode: ${formatDateHeadlineID(effectiveTodayISO)} s/d ${formatDateHeadlineID(weekEndISO)}`,
    marginX + 24,
    y + 62,
  );

  ctx.textAlign = 'right';
  ctx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(`Dicetak: ${formatNow24h()}`, width - marginX - 24, y + 36);
  ctx.fillText(
    `Total Aktif: ${overallStats.activeCount} Group (${overallStats.totalPax} Pax)`,
    width - marginX - 24,
    y + 62,
  );
  ctx.textAlign = 'left';

  y += bannerHeight + 16;

  // KPI Cards Strip (6 cards)
  const kpiCards = [
    {
      title: 'TOTAL RESERVASI',
      value: `${overallStats.activeCount} Group`,
      sub: `${overallStats.totalPax} Total Cover`,
      bg: '#FFFFFF',
      border: '#CBD5E1',
      titleClr: '#64748B',
      valClr: '#1E2A8A',
    },
    {
      title: 'TOTAL COVER',
      value: `${overallStats.totalPax} Pax`,
      sub: 'Semua Sesi Aktif',
      bg: '#FFFFFF',
      border: '#CBD5E1',
      titleClr: '#64748B',
      valClr: '#0284C7',
    },
    {
      title: 'LUNCH',
      value: `${overallStats.lunchCount} Group`,
      sub: `${overallStats.lunchPax} Pax`,
      bg: '#FFFBEB',
      border: '#FDE68A',
      titleClr: '#92400E',
      valClr: '#78350F',
    },
    {
      title: 'DINNER',
      value: `${overallStats.dinnerCount} Group`,
      sub: `${overallStats.dinnerPax} Pax`,
      bg: '#EEF2FF',
      border: '#C7D2FE',
      titleClr: '#3730A3',
      valClr: '#1E1B4B',
    },
    {
      title: 'SALES MANAGER',
      value: `${overallStats.salesCount} Group`,
      sub: `${overallStats.salesPax} Pax`,
      bg: '#F5F3FF',
      border: '#DDD6FE',
      titleClr: '#5B21B6',
      valClr: '#4C1D95',
    },
    {
      title: 'REGULAR',
      value: `${overallStats.regularCount} Group`,
      sub: `${overallStats.regularPax} Pax`,
      bg: '#F0F9FF',
      border: '#BAE6FD',
      titleClr: '#075985',
      valClr: '#0C4A6E',
    },
  ];

  const cardGap = 12;
  const cardW = (innerWidth - cardGap * (kpiCards.length - 1)) / kpiCards.length;
  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    ctx.fillStyle = card.bg;
    drawRoundedRect(ctx, cx, y, cardW, kpiHeight, 12);
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = card.titleClr;
    ctx.font = '700 10px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.title, cx + 14, y + 22);

    ctx.fillStyle = card.valClr;
    ctx.font = '800 19px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.value, cx + 14, y + 48);

    ctx.fillStyle = '#475569';
    ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.sub, cx + 14, y + 68);
  });

  y += kpiHeight + 20;

  // Date Tables
  preparedSections.forEach(({ section, items }) => {
    const cardTotalH =
      48 + 32 + (items.length > 0 ? items.reduce((s, r) => s + r.rowHeight, 0) : 42);

    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, marginX, y, innerWidth, cardTotalH, 14);
    ctx.fill();
    ctx.clip();

    // Section Title Band
    ctx.fillStyle = '#EEF2FF';
    ctx.fillRect(marginX, y, innerWidth, 48);

    ctx.fillStyle = '#1E2A8A';
    ctx.font = '800 14px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(section.heading, marginX + 18, y + 22);

    ctx.fillStyle = '#475569';
    ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Lunch: ${section.lunchCount} (${section.lunchPax} Pax)  ·  Dinner: ${section.dinnerCount} (${section.dinnerPax} Pax)  ·  Sales Manager: ${section.salesCount} (${section.salesPax} Pax)  ·  Regular: ${section.regularCount} (${section.regularPax} Pax)`,
      marginX + 18,
      y + 39,
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1E2A8A';
    ctx.font = '800 13px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${section.activeCount} Aktif · ${section.totalPax} Pax`,
      width - marginX - 18,
      y + 28,
    );
    ctx.textAlign = 'left';

    let ty = y + 48;

    // Table Header
    ctx.fillStyle = '#1E2A8A';
    ctx.fillRect(marginX, ty, innerWidth, 32);
    let cx = marginX;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10.5px Inter, system-ui, -apple-system, sans-serif';
    colDefs.forEach((col) => {
      if (col.align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(col.label, cx + col.w / 2, ty + 20);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(col.label, cx + 8, ty + 20);
      }
      cx += col.w;
    });
    ctx.textAlign = 'left';
    ty += 32;

    if (items.length === 0) {
      ctx.fillStyle = '#64748B';
      ctx.font = 'italic 12px Inter, system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `Belum ada data reservasi untuk tanggal ${formatDateHeadlineID(section.iso)}.`,
        marginX + innerWidth / 2,
        ty + 26,
      );
      ctx.textAlign = 'left';
    } else {
      items.forEach((item) => {
        if (item.kind === 'groupHeader') {
          ctx.fillStyle = item.bg;
          ctx.fillRect(marginX, ty, innerWidth, item.rowHeight);

          ctx.strokeStyle = item.borderColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(marginX, ty + item.rowHeight);
          ctx.lineTo(marginX + innerWidth, ty + item.rowHeight);
          ctx.stroke();

          ctx.fillStyle = item.textColor;
          ctx.font = '800 11.5px Inter, system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(item.label, marginX + 14, ty + 19);

          ctx.font = '700 11px Inter, system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(item.meta, width - marginX - 14, ty + 19);
          ctx.textAlign = 'left';

          ty += item.rowHeight;
          return;
        }

        if (item.kind === 'emptySlot') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(marginX, ty, innerWidth, item.rowHeight);

          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(marginX, ty + item.rowHeight);
          ctx.lineTo(marginX + innerWidth, ty + item.rowHeight);
          ctx.stroke();

          ctx.fillStyle = '#64748B';
          ctx.font = 'italic 11.5px Inter, system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(item.message, marginX + innerWidth / 2, ty + 21);
          ctx.textAlign = 'left';

          ty += item.rowHeight;
          return;
        }

        const row = item;
        ctx.fillStyle = row.isCancelled
          ? '#FEF2F2'
          : row.zebraIndex % 2 === 1
            ? '#F8FAFC'
            : '#FFFFFF';
        ctx.fillRect(marginX, ty, innerWidth, row.rowHeight);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(marginX, ty + row.rowHeight);
        ctx.lineTo(marginX + innerWidth, ty + row.rowHeight);
        ctx.stroke();

        let cellX = marginX;
        row.cells.forEach((lines, cIdx) => {
          const col = colDefs[cIdx];
          const isRemarkCol = cIdx === colDefs.length - 1;
          const isKategoriCol = col.label === 'KATEGORI';
          const isGuestCol = col.label === 'NAMA TAMU';

          let textColor = '#0F172A';
          let fontSpec = '500 11.5px Inter, system-ui, -apple-system, sans-serif';

          if (row.isCancelled && isGuestCol) {
            textColor = '#B91C1C';
            fontSpec = '700 11.5px Inter, system-ui, -apple-system, sans-serif';
          } else if (isGuestCol) {
            textColor = '#1E2A8A';
            fontSpec = '700 11.5px Inter, system-ui, -apple-system, sans-serif';
          } else if (isKategoriCol) {
            textColor = row.kategori === 'Sales Manager' ? '#6D28D9' : '#0369A1';
            fontSpec = '700 11px Inter, system-ui, -apple-system, sans-serif';
          } else if (isRemarkCol) {
            if (row.status === 'checkin') textColor = '#047857';
            else if (row.status === 'reschedule') textColor = '#B45309';
            else if (row.status === 'cancel') textColor = '#DC2626';
            fontSpec = '700 11px Inter, system-ui, -apple-system, sans-serif';
          }

          ctx.fillStyle = textColor;
          ctx.font = fontSpec;

          const startTextY =
            ty + (row.rowHeight - lines.length * 15) / 2 + 11;
          lines.forEach((line, lIdx) => {
            const lineY = startTextY + lIdx * 15;
            if (col.align === 'center') {
              ctx.textAlign = 'center';
              ctx.fillText(line, cellX + col.w / 2, lineY);
            } else {
              ctx.textAlign = 'left';
              ctx.fillText(line, cellX + 8, lineY);
            }
          });
          ctx.textAlign = 'left';
          cellX += col.w;
        });

        ty += row.rowHeight;
      });
    }

    ctx.restore();

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, marginX, y, innerWidth, cardTotalH, 14);
    ctx.stroke();

    y += cardTotalH + 18;
  });

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `OUTLET REPORT V2 · Gambar Rekapan Reservasi (${outletLabel}) · Siap dibagikan ke WhatsApp`,
    marginX,
    y + 18,
  );

  const dataUrl = canvas.toDataURL('image/png');
  const outletSlug = (outletLabel || 'Semua-Outlet')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const fileName = `Rekapan-Reservasi-${outletSlug}-${effectiveTodayISO}.png`;

  // 1. Trigger immediate image file download
  const dlLink = document.createElement('a');
  dlLink.href = dataUrl;
  dlLink.download = fileName;
  dlLink.style.display = 'none';
  document.body.appendChild(dlLink);
  dlLink.click();
  document.body.removeChild(dlLink);

  // 2. Copy FULL untruncated WA text synchronously inside the user gesture so paste in WhatsApp never loses lines
  copyPlainTextSyncOrAsync(waText);

  // 3. Direct directly to connected WhatsApp with FULL untruncated reservation recap message (no window.open, no character cutoff)
  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;
  const waLink = document.createElement('a');
  waLink.href = waUrl;
  waLink.target = '_blank';
  waLink.rel = 'noopener noreferrer';
  waLink.style.display = 'none';
  document.body.appendChild(waLink);
  waLink.click();
  document.body.removeChild(waLink);

  return { dataUrl, fileName, waUrl, waText };
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateHeadlineEN(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export interface ReservasiTomorrowHtmlExportResult {
  fileName: string;
  waUrl: string;
  waText: string;
  htmlContent: string;
}

export function buildReservasiTomorrowHtmlContent(params: {
  tomorrowISO: string;
  tomorrowList: SubmissionRecord[];
  selectedOutlet: string;
  includePhone?: boolean;
  waText?: string;
  senderName?: string;
  senderRole?: string;
}): { htmlContent: string; waText: string; fileName: string } {
  const {
    tomorrowISO,
    tomorrowList,
    selectedOutlet,
    includePhone = true,
  } = params;
  const nowMs = Date.now();
  const cleanOutlet = (selectedOutlet ?? '').trim();
  const isAllOutlets = !cleanOutlet || cleanOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : cleanOutlet;

  const sessionUser = getActiveSessionUser();
  const senderName = (params.senderName ?? sessionUser.name).trim();
  const senderRole = (params.senderRole ?? sessionUser.role).trim();

  const waText =
    params.waText ??
    buildWaReservasiTomorrowText({
      tomorrowISO,
      tomorrowList,
      selectedOutlet,
      senderName,
      senderRole,
    });

  const sortedAll = sortRecords(tomorrowList);
  const overall = summarizeGroup(sortedAll);
  const colSpan = includePhone ? 11 : 10;

  const outletGroups: Array<{ outletName: string; records: SubmissionRecord[] }> = [];
  if (isAllOutlets) {
    const map = new Map<string, SubmissionRecord[]>();
    for (const outName of OUTLETS) {
      const cleanName = outName.trim();
      if (cleanName) map.set(cleanName, []);
    }
    for (const rec of sortedAll) {
      const outName = (rec.outlet ?? '').trim() || 'Outlet';
      const normKey = outName.toLowerCase();
      const existingKey = Array.from(map.keys()).find(
        (k) => k.trim().toLowerCase() === normKey,
      );
      const mapKey = existingKey ?? outName;
      const existing = map.get(mapKey) ?? [];
      existing.push(rec);
      map.set(mapKey, existing);
    }
    for (const [outletName, list] of Array.from(map.entries()).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      outletGroups.push({ outletName, records: sortRecords(list) });
    }
  } else {
    outletGroups.push({ outletName: outletLabel, records: sortedAll });
  }

  const renderRows = (list: SubmissionRecord[]) =>
    list
      .map((rec, idx) => {
        const vals = rec.vals ?? [];
        const guestName = vals[0]?.trim() || '-';
        const kategori = normalizeKategori(vals[13]);
        const pax = parseNumericInput(vals[3]);
        const waktu = formatWaktuReservasiDisplay(vals[2], vals[7]);
        const tableNo = vals[1]?.trim() || '-';
        const area = vals[4]?.trim() || '-';
        const phone = vals[8]?.trim() || '-';
        const menuChoice = vals[9]?.trim() || '-';
        const req = vals[5]?.trim() || '-';
        const remark = formatRemarkText(rec, nowMs);
        const status = getReservasiStatus(rec);

        const rowClass =
          status === 'cancel' ? 'row-cancel' : idx % 2 === 1 ? 'row-alt' : '';
        const katClass =
          kategori === 'Sales Manager'
            ? 'badge-sales'
            : kategori === 'Regular'
              ? 'badge-regular'
              : 'badge-muted';
        const remarkClass =
          status === 'checkin'
            ? 'remark-checkin'
            : status === 'reschedule'
              ? 'remark-reschedule'
              : status === 'cancel'
                ? 'remark-cancel'
                : 'remark-default';

        return `<tr class="${rowClass}">
          <td class="col-center mono">${idx + 1}</td>
          <td class="guest-name">${escapeHtml(guestName)}</td>
          <td><span class="badge ${katClass}">${escapeHtml(kategori)}</span></td>
          <td class="col-center mono bold">${pax} Pax</td>
          <td class="nowrap">${escapeHtml(waktu)}</td>
          <td class="mono bold">${escapeHtml(tableNo)}</td>
          <td>${escapeHtml(area)}</td>
          ${includePhone ? `<td class="mono nowrap">${escapeHtml(phone)}</td>` : ''}
          <td>${escapeHtml(menuChoice)}</td>
          <td class="cell-wrap">${escapeHtml(req)}</td>
          <td class="${remarkClass} cell-wrap">${escapeHtml(remark)}</td>
        </tr>`;
      })
      .join('\n');

  const renderSessionGroup = (
    title: string,
    meta: string,
    headerClass: string,
    list: SubmissionRecord[],
    emptyText: string,
  ) => `
    <tr class="${headerClass}">
      <td colspan="${colSpan}">
        <div class="group-bar">
          <span>${escapeHtml(title)}</span>
          <span class="group-meta">${escapeHtml(meta)}</span>
        </div>
      </td>
    </tr>
    ${
      list.length > 0
        ? renderRows(list)
        : `<tr><td colspan="${colSpan}" class="empty-cell">${escapeHtml(emptyText)}</td></tr>`
    }
  `;

  const tablesHtml =
    outletGroups.length === 0
      ? `<section class="card">
          <div class="empty-state">Belum ada data reservasi untuk besok (${escapeHtml(formatDateHeadlineID(tomorrowISO))}).</div>
        </section>`
      : outletGroups
          .map(({ outletName, records }) => {
            const st = summarizeGroup(records);
            const lunchList = records.filter(
              (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'lunch',
            );
            const dinnerList = records.filter(
              (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'dinner',
            );
            const otherList = records.filter(
              (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'other',
            );

            return `<section class="card">
              <div class="section-head">
                <div>
                  <h2>${escapeHtml(outletName)}</h2>
                  <p class="section-sub">
                    LUNCH: <b>${st.lunchPax} Pax // ${st.lunchCount} Group</b>
                    &nbsp;&middot;&nbsp;
                    DINNER: <b>${st.dinnerPax} Pax // ${st.dinnerCount} Group</b>
                    &nbsp;&middot;&nbsp;
                    Sales Manager: <b>${st.salesPax} Pax (${st.salesCount})</b>
                    &nbsp;&middot;&nbsp;
                    Regular: <b>${st.regularPax} Pax (${st.regularCount})</b>
                  </p>
                </div>
                <div class="section-total">${st.totalPax} Pax // ${st.activeCount} Group</div>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th class="col-center" style="width:44px">No</th>
                      <th>Nama Tamu</th>
                      <th>Kategori</th>
                      <th class="col-center">Cover</th>
                      <th>Waktu / Jam</th>
                      <th>Table</th>
                      <th>Area</th>
                      ${includePhone ? '<th>No. Telp</th>' : ''}
                      <th>Menu</th>
                      <th>Request</th>
                      <th>Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${renderSessionGroup(
                      'LUNCH',
                      `${st.lunchPax} Pax // ${st.lunchCount} Group Aktif`,
                      'group-lunch',
                      lunchList,
                      'Belum ada reservasi Lunch.',
                    )}
                    ${renderSessionGroup(
                      'DINNER',
                      `${st.dinnerPax} Pax // ${st.dinnerCount} Group Aktif`,
                      'group-dinner',
                      dinnerList,
                      'Belum ada reservasi Dinner.',
                    )}
                    ${
                      otherList.length > 0
                        ? renderSessionGroup(
                            'SESI LAINNYA',
                            `${otherList.length} Group`,
                            'group-other',
                            otherList,
                            '',
                          )
                        : ''
                    }
                  </tbody>
                </table>
              </div>
            </section>`;
          })
          .join('\n');

  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;
  const waTextJson = JSON.stringify(waText).replace(/</g, '\\u003c');
  const outletSlug = (outletLabel || 'Semua-Outlet')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const fileName = `Reservasi-Tomorrow-${outletSlug}-${tomorrowISO}.html`;

  const htmlContent = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reservasi Tomorrow - ${escapeHtml(outletLabel)} (${escapeHtml(tomorrowISO)})</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F4F5F9;
      color: #0F172A;
      line-height: 1.45;
      padding: 20px;
    }
    .container { max-width: 1320px; margin: 0 auto; }
    .banner {
      background: linear-gradient(135deg, #1E2A8A 0%, #4338CA 100%);
      color: #FFFFFF;
      border-radius: 18px;
      padding: 22px 26px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      box-shadow: 0 10px 24px rgba(30, 42, 138, 0.16);
      margin-bottom: 16px;
    }
    .banner h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: 0.03em; }
    .banner p { margin: 4px 0 0; font-size: 13px; color: #E0E7FF; font-weight: 600; }
    .banner-right { text-align: right; font-size: 12px; color: #E0E7FF; font-weight: 600; }
    .banner-right strong { color: #FFFFFF; font-size: 15px; display: block; margin-top: 2px; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      padding: 14px 16px;
    }
    .kpi.total { background: #EEF2FF; border-color: #C7D2FE; }
    .kpi.lunch { background: #FFFBEB; border-color: #FDE68A; }
    .kpi.dinner { background: #EEF2FF; border-color: #C7D2FE; }
    .kpi-label { font-size: 10px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: #475569; }
    .kpi.total .kpi-label { color: #1E2A8A; }
    .kpi.lunch .kpi-label { color: #92400E; }
    .kpi.dinner .kpi-label { color: #3730A3; }
    .kpi-val { font-size: 20px; font-weight: 900; color: #0F172A; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi.total .kpi-val { color: #1E2A8A; }
    .kpi.lunch .kpi-val { color: #78350F; }
    .kpi.dinner .kpi-val { color: #312E81; }
    .kpi-sub { font-size: 11px; color: #64748B; font-weight: 600; margin-top: 2px; }
    .card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 16px;
      overflow: hidden;
      margin-bottom: 16px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
    }
    .wa-card-head {
      background: #ECFDF5;
      border-bottom: 1px solid #A7F3D0;
      padding: 14px 18px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .wa-card-head h2 { margin: 0; font-size: 14px; font-weight: 900; color: #065F46; letter-spacing: 0.02em; }
    .wa-card-head p { margin: 2px 0 0; font-size: 11px; color: #047857; font-weight: 600; }
    .btn-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn {
      appearance: none;
      border: 1px solid transparent;
      border-radius: 10px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background 0.15s ease;
    }
    .btn-wa { background: #059669; color: #FFFFFF; }
    .btn-wa:hover { background: #047857; }
    .btn-copy { background: #FFFFFF; color: #065F46; border-color: #6EE7B7; }
    .btn-copy:hover { background: #D1FAE5; }
    .btn-print { background: #EEF2FF; color: #1E2A8A; border-color: #C7D2FE; }
    .btn-print:hover { background: #E0E7FF; }
    .wa-pre {
      margin: 0;
      padding: 16px 18px;
      background: #F8FAFC;
      color: #0F172A;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12.5px;
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.55;
    }
    .section-head {
      background: #EEF2FF;
      border-bottom: 1px solid #C7D2FE;
      padding: 14px 18px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .section-head h2 { margin: 0; font-size: 15px; font-weight: 900; color: #1E2A8A; }
    .section-sub { margin: 3px 0 0; font-size: 11px; color: #475569; }
    .section-total {
      background: #FFFFFF;
      border: 1px solid #C7D2FE;
      color: #1E2A8A;
      border-radius: 10px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
    }
    .table-wrap { width: 100%; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; min-width: 960px; }
    thead th {
      background: #1E2A8A;
      color: #FFFFFF;
      text-align: left;
      padding: 10px 10px;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
    }
    tbody td {
      padding: 9px 10px;
      border-bottom: 1px solid #E2E8F0;
      vertical-align: top;
    }
    .row-alt { background: #F8FAFC; }
    .row-cancel { background: #FEF2F2; color: #991B1B; }
    .row-cancel .guest-name { color: #B91C1C; text-decoration: line-through; }
    .col-center { text-align: center !important; }
    .mono { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .bold { font-weight: 800; }
    .nowrap { white-space: nowrap; }
    .cell-wrap { white-space: pre-wrap; max-width: 240px; }
    .guest-name { font-weight: 800; color: #1E2A8A; }
    .group-lunch td { background: #FEF3C7; color: #92400E; border-bottom: 1px solid #FDE68A; font-weight: 800; padding: 7px 14px; }
    .group-dinner td { background: #E0E7FF; color: #3730A3; border-bottom: 1px solid #C7D2FE; font-weight: 800; padding: 7px 14px; }
    .group-other td { background: #F1F5F9; color: #334155; border-bottom: 1px solid #CBD5E1; font-weight: 800; padding: 7px 14px; }
    .group-bar { display: flex; justify-content: space-between; align-items: center; font-size: 11px; letter-spacing: 0.05em; }
    .group-meta { font-weight: 700; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 10px;
      font-weight: 800;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .badge-sales { background: #F5F3FF; color: #6D28D9; border-color: #DDD6FE; }
    .badge-regular { background: #F0F9FF; color: #0369A1; border-color: #BAE6FD; }
    .badge-muted { background: #F8FAFC; color: #64748B; border-color: #E2E8F0; }
    .remark-checkin { color: #047857; font-weight: 700; }
    .remark-reschedule { color: #B45309; font-weight: 700; }
    .remark-cancel { color: #DC2626; font-weight: 700; }
    .remark-default { color: #64748B; }
    .empty-cell { text-align: center; font-style: italic; color: #64748B; padding: 16px; }
    .empty-state { text-align: center; color: #64748B; padding: 36px 20px; font-weight: 600; }
    .footer { text-align: center; font-size: 11px; color: #64748B; font-weight: 600; margin-top: 8px; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .btn-row { display: none !important; }
      .card { box-shadow: none; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="banner">
      <div>
        <h1>RESERVASI TOMORROW</h1>
        <p>${escapeHtml(outletLabel)} &nbsp;&middot;&nbsp; ${escapeHtml(formatDateHeadlineEN(tomorrowISO))} (${escapeHtml(formatDateHeadlineID(tomorrowISO))})</p>
      </div>
      <div class="banner-right">
        Dicetak: ${escapeHtml(formatNow24h())}${senderName ? ` &middot; ${escapeHtml(senderName)}${senderRole ? ` (${escapeHtml(senderRole)})` : ''}` : ''}
        <strong>Total: ${overall.totalPax} Pax // ${overall.activeCount} Group</strong>
      </div>
    </header>

    <div class="kpi-grid">
      <div class="kpi total">
        <div class="kpi-label">Total Reservation</div>
        <div class="kpi-val">${overall.totalPax} Pax</div>
        <div class="kpi-sub">${overall.activeCount} Group Aktif</div>
      </div>
      <div class="kpi lunch">
        <div class="kpi-label">Lunch</div>
        <div class="kpi-val">${overall.lunchPax} Pax</div>
        <div class="kpi-sub">${overall.lunchCount} Group Aktif</div>
      </div>
      <div class="kpi dinner">
        <div class="kpi-label">Dinner</div>
        <div class="kpi-val">${overall.dinnerPax} Pax</div>
        <div class="kpi-sub">${overall.dinnerCount} Group Aktif</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Sales Manager</div>
        <div class="kpi-val">${overall.salesPax} Pax</div>
        <div class="kpi-sub">${overall.salesCount} Group Aktif</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Regular</div>
        <div class="kpi-val">${overall.regularPax} Pax</div>
        <div class="kpi-sub">${overall.regularCount} Group Aktif</div>
      </div>
    </div>

    <section class="card">
      <div class="wa-card-head">
        <div>
          <h2>TEMPLATE COPY WA TOMORROW</h2>
          <p>Gabungan ringkasan Lunch, Dinner, Total Reservation &amp; penutup siap kirim ke WhatsApp</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-copy" id="copyWaBtn">Copy WA Tomorrow</button>
          <a class="btn btn-wa" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer">Kirim ke WhatsApp</a>
          <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
        </div>
      </div>
      <pre class="wa-pre" id="waTextBox">${escapeHtml(waText)}</pre>
    </section>

    ${tablesHtml}

    <p class="footer">OUTLET REPORT V2 &middot; HTML Reservasi Tomorrow (${escapeHtml(outletLabel)}) &middot; Digabung dengan Template Copy WA Tomorrow</p>
  </div>
  <script>
    (function() {
      var waText = ${waTextJson};
      var btn = document.getElementById('copyWaBtn');
      if (!btn) return;
      function markCopied() {
        btn.textContent = 'WA Tomorrow Tersalin!';
        setTimeout(function() { btn.textContent = 'Copy WA Tomorrow'; }, 2200);
      }
      function fallbackCopy(text) {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          markCopied();
        } catch (e) {}
      }
      btn.addEventListener('click', function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(waText).then(markCopied).catch(function() {
            fallbackCopy(waText);
          });
        } else {
          fallbackCopy(waText);
        }
      });
    })();
  </script>
</body>
</html>`;

  return { htmlContent, waText, fileName };
}

export function downloadHtmlFile(htmlContent: string, fileName: string): void {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportReservasiTomorrowHtmlAndShare(params: {
  tomorrowISO: string;
  tomorrowList: SubmissionRecord[];
  selectedOutlet: string;
  includePhone?: boolean;
  senderName?: string;
  senderRole?: string;
}): ReservasiTomorrowHtmlExportResult {
  const { htmlContent, waText, fileName } =
    buildReservasiTomorrowHtmlContent(params);
  downloadHtmlFile(htmlContent, fileName);
  copyPlainTextSyncOrAsync(waText);
  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;
  return { fileName, waUrl, waText, htmlContent };
}

export interface ReservasiTomorrowImageExportResult {
  dataUrl: string;
  fileName: string;
  htmlFileName: string;
  htmlContent: string;
  waUrl: string;
  waText: string;
}

function renderReservasiTomorrowImageDataUrl(params: {
  tomorrowISO: string;
  tomorrowList: SubmissionRecord[];
  selectedOutlet: string;
  includePhone?: boolean;
  senderName?: string;
  senderRole?: string;
}): { dataUrl: string; fileName: string; htmlFileName: string; outletLabel: string } {
  const {
    tomorrowISO,
    tomorrowList,
    selectedOutlet,
    includePhone = true,
  } = params;
  const nowMs = Date.now();
  const cleanOutlet = (selectedOutlet ?? '').trim();
  const isAllOutlets = !cleanOutlet || cleanOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : cleanOutlet;

  const sessionUser = getActiveSessionUser();
  const senderName = (params.senderName ?? sessionUser.name).trim();
  const senderRole = (params.senderRole ?? sessionUser.role).trim();

  const sortedAll = sortRecords(tomorrowList);
  const overall = summarizeGroup(sortedAll);

  const outletGroups: Array<{ outletName: string; records: SubmissionRecord[] }> = [];
  if (isAllOutlets) {
    const map = new Map<string, SubmissionRecord[]>();
    for (const outName of OUTLETS) {
      const cleanName = outName.trim();
      if (cleanName) map.set(cleanName, []);
    }
    for (const rec of sortedAll) {
      const outName = (rec.outlet ?? '').trim() || 'Outlet';
      const normKey = outName.toLowerCase();
      const existingKey = Array.from(map.keys()).find(
        (k) => k.trim().toLowerCase() === normKey,
      );
      const mapKey = existingKey ?? outName;
      const existing = map.get(mapKey) ?? [];
      existing.push(rec);
      map.set(mapKey, existing);
    }
    for (const [outletName, list] of Array.from(map.entries()).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      outletGroups.push({ outletName, records: sortRecords(list) });
    }
  } else {
    outletGroups.push({ outletName: outletLabel, records: sortedAll });
  }

  const width = 1440;
  const marginX = 32;
  const innerWidth = width - marginX * 2; // 1376
  const scale = 2;

  const colDefs = includePhone
    ? [
        { label: 'NO', w: 44, align: 'center' as const },
        { label: 'NAMA TAMU', w: 190, align: 'left' as const },
        { label: 'KATEGORI', w: 124, align: 'left' as const },
        { label: 'COVER', w: 78, align: 'center' as const },
        { label: 'WAKTU / JAM', w: 132, align: 'left' as const },
        { label: 'TABLE', w: 86, align: 'left' as const },
        { label: 'AREA', w: 112, align: 'left' as const },
        { label: 'NO. TELP', w: 126, align: 'left' as const },
        { label: 'MENU', w: 124, align: 'left' as const },
        { label: 'REQUEST', w: 188, align: 'left' as const },
        { label: 'REMARK', w: 172, align: 'left' as const },
      ]
    : [
        { label: 'NO', w: 44, align: 'center' as const },
        { label: 'NAMA TAMU', w: 220, align: 'left' as const },
        { label: 'KATEGORI', w: 124, align: 'left' as const },
        { label: 'COVER', w: 78, align: 'center' as const },
        { label: 'WAKTU / JAM', w: 132, align: 'left' as const },
        { label: 'TABLE', w: 86, align: 'left' as const },
        { label: 'AREA', w: 112, align: 'left' as const },
        { label: 'MENU', w: 124, align: 'left' as const },
        { label: 'REQUEST', w: 244, align: 'left' as const },
        { label: 'REMARK', w: 212, align: 'left' as const },
      ];

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Canvas 2D context tidak tersedia di browser.');
  }
  mCtx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';

  type PreparedItem =
    | {
        kind: 'groupHeader';
        label: string;
        meta: string;
        bg: string;
        textColor: string;
        borderColor: string;
        rowHeight: number;
      }
    | {
        kind: 'emptySlot';
        message: string;
        rowHeight: number;
      }
    | {
        kind: 'data';
        cells: string[][];
        isCancelled: boolean;
        status: string;
        kategori: string;
        zebraIndex: number;
        rowHeight: number;
      };

  const buildDataRow = (rec: SubmissionRecord, idx: number): PreparedItem => {
    const vals = rec.vals ?? [];
    const guestName = vals[0]?.trim() || '-';
    const kategori = normalizeKategori(vals[13]);
    const pax = `${parseNumericInput(vals[3])} Pax`;
    const waktu = formatWaktuReservasiDisplay(vals[2], vals[7]);
    const tableNo = vals[1]?.trim() || '-';
    const area = vals[4]?.trim() || '-';
    const phone = vals[8]?.trim() || '-';
    const menuChoice = vals[9]?.trim() || '-';
    const req = vals[5]?.trim() || '-';
    const remark = formatRemarkText(rec, nowMs);
    const status = getReservasiStatus(rec);

    const rawCells = [
      String(idx + 1),
      guestName,
      kategori,
      pax,
      waktu,
      tableNo,
      area,
      ...(includePhone ? [phone] : []),
      menuChoice,
      req,
      remark,
    ];

    const wrapped = rawCells.map((val, cIdx) =>
      wrapText(mCtx, val, colDefs[cIdx].w - 14, 25),
    );
    const maxLineCount = Math.max(1, ...wrapped.map((lines) => lines.length));
    const rowHeight = Math.max(32, maxLineCount * 15 + 14);
    return {
      kind: 'data',
      cells: wrapped,
      isCancelled: status === 'cancel',
      status,
      kategori,
      zebraIndex: idx,
      rowHeight,
    };
  };

  const preparedGroups = outletGroups.map(({ outletName, records }) => {
    const st = summarizeGroup(records);
    const items: PreparedItem[] = [];
    const lunchList = records.filter(
      (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'lunch',
    );
    const dinnerList = records.filter(
      (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'dinner',
    );
    const otherList = records.filter(
      (r) => classifyWaktuReservasi(r.vals?.[2], r.vals?.[7]) === 'other',
    );

    items.push({
      kind: 'groupHeader',
      label: 'LUNCH',
      meta: `${st.lunchPax} Pax // ${st.lunchCount} Group Aktif`,
      bg: '#FEF3C7',
      textColor: '#92400E',
      borderColor: '#FDE68A',
      rowHeight: 30,
    });
    if (lunchList.length > 0) {
      lunchList.forEach((rec, idx) => items.push(buildDataRow(rec, idx)));
    } else {
      items.push({
        kind: 'emptySlot',
        message: 'Belum ada reservasi Lunch.',
        rowHeight: 34,
      });
    }

    items.push({
      kind: 'groupHeader',
      label: 'DINNER',
      meta: `${st.dinnerPax} Pax // ${st.dinnerCount} Group Aktif`,
      bg: '#E0E7FF',
      textColor: '#3730A3',
      borderColor: '#C7D2FE',
      rowHeight: 30,
    });
    if (dinnerList.length > 0) {
      dinnerList.forEach((rec, idx) => items.push(buildDataRow(rec, idx)));
    } else {
      items.push({
        kind: 'emptySlot',
        message: 'Belum ada reservasi Dinner.',
        rowHeight: 34,
      });
    }

    if (otherList.length > 0) {
      items.push({
        kind: 'groupHeader',
        label: 'SESI LAINNYA',
        meta: `${otherList.length} Group`,
        bg: '#F1F5F9',
        textColor: '#334155',
        borderColor: '#CBD5E1',
        rowHeight: 30,
      });
      otherList.forEach((rec, idx) => items.push(buildDataRow(rec, idx)));
    }

    const bodyH = items.reduce((s, it) => s + it.rowHeight, 0);
    return {
      outletName,
      stats: st,
      items,
      cardHeight: 50 + 32 + bodyH,
    };
  });

  const bannerHeight = 86;
  const kpiHeight = 82;
  const emptyCardHeight = 96;
  const footerHeight = 46;

  const groupsTotalHeight =
    preparedGroups.length === 0
      ? emptyCardHeight + 18
      : preparedGroups.reduce((s, g) => s + g.cardHeight + 18, 0);

  const totalHeight =
    24 + bannerHeight + 16 + kpiHeight + 20 + groupsTotalHeight + footerHeight + 12;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = Math.ceil(totalHeight) * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat canvas export gambar Tomorrow.');
  }
  ctx.scale(scale, scale);

  // Page Background
  ctx.fillStyle = '#F4F5F9';
  ctx.fillRect(0, 0, width, totalHeight);

  // Header Banner
  let y = 24;
  const grad = ctx.createLinearGradient(marginX, y, width - marginX, y + bannerHeight);
  grad.addColorStop(0, '#1E2A8A');
  grad.addColorStop(1, '#4338CA');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, marginX, y, innerWidth, bannerHeight, 16);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('RESERVASI TOMORROW', marginX + 24, y + 36);

  ctx.fillStyle = '#E0E7FF';
  ctx.font = '600 13px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${outletLabel}   |   ${formatDateHeadlineEN(tomorrowISO)} (${formatDateHeadlineID(tomorrowISO)})`,
    marginX + 24,
    y + 62,
  );

  ctx.textAlign = 'right';
  ctx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';
  const printedInfo = `Dicetak: ${formatNow24h()}${
    senderName ? ` · ${senderName}${senderRole ? ` (${senderRole})` : ''}` : ''
  }`;
  ctx.fillText(printedInfo, width - marginX - 24, y + 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 14px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Total: ${overall.totalPax} Pax // ${overall.activeCount} Group`,
    width - marginX - 24,
    y + 62,
  );
  ctx.textAlign = 'left';

  y += bannerHeight + 16;

  // 5 KPI Cards
  const kpiCards = [
    {
      title: 'TOTAL RESERVATION',
      value: `${overall.totalPax} Pax`,
      sub: `${overall.activeCount} Group Aktif`,
      bg: '#EEF2FF',
      border: '#C7D2FE',
      titleClr: '#1E2A8A',
      valClr: '#1E2A8A',
    },
    {
      title: 'LUNCH',
      value: `${overall.lunchPax} Pax`,
      sub: `${overall.lunchCount} Group Aktif`,
      bg: '#FFFBEB',
      border: '#FDE68A',
      titleClr: '#92400E',
      valClr: '#78350F',
    },
    {
      title: 'DINNER',
      value: `${overall.dinnerPax} Pax`,
      sub: `${overall.dinnerCount} Group Aktif`,
      bg: '#EEF2FF',
      border: '#C7D2FE',
      titleClr: '#3730A3',
      valClr: '#312E81',
    },
    {
      title: 'SALES MANAGER',
      value: `${overall.salesPax} Pax`,
      sub: `${overall.salesCount} Group Aktif`,
      bg: '#F5F3FF',
      border: '#DDD6FE',
      titleClr: '#5B21B6',
      valClr: '#4C1D95',
    },
    {
      title: 'REGULAR',
      value: `${overall.regularPax} Pax`,
      sub: `${overall.regularCount} Group Aktif`,
      bg: '#F0F9FF',
      border: '#BAE6FD',
      titleClr: '#075985',
      valClr: '#0C4A6E',
    },
  ];

  const cardGap = 12;
  const cardW = (innerWidth - cardGap * (kpiCards.length - 1)) / kpiCards.length;
  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    ctx.fillStyle = card.bg;
    drawRoundedRect(ctx, cx, y, cardW, kpiHeight, 12);
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = card.titleClr;
    ctx.font = '800 10px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.title, cx + 16, y + 23);

    ctx.fillStyle = card.valClr;
    ctx.font = '800 20px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.value, cx + 16, y + 49);

    ctx.fillStyle = '#475569';
    ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.sub, cx + 16, y + 69);
  });

  y += kpiHeight + 20;

  if (preparedGroups.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, marginX, y, innerWidth, emptyCardHeight, 14);
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `Belum ada data reservasi untuk besok (${formatDateHeadlineID(tomorrowISO)}).`,
      width / 2,
      y + emptyCardHeight / 2 + 5,
    );
    ctx.textAlign = 'left';
    y += emptyCardHeight + 18;
  } else {
    preparedGroups.forEach((group) => {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, marginX, y, innerWidth, group.cardHeight, 14);
      ctx.fill();
      ctx.clip();

      // Section Band
      ctx.fillStyle = '#EEF2FF';
      ctx.fillRect(marginX, y, innerWidth, 50);

      ctx.fillStyle = '#1E2A8A';
      ctx.font = '800 15px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(group.outletName, marginX + 18, y + 23);

      ctx.fillStyle = '#475569';
      ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `LUNCH: ${group.stats.lunchPax} Pax // ${group.stats.lunchCount} Group   ·   DINNER: ${group.stats.dinnerPax} Pax // ${group.stats.dinnerCount} Group   ·   Sales Manager: ${group.stats.salesPax} Pax (${group.stats.salesCount})   ·   Regular: ${group.stats.regularPax} Pax (${group.stats.regularCount})`,
        marginX + 18,
        y + 40,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#1E2A8A';
      ctx.font = '800 13px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `${group.stats.totalPax} Pax // ${group.stats.activeCount} Group`,
        width - marginX - 18,
        y + 30,
      );
      ctx.textAlign = 'left';

      let ty = y + 50;

      // Table Header
      ctx.fillStyle = '#1E2A8A';
      ctx.fillRect(marginX, ty, innerWidth, 32);
      let cx = marginX;
      colDefs.forEach((col) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 10.5px Inter, system-ui, -apple-system, sans-serif';
        if (col.align === 'center') {
          ctx.textAlign = 'center';
          ctx.fillText(col.label, cx + col.w / 2, ty + 20);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(col.label, cx + 8, ty + 20);
        }
        cx += col.w;
      });
      ctx.textAlign = 'left';
      ty += 32;

      group.items.forEach((row) => {
        if (row.kind === 'groupHeader') {
          ctx.fillStyle = row.bg;
          ctx.fillRect(marginX, ty, innerWidth, row.rowHeight);
          ctx.strokeStyle = row.borderColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(marginX, ty + row.rowHeight);
          ctx.lineTo(marginX + innerWidth, ty + row.rowHeight);
          ctx.stroke();

          ctx.fillStyle = row.textColor;
          ctx.font = '800 11px Inter, system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(row.label, marginX + 14, ty + 19);
          ctx.textAlign = 'right';
          ctx.font = '700 11px Inter, system-ui, -apple-system, sans-serif';
          ctx.fillText(row.meta, marginX + innerWidth - 14, ty + 19);
          ctx.textAlign = 'left';
          ty += row.rowHeight;
          return;
        }

        if (row.kind === 'emptySlot') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(marginX, ty, innerWidth, row.rowHeight);
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(marginX, ty + row.rowHeight);
          ctx.lineTo(marginX + innerWidth, ty + row.rowHeight);
          ctx.stroke();
          ctx.fillStyle = '#64748B';
          ctx.font = 'italic 600 11px Inter, system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(row.message, width / 2, ty + 21);
          ctx.textAlign = 'left';
          ty += row.rowHeight;
          return;
        }

        ctx.fillStyle = row.isCancelled
          ? '#FEF2F2'
          : row.zebraIndex % 2 === 1
            ? '#F8FAFC'
            : '#FFFFFF';
        ctx.fillRect(marginX, ty, innerWidth, row.rowHeight);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(marginX, ty + row.rowHeight);
        ctx.lineTo(marginX + innerWidth, ty + row.rowHeight);
        ctx.stroke();

        let cellX = marginX;
        row.cells.forEach((lines, cIdx) => {
          const col = colDefs[cIdx];
          let textColor = row.isCancelled ? '#991B1B' : '#0F172A';
          let fontSpec = '600 11.5px Inter, system-ui, -apple-system, sans-serif';

          if (col.label === 'NAMA TAMU') {
            textColor = row.isCancelled ? '#B91C1C' : '#1E2A8A';
            fontSpec = '800 11.5px Inter, system-ui, -apple-system, sans-serif';
          } else if (col.label === 'KATEGORI') {
            textColor = row.isCancelled
              ? '#991B1B'
              : row.kategori === 'Sales Manager'
                ? '#6D28D9'
                : row.kategori === 'Regular'
                  ? '#0369A1'
                  : '#64748B';
            fontSpec = '800 10.5px Inter, system-ui, -apple-system, sans-serif';
          } else if (col.label === 'COVER' || col.label === 'TABLE') {
            fontSpec = '800 11.5px Inter, system-ui, -apple-system, sans-serif';
          } else if (col.label === 'REMARK') {
            if (row.status === 'checkin') textColor = '#047857';
            else if (row.status === 'reschedule') textColor = '#B45309';
            else if (row.status === 'cancel') textColor = '#DC2626';
            else textColor = '#64748B';
            fontSpec = '700 11px Inter, system-ui, -apple-system, sans-serif';
          }

          ctx.fillStyle = textColor;
          ctx.font = fontSpec;
          const startTextY = ty + (row.rowHeight - lines.length * 15) / 2 + 11;
          lines.forEach((line, lIdx) => {
            const lineY = startTextY + lIdx * 15;
            if (col.align === 'center') {
              ctx.textAlign = 'center';
              ctx.fillText(line, cellX + col.w / 2, lineY);
            } else {
              ctx.textAlign = 'left';
              ctx.fillText(line, cellX + 8, lineY);
            }
          });
          ctx.textAlign = 'left';
          cellX += col.w;
        });

        ty += row.rowHeight;
      });

      ctx.restore();

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, marginX, y, innerWidth, group.cardHeight, 14);
      ctx.stroke();

      y += group.cardHeight + 18;
    });
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `OUTLET REPORT V2 · Gambar Reservasi Tomorrow (${outletLabel}) · Digabung dengan Template Copy WA Tomorrow`,
    marginX,
    y + 18,
  );

  const dataUrl = canvas.toDataURL('image/png');
  const outletSlug = (outletLabel || 'Semua-Outlet')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const fileName = `Reservasi-Tomorrow-${outletSlug}-${tomorrowISO}.png`;
  const htmlFileName = `Reservasi-Tomorrow-${outletSlug}-${tomorrowISO}.html`;
  return { dataUrl, fileName, htmlFileName, outletLabel };
}

function buildReservasiTomorrowImageHtmlContent(params: {
  tomorrowISO: string;
  outletLabel: string;
  imageDataUrl: string;
  imageFileName: string;
  waText: string;
  waUrl: string;
}): string {
  const { tomorrowISO, outletLabel, imageDataUrl, imageFileName, waText, waUrl } = params;
  const waTextJson = JSON.stringify(waText).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reservasi Tomorrow (Gambar) - ${escapeHtml(outletLabel)} (${escapeHtml(tomorrowISO)})</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F4F5F9; color: #0F172A; padding: 20px; }
    .container { max-width: 1360px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.05); }
    .head { background: #ECFDF5; border-bottom: 1px solid #A7F3D0; padding: 14px 18px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .head h2 { margin: 0; font-size: 14px; font-weight: 900; color: #065F46; }
    .head p { margin: 2px 0 0; font-size: 11px; color: #047857; font-weight: 600; }
    .btns { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn { appearance: none; border: 1px solid transparent; border-radius: 10px; padding: 8px 14px; font-size: 12px; font-weight: 800; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    .btn-wa { background: #059669; color: #FFFFFF; }
    .btn-copy { background: #FFFFFF; color: #065F46; border-color: #6EE7B7; }
    .btn-img { background: #EEF2FF; color: #1E2A8A; border-color: #C7D2FE; }
    .wa-pre { margin: 0; padding: 16px 18px; background: #F8FAFC; color: #0F172A; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12.5px; white-space: pre-wrap; word-break: break-word; line-height: 1.55; }
    .img-wrap { padding: 14px; background: #F8FAFC; text-align: center; }
    .img-wrap img { max-width: 100%; height: auto; border-radius: 12px; border: 1px solid #E2E8F0; display: block; margin: 0 auto; }
    .footer { text-align: center; font-size: 11px; color: #64748B; font-weight: 600; }
    @media print { body { background: #FFFFFF; padding: 0; } .btns { display: none !important; } .card { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="container">
    <section class="card">
      <div class="head">
        <div>
          <h2>GAMBAR RESERVASI TOMORROW &amp; TEMPLATE WA</h2>
          <p>${escapeHtml(outletLabel)} &middot; ${escapeHtml(formatDateHeadlineID(tomorrowISO))} &middot; Gambar siap dikirim ke WhatsApp</p>
        </div>
        <div class="btns">
          <a class="btn btn-img" href="${imageDataUrl}" download="${escapeHtml(imageFileName)}">Download Gambar (PNG)</a>
          <button type="button" class="btn btn-copy" id="copyWaBtn">Copy WA Tomorrow</button>
          <a class="btn btn-wa" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer">Kirim ke WhatsApp</a>
          <button type="button" class="btn btn-img" onclick="window.print()">Print / Save PDF</button>
        </div>
      </div>
      <div class="img-wrap">
        <img src="${imageDataUrl}" alt="Gambar Reservasi Tomorrow ${escapeHtml(outletLabel)}" />
      </div>
    </section>
    <section class="card">
      <div class="head">
        <div>
          <h2>TEMPLATE COPY WA TOMORROW</h2>
          <p>Salin teks di bawah lalu tempel bersama gambar ke grup WhatsApp</p>
        </div>
      </div>
      <pre class="wa-pre">${escapeHtml(waText)}</pre>
    </section>
    <p class="footer">OUTLET REPORT V2 &middot; HTML Gambar Reservasi Tomorrow (${escapeHtml(outletLabel)}) &middot; Digabung dengan Template Copy WA Tomorrow</p>
  </div>
  <script>
    (function() {
      var waText = ${waTextJson};
      var btn = document.getElementById('copyWaBtn');
      if (!btn) return;
      function markCopied() {
        btn.textContent = 'WA Tomorrow Tersalin!';
        setTimeout(function() { btn.textContent = 'Copy WA Tomorrow'; }, 2200);
      }
      function fallbackCopy(text) {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          markCopied();
        } catch (e) {}
      }
      btn.addEventListener('click', function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(waText).then(markCopied).catch(function() { fallbackCopy(waText); });
        } else {
          fallbackCopy(waText);
        }
      });
    })();
  </script>
</body>
</html>`;
}

export function exportReservasiTomorrowImageAndShare(params: {
  tomorrowISO: string;
  tomorrowList: SubmissionRecord[];
  selectedOutlet: string;
  includePhone?: boolean;
  senderName?: string;
  senderRole?: string;
}): ReservasiTomorrowImageExportResult {
  const sessionUser = getActiveSessionUser();
  const senderName = (params.senderName ?? sessionUser.name).trim();
  const senderRole = (params.senderRole ?? sessionUser.role).trim();

  const waText = buildWaReservasiTomorrowText({
    tomorrowISO: params.tomorrowISO,
    tomorrowList: params.tomorrowList,
    selectedOutlet: params.selectedOutlet,
    senderName,
    senderRole,
  });
  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;

  const { dataUrl, fileName, htmlFileName, outletLabel } =
    renderReservasiTomorrowImageDataUrl({
      ...params,
      senderName,
      senderRole,
    });

  const htmlContent = buildReservasiTomorrowImageHtmlContent({
    tomorrowISO: params.tomorrowISO,
    outletLabel,
    imageDataUrl: dataUrl,
    imageFileName: fileName,
    waText,
    waUrl,
  });

  // Auto-download crisp PNG image ready to send to WhatsApp
  const dlLink = document.createElement('a');
  dlLink.href = dataUrl;
  dlLink.download = fileName;
  dlLink.style.display = 'none';
  document.body.appendChild(dlLink);
  dlLink.click();
  document.body.removeChild(dlLink);

  // Copy full WA Tomorrow text synchronously
  copyPlainTextSyncOrAsync(waText);

  return { dataUrl, fileName, htmlFileName, htmlContent, waUrl, waText };
}
