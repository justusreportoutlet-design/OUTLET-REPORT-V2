import type { SubmissionRecord } from '../types/report';
import { getTodayDateISO, parseNumericInput } from './analytics';
import {
  RESERVASI_CHECKIN_LOCK_MS,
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
