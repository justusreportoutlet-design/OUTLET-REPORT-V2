import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Braces,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  Loader2,
  MapPin,
  MessageSquareText,
  Phone,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import type { SubmissionRecord } from '../types/report';
import { loadAllSubmissions, parseNumericInput } from '../utils/analytics';
import {
  createReservasiJsonTemplate,
  extractJsonFromModelText,
  normalizeReservasiJsonInput,
  type ExtractedReservasiPayload,
} from '../utils/reservasiJson';
import {
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from './ManpowerTableSection';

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

function extractTableTokens(rawTable: string): string[] {
  return rawTable
    .split(/[,/&+]+/)
    .map((part) => {
      const cleaned = part.trim().toLowerCase().replace(/\s+/g, '');
      const m = /^table(\d+)$/.exec(cleaned);
      return m ? `t${m[1]}` : cleaned;
    })
    .filter(Boolean);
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
  unlockTimeLabel?: string;
  remainingText?: string;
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
  const targetSlot = classifyWaktuReservasi(params.waktu, params.jam);
  const targetWaktuClean = params.waktu.trim().toLowerCase();
  const targetJam = (params.jam ?? '').trim();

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
        unlockTimeLabel: format24hFromEpoch(unlockAtMs),
        remainingText: formatLockRemaining(unlockAtMs - nowMs),
      });
      continue;
    }

    if (targetSlot === 'other' && !targetWaktuClean && !targetJam) continue;

    const recSlot = classifyWaktuReservasi(recWaktu, recJam);
    let sameWaktu = false;
    if (targetSlot !== 'other' && recSlot !== 'other') {
      sameWaktu = targetSlot === recSlot;
    } else if (targetJam && recJam) {
      sameWaktu = targetJam === recJam;
    } else if (targetWaktuClean && recWaktu.toLowerCase()) {
      sameWaktu = targetWaktuClean === recWaktu.toLowerCase();
    }

    if (sameWaktu) {
      matches.push({
        record: r,
        guestName: (vals[0] ?? '').trim() || 'Tamu',
        table: recTable,
        waktuDisplay: formatWaktuReservasiDisplay(recWaktu, recJam),
        pax: parseNumericInput(vals[3]),
        staff: (vals[6] ?? r.submittedByName ?? '').trim() || '-',
      });
    }
  }
  return matches;
}

async function prepareImageForUpload(
  file: File,
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat pratinjau foto.'));
      el.src = objectUrl;
    });
    const maxDim = 2000;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Fill white background so transparent PNG screenshots remain crisp when encoded to JPEG
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const base64 = dataUrl.split(',')[1] ?? '';
      if (base64) {
        return { base64, mimeType: 'image/jpeg', previewUrl: objectUrl };
      }
    }
  } catch {
    // Fallback to raw FileReader below
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const mimeMatch = /^data:([^;]+)/.exec(header);
  return {
    base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
    mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
    previewUrl: objectUrl,
  };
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoFileName, setPhotoFileName] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [autoFilledLabels, setAutoFilledLabels] = useState<string[]>([]);
  const [autoFillInfoMsg, setAutoFillInfoMsg] = useState<string | null>(null);
  const [lockedTableSkipNote, setLockedTableSkipNote] = useState<string | null>(null);
  const [showJsonPanel, setShowJsonPanel] = useState(false);
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(createReservasiJsonTemplate(date), null, 2),
  );
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonCopied, setJsonCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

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

  const dateFormatted = useMemo(() => formatReservasiDateLabel(date), [date]);
  const waktuKind = classifyWaktuReservasi(waktuVal, jamVal);
  const isLunch = waktuVal.toLowerCase().includes('lunch');
  const isDinner = waktuVal.toLowerCase().includes('dinner');
  const areaLower = areaVal.trim().toLowerCase();
  const isNonSmoking = areaLower.includes('non');
  const isSmoking = areaLower !== '' && !isNonSmoking && areaLower.includes('smoking');
  const isMenuOts = pilihanMenuVal.trim().toLowerCase() === 'on the spot';
  const isMenuAwal = pilihanMenuVal.trim().toLowerCase() === 'menu di awal';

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

  const hasCurrentTableInOptions = useMemo(() => {
    if (!tableVal.trim()) return true;
    return RESERVASI_TABLE_OPTIONS.some(
      (opt) => opt.toLowerCase() === tableVal.trim().toLowerCase(),
    );
  }, [tableVal]);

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

  const handleClearPhoto = () => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoPreviewUrl(null);
    setPhotoFileName('');
    setPhotoError(null);
    setAutoFilledLabels([]);
    setAutoFillInfoMsg(null);
    setLockedTableSkipNote(null);
  };

  const applyExtractedPayloadToForm = (
    d: ExtractedReservasiPayload,
    options: { replaceEmpty: boolean; emptyMsg: string },
  ) => {
    const updates: Record<number, string> = options.replaceEmpty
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
        }
      : {};
    const filled: string[] = [];
    const targetDate = d.tanggal?.trim() || date;

    if (d.tanggal?.trim()) {
      filled.push(`Tanggal (${d.tanggal.trim()})`);
    }
    if (d.namaTamu?.trim()) {
      updates[0] = d.namaTamu.trim();
      filled.push('Nama Tamu');
    }
    if (d.nomorTelepon?.trim()) {
      updates[8] = d.nomorTelepon.trim();
      filled.push('No. Telepon');
    }
    if (d.coverPax?.trim()) {
      updates[3] = d.coverPax.trim();
      filled.push(`Cover (${d.coverPax.trim()} Pax)`);
    }

    const parsedPhotoJam = parse24hTime(d.jam);
    if (parsedPhotoJam.valid) {
      updates[7] = parsedPhotoJam.formatted;
      filled.push(`Jam (${parsedPhotoJam.formatted})`);
      if (parsedPhotoJam.hh >= 10 && parsedPhotoJam.hh <= 15) {
        updates[2] = RESERVASI_WAKTU_LUNCH;
      } else if (parsedPhotoJam.hh >= 16 && parsedPhotoJam.hh <= 23) {
        updates[2] = RESERVASI_WAKTU_DINNER;
      }
    }
    if (!updates[2] && d.waktu?.trim()) {
      updates[2] = d.waktu.trim();
    }
    if (updates[2]) {
      filled.push(`Waktu (${updates[2]})`);
    }

    setLockedTableSkipNote(null);
    if (d.table?.trim()) {
      const freshLocks = getActiveCheckinTableLocks({
        records: allRecords,
        outlet,
        date: targetDate,
        nowMs: Date.now(),
        excludeTs: editingRecord?.ts,
        excludeId: editingRecord?.id,
      });
      const tok = extractTableTokens(d.table)[0] ?? d.table.trim().toLowerCase();
      const lockInfo = freshLocks.get(tok);
      if (lockInfo) {
        setLockedTableSkipNote(
          `Table ${d.table.trim()} sedang terkunci Check-in 3 jam s/d ${lockInfo.unlockTimeLabel} (${lockInfo.guestName}), silakan pilih table lain.`,
        );
      } else {
        updates[1] = d.table.trim();
        filled.push(`Table (${d.table.trim()})`);
      }
    }

    if (d.area?.trim()) {
      updates[4] = d.area.trim();
      filled.push(`Area (${d.area.trim()})`);
    }
    if (d.pilihanMenu?.trim()) {
      updates[9] = d.pilihanMenu.trim();
      filled.push(`Menu (${d.pilihanMenu.trim()})`);
    }
    if (d.penerimaReservasi?.trim()) {
      updates[6] = d.penerimaReservasi.trim();
      filled.push(`Penerima (${d.penerimaReservasi.trim()})`);
    }
    if (d.guestRequest?.trim()) {
      updates[5] = d.guestRequest.trim();
      filled.push('Guest Request');
    }

    if (onAutoFill) {
      onAutoFill({
        date: d.tanggal?.trim() || undefined,
        updates,
        replaceEmpty: options.replaceEmpty,
      });
    } else {
      for (const [k, v] of Object.entries(updates)) {
        if (options.replaceEmpty || v.trim() !== '') {
          onChange(Number(k), v);
        }
      }
    }

    setJsonText(JSON.stringify(d, null, 2));
    setJsonError(null);
    setAutoFilledLabels(filled);
    setAutoFillInfoMsg(filled.length === 0 ? options.emptyMsg : null);
  };

  const buildCurrentFormJson = (): ExtractedReservasiPayload => ({
    tanggal: date,
    namaTamu: nama.trim(),
    nomorTelepon: phoneVal.trim(),
    coverPax: coverVal.trim(),
    table: tableVal.trim(),
    jam: jamVal.trim(),
    waktu: isLunch ? 'Lunch' : isDinner ? 'Dinner' : '',
    area: isSmoking ? 'Smoking' : isNonSmoking ? 'Non Smoking' : '',
    pilihanMenu: isMenuOts ? 'On the spot' : isMenuAwal ? 'Menu di awal' : '',
    penerimaReservasi: penerimaVal.trim(),
    guestRequest: guestRequestVal.trim(),
  });

  const handleLoadJsonFromForm = () => {
    setJsonText(JSON.stringify(buildCurrentFormJson(), null, 2));
    setJsonError(null);
  };

  const handleLoadJsonTemplate = () => {
    setJsonText(JSON.stringify(createReservasiJsonTemplate(date), null, 2));
    setJsonError(null);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setJsonCopied(true);
      window.setTimeout(() => setJsonCopied(false), 1800);
    } catch {
      setJsonError('Gagal menyalin JSON ke clipboard.');
    }
  };

  const handleApplyJsonToForm = () => {
    const parsedObj = extractJsonFromModelText(jsonText);
    if (!parsedObj) {
      setJsonError(
        'Format JSON tidak valid. Pastikan tanda kurung kurawal { ... } dan tanda kutip "..." sudah benar.',
      );
      return;
    }
    const normalized = normalizeReservasiJsonInput(parsedObj, {
      referenceDateISO: date,
      staffOptions: staffOptions.map((s) => s.name),
    });
    setPhotoError(null);
    applyExtractedPayloadToForm(normalized, {
      replaceEmpty: true,
      emptyMsg: 'JSON valid, namun semua nilainya masih kosong.',
    });
  };

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImageByType = !file.type || file.type.startsWith('image/');
    const isImageByName = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(
      file.name,
    );
    if (!isImageByType && !isImageByName) {
      setPhotoError('Pilih file gambar/foto yang valid (JPG, PNG, WEBP).');
      return;
    }

    setPhotoError(null);
    setJsonError(null);
    setAutoFilledLabels([]);
    setAutoFillInfoMsg(null);
    setLockedTableSkipNote(null);
    setUploadingPhoto(true);

    try {
      const prepared = await prepareImageForUpload(file);
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
      setPhotoPreviewUrl(prepared.previewUrl);
      setPhotoFileName(file.name);

      const response = await fetch('/api/reservasi/extract-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
          currentDate: date,
          outlet,
          staffOptions: staffOptions.map((s) => s.name),
        }),
      });

      const responseText = await response.text();
      let payload: { data?: Record<string, unknown>; error?: string } = {};
      try {
        payload = JSON.parse(responseText) as {
          data?: Record<string, unknown>;
          error?: string;
        };
      } catch {
        throw new Error(
          response.ok
            ? 'Respons server bukan format JSON yang valid.'
            : `Gagal menghubungi pembaca foto (${response.status}).`,
        );
      }

      if (!response.ok || !payload.data) {
        throw new Error(payload.error || 'Gagal mengekstrak data dari foto.');
      }

      const normalized = normalizeReservasiJsonInput(payload.data, {
        referenceDateISO: date,
        staffOptions: staffOptions.map((s) => s.name),
      });

      applyExtractedPayloadToForm(normalized, {
        replaceEmpty: false,
        emptyMsg:
          'Foto terbaca menjadi JSON, namun tidak ditemukan detail reservasi yang jelas. Silakan lengkapi JSON/form atau unggah foto lain.',
      });
      setShowJsonPanel(true);
    } catch (err: unknown) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal membaca foto reservasi.',
      );
    } finally {
      setUploadingPhoto(false);
    }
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

      {/* Upload Foto Reservasi -> Auto Isi Data */}
      <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-[#EEF2FF]/70 via-white to-sky-50/60 p-4 shadow-2xs">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoSelected}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoSelected}
          className="hidden"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#6C3BFF] text-white shadow-xs">
              {uploadingPhoto ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ImagePlus className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                Upload Foto Reservasi (Auto Isi Data)
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Unggah foto catatan booking atau screenshot chat WA — data langsung terisi otomatis sesuai kategorinya.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#5B2BE8] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
            >
              {uploadingPhoto ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploadingPhoto ? 'Membaca Foto...' : 'Upload Foto'}
            </button>
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
            >
              <Camera className="h-4 w-4" />
              Kamera
            </button>
            <button
              type="button"
              onClick={() => setShowJsonPanel((prev) => !prev)}
              aria-expanded={showJsonPanel}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                showJsonPanel
                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                  : 'border-indigo-200 bg-white text-[#1E2A8A] hover:bg-indigo-50'
              }`}
            >
              <Braces className="h-4 w-4" />
              Data JSON
            </button>
            {photoPreviewUrl && !uploadingPhoto && (
              <button
                type="button"
                onClick={handleClearPhoto}
                aria-label="Hapus foto pratinjau"
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {(photoPreviewUrl || photoError || autoFilledLabels.length > 0 || autoFillInfoMsg || lockedTableSkipNote) && (
          <div className="mt-3 flex flex-col gap-2.5 border-t border-indigo-100 pt-3 sm:flex-row sm:items-start">
            {photoPreviewUrl && (
              <div className="flex items-center gap-2.5 shrink-0">
                <img
                  src={photoPreviewUrl}
                  alt={photoFileName || 'Foto reservasi'}
                  className="h-16 w-16 rounded-xl border border-slate-200 object-cover shadow-2xs"
                />
                <div className="max-w-[140px] sm:hidden">
                  <p className="truncate text-[11px] font-semibold text-slate-700">
                    {photoFileName}
                  </p>
                </div>
              </div>
            )}

            <div className="flex-1 space-y-1.5 text-xs">
              {photoFileName && (
                <p className="hidden text-[11px] font-semibold text-slate-500 sm:block">
                  File: {photoFileName}
                </p>
              )}

              {photoError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                >
                  {photoError}
                </div>
              )}

              {autoFilledLabels.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-emerald-950">
                  <p className="flex items-center gap-1.5 font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    Auto-isi berhasil ({autoFilledLabels.length} kategori):
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-emerald-800">
                    {autoFilledLabels.join(' · ')}
                  </p>
                </div>
              )}

              {autoFillInfoMsg && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                  {autoFillInfoMsg}
                </p>
              )}

              {lockedTableSkipNote && (
                <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
                  {lockedTableSkipNote}
                </p>
              )}
            </div>
          </div>
        )}

        {showJsonPanel && (
          <div className="mt-3 space-y-2.5 border-t border-indigo-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Braces className="h-4 w-4 text-[#6C3BFF]" />
                <span className="text-xs font-extrabold text-[#1E2A8A]">
                  JSON Hasil Foto / Kamera &amp; Mapping Form
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLoadJsonFromForm}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Ambil dari Form
                </button>
                <button
                  type="button"
                  onClick={handleLoadJsonTemplate}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Template JSON
                </button>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] transition-colors hover:bg-indigo-50"
                >
                  {jsonCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {jsonCopied ? 'Tersalin' : 'Salin JSON'}
                </button>
              </div>
            </div>

            <textarea
              aria-label="Data JSON Reservasi"
              rows={9}
              spellCheck={false}
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                if (jsonError) setJsonError(null);
              }}
              className="w-full rounded-xl border border-indigo-200 bg-slate-900 p-3 font-mono text-xs leading-relaxed text-emerald-300 focus:border-[#6C3BFF] focus:outline-none"
            />

            {jsonError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
              >
                {jsonError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Foto dari upload maupun kamera otomatis dikonversi ke JSON di atas, atau tempel/edit JSON lalu terapkan ke form.
              </p>
              <button
                type="button"
                onClick={handleApplyJsonToForm}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#17206B]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Terapkan JSON ke Form
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Conflict Alert */}
      {tableConflicts.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-red-950"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="text-xs leading-relaxed">
            <p className="font-extrabold text-red-900">
              {tableConflicts.some((c) => c.isCheckinLock)
                ? `Table ${tableVal.trim()} sedang terkunci selama 3 jam setelah tamu Check in!`
                : `Peringatan: Table ${tableVal.trim()} sudah direservasi di waktu yang sama!`}
            </p>
            <ul className="mt-1 space-y-0.5 font-medium text-red-800">
              {tableConflicts.map((c, idx) => (
                <li key={`conflict-${c.record.ts}-${idx}`}>
                  · {c.guestName} ({c.pax} Pax) · Table {c.table} · {c.waktuDisplay}
                  {c.isCheckinLock
                    ? ` — Terkunci s/d ${c.unlockTimeLabel} (sisa ${c.remainingText})`
                    : ` · Penerima: ${c.staff}`}
                </li>
              ))}
            </ul>
          </div>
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

        {/* Table Dropdown (T1 - T40, Vip Small, Vip Large) */}
        <div className="sm:col-span-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="res-table"
              className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600"
            >
              <Utensils className="h-3.5 w-3.5 text-sky-600" />
              Nomor Table (T1 - T40, Vip Small, Vip Large)
            </label>
            {lockedTableMap.size > 0 && (
              <span className="text-[11px] font-bold text-amber-700">
                {lockedTableMap.size} table terkunci Check-in (3 jam)
              </span>
            )}
          </div>
          <select
            id="res-table"
            value={tableVal}
            onChange={(e) => onChange(1, e.target.value)}
            className={`min-h-[46px] w-full rounded-xl border px-4 py-3 text-sm font-semibold text-slate-900 transition-colors focus:bg-white focus:outline-none ${
              tableConflicts.length > 0
                ? 'border-red-400 bg-red-50/40 focus:border-red-500'
                : 'border-slate-200 bg-[#F4F5F9] focus:border-[#6C3BFF]'
            }`}
          >
            <option value="">-- Pilih Nomor Table --</option>
            {!hasCurrentTableInOptions && tableVal.trim() && (
              <option value={tableVal}>{tableVal}</option>
            )}
            {RESERVASI_TABLE_OPTIONS.map((tbl) => {
              const token = extractTableTokens(tbl)[0] ?? tbl.toLowerCase();
              const activeLock = lockedTableMap.get(token);
              return (
                <option
                  key={tbl}
                  value={tbl}
                  disabled={Boolean(activeLock)}
                >
                  {activeLock
                    ? `${tbl} — Terkunci Check-in s/d ${activeLock.unlockTimeLabel} (${activeLock.remainingText} · ${activeLock.guestName})`
                    : tbl}
                </option>
              );
            })}
          </select>
          {lockedTableMap.size > 0 && (
            <p className="mt-1.5 text-[11px] text-slate-500">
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

        {/* Area (Smoking / Non Smoking) */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5">
          <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
            <MapPin className="h-3.5 w-3.5 text-sky-600" />
            Area
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange(4, isSmoking ? '' : 'Smoking')}
              aria-pressed={isSmoking}
              className={`min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                isSmoking
                  ? 'border-orange-500 bg-orange-50 text-orange-950 ring-2 ring-orange-400/50'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Smoking
            </button>

            <button
              type="button"
              onClick={() => onChange(4, isNonSmoking ? '' : 'Non Smoking')}
              aria-pressed={isNonSmoking}
              className={`min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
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
