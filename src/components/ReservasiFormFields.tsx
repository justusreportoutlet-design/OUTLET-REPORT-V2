import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  MessageSquareText,
  Phone,
  Plus,
  UserCheck,
  Users,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  getActiveSessionUser,
  loadAllSubmissions,
  parseNumericInput,
} from '../utils/analytics';
import type { ExtractedReservasiPayload } from '../utils/reservasiJson';
import {
  TABLE_AREA_OPTIONS,
  TABLE_CAPACITY_UPDATED_EVENT,
  TABLE_SHAPE_OPTIONS,
  TABLE_SIZE_OPTIONS,
  addCustomTableToOutlet,
  getAllOutletTables,
  getNextSuggestedTableName,
  getTableConfig,
  hasCustomFloorLayout,
  isTableVisibleOnLayout,
  loadTableCapacity,
  type TableArea,
  type TableShape,
  type TableSize,
} from '../utils/tableCapacity';
import { TableFloorPlan } from './TableFloorPlan';
import { TableShapeIcon } from './TableShapeIcon';
import {
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from './ManpowerTableSection';
import { ReservasiAiUploadCore } from './ReservasiAiUploadCore';

interface ReservasiFormFieldsProps {
  values: string[];
  outlet: string;
  date: string;
  editingRecord?: SubmissionRecord | null;
  onChange: (idx: number, val: string) => void;
  onAutoFill?: (payload: {
    date?: string;
    updates: Record<number, string>;
    replaceEmpty?: boolean;
  }) => void;
}

export const RESERVASI_WAKTU_LUNCH = 'Lunch';
export const RESERVASI_WAKTU_DINNER = 'Dinner';
export const RESERVASI_MENU_OTS = 'On the spot';
export const RESERVASI_MENU_AWAL = 'Menu di awal';
export const RESERVASI_KATEGORI_SALES = 'Sales Manager';
export const RESERVASI_KATEGORI_REGULAR = 'Regular';
export const RESERVASI_CHECKIN_LOCK_MS = 3 * 60 * 60 * 1000;

export const RESERVASI_TABLE_OPTIONS: string[] = [
  ...Array.from({ length: 40 }, (_, i) => `T${i + 1}`),
  'Vip Small',
  'Vip Large',
];

export type ReservasiStatus = '' | 'cancel' | 'reschedule' | 'checkin';

export function getReservasiStatus(rec: SubmissionRecord): ReservasiStatus {
  const s = (rec.vals?.[10] ?? '').trim().toLowerCase();
  if (s === 'cancel') return 'cancel';
  if (s === 'reschedule') return 'reschedule';
  if (s === 'checkin') return 'checkin';
  return '';
}

export function format24hFromEpoch(ms: number): string {
  const dt = new Date(ms);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}.${mm}`;
}

const QUICK_PAX = ['2', '4', '6', '8', '10', '12', '15', '20'];

const QUICK_REQUESTS = [
  'Birthday',
  'Anniversary',
  'Baby Chair',
  'Window Seat',
  'No Pork / Allergy',
  'Private / Meeting',
  'No Request',
];

export function formatReservasiDateLabel(isoDate: string): {
  headline: string;
  idFull: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) {
    return { headline: '-', idFull: '-' };
  }
  const yr = Number(match[1]);
  const mo = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(yr, mo - 1, day);
  if (Number.isNaN(dt.getTime())) {
    return { headline: isoDate, idFull: isoDate };
  }
  const weekdayEn = dt.toLocaleDateString('en-US', { weekday: 'long' });
  const idFull = dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return {
    headline: `Tanggal ${day}, ${weekdayEn} ${yr}`,
    idFull,
  };
}

export function parse24hTime(raw?: string): {
  valid: boolean;
  hh: number;
  mm: number;
  formatted: string;
} {
  const cleaned = (raw ?? '').trim().replace(':', '.');
  const m = /^(\d{1,2})\.(\d{2})$/.exec(cleaned);
  if (!m) {
    return { valid: false, hh: -1, mm: -1, formatted: '' };
  }
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59 ||
    (hh === 0 && mm === 0)
  ) {
    return { valid: false, hh: -1, mm: -1, formatted: '' };
  }
  return {
    valid: true,
    hh,
    mm,
    formatted: `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`,
  };
}

export function classifyWaktuReservasi(
  waktuVal?: string,
  jamVal?: string,
): 'lunch' | 'dinner' | 'other' {
  const w = (waktuVal ?? '').trim().toLowerCase();
  if (w.includes('lunch')) return 'lunch';
  if (w.includes('dinner')) return 'dinner';
  const parsed = parse24hTime(jamVal);
  if (parsed.valid) {
    if (parsed.hh >= 10 && parsed.hh < 16) return 'lunch';
    if (parsed.hh >= 16 && parsed.hh <= 23) return 'dinner';
  }
  return 'other';
}

export function formatWaktuReservasiDisplay(
  waktuVal?: string,
  jamVal?: string,
): string {
  const kind = classifyWaktuReservasi(waktuVal, jamVal);
  const parsed = parse24hTime(jamVal);
  const cleanJam = parsed.valid
    ? parsed.formatted
    : (jamVal ?? '').trim().replace(':', '.');
  const baseLabel =
    kind === 'lunch'
      ? 'Lunch'
      : kind === 'dinner'
        ? 'Dinner'
        : (waktuVal ?? '').replace(/\([^)]*\)/g, '').trim();

  if (baseLabel && cleanJam) return `${baseLabel} · ${cleanJam}`;
  if (baseLabel) return baseLabel;
  if (cleanJam) return cleanJam;
  return '-';
}

function formatWaDateDay(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const yr = Number(m[1]);
  const mo = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(yr, mo - 1, day);
  if (Number.isNaN(dt.getTime())) return isoDate;
  const datePart = dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dayEn = dt.toLocaleDateString('en-US', { weekday: 'long' });
  return `${datePart}, ${dayEn}`;
}

export function buildWaReservasiText(params: {
  todayISO: string;
  tomorrowISO: string;
  todayList: SubmissionRecord[];
  tomorrowList: SubmissionRecord[];
}): string {
  const buildSection = (
    heading: string,
    totalHeading: string,
    isoDate: string,
    list: SubmissionRecord[],
  ) => {
    let lunchGroup = 0;
    let lunchCover = 0;
    let dinnerGroup = 0;
    let dinnerCover = 0;
    let totalCover = 0;

    const activeList = list.filter((rec) => getReservasiStatus(rec) !== 'cancel');

    const entries = activeList.map((rec, idx) => {
      const vals = rec.vals ?? [];
      const guestName = (vals[0] ?? '').trim() || '-';
      const pax = parseNumericInput(vals[3]);
      const timeDisplay = formatWaktuReservasiDisplay(vals[2], vals[7]);
      const phone = (vals[8] ?? '').trim() || '-';
      const req = (vals[5] ?? '').trim() || '-';
      const slot = classifyWaktuReservasi(vals[2], vals[7]);

      totalCover += pax;
      if (slot === 'lunch') {
        lunchGroup += 1;
        lunchCover += pax;
      } else if (slot === 'dinner') {
        dinnerGroup += 1;
        dinnerCover += pax;
      }

      return [
        `${idx + 1}. `,
        `* Guest Name : ${guestName}`,
        `* Cover : ${pax} Pax`,
        `* Time  : ${timeDisplay}`,
        `* Phone Number : ${phone}`,
        `* Guest Request : ${req}`,
      ].join('\n');
    });

    const bodyText =
      entries.length > 0 ? entries.join('\n\n') : '- Belum ada reservasi';

    return [
      heading,
      `*_Date,day_* : ${formatWaDateDay(isoDate)}`,
      bodyText,
      '',
      '',
      '*_Total Reservasi Lunch_*',
      `* Group : ${lunchGroup} Group`,
      `* Cover : ${lunchCover} Pax`,
      '',
      '*_Total Reservasi Dinner_*',
      `* Total Group : ${dinnerGroup} Group`,
      `* Total Cover : ${dinnerCover} Pax`,
      '',
      `${totalHeading} : `,
      `* Total Group : ${activeList.length} Group`,
      `* Total Cover : ${totalCover} Pax`,
    ].join('\n');
  };

  return [
    buildSection(
      '*RESERVASI TODAY*',
      '*_Total Reservasi Today_*',
      params.todayISO,
      params.todayList,
    ),
    '',
    '',
    buildSection(
      '*RESERVASI TOMORROW*',
      '*_Total Reservasi Tomorrow_*',
      params.tomorrowISO,
      params.tomorrowList,
    ),
  ].join('\n');
}

export function buildWaReservasiTomorrowText(params: {
  tomorrowISO: string;
  tomorrowList: SubmissionRecord[];
  selectedOutlet?: string;
  senderName?: string;
  senderRole?: string;
}): string {
  const formatEnglishDate = (iso: string): string => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const activeList = params.tomorrowList.filter(
    (rec) => getReservasiStatus(rec) !== 'cancel',
  );

  const outletFilter = (params.selectedOutlet ?? '').trim();
  const isAll = !outletFilter || outletFilter === 'ALL';

  const buildOutletBlock = (outletLabel: string, list: SubmissionRecord[]) => {
    let lunchPax = 0;
    let lunchGroup = 0;
    let dinnerPax = 0;
    let dinnerGroup = 0;
    let totalPax = 0;
    const totalGroup = list.length;

    for (const rec of list) {
      const vals = rec.vals ?? [];
      const pax = parseNumericInput(vals[3]);
      const slot = classifyWaktuReservasi(vals[2], vals[7]);
      totalPax += pax;
      if (slot === 'lunch') {
        lunchPax += pax;
        lunchGroup += 1;
      } else if (slot === 'dinner') {
        dinnerPax += pax;
        dinnerGroup += 1;
      }
    }

    return [
      `*${outletLabel}*`,
      `- LUNCH : ${lunchPax} Pax // ${lunchGroup} Group`,
      `- DINNER : ${dinnerPax} Pax // ${dinnerGroup} Group`,
      ` TOTAL RESERVATION : ${totalPax} Pax // ${totalGroup} Group`,
    ].join('\n');
  };

  let outletBlocks: string[] = [];
  if (isAll) {
    const grouped = new Map<string, SubmissionRecord[]>();
    for (const outName of OUTLETS) {
      const cleanName = outName.trim();
      if (cleanName) grouped.set(cleanName, []);
    }
    for (const rec of activeList) {
      const outName = (rec.outlet ?? '').trim() || 'Outlet';
      const normKey = outName.toLowerCase();
      const existingKey = Array.from(grouped.keys()).find(
        (k) => k.trim().toLowerCase() === normKey,
      );
      const mapKey = existingKey ?? outName;
      const existing = grouped.get(mapKey) ?? [];
      existing.push(rec);
      grouped.set(mapKey, existing);
    }
    if (grouped.size > 0) {
      outletBlocks = Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([outName, list]) => buildOutletBlock(outName, list));
    } else {
      outletBlocks = [buildOutletBlock('Semua Outlet', [])];
    }
  } else {
    outletBlocks = [buildOutletBlock(outletFilter, activeList)];
  }

  const sessionUser = getActiveSessionUser();
  const senderName = (params.senderName ?? sessionUser.name).trim();
  const senderRole = (params.senderRole ?? sessionUser.role).trim();
  const signatureLines: string[] = [];
  if (senderName) signatureLines.push(`*${senderName}*`);
  if (senderRole) signatureLines.push(senderRole);

  const lines = [
    'Helloooo, amazing team!! 🫡🔥',
    '',
    'We’re getting ready for TOMORROW!! 🚀',
    formatEnglishDate(params.tomorrowISO),
    '',
    outletBlocks.join('\n\n'),
    '',
    'Let’s make it another great day!',
    'Thank you for the amazing teamwork and dedication, everyone! 🤩🫶🏻',
  ];
  if (signatureLines.length > 0) {
    lines.push('', ...signatureLines);
  }
  return lines.join('\n');
}

export function extractTableTokens(rawTable: string): string[] {
  return rawTable
    .split(/[,/&+]+/)
    .map((part) => {
      const cleaned = part.trim().toLowerCase().replace(/\s+/g, '');
      const m = /^table(\d+)$/.exec(cleaned);
      return m ? `t${m[1]}` : cleaned;
    })
    .filter(Boolean);
}

export function parseSelectedTables(
  rawTable: string,
  availableTables: string[] = RESERVASI_TABLE_OPTIONS,
): string[] {
  const parts = rawTable
    .split(/[,/&+]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const cleaned = part.toLowerCase().replace(/\s+/g, '');
    const m = /^table(\d+)$/.exec(cleaned);
    const tok = m ? `t${m[1]}` : cleaned;
    if (!tok || seen.has(tok)) continue;
    seen.add(tok);
    const matchedOpt = availableTables.find(
      (opt) => (extractTableTokens(opt)[0] ?? opt.toLowerCase()) === tok,
    );
    result.push(matchedOpt ?? part);
  }
  return result;
}

export function formatMergedTables(tables: string[]): string {
  return tables.join(' + ');
}

export interface ActiveCheckinTableLock {
  record: SubmissionRecord;
  table: string;
  guestName: string;
  checkedInAtMs: number;
  unlockAtMs: number;
  unlockTimeLabel: string;
  remainingText: string;
}

export function formatLockRemaining(remainingMs: number): string {
  const minsTotal = Math.max(1, Math.ceil(remainingMs / 60000));
  const hrs = Math.floor(minsTotal / 60);
  const mins = minsTotal % 60;
  if (hrs > 0 && mins > 0) return `${hrs}j ${mins}m`;
  if (hrs > 0) return `${hrs}j`;
  return `${mins}m`;
}

export function getActiveCheckinTableLocks(params: {
  records: SubmissionRecord[];
  outlet: string;
  date: string;
  nowMs?: number;
  excludeTs?: number;
  excludeId?: string;
}): Map<string, ActiveCheckinTableLock> {
  const map = new Map<string, ActiveCheckinTableLock>();
  const targetOutlet = params.outlet.trim().toLowerCase();
  const targetDate = params.date.trim();
  const nowMs = params.nowMs ?? Date.now();
  if (!targetOutlet || !targetDate) return map;

  for (const r of params.records) {
    if (r.menu !== 'reservasi') continue;
    if (params.excludeId && r.id && r.id === params.excludeId) continue;
    if (params.excludeTs && r.ts === params.excludeTs) continue;
    if ((r.outlet ?? '').trim().toLowerCase() !== targetOutlet) continue;
    if ((r.date ?? '').trim() !== targetDate) continue;
    if (getReservasiStatus(r) !== 'checkin') continue;

    const checkedInAtMs = Number(r.vals?.[11] ?? 0);
    if (!Number.isFinite(checkedInAtMs) || checkedInAtMs <= 0) continue;
    const unlockAtMs = checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;
    if (nowMs >= unlockAtMs) continue;

    const recTable = (r.vals?.[1] ?? '').trim();
    const tokens = extractTableTokens(recTable);
    const lockInfo: ActiveCheckinTableLock = {
      record: r,
      table: recTable,
      guestName: (r.vals?.[0] ?? '').trim() || 'Tamu',
      checkedInAtMs,
      unlockAtMs,
      unlockTimeLabel: format24hFromEpoch(unlockAtMs),
      remainingText: formatLockRemaining(unlockAtMs - nowMs),
    };
    for (const tok of tokens) {
      const prev = map.get(tok);
      if (!prev || lockInfo.unlockAtMs > prev.unlockAtMs) {
        map.set(tok, lockInfo);
      }
    }
  }
  return map;
}

export interface ReservasiConflict {
  record: SubmissionRecord;
  guestName: string;
  table: string;
  waktuDisplay: string;
  pax: number;
  staff: string;
  isCheckinLock?: boolean;
  isMergedConflict?: boolean;
  unlockTimeLabel?: string;
  remainingText?: string;
}

export interface TableBlockInfo {
  record: SubmissionRecord;
  guestName: string;
  table: string;
  waktuDisplay: string;
  pax: number;
  isMerged: boolean;
  isCheckinLock: boolean;
  unlockTimeLabel?: string;
  remainingText?: string;
}

function isSameReservationSlotOrHour(
  targetWaktu: string,
  targetJam: string,
  recWaktu: string,
  recJam: string,
): boolean {
  const targetSlot = classifyWaktuReservasi(targetWaktu, targetJam);
  const targetWaktuClean = targetWaktu.trim().toLowerCase();
  const targetJamClean = targetJam.trim().replace(':', '.');
  const recSlot = classifyWaktuReservasi(recWaktu, recJam);
  const recJamClean = recJam.trim().replace(':', '.');
  const recWaktuClean = recWaktu.trim().toLowerCase();

  if (targetSlot === 'other' && !targetWaktuClean && !targetJamClean) {
    return false;
  }
  if (targetSlot !== 'other' && recSlot !== 'other') {
    return targetSlot === recSlot;
  }
  if (targetJamClean && recJamClean) {
    return targetJamClean === recJamClean;
  }
  if (targetWaktuClean && recWaktuClean) {
    return targetWaktuClean === recWaktuClean;
  }
  return false;
}

export function getReservedTableBlockMap(params: {
  records: SubmissionRecord[];
  outlet: string;
  date: string;
  waktu: string;
  jam?: string;
  nowMs?: number;
  excludeTs?: number;
  excludeId?: string;
}): Map<string, TableBlockInfo> {
  const map = new Map<string, TableBlockInfo>();
  const targetOutlet = params.outlet.trim().toLowerCase();
  const targetDate = params.date.trim();
  const nowMs = params.nowMs ?? Date.now();
  if (!targetOutlet || !targetDate) return map;

  for (const r of params.records) {
    if (r.menu !== 'reservasi') continue;
    if (params.excludeId && r.id && r.id === params.excludeId) continue;
    if (params.excludeTs && r.ts === params.excludeTs) continue;
    if ((r.outlet ?? '').trim().toLowerCase() !== targetOutlet) continue;
    if ((r.date ?? '').trim() !== targetDate) continue;

    const status = getReservasiStatus(r);
    if (status === 'cancel') continue;

    const vals = r.vals ?? [];
    const recTable = (vals[1] ?? '').trim();
    const recTokens = extractTableTokens(recTable);
    if (recTokens.length === 0) continue;

    const recWaktu = (vals[2] ?? '').trim();
    const recJam = (vals[7] ?? '').trim();
    const checkedInAtMs = Number(vals[11] ?? 0);
    const isCheckinLocked =
      status === 'checkin' &&
      Number.isFinite(checkedInAtMs) &&
      checkedInAtMs > 0 &&
      nowMs < checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;

    const isMerged = recTokens.length > 1;
    const sameWaktu = isSameReservationSlotOrHour(
      params.waktu,
      params.jam ?? '',
      recWaktu,
      recJam,
    );

    if (!isCheckinLocked && !sameWaktu) continue;

    const unlockAtMs = checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;
    const info: TableBlockInfo = {
      record: r,
      guestName: (vals[0] ?? '').trim() || 'Tamu',
      table: recTable,
      waktuDisplay: formatWaktuReservasiDisplay(recWaktu, recJam),
      pax: parseNumericInput(vals[3]),
      isMerged,
      isCheckinLock: isCheckinLocked,
      ...(isCheckinLocked
        ? {
            unlockTimeLabel: format24hFromEpoch(unlockAtMs),
            remainingText: formatLockRemaining(unlockAtMs - nowMs),
          }
        : {}),
    };

    for (const tok of recTokens) {
      const prev = map.get(tok);
      // Prioritize checkin lock > merged reservation > regular reservation
      if (
        !prev ||
        (info.isCheckinLock && !prev.isCheckinLock) ||
        (!prev.isCheckinLock && info.isMerged && !prev.isMerged)
      ) {
        map.set(tok, info);
      }
    }
  }
  return map;
}

export interface TableSlotBooking {
  record: SubmissionRecord;
  slot: 'lunch' | 'dinner' | 'other';
  guestName: string;
  table: string;
  waktuDisplay: string;
  pax: number;
  isMerged: boolean;
  isCheckinLock: boolean;
  unlockTimeLabel?: string;
}

export interface TableSlotSummary {
  lunch: TableSlotBooking[];
  dinner: TableSlotBooking[];
  other: TableSlotBooking[];
}

export function getTableSlotReservationsMap(params: {
  records: SubmissionRecord[];
  outlet: string;
  date: string;
  nowMs?: number;
  excludeTs?: number;
  excludeId?: string;
}): Map<string, TableSlotSummary> {
  const map = new Map<string, TableSlotSummary>();
  const targetOutlet = params.outlet.trim().toLowerCase();
  const targetDate = params.date.trim();
  const nowMs = params.nowMs ?? Date.now();
  if (!targetOutlet || !targetDate) return map;

  for (const r of params.records) {
    if (r.menu !== 'reservasi') continue;
    if (params.excludeId && r.id && r.id === params.excludeId) continue;
    if (params.excludeTs && r.ts === params.excludeTs) continue;
    if ((r.outlet ?? '').trim().toLowerCase() !== targetOutlet) continue;
    if ((r.date ?? '').trim() !== targetDate) continue;

    const status = getReservasiStatus(r);
    if (status === 'cancel') continue;

    const vals = r.vals ?? [];
    const recTable = (vals[1] ?? '').trim();
    const recTokens = extractTableTokens(recTable);
    if (recTokens.length === 0) continue;

    const recWaktu = (vals[2] ?? '').trim();
    const recJam = (vals[7] ?? '').trim();
    const slot = classifyWaktuReservasi(recWaktu, recJam);
    const checkedInAtMs = Number(vals[11] ?? 0);
    const isCheckinLocked =
      status === 'checkin' &&
      Number.isFinite(checkedInAtMs) &&
      checkedInAtMs > 0 &&
      nowMs < checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;
    const unlockAtMs = checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;

    const booking: TableSlotBooking = {
      record: r,
      slot,
      guestName: (vals[0] ?? '').trim() || 'Tamu',
      table: recTable,
      waktuDisplay: formatWaktuReservasiDisplay(recWaktu, recJam),
      pax: parseNumericInput(vals[3]),
      isMerged: recTokens.length > 1,
      isCheckinLock: isCheckinLocked,
      ...(isCheckinLocked
        ? { unlockTimeLabel: format24hFromEpoch(unlockAtMs) }
        : {}),
    };

    for (const tok of recTokens) {
      let summary = map.get(tok);
      if (!summary) {
        summary = { lunch: [], dinner: [], other: [] };
        map.set(tok, summary);
      }
      if (slot === 'lunch') summary.lunch.push(booking);
      else if (slot === 'dinner') summary.dinner.push(booking);
      else summary.other.push(booking);
    }
  }
  return map;
}

function formatSlotBookingShortName(name: string): string {
  const clean = name.trim() || 'Tamu';
  return clean.length > 10 ? `${clean.slice(0, 9)}…` : clean;
}

function buildTableSlotVisuals(
  summary: TableSlotSummary | undefined,
  blockInfo: TableBlockInfo | undefined,
  isLocked: boolean,
): {
  customCardCls?: string;
  slotBadges?: Array<{ slot: 'L' | 'D' | 'O'; label: string; isMerged?: boolean }>;
  statusLabel?: string;
  tooltipLines: string[];
} {
  if (!summary) {
    return { tooltipLines: [] };
  }
  const hasLunch = summary.lunch.length > 0;
  const hasDinner = summary.dinner.length > 0;
  const hasOther = summary.other.length > 0;
  const lunchMerged = summary.lunch.some((b) => b.isMerged);
  const dinnerMerged = summary.dinner.some((b) => b.isMerged);

  const slotBadges: Array<{ slot: 'L' | 'D' | 'O'; label: string; isMerged?: boolean }> = [];
  for (const b of summary.lunch.slice(0, 2)) {
    slotBadges.push({
      slot: 'L',
      label: formatSlotBookingShortName(b.guestName),
      isMerged: b.isMerged,
    });
  }
  for (const b of summary.dinner.slice(0, 2)) {
    slotBadges.push({
      slot: 'D',
      label: formatSlotBookingShortName(b.guestName),
      isMerged: b.isMerged,
    });
  }
  for (const b of summary.other.slice(0, 1)) {
    slotBadges.push({
      slot: 'O',
      label: formatSlotBookingShortName(b.guestName),
      isMerged: b.isMerged,
    });
  }

  const tooltipLines: string[] = [];
  for (const b of summary.lunch) {
    tooltipLines.push(
      `Lunch: ${b.guestName} (${b.isMerged ? `Merge: ${b.table}` : 'Single'}) · ${b.pax} pax`,
    );
  }
  for (const b of summary.dinner) {
    tooltipLines.push(
      `Dinner: ${b.guestName} (${b.isMerged ? `Merge: ${b.table}` : 'Single'}) · ${b.pax} pax`,
    );
  }
  for (const b of summary.other) {
    tooltipLines.push(
      `${b.waktuDisplay || 'Lainnya'}: ${b.guestName} (${b.isMerged ? `Merge: ${b.table}` : 'Single'}) · ${b.pax} pax`,
    );
  }

  let customCardCls: string | undefined;
  let statusLabel: string | undefined;

  if (isLocked && blockInfo?.isCheckinLock) {
    statusLabel = `Lock ${blockInfo.unlockTimeLabel}`;
    // Keep distinct amber-strong locked color when check-in locked, unless both L+D exist
    if (hasLunch && hasDinner) {
      customCardCls =
        'border-purple-500 bg-purple-100 text-purple-950 ring-2 ring-amber-400/80 shadow-[0_5px_12px_-4px_rgba(126,34,206,0.3)]';
    }
  } else if (hasLunch && hasDinner) {
    customCardCls =
      'border-purple-500 bg-purple-100/95 text-purple-950 ring-1 ring-purple-300 shadow-[0_5px_12px_-4px_rgba(126,34,206,0.3)]';
    statusLabel = 'L + D';
  } else if (hasLunch) {
    customCardCls = lunchMerged
      ? 'border-orange-500 bg-orange-100/95 text-orange-950 shadow-[0_5px_12px_-4px_rgba(234,88,12,0.28)]'
      : 'border-amber-400 bg-amber-50/95 text-amber-950 shadow-[0_5px_12px_-4px_rgba(217,119,6,0.24)]';
    statusLabel = lunchMerged ? 'L · Merge' : 'Lunch';
  } else if (hasDinner) {
    customCardCls = dinnerMerged
      ? 'border-blue-500 bg-blue-100/95 text-blue-950 shadow-[0_5px_12px_-4px_rgba(37,99,235,0.28)]'
      : 'border-sky-400 bg-sky-50/95 text-sky-950 shadow-[0_5px_12px_-4px_rgba(2,132,199,0.24)]';
    statusLabel = dinnerMerged ? 'D · Merge' : 'Dinner';
  } else if (hasOther) {
    customCardCls =
      'border-rose-300 bg-rose-50/95 text-rose-900 shadow-[0_5px_12px_-4px_rgba(225,29,72,0.22)]';
    statusLabel = 'Terisi';
  }

  return {
    customCardCls,
    slotBadges: slotBadges.length > 0 ? slotBadges : undefined,
    statusLabel,
    tooltipLines,
  };
}

export function findReservasiConflicts(params: {
  records: SubmissionRecord[];
  outlet: string;
  date: string;
  table: string;
  waktu: string;
  jam?: string;
  nowMs?: number;
  excludeTs?: number;
  excludeId?: string;
}): ReservasiConflict[] {
  const targetOutlet = params.outlet.trim().toLowerCase();
  const targetDate = params.date.trim();
  const targetTokens = extractTableTokens(params.table);
  if (!targetOutlet || !targetDate || targetTokens.length === 0) return [];

  const nowMs = params.nowMs ?? Date.now();

  const matches: ReservasiConflict[] = [];
  for (const r of params.records) {
    if (r.menu !== 'reservasi') continue;
    if (params.excludeId && r.id && r.id === params.excludeId) continue;
    if (params.excludeTs && r.ts === params.excludeTs) continue;
    if ((r.outlet ?? '').trim().toLowerCase() !== targetOutlet) continue;
    if ((r.date ?? '').trim() !== targetDate) continue;

    const status = getReservasiStatus(r);
    if (status === 'cancel') continue;

    const vals = r.vals ?? [];
    const recTable = (vals[1] ?? '').trim();
    const recTokens = extractTableTokens(recTable);
    const hasTableOverlap = recTokens.some((tok) => targetTokens.includes(tok));
    if (!hasTableOverlap) continue;

    const recWaktu = (vals[2] ?? '').trim();
    const recJam = (vals[7] ?? '').trim();
    const isMerged = recTokens.length > 1;
    const checkedInAtMs = Number(vals[11] ?? 0);
    const isCheckinLocked =
      status === 'checkin' &&
      Number.isFinite(checkedInAtMs) &&
      checkedInAtMs > 0 &&
      nowMs < checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;

    if (isCheckinLocked) {
      const unlockAtMs = checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;
      matches.push({
        record: r,
        guestName: (vals[0] ?? '').trim() || 'Tamu',
        table: recTable,
        waktuDisplay: formatWaktuReservasiDisplay(recWaktu, recJam),
        pax: parseNumericInput(vals[3]),
        staff: (vals[6] ?? r.submittedByName ?? '').trim() || '-',
        isCheckinLock: true,
        isMergedConflict: isMerged,
        unlockTimeLabel: format24hFromEpoch(unlockAtMs),
        remainingText: formatLockRemaining(unlockAtMs - nowMs),
      });
      continue;
    }

    const sameWaktu = isSameReservationSlotOrHour(
      params.waktu,
      params.jam ?? '',
      recWaktu,
      recJam,
    );

    if (sameWaktu) {
      matches.push({
        record: r,
        guestName: (vals[0] ?? '').trim() || 'Tamu',
        table: recTable,
        waktuDisplay: formatWaktuReservasiDisplay(recWaktu, recJam),
        pax: parseNumericInput(vals[3]),
        staff: (vals[6] ?? r.submittedByName ?? '').trim() || '-',
        isMergedConflict: isMerged,
      });
    }
  }
  return matches;
}

export function ReservasiFormFields({
  values,
  outlet,
  date,
  editingRecord,
  onChange,
  onAutoFill,
}: ReservasiFormFieldsProps) {
  const [staffOptions, setStaffOptions] = useState<ManpowerStaffOption[]>(() =>
    getManpowerStaffOptions(outlet),
  );
  const [allRecords, setAllRecords] = useState<SubmissionRecord[]>(() =>
    loadAllSubmissions(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const reloadStaff = () => setStaffOptions(getManpowerStaffOptions(outlet));
    const reloadRecords = () => setAllRecords(loadAllSubmissions());
    reloadStaff();
    reloadRecords();
    window.addEventListener('manpower-updated', reloadStaff);
    window.addEventListener('storage', reloadStaff);
    window.addEventListener('storage', reloadRecords);
    return () => {
      window.removeEventListener('manpower-updated', reloadStaff);
      window.removeEventListener('storage', reloadStaff);
      window.removeEventListener('storage', reloadRecords);
    };
  }, [outlet]);

  const groupedStaff = useMemo(() => {
    const map = new Map<string, ManpowerStaffOption[]>();
    for (const s of staffOptions) {
      const list = map.get(s.department) ?? [];
      list.push(s);
      map.set(s.department, list);
    }
    return Array.from(map.entries());
  }, [staffOptions]);

  const nama = values[0] ?? '';
  const tableVal = values[1] ?? '';
  const waktuVal = values[2] ?? '';
  const coverVal = values[3] ?? '';
  const areaVal = values[4] ?? '';
  const guestRequestVal = values[5] ?? '';
  const penerimaVal = values[6] ?? '';
  const jamVal = values[7] ?? '';
  const phoneVal = values[8] ?? '';
  const pilihanMenuVal = values[9] ?? '';
  const kategoriVal = values[13] ?? '';

  const dateFormatted = useMemo(() => formatReservasiDateLabel(date), [date]);
  const waktuKind = classifyWaktuReservasi(waktuVal, jamVal);
  const isLunch = waktuVal.toLowerCase().includes('lunch');
  const isDinner = waktuVal.toLowerCase().includes('dinner');
  const areaLower = areaVal.trim().toLowerCase();
  const isNonSmoking = areaLower.includes('non');
  const isSmoking = areaLower !== '' && !isNonSmoking && areaLower.includes('smoking');
  const isMenuOts = pilihanMenuVal.trim().toLowerCase() === 'on the spot';
  const isMenuAwal = pilihanMenuVal.trim().toLowerCase() === 'menu di awal';
  const isSalesManager = kategoriVal.trim().toLowerCase() === 'sales manager';
  const isRegular = kategoriVal.trim().toLowerCase() === 'regular';

  const [tableCapTick, setTableCapTick] = useState(0);
  const [tableAreaFilter, setTableAreaFilter] = useState<'ALL' | TableArea>('ALL');
  const [showAddResTable, setShowAddResTable] = useState(false);
  const [resNewTableName, setResNewTableName] = useState('');
  const [resNewTableCap, setResNewTableCap] = useState('4');
  const [resNewTableShape, setResNewTableShape] = useState<TableShape>('square');
  const [resNewTableSize, setResNewTableSize] = useState<TableSize>('sm');
  const [resNewTableArea, setResNewTableArea] = useState<TableArea>('Lantai 1');
  const [resNewTableMsg, setResNewTableMsg] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  useEffect(() => {
    const syncCap = () => setTableCapTick((t) => t + 1);
    window.addEventListener(TABLE_CAPACITY_UPDATED_EVENT, syncCap);
    window.addEventListener('storage', syncCap);
    return () => {
      window.removeEventListener(TABLE_CAPACITY_UPDATED_EVENT, syncCap);
      window.removeEventListener('storage', syncCap);
    };
  }, []);

  const tableCapacityPayload = useMemo(
    () => loadTableCapacity(outlet),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outlet, tableCapTick],
  );
  const tableCapacityMap = tableCapacityPayload.capacities;
  const allTableOptions = useMemo(
    () => getAllOutletTables(tableCapacityPayload),
    [tableCapacityPayload],
  );
  const selectedTables = useMemo(
    () => parseSelectedTables(tableVal, allTableOptions),
    [tableVal, allTableOptions],
  );
  const hasFloorPlan = useMemo(
    () => hasCustomFloorLayout(tableCapacityPayload),
    [tableCapacityPayload],
  );
  const [tableViewMode, setTableViewMode] = useState<'layout' | 'grid'>(() =>
    hasCustomFloorLayout(loadTableCapacity(outlet)) ? 'layout' : 'grid',
  );

  const selectedTableTokenSet = useMemo(
    () => new Set(extractTableTokens(tableVal)),
    [tableVal],
  );

  const handleAddReservasiTableNumber = () => {
    const result = addCustomTableToOutlet(outlet, resNewTableName, {
      capacity: Math.max(1, Math.round(Number(resNewTableCap) || 4)),
      shape: resNewTableShape,
      size: resNewTableSize,
      area: resNewTableArea,
      shapeConfigured: true,
    });
    if (!result.addedName) {
      setResNewTableMsg({
        kind: 'err',
        text: result.error ?? 'Gagal menambahkan nomor meja.',
      });
      return;
    }
    const added = result.addedName;
    const tok = extractTableTokens(added)[0] ?? added.toLowerCase();
    if (!selectedTableTokenSet.has(tok)) {
      onChange(1, formatMergedTables([...selectedTables, added]));
    }
    setResNewTableName('');
    setResNewTableMsg({
      kind: 'ok',
      text: `Nomor meja "${added}" berhasil ditambahkan ke ${resNewTableArea} & dipilih.`,
    });
    setTableCapTick((t) => t + 1);
    setShowAddResTable(false);
    window.setTimeout(() => setResNewTableMsg(null), 3500);
  };

  useEffect(() => {
    setTableViewMode(hasFloorPlan ? 'layout' : 'grid');
  }, [outlet, hasFloorPlan]);

  const visibleTableOptions = useMemo(() => {
    return allTableOptions.filter((tbl) => {
      const cfg = getTableConfig(tableCapacityPayload, tbl);
      const tok = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
      const isCurrentlySelected = selectedTableTokenSet.has(tok);
      if (cfg.enabled === false && !isCurrentlySelected) return false;
      if (tableAreaFilter === 'ALL') return true;
      return cfg.area === tableAreaFilter;
    });
  }, [allTableOptions, tableAreaFilter, tableCapacityPayload, selectedTableTokenSet]);

  const selectedCapacityInfo = useMemo(() => {
    let total = 0;
    let hasAny = false;
    for (const tbl of selectedTables) {
      const cap = tableCapacityMap[tbl] ?? 0;
      if (cap > 0) {
        total += cap;
        hasAny = true;
      }
    }
    const guestPax = parseNumericInput(coverVal);
    return {
      total,
      hasAny,
      guestPax,
      exceeds: hasAny && guestPax > total,
    };
  }, [selectedTables, tableCapacityMap, coverVal]);

  const lockedTableMap = useMemo(
    () =>
      getActiveCheckinTableLocks({
        records: allRecords,
        outlet,
        date,
        nowMs,
        excludeTs: editingRecord?.ts,
        excludeId: editingRecord?.id,
      }),
    [allRecords, outlet, date, nowMs, editingRecord],
  );

  const reservedBlockMap = useMemo(
    () =>
      getReservedTableBlockMap({
        records: allRecords,
        outlet,
        date,
        waktu: waktuVal,
        jam: jamVal,
        nowMs,
        excludeTs: editingRecord?.ts,
        excludeId: editingRecord?.id,
      }),
    [allRecords, outlet, date, waktuVal, jamVal, nowMs, editingRecord],
  );

  const tableSlotMap = useMemo(
    () =>
      getTableSlotReservationsMap({
        records: allRecords,
        outlet,
        date,
        nowMs,
        excludeTs: editingRecord?.ts,
        excludeId: editingRecord?.id,
      }),
    [allRecords, outlet, date, nowMs, editingRecord],
  );

  const dualSlotTables = useMemo(() => {
    const items: Array<{ table: string; summary: TableSlotSummary }> = [];
    for (const tbl of allTableOptions) {
      const tok = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
      const s = tableSlotMap.get(tok);
      if (s && s.lunch.length > 0 && s.dinner.length > 0) {
        items.push({ table: tbl, summary: s });
      }
    }
    return items;
  }, [allTableOptions, tableSlotMap]);

  const tableConflicts = useMemo(
    () =>
      findReservasiConflicts({
        records: allRecords,
        outlet,
        date,
        table: tableVal,
        waktu: waktuVal,
        jam: jamVal,
        nowMs,
        excludeTs: editingRecord?.ts,
        excludeId: editingRecord?.id,
      }),
    [allRecords, outlet, date, tableVal, waktuVal, jamVal, nowMs, editingRecord],
  );

  const handleToggleTableOption = (tbl: string) => {
    const tok = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
    const isAlreadySelected = selectedTableTokenSet.has(tok);
    if (isAlreadySelected) {
      const next = selectedTables.filter(
        (t) => (extractTableTokens(t)[0] ?? t.toLowerCase()) !== tok,
      );
      onChange(1, formatMergedTables(next));
      return;
    }
    if (reservedBlockMap.has(tok)) return;
    const next = [...selectedTables, tbl];
    onChange(1, formatMergedTables(next));
  };

  const handleRemoveConflictingTables = () => {
    const next = selectedTables.filter((t) => {
      const tok = extractTableTokens(t)[0] ?? t.toLowerCase();
      return !reservedBlockMap.has(tok);
    });
    onChange(1, formatMergedTables(next));
  };

  const hasCurrentPenerimaInList = useMemo(() => {
    if (!penerimaVal.trim()) return true;
    return staffOptions.some(
      (s) => s.name.toLowerCase() === penerimaVal.trim().toLowerCase(),
    );
  }, [penerimaVal, staffOptions]);

  const parsedJam = useMemo(() => parse24hTime(jamVal), [jamVal]);
  const jamSelectHour = parsedJam.valid
    ? String(parsedJam.hh).padStart(2, '0')
    : '';
  const jamSelectMin = parsedJam.valid
    ? String(parsedJam.mm).padStart(2, '0')
    : '';
  const isJamInvalid = jamVal.trim() !== '' && !parsedJam.valid;

  const applyTimeAndClassify = (formattedOrRaw: string) => {
    onChange(7, formattedOrRaw);
    const parsed = parse24hTime(formattedOrRaw);
    if (parsed.valid) {
      if (parsed.hh >= 10 && parsed.hh <= 15) {
        onChange(2, RESERVASI_WAKTU_LUNCH);
      } else if (parsed.hh >= 16 && parsed.hh <= 23) {
        onChange(2, RESERVASI_WAKTU_DINNER);
      }
    }
  };

  const handleJamTextChange = (rawInput: string) => {
    let cleaned = rawInput.replace(/:/g, '.').replace(/[^\d.]/g, '');
    if (/^\d{4}$/.test(cleaned)) {
      cleaned = `${cleaned.slice(0, 2)}.${cleaned.slice(2, 4)}`;
    }
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
    }
    if (cleaned.length > 5) cleaned = cleaned.slice(0, 5);
    applyTimeAndClassify(cleaned);
  };

  const handleJamSelectChange = (nextHour: string, nextMin: string) => {
    if (!nextHour && !nextMin) {
      onChange(7, '');
      return;
    }
    const h = nextHour || '12';
    let m = nextMin || (h === '00' ? '01' : '00');
    if (h === '00' && m === '00') {
      m = '01';
    }
    applyTimeAndClassify(`${h}.${m}`);
  };

  const handlePhonePrefix = (prefix: string) => {
    const trimmed = phoneVal.trim();
    if (!trimmed) {
      onChange(8, prefix);
      return;
    }
    if (prefix === '+62') {
      if (trimmed.startsWith('0')) {
        onChange(8, `+62${trimmed.slice(1)}`);
      } else if (!trimmed.startsWith('+62')) {
        onChange(8, `+62${trimmed}`);
      }
    } else if (prefix === '08') {
      if (trimmed.startsWith('+62')) {
        onChange(8, `0${trimmed.slice(3)}`);
      } else if (!trimmed.startsWith('0')) {
        onChange(8, `08${trimmed}`);
      }
    }
  };

  const handleToggleRequestTag = (tag: string) => {
    if (tag === 'No Request') {
      onChange(5, guestRequestVal.trim() === 'No Request' ? '' : 'No Request');
      return;
    }
    const existing = guestRequestVal
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s !== '' && s.toLowerCase() !== 'no request');
    const idx = existing.findIndex((s) => s.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) {
      existing.splice(idx, 1);
    } else {
      existing.push(tag);
    }
    onChange(5, existing.join(', '));
  };

  const applySingleAiItemToForm = (payload: {
    item: ExtractedReservasiPayload;
    replaceEmpty: boolean;
  }): { skippedLockedTable?: string } => {
    const d = payload.item;
    const updates: Record<number, string> = payload.replaceEmpty
      ? {
          0: '',
          1: '',
          2: '',
          3: '',
          4: '',
          5: '',
          6: '',
          7: '',
          8: '',
          9: '',
          13: '',
        }
      : {};
    const targetDate = d.tanggal?.trim() || date;

    if (d.namaTamu?.trim()) updates[0] = d.namaTamu.trim();
    if (d.nomorTelepon?.trim()) updates[8] = d.nomorTelepon.trim();
    if (d.coverPax?.trim()) updates[3] = d.coverPax.trim();

    const parsedPhotoJam = parse24hTime(d.jam);
    if (parsedPhotoJam.valid) {
      updates[7] = parsedPhotoJam.formatted;
      if (parsedPhotoJam.hh >= 10 && parsedPhotoJam.hh <= 15) {
        updates[2] = RESERVASI_WAKTU_LUNCH;
      } else if (parsedPhotoJam.hh >= 16 && parsedPhotoJam.hh <= 23) {
        updates[2] = RESERVASI_WAKTU_DINNER;
      }
    }
    if (!updates[2] && d.waktu?.trim()) {
      updates[2] = d.waktu.trim();
    }

    let skippedLockedTable: string | undefined;
    if (d.table?.trim()) {
      const parsedTables = parseSelectedTables(d.table);
      const freshBlockMap = getReservedTableBlockMap({
        records: allRecords,
        outlet,
        date: targetDate,
        waktu: updates[2] ?? d.waktu ?? '',
        jam: updates[7] ?? d.jam ?? '',
        nowMs: Date.now(),
        excludeTs: editingRecord?.ts,
        excludeId: editingRecord?.id,
      });
      const blockedTables = parsedTables.filter((t) => {
        const tok = extractTableTokens(t)[0] ?? t.trim().toLowerCase();
        return freshBlockMap.has(tok);
      });
      const availableTables = parsedTables.filter((t) => {
        const tok = extractTableTokens(t)[0] ?? t.trim().toLowerCase();
        return !freshBlockMap.has(tok);
      });
      if (blockedTables.length > 0) {
        skippedLockedTable = blockedTables.join(', ');
      }
      if (availableTables.length > 0) {
        updates[1] = formatMergedTables(availableTables);
      }
    }

    if (d.area?.trim()) updates[4] = d.area.trim();
    if (d.pilihanMenu?.trim()) updates[9] = d.pilihanMenu.trim();
    if (d.kategoriReservasi?.trim()) updates[13] = d.kategoriReservasi.trim();
    if (d.penerimaReservasi?.trim()) updates[6] = d.penerimaReservasi.trim();
    if (d.guestRequest?.trim()) updates[5] = d.guestRequest.trim();

    if (onAutoFill) {
      onAutoFill({
        date: d.tanggal?.trim() || undefined,
        updates,
        replaceEmpty: payload.replaceEmpty,
      });
    } else {
      for (const [k, v] of Object.entries(updates)) {
        if (payload.replaceEmpty || v.trim() !== '') {
          onChange(Number(k), v);
        }
      }
    }

    return { skippedLockedTable };
  };

  const checkAiItemLockOrConflict = (
    item: ExtractedReservasiPayload,
    targetDate: string,
    targetOutlet: string,
  ) => {
    if (!targetOutlet || !item.table.trim()) {
      return { conflictMessages: [] };
    }
    const conflicts = findReservasiConflicts({
      records: allRecords,
      outlet: targetOutlet,
      date: targetDate,
      table: item.table,
      waktu: item.waktu,
      jam: item.jam,
      nowMs: Date.now(),
      excludeTs: editingRecord?.ts,
      excludeId: editingRecord?.id,
    });
    const lockConflict = conflicts.find((c) => c.isCheckinLock);
    const otherConflicts = conflicts
      .filter((c) => !c.isCheckinLock)
      .map(
        (c) =>
          `${c.guestName} (${c.pax} Pax · ${c.table} · ${c.waktuDisplay})`,
      );
    return {
      lockedMessage: lockConflict
        ? `s/d ${lockConflict.unlockTimeLabel} (${lockConflict.guestName})`
        : undefined,
      conflictMessages: otherConflicts,
    };
  };

  const currentFormSnapshot: ExtractedReservasiPayload = {
    tanggal: date,
    namaTamu: nama.trim(),
    nomorTelepon: phoneVal.trim(),
    coverPax: coverVal.trim(),
    table: tableVal.trim(),
    jam: jamVal.trim(),
    waktu: isLunch ? 'Lunch' : isDinner ? 'Dinner' : '',
    area: isSmoking ? 'Smoking' : isNonSmoking ? 'Non Smoking' : '',
    pilihanMenu: isMenuOts ? 'On the spot' : isMenuAwal ? 'Menu di awal' : '',
    kategoriReservasi: isSalesManager
      ? 'Sales Manager'
      : isRegular
        ? 'Regular'
        : '',
    penerimaReservasi: penerimaVal.trim(),
    guestRequest: guestRequestVal.trim(),
  };

  return (
    <div className="space-y-5">
      {/* Tanggal Reservasi Formatted Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white shadow-xs">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-wider text-sky-800 uppercase">
              Tanggal Reservasi
            </p>
            <p className="text-sm font-extrabold text-slate-900 sm:text-base">
              {dateFormatted.headline}
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-bold text-sky-900 tabular-nums">
          {dateFormatted.idFull}
        </span>
      </div>

      {/* OCR & AI Khusus Upload Data Reservasi */}
      <ReservasiAiUploadCore
        mode="form"
        outlet={outlet}
        isOutletLocked={Boolean(outlet.trim())}
        isEditing={Boolean(editingRecord)}
        date={date}
        staffOptions={staffOptions}
        onApplySingleToForm={applySingleAiItemToForm}
        onBatchSaved={() => setAllRecords(loadAllSubmissions())}
        checkItemLockOrConflict={checkAiItemLockOrConflict}
        currentFormSnapshot={currentFormSnapshot}
      />

      {/* Live Conflict Alert */}
      {tableConflicts.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-red-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="text-xs leading-relaxed">
              <p className="font-extrabold text-red-900">
                {tableConflicts.some((c) => c.isCheckinLock)
                  ? `Table ${tableVal.trim()} sedang terkunci selama 3 jam setelah tamu Check in!`
                  : tableConflicts.some((c) => c.isMergedConflict)
                    ? `Table pada pilihan ${tableVal.trim()} sudah di-merge untuk reservasi lain di jam/sesi yang sama!`
                    : `Peringatan: Table ${tableVal.trim()} sudah direservasi di waktu yang sama!`}
              </p>
              <ul className="mt-1 space-y-0.5 font-medium text-red-800">
                {tableConflicts.map((c, idx) => (
                  <li key={`conflict-${c.record.ts}-${idx}`}>
                    · {c.guestName} ({c.pax} Pax) · Table {c.table}
                    {c.isMergedConflict ? ' [MERGE]' : ''} · {c.waktuDisplay}
                    {c.isCheckinLock
                      ? ` — Terkunci s/d ${c.unlockTimeLabel} (sisa ${c.remainingText})`
                      : ` · Penerima: ${c.staff}`}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {selectedTables.length > 0 && (
            <button
              type="button"
              onClick={handleRemoveConflictingTables}
              className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-bold text-red-800 hover:bg-red-100"
            >
              Lepas Table Bentrok
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Nama */}
        <div>
          <label
            htmlFor="res-nama"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600"
          >
            <Users className="h-3.5 w-3.5 text-sky-600" />
            Nama Tamu / Pemesan
          </label>
          <input
            id="res-nama"
            type="text"
            value={nama}
            onChange={(e) => onChange(0, e.target.value)}
            placeholder="Contoh: Bpk. Andi / Ibu Rina"
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Nomor Telepon */}
        <div>
          <label
            htmlFor="res-phone"
            className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-600"
          >
            <span className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-sky-600" />
              Nomor Telepon
            </span>
          </label>
          <div className="flex items-center gap-2">
            <input
              id="res-phone"
              type="tel"
              inputMode="tel"
              value={phoneVal}
              onChange={(e) =>
                onChange(8, e.target.value.replace(/[^\d+\-\s]/g, ''))
              }
              placeholder="08xx-xxxx-xxxx"
              className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 font-mono text-sm font-semibold text-slate-900 tabular-nums placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handlePhonePrefix('08')}
              className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              08
            </button>
            <button
              type="button"
              onClick={() => handlePhonePrefix('+62')}
              className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              +62
            </button>
          </div>
        </div>

        {/* Cover (Pax) */}
        <div className="sm:col-span-2">
          <label
            htmlFor="res-cover"
            className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-600"
          >
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-sky-600" />
              Cover (Pax)
            </span>
            {coverVal && (
              <span className="font-mono text-[11px] font-bold text-[#1E2A8A] tabular-nums">
                {coverVal} Pax
              </span>
            )}
          </label>
          <div className="relative">
            <input
              id="res-cover"
              type="number"
              min="1"
              inputMode="numeric"
              value={coverVal}
              onChange={(e) => onChange(3, e.target.value.replace(/[^\d]/g, ''))}
              placeholder="0"
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-3 pr-14 pl-4 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs font-bold text-slate-500">
              Pax
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_PAX.map((pax) => {
              const active = coverVal.trim() === pax;
              return (
                <button
                  key={pax}
                  type="button"
                  onClick={() => onChange(3, active ? '' : pax)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pax} Pax
                </button>
              );
            })}
          </div>
        </div>

        {/* Table Multi-Select Merge (T1 - T40, Vip Small, Vip Large) */}
        <div className="sm:col-span-2 rounded-2xl border border-slate-200/80 bg-[#F4F5F9]/60 p-2 sm:p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700">
              <Utensils className="h-3.5 w-3.5 text-sky-600" />
              Nomor Table — Bisa pilih beberapa untuk Merge
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {reservedBlockMap.size > 0 && (
                <span className="text-[11px] font-bold text-amber-700">
                  {reservedBlockMap.size} table terpakai / terkunci
                </span>
              )}
              {selectedTables.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange(1, '')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                >
                  Reset Pilihan
                </button>
              )}
            </div>
          </div>

          {/* Selected / Merged summary bar */}
          <div
            className={`mb-3 flex min-h-[46px] flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 ${
              tableConflicts.length > 0 ? 'border-red-400' : 'border-slate-200'
            }`}
          >
            {selectedTables.length === 0 ? (
              <span className="text-xs font-medium text-slate-400">
                Klik satu atau beberapa table di bawah untuk memilih / merge table…
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedTables.map((tbl) => {
                  const tok = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
                  const isConflictTok = reservedBlockMap.has(tok);
                  return (
                    <button
                      key={`sel-tbl-${tbl}`}
                      type="button"
                      onClick={() => handleToggleTableOption(tbl)}
                      title="Klik untuk melepas table ini"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-extrabold transition-colors ${
                        isConflictTok
                          ? 'border-red-400 bg-red-50 text-red-800 hover:bg-red-100'
                          : 'border-[#1E2A8A]/30 bg-[#EEF2FF] text-[#1E2A8A] hover:bg-indigo-100'
                      }`}
                    >
                      {tbl}
                      <span className="text-[11px] leading-none opacity-70">×</span>
                    </button>
                  );
                })}
              </div>
            )}
            {selectedTables.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedCapacityInfo.hasAny && (
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-extrabold whitespace-nowrap ${
                      selectedCapacityInfo.exceeds
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    Kapasitas: {selectedCapacityInfo.total} pax
                    {selectedCapacityInfo.exceeds
                      ? ` (Tamu ${selectedCapacityInfo.guestPax} pax!)`
                      : ''}
                  </span>
                )}
                <span className="font-mono text-[11px] font-extrabold text-[#1E2A8A] whitespace-nowrap">
                  {selectedTables.length > 1
                    ? `Merge ${selectedTables.length} Table`
                    : selectedTables[0]}
                </span>
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="mb-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-300 bg-white" />
              Tersedia
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1E2A8A]" />
              Dipilih / Merge
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-100" />
              Lunch (Oranye = Merge)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-sky-400 bg-sky-100" />
              Dinner (Biru = Merge)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-purple-500 bg-purple-100" />
              Lunch + Dinner (Meja Sama)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-amber-500 bg-amber-200" />
              Terkunci Check-in (3 jam)
            </span>
          </div>

          {dualSlotTables.length > 0 && (
            <div className="mb-2.5 rounded-xl border border-purple-200 bg-purple-50/75 px-3 py-2 text-[11px] text-purple-950">
              <p className="mb-1 font-extrabold text-purple-900">
                Meja dengan Reservasi Lunch &amp; Dinner (Nama &amp; Status Terpisah)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {dualSlotTables.map(({ table, summary }) => (
                  <div
                    key={`dual-${table}`}
                    className="flex flex-wrap items-center gap-1 rounded-lg border border-purple-300 bg-white px-2 py-1 text-[10px]"
                  >
                    <span className="font-black text-purple-900">{table}:</span>
                    {summary.lunch.map((b, i) => (
                      <span
                        key={`dl-${table}-${i}`}
                        className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-950"
                      >
                        L: {b.guestName} ({b.isMerged ? `Merge ${b.table}` : 'Single'})
                      </span>
                    ))}
                    {summary.dinner.map((b, i) => (
                      <span
                        key={`dd-${table}-${i}`}
                        className="rounded bg-sky-100 px-1.5 py-0.5 font-bold text-sky-950"
                      >
                        D: {b.guestName} ({b.isMerged ? `Merge ${b.table}` : 'Single'})
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Area Filter Bar + Layout/Grid Mode Toggle */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTableAreaFilter('ALL')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                  tableAreaFilter === 'ALL'
                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#6C3BFF]/50'
                }`}
              >
                Semua Area
              </button>
              {TABLE_AREA_OPTIONS.map((areaName) => {
                const active = tableAreaFilter === areaName;
                const count = allTableOptions.filter((t) => {
                  const cfg = getTableConfig(tableCapacityPayload, t);
                  if (cfg.area !== areaName) return false;
                  if (tableViewMode === 'layout') {
                    return isTableVisibleOnLayout(cfg);
                  }
                  return cfg.enabled !== false;
                }).length;
                return (
                  <button
                    key={`res-area-${areaName}`}
                    type="button"
                    onClick={() => setTableAreaFilter(areaName)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                      active
                        ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-[#6C3BFF]/50'
                    }`}
                  >
                    {areaName} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowAddResTable((prev) => {
                    const next = !prev;
                    if (next) {
                      setResNewTableArea(
                        tableAreaFilter === 'ALL' ? 'Lantai 1' : tableAreaFilter,
                      );
                      setResNewTableName('');
                      setResNewTableMsg(null);
                    }
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                  showAddResTable
                    ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500 hover:bg-emerald-100'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Nomor Table</span>
              </button>

              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setTableViewMode('layout')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                    tableViewMode === 'layout'
                      ? 'bg-[#1E2A8A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>Denah Layout</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTableViewMode('grid')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                    tableViewMode === 'grid'
                      ? 'bg-[#1E2A8A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Daftar Grid</span>
                </button>
              </div>
            </div>
          </div>

          {resNewTableMsg && !showAddResTable && (
            <div
              className={`mb-2.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold ${
                resNewTableMsg.kind === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {resNewTableMsg.text}
            </div>
          )}

          {showAddResTable && (
            <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-black text-emerald-900 uppercase">
                  Tambah Nomor Table Baru — {outlet}
                </span>
                <span className="text-[10px] font-semibold text-emerald-800">
                  Kosongkan untuk otomatis &ldquo;{getNextSuggestedTableName(allTableOptions)}&rdquo;
                </span>
              </div>
              {resNewTableMsg?.kind === 'err' && (
                <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700">
                  {resNewTableMsg.text}
                </div>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
                <div>
                  <label className="mb-0.5 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Nomor Table
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={resNewTableName}
                    onChange={(e) => setResNewTableName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddReservasiTableNumber();
                      }
                    }}
                    placeholder={getNextSuggestedTableName(allTableOptions)}
                    className="h-8 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Kapasitas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={resNewTableCap}
                    onChange={(e) => setResNewTableCap(e.target.value)}
                    className="h-8 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Bentuk
                  </label>
                  <select
                    value={resNewTableShape}
                    onChange={(e) => setResNewTableShape(e.target.value as TableShape)}
                    className="h-8 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_SHAPE_OPTIONS.map((opt) => (
                      <option key={`res-ns-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Ukuran
                  </label>
                  <select
                    value={resNewTableSize}
                    onChange={(e) => setResNewTableSize(e.target.value as TableSize)}
                    className="h-8 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_SIZE_OPTIONS.map((opt) => (
                      <option key={`res-nsz-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-extrabold text-emerald-900 uppercase">
                    Area
                  </label>
                  <select
                    value={resNewTableArea}
                    onChange={(e) => setResNewTableArea(e.target.value as TableArea)}
                    className="h-8 w-full rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold text-slate-900 outline-none focus:border-[#6C3BFF]"
                  >
                    {TABLE_AREA_OPTIONS.map((areaName) => (
                      <option key={`res-na-${areaName}`} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddReservasiTableNumber}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-extrabold text-white hover:bg-emerald-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddResTable(false)}
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            </div>
          )}

          {tableViewMode === 'layout' ? (
            <div className="space-y-3">
              {(tableAreaFilter === 'ALL'
                ? TABLE_AREA_OPTIONS
                : [tableAreaFilter]
              ).map((areaName) => {
                const areaTables = allTableOptions.filter((tbl) => {
                  const cfg = getTableConfig(tableCapacityPayload, tbl);
                  if (cfg.area !== areaName) return false;
                  return isTableVisibleOnLayout(cfg);
                }).map((tbl) => {
                  const tok = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
                  const isSelected = selectedTableTokenSet.has(tok);
                  const blockInfo = reservedBlockMap.get(tok);
                  const activeLock = lockedTableMap.get(tok);
                  const slotSummary = tableSlotMap.get(tok);
                  const isBlocked = Boolean(blockInfo) && !isSelected;
                  const isLocked = Boolean(blockInfo?.isCheckinLock || activeLock);
                  const cfg = getTableConfig(tableCapacityPayload, tbl);
                  const slotVis = buildTableSlotVisuals(slotSummary, blockInfo, isLocked);
                  const statusLabel =
                    !isSelected
                      ? slotVis.statusLabel ??
                        (blockInfo
                          ? blockInfo.isCheckinLock
                            ? `Lock ${blockInfo.unlockTimeLabel}`
                            : blockInfo.isMerged
                              ? 'Merged'
                              : 'Terisi'
                          : undefined)
                      : undefined;
                  const slotDetailText =
                    slotVis.tooltipLines.length > 0
                      ? ` | ${slotVis.tooltipLines.join(' · ')}`
                      : '';
                  const titleText = blockInfo?.isCheckinLock
                    ? `${tbl} (${cfg.area}) — Terkunci Check-in s/d ${blockInfo.unlockTimeLabel} (${blockInfo.remainingText} · ${blockInfo.guestName})${slotDetailText}`
                    : blockInfo?.isMerged
                      ? `${tbl} (${cfg.area}) — Terpakai di sesi ini (${blockInfo.table}) oleh ${blockInfo.guestName} · ${blockInfo.waktuDisplay}${slotDetailText}`
                      : blockInfo
                        ? `${tbl} (${cfg.area}) — Sudah dipakai oleh ${blockInfo.guestName} · ${blockInfo.waktuDisplay}${slotDetailText}`
                        : isSelected
                          ? `${tbl} (${cfg.area}) — Dipilih (klik untuk lepas)${slotDetailText}`
                          : `Klik untuk memilih / merge ${tbl} · ${cfg.area}${cfg.capacity > 0 ? ` · ${cfg.capacity} pax` : ''}${slotDetailText}`;

                  return {
                    name: tbl,
                    capacity: cfg.capacity,
                    shape: cfg.shape,
                    sofaSeats: cfg.sofaSeats,
                    chairSeats: cfg.chairSeats,
                    rotation: cfg.rotation,
                    size: cfg.size,
                    x: cfg.x,
                    y: cfg.y,
                    isSelected,
                    isBlocked,
                    isLocked,
                    statusLabel,
                    titleText,
                    customCardCls: !isSelected ? slotVis.customCardCls : undefined,
                    slotBadges: slotVis.slotBadges,
                  };
                });
                const areaElements = (tableCapacityPayload.elements ?? []).filter(
                  (el) => el.area === areaName,
                );

                const areaLayout = tableCapacityPayload.areaLayouts?.[areaName];
                const hasAreaCustom =
                  areaLayout &&
                  (areaLayout.shape !== 'rect' || areaLayout.sections.length > 0);

                if (
                  tableAreaFilter === 'ALL' &&
                  areaTables.length === 0 &&
                  areaElements.length === 0 &&
                  !hasAreaCustom
                ) {
                  return null;
                }

                return (
                  <TableFloorPlan
                    key={`res-plan-${areaName}`}
                    area={areaName}
                    tables={areaTables}
                    elements={areaElements}
                    areaLayout={areaLayout}
                    onSelectTable={handleToggleTableOption}
                  />
                );
              })}
            </div>
          ) : (
          /* Table Selection Grid */
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8">
            {visibleTableOptions.map((tbl) => {
              const tok = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
              const isSelected = selectedTableTokenSet.has(tok);
              const blockInfo = reservedBlockMap.get(tok);
              const activeLock = lockedTableMap.get(tok);
              const slotSummary = tableSlotMap.get(tok);
              const isBlocked = Boolean(blockInfo) && !isSelected;
              const isLocked = Boolean(blockInfo?.isCheckinLock || activeLock);
              const slotVis = buildTableSlotVisuals(slotSummary, blockInfo, isLocked);
              const isVip = tbl.toLowerCase().includes('vip');
              const tblConfig = getTableConfig(tableCapacityPayload, tbl);
              const areaShort =
                tblConfig.area === 'Area Smoking'
                  ? 'Smoking'
                  : tblConfig.area === 'Lantai 2'
                    ? 'Lt. 2'
                    : 'Lt. 1';
              const iconTone = isSelected
                ? blockInfo
                  ? 'blocked'
                  : 'selected'
                : isLocked
                  ? 'locked'
                  : blockInfo
                    ? 'blocked'
                    : isVip
                      ? 'vip'
                      : 'default';

              let btnClass =
                'border-slate-200 bg-white text-slate-800 hover:border-[#6C3BFF] hover:bg-indigo-50/60';
              if (isSelected && blockInfo) {
                btnClass =
                  'border-red-500 bg-red-600 text-white shadow-xs ring-2 ring-red-300';
              } else if (isSelected) {
                btnClass =
                  'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs ring-2 ring-indigo-300';
              } else if (slotVis.customCardCls) {
                btnClass = `${slotVis.customCardCls} ${isBlocked ? 'cursor-not-allowed opacity-90' : 'hover:ring-2 hover:ring-[#6C3BFF]/40'}`;
              } else if (isLocked) {
                btnClass =
                  'cursor-not-allowed border-amber-300 bg-amber-100 text-amber-900 opacity-85';
              } else if (blockInfo) {
                btnClass =
                  'cursor-not-allowed border-red-200 bg-red-100 text-red-800 opacity-85';
              }

              const slotDetailText =
                slotVis.tooltipLines.length > 0
                  ? ` | ${slotVis.tooltipLines.join(' · ')}`
                  : '';
              const titleText = blockInfo?.isCheckinLock
                ? `${tbl} (${tblConfig.area}) — Terkunci Check-in s/d ${blockInfo.unlockTimeLabel} (${blockInfo.remainingText} · ${blockInfo.guestName})${slotDetailText}`
                : blockInfo?.isMerged
                  ? `${tbl} (${tblConfig.area}) — Terpakai di sesi ini (${blockInfo.table}) oleh ${blockInfo.guestName} · ${blockInfo.waktuDisplay}${slotDetailText}`
                  : blockInfo
                    ? `${tbl} (${tblConfig.area}) — Sudah dipakai oleh ${blockInfo.guestName} · ${blockInfo.waktuDisplay}${slotDetailText}`
                    : isSelected
                      ? `${tbl} (${tblConfig.area}) — Dipilih (klik untuk lepas)${slotDetailText}`
                      : `Klik untuk memilih / merge ${tbl} · ${tblConfig.area}${tblConfig.capacity > 0 ? ` · ${tblConfig.capacity} pax` : ''}${slotDetailText}`;

              return (
                <button
                  key={tbl}
                  type="button"
                  disabled={isBlocked}
                  aria-pressed={isSelected}
                  title={titleText}
                  onClick={() => handleToggleTableOption(tbl)}
                  className={`flex min-h-[76px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                    isVip ? 'col-span-2 sm:col-span-2' : ''
                  } ${btnClass}`}
                >
                  {tblConfig.capacity > 0 && (
                    <TableShapeIcon
                      shape={tblConfig.shape}
                      capacity={tblConfig.capacity}
                      sofaSeats={tblConfig.sofaSeats}
                      chairSeats={tblConfig.chairSeats}
                      size="sm"
                      tone={iconTone}
                    />
                  )}
                  <span className="leading-tight whitespace-nowrap">{tbl}</span>
                  {slotVis.statusLabel && !isSelected ? (
                    <span className="max-w-full truncate text-[8px] font-bold opacity-90">
                      {slotVis.statusLabel}
                    </span>
                  ) : blockInfo && !isSelected ? (
                    <span className="max-w-full truncate text-[8px] font-bold opacity-90">
                      {blockInfo.isCheckinLock
                        ? `Lock ${blockInfo.unlockTimeLabel}`
                        : blockInfo.isMerged
                          ? 'Merged'
                          : 'Terisi'}
                    </span>
                  ) : (
                    <span
                      className={`text-[9px] font-bold tabular-nums leading-tight ${
                        isSelected ? 'text-indigo-100' : 'text-slate-500'
                      }`}
                    >
                      {tblConfig.capacity > 0 ? `${tblConfig.capacity} pax` : ''}
                      {tableAreaFilter === 'ALL'
                        ? tblConfig.capacity > 0
                          ? ` · ${areaShort}`
                          : areaShort
                        : ''}
                    </span>
                  )}
                  {slotVis.slotBadges && slotVis.slotBadges.length > 0 && (
                    <div className="mt-0.5 flex w-full flex-col gap-0.5">
                      {slotVis.slotBadges.map((b, bIdx) => (
                        <span
                          key={`grid-${tbl}-${b.slot}-${bIdx}`}
                          className={`truncate rounded px-1 py-px text-center text-[7.5px] leading-tight font-bold whitespace-nowrap ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : b.slot === 'L'
                                ? 'bg-amber-200/95 text-amber-950'
                                : b.slot === 'D'
                                  ? 'bg-sky-200/95 text-sky-950'
                                  : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {b.slot}: {b.label}
                          {b.isMerged ? ' (Mrg)' : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          )}
          {tableViewMode === 'grid' && visibleTableOptions.length === 0 && (
            <p className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 text-center text-xs font-semibold text-slate-500">
              Belum ada meja pada area <strong>{tableAreaFilter}</strong>. Atur pembagian area meja di Menu Regional.
            </p>
          )}

          {lockedTableMap.size > 0 && (
            <p className="mt-2 text-[11px] text-amber-800">
              Table yang sedang dipakai tamu Check-in terkunci otomatis selama 3 jam dan akan terbuka kembali setelah 3 jam.
            </p>
          )}
        </div>

        {/* Waktu Reservasi */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
              <Clock className="h-3.5 w-3.5 text-sky-600" />
              Waktu Reservasi
            </span>
            {(waktuVal || jamVal) && (
              <span className="font-mono text-[11px] font-bold text-[#1E2A8A] tabular-nums">
                {formatWaktuReservasiDisplay(waktuVal, jamVal)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                onChange(2, isLunch ? '' : RESERVASI_WAKTU_LUNCH)
              }
              aria-pressed={isLunch}
              className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors ${
                isLunch
                  ? 'border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-400/50'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="text-xs font-extrabold">Lunch</span>
              <span className="font-mono text-[10px] font-medium text-slate-500 tabular-nums">
                Acuan 10.00 - 15.59
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChange(2, isDinner ? '' : RESERVASI_WAKTU_DINNER)
              }
              aria-pressed={isDinner}
              className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors ${
                isDinner
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-500/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="text-xs font-extrabold">Dinner</span>
              <span className="font-mono text-[10px] font-medium text-slate-500 tabular-nums">
                Acuan 16.00 - 22.00
              </span>
            </button>
          </div>

          <div className="mt-2.5 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="res-jam"
                className="text-[11px] font-semibold text-slate-500 whitespace-nowrap"
              >
                Jam Spesifik (24 Jam):
              </label>
              <input
                id="res-jam"
                type="text"
                inputMode="decimal"
                maxLength={5}
                value={jamVal}
                onChange={(e) => handleJamTextChange(e.target.value)}
                onBlur={() => {
                  if (parsedJam.valid && jamVal !== parsedJam.formatted) {
                    applyTimeAndClassify(parsedJam.formatted);
                  }
                }}
                placeholder="00.01 - 23.59"
                className={`min-h-[38px] w-[112px] rounded-lg border bg-white px-2.5 py-1 text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:outline-none ${
                  isJamInvalid
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-200 focus:border-[#6C3BFF]'
                }`}
              />
              <div className="flex items-center gap-1">
                <select
                  aria-label="Pilih Jam (00-23)"
                  value={jamSelectHour}
                  onChange={(e) =>
                    handleJamSelectChange(e.target.value, jamSelectMin)
                  }
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-800 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
                >
                  <option value="">Jam</option>
                  {Array.from({ length: 24 }, (_, h) => {
                    const hh = String(h).padStart(2, '0');
                    return (
                      <option key={`hr-${hh}`} value={hh}>
                        {hh}
                      </option>
                    );
                  })}
                </select>
                <span className="font-mono text-xs font-bold text-slate-500">.</span>
                <select
                  aria-label="Pilih Menit (00-59)"
                  value={jamSelectMin}
                  onChange={(e) =>
                    handleJamSelectChange(jamSelectHour, e.target.value)
                  }
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-800 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
                >
                  <option value="">Menit</option>
                  {Array.from({ length: 60 }, (_, m) => {
                    const mm = String(m).padStart(2, '0');
                    const disabled = jamSelectHour === '00' && mm === '00';
                    return (
                      <option key={`min-${mm}`} value={mm} disabled={disabled}>
                        {mm}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            {isJamInvalid ? (
              <p className="text-[11px] font-semibold text-red-600">
                Gunakan format 24 jam antara 00.01 - 23.59 (tanpa AM/PM).
              </p>
            ) : waktuKind !== 'other' ? (
              <p className="text-[11px] text-slate-500">
                Ditampilkan:{' '}
                <span className="font-bold text-slate-800">
                  {formatWaktuReservasiDisplay(waktuVal, jamVal)}
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-400">
                Format 24 jam: 00.01 - 23.59 (tanpa AM/PM)
              </p>
            )}
          </div>
        </div>

        {/* Area (Lantai 1 / Lantai 2 / Area Smoking / Non Smoking) */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5">
          <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
            <MapPin className="h-3.5 w-3.5 text-sky-600" />
            Area
          </span>
          <div className="grid grid-cols-2 gap-2">
            {TABLE_AREA_OPTIONS.map((areaName) => {
              const isActive =
                areaVal.trim().toLowerCase() === areaName.toLowerCase();
              const isSmokeArea = areaName === 'Area Smoking';
              return (
                <button
                  key={areaName}
                  type="button"
                  onClick={() => onChange(4, isActive ? '' : areaName)}
                  aria-pressed={isActive}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                    isActive
                      ? isSmokeArea
                        ? 'border-orange-500 bg-orange-50 text-orange-950 ring-2 ring-orange-400/50'
                        : 'border-[#1E2A8A] bg-[#EEF2FF] text-[#1E2A8A] ring-2 ring-indigo-300/60'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {areaName}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onChange(4, isNonSmoking ? '' : 'Non Smoking')}
              aria-pressed={isNonSmoking}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                isNonSmoking
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Non Smoking
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Area terpilih:{' '}
            <span className="font-bold text-slate-800">
              {areaVal.trim() || '-'}
            </span>
          </p>
        </div>

        {/* Pilihan Menu */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5 sm:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
              <UtensilsCrossed className="h-3.5 w-3.5 text-sky-600" />
              Pilihan Menu
            </span>
            <span className="text-[11px] font-bold text-slate-700">
              {pilihanMenuVal.trim() || '-'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                onChange(9, isMenuOts ? '' : RESERVASI_MENU_OTS)
              }
              aria-pressed={isMenuOts}
              className={`min-h-[46px] rounded-xl border px-4 py-2 text-xs font-extrabold transition-colors ${
                isMenuOts
                  ? 'border-sky-600 bg-sky-50 text-sky-950 ring-2 ring-sky-400/50'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              On the spot
            </button>

            <button
              type="button"
              onClick={() =>
                onChange(9, isMenuAwal ? '' : RESERVASI_MENU_AWAL)
              }
              aria-pressed={isMenuAwal}
              className={`min-h-[46px] rounded-xl border px-4 py-2 text-xs font-extrabold transition-colors ${
                isMenuAwal
                  ? 'border-[#6C3BFF] bg-[#EEF2FF] text-[#1E2A8A] ring-2 ring-[#6C3BFF]/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Menu di awal
            </button>
          </div>
        </div>

        {/* Kategori Reservasi (Sales Manager / Regular) */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5 sm:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
              <UserCheck className="h-3.5 w-3.5 text-sky-600" />
              Kategori Reservasi
            </span>
            <span className="text-[11px] font-bold text-slate-700">
              {kategoriVal.trim() || '-'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                onChange(13, isSalesManager ? '' : RESERVASI_KATEGORI_SALES)
              }
              aria-pressed={isSalesManager}
              className={`min-h-[46px] rounded-xl border px-4 py-2 text-xs font-extrabold transition-colors ${
                isSalesManager
                  ? 'border-[#6C3BFF] bg-[#EEF2FF] text-[#1E2A8A] ring-2 ring-[#6C3BFF]/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Sales Manager
            </button>

            <button
              type="button"
              onClick={() =>
                onChange(13, isRegular ? '' : RESERVASI_KATEGORI_REGULAR)
              }
              aria-pressed={isRegular}
              className={`min-h-[46px] rounded-xl border px-4 py-2 text-xs font-extrabold transition-colors ${
                isRegular
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Regular
            </button>
          </div>
        </div>

        {/* Penerima Reservasi (Staff Man Power) */}
        <div className="sm:col-span-2">
          <label
            htmlFor="res-penerima"
            className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-600"
          >
            <span className="flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-sky-600" />
              Penerima Reservasi
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              Sumber: Man Power {outlet ? `(${outlet})` : 'Outlet'}
            </span>
          </label>
          <select
            id="res-penerima"
            value={penerimaVal}
            onChange={(e) => onChange(6, e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          >
            <option value="">-- Pilih Staff Man Power --</option>
            {!hasCurrentPenerimaInList && penerimaVal.trim() && (
              <option value={penerimaVal}>{penerimaVal}</option>
            )}
            {groupedStaff.map(([dept, list]) => (
              <optgroup key={dept} label={dept}>
                {list.map((staff) => (
                  <option key={`${dept}-${staff.name}`} value={staff.name}>
                    {staff.name}
                    {staff.role ? ` — ${staff.role}` : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Guest Request */}
        <div className="sm:col-span-2">
          <label
            htmlFor="res-request"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-sky-600" />
            Guest Request
          </label>
          <textarea
            id="res-request"
            rows={2}
            value={guestRequestVal}
            onChange={(e) => onChange(5, e.target.value)}
            placeholder="Catatan permintaan tamu (contoh: Birthday cake, Baby chair, Window seat)"
            className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_REQUESTS.map((tag) => {
              const active = guestRequestVal
                .toLowerCase()
                .includes(tag.toLowerCase());
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleToggleRequestTag(tag)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  + {tag}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
