export interface ExtractedReservasiPayload {
  tanggal: string;
  namaTamu: string;
  nomorTelepon: string;
  coverPax: string;
  table: string;
  jam: string;
  waktu: '' | 'Lunch' | 'Dinner';
  area: '' | 'Smoking' | 'Non Smoking';
  pilihanMenu: '' | 'On the spot' | 'Menu di awal';
  kategoriReservasi: '' | 'Sales Manager' | 'Regular';
  penerimaReservasi: string;
  guestRequest: string;
}

export const VALID_RESERVASI_TABLES: string[] = [
  ...Array.from({ length: 40 }, (_, i) => `T${i + 1}`),
  'Vip Small',
  'Vip Large',
];

export const RESERVASI_JSON_SCHEMA = {
  type: 'object',
  properties: {
    tanggal: {
      type: 'string',
      description:
        'Tanggal reservasi format YYYY-MM-DD (konversi hari ini / besok / tanggal Indonesia ke YYYY-MM-DD). Kosongkan "" jika tidak ada.',
    },
    namaTamu: {
      type: 'string',
      description:
        'Nama tamu atau pemesan bersih tanpa label seperti "Nama:" atau "An.".',
    },
    nomorTelepon: {
      type: 'string',
      description: 'Nomor telepon / HP / WhatsApp pemesan.',
    },
    coverPax: {
      type: 'string',
      description: 'Jumlah tamu / pax berupa angka bulat saja, contoh "6".',
    },
    table: {
      type: 'string',
      description:
        'Nomor table dari pilihan valid: T1 sampai T40, "Vip Small", atau "Vip Large". Kosongkan "" jika tidak disebutkan.',
    },
    jam: {
      type: 'string',
      description:
        'Jam kedatangan format 24 jam HH.MM antara 00.01 - 23.59 (tanpa AM/PM, misal "15.00" atau "19.30").',
    },
    waktu: {
      type: 'string',
      description:
        '"Lunch" (jam 10.00-15.59 atau tertulis Lunch/Siang), "Dinner" (jam 16.00-23.59 atau tertulis Dinner/Malam), atau "".',
    },
    area: {
      type: 'string',
      description: '"Smoking", "Non Smoking", atau "".',
    },
    pilihanMenu: {
      type: 'string',
      description: '"On the spot", "Menu di awal", atau "".',
    },
    kategoriReservasi: {
      type: 'string',
      description: '"Sales Manager", "Regular", atau "".',
    },
    penerimaReservasi: {
      type: 'string',
      description: 'Nama staff penerima reservasi / PIC jika tertulis, atau "".',
    },
    guestRequest: {
      type: 'string',
      description: 'Catatan atau permintaan khusus tamu, atau "".',
    },
  },
  required: [
    'tanggal',
    'namaTamu',
    'nomorTelepon',
    'coverPax',
    'table',
    'jam',
    'waktu',
    'area',
    'pilihanMenu',
    'kategoriReservasi',
    'penerimaReservasi',
    'guestRequest',
  ],
} as const;

export const RESERVASI_BATCH_JSON_SCHEMA = {
  type: 'object',
  properties: {
    ocrText: {
      type: 'string',
      description:
        'Transkrip lengkap seluruh teks hasil OCR yang terbaca verbatim dari foto, kamera, atau PDF sebelum dipetakan ke kategori.',
    },
    summary: {
      type: 'string',
      description:
        'Ringkasan singkat Bahasa Indonesia mengenai jumlah dan daftar data reservasi yang berhasil dibaca OCR.',
    },
    reservations: {
      type: 'array',
      description:
        'Daftar semua reservasi yang ditemukan dari foto, kamera, PDF, atau teks/chat WhatsApp.',
      items: RESERVASI_JSON_SCHEMA,
    },
  },
  required: ['ocrText', 'summary', 'reservations'],
} as const;

export function createReservasiJsonTemplate(
  defaultDate = '',
): ExtractedReservasiPayload {
  return {
    tanggal: defaultDate,
    namaTamu: '',
    nomorTelepon: '',
    coverPax: '',
    table: '',
    jam: '',
    waktu: '',
    area: '',
    pilihanMenu: '',
    kategoriReservasi: '',
    penerimaReservasi: '',
    guestRequest: '',
  };
}

export function normalizeTableChoice(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');

  if (lower.includes('vip')) {
    if (
      lower.includes('small') ||
      lower.includes('kecil') ||
      /\bvip\s*s\b/.test(lower)
    ) {
      return 'Vip Small';
    }
    if (
      lower.includes('large') ||
      lower.includes('besar') ||
      lower.includes('big') ||
      /\bvip\s*l\b/.test(lower)
    ) {
      return 'Vip Large';
    }
  }

  const exact = VALID_RESERVASI_TABLES.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;

  // Require explicit table/meja/t prefix OR standalone 1-2 digits to avoid parsing pax/time as table
  const explicitMatch =
    /(?:^|[\s(,])(?:table|meja|tbl|t)\s*[-.:#]?\s*(?:no\.?\s*)?0?(\d{1,2})\b/i.exec(
      lower,
    );
  const standaloneMatch = /^0?(\d{1,2})$/.exec(lower);
  const numStr = explicitMatch?.[1] ?? standaloneMatch?.[1];
  if (numStr) {
    const n = Number(numStr);
    if (Number.isInteger(n) && n >= 1 && n <= 40) {
      return `T${n}`;
    }
  }

  return '';
}

export function normalizeJam24h(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();

  const isPm =
    /\bpm\b/.test(lower) ||
    lower.includes('malam') ||
    lower.includes('mlm') ||
    lower.includes('sore') ||
    lower.includes('petang');
  const isAm = /\bam\b/.test(lower) || lower.includes('pagi');
  const isSiang = lower.includes('siang');

  const hhmmMatch = /(\d{1,2})\s*[:.;,]\s*(\d{2})/.exec(lower);
  if (hhmmMatch) {
    let hh = Number(hhmmMatch[1]);
    const mm = Number(hhmmMatch[2]);
    if (isPm && hh >= 1 && hh < 12) hh += 12;
    if (isSiang && hh >= 1 && hh <= 4) hh += 12;
    if (isAm && hh === 12) hh = 0;
    if (
      !Number.isInteger(hh) ||
      !Number.isInteger(mm) ||
      hh < 0 ||
      hh > 23 ||
      mm < 0 ||
      mm > 59
    ) {
      return '';
    }
    if (hh === 0 && mm === 0) return '00.01';
    return `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`;
  }

  const hourOnly =
    /(?:jam|pukul|pkl)?\s*(\d{1,2})\s*(?:wib|wita|wit|pm|am|pagi|siang|sore|malam|mlm)?\b/i.exec(
      lower,
    );
  if (hourOnly && /^\s*(?:jam|pukul|pkl)?\s*\d{1,2}\b/.test(lower)) {
    let hh = Number(hourOnly[1]);
    if (isPm && hh >= 1 && hh < 12) hh += 12;
    if (isSiang && hh >= 1 && hh <= 4) hh += 12;
    if (isAm && hh === 12) hh = 0;
    if (!Number.isInteger(hh) || hh < 0 || hh > 23) return '';
    return hh === 0 ? '00.01' : `${String(hh).padStart(2, '0')}.00`;
  }

  return '';
}

export function normalizeWaktu(
  rawWaktu: string,
  normalizedJam: string,
): '' | 'Lunch' | 'Dinner' {
  if (normalizedJam) {
    const hh = Number(normalizedJam.slice(0, 2));
    if (Number.isInteger(hh)) {
      if (hh >= 10 && hh <= 15) return 'Lunch';
      if (hh >= 16 && hh <= 23) return 'Dinner';
    }
  }
  const lower = (rawWaktu || '').trim().toLowerCase();
  if (lower.includes('lunch') || lower.includes('siang')) return 'Lunch';
  if (
    lower.includes('dinner') ||
    lower.includes('malam') ||
    lower.includes('sore')
  ) {
    return 'Dinner';
  }
  return '';
}

export function normalizeArea(raw: string): '' | 'Smoking' | 'Non Smoking' {
  const lower = (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!lower) return '';
  if (
    lower.includes('non smoking') ||
    lower.includes('non-smoking') ||
    lower.includes('nonsmoking') ||
    lower.includes('no smok') ||
    lower.includes('indoor') ||
    lower.includes('dalam') ||
    lower.includes('bebas rokok') ||
    lower.includes('bebas asap') ||
    /\bns\b/.test(lower) ||
    /\bac\b/.test(lower)
  ) {
    return 'Non Smoking';
  }
  if (
    lower.includes('smok') ||
    lower.includes('outdoor') ||
    lower.includes('teras') ||
    lower.includes('luar') ||
    /\bsm\b/.test(lower)
  ) {
    return 'Smoking';
  }
  return '';
}

export function normalizeMenuChoice(
  raw: string,
): '' | 'On the spot' | 'Menu di awal' {
  const lower = (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!lower) return '';
  if (
    lower.includes('spot') ||
    lower.includes('di tempat') ||
    lower.includes('ditempat') ||
    /\bots\b/.test(lower)
  ) {
    return 'On the spot';
  }
  if (
    lower.includes('awal') ||
    lower.includes('pre order') ||
    lower.includes('pre-order') ||
    lower.includes('preorder') ||
    lower.includes('sudah pesan') ||
    /\bpo\b/.test(lower)
  ) {
    return 'Menu di awal';
  }
  return '';
}

export function normalizeKategoriReservasi(
  raw: string,
): '' | 'Sales Manager' | 'Regular' {
  const lower = (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!lower) return '';
  if (
    lower.includes('sales') ||
    lower.includes('marketing') ||
    lower.includes('corporate') ||
    /\bsm\s*reserv/i.test(lower)
  ) {
    return 'Sales Manager';
  }
  if (lower.includes('regular') || lower.includes('reguler') || /\breg\b/.test(lower)) {
    return 'Regular';
  }
  return '';
}

export function normalizePhone(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/[^\d+\-\s]/g, '').replace(/\s+/g, ' ').trim();
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  nop: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

function toValidIso(yr: number, mo: number, day: number): string {
  if (
    !Number.isInteger(yr) ||
    !Number.isInteger(mo) ||
    !Number.isInteger(day) ||
    yr < 2000 ||
    yr > 2100 ||
    mo < 1 ||
    mo > 12 ||
    day < 1 ||
    day > 31
  ) {
    return '';
  }
  const dt = new Date(yr, mo - 1, day);
  if (
    dt.getFullYear() !== yr ||
    dt.getMonth() !== mo - 1 ||
    dt.getDate() !== day
  ) {
    return '';
  }
  return `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeIsoDate(
  raw: string,
  referenceDateISO?: string,
): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const isoDirect = /(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})/.exec(trimmed);
  if (isoDirect) {
    const valid = toValidIso(
      Number(isoDirect[1]),
      Number(isoDirect[2]),
      Number(isoDirect[3]),
    );
    if (valid) return valid;
  }

  const refMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    (referenceDateISO ?? '').trim(),
  );
  const refDate = refMatch
    ? new Date(Number(refMatch[1]), Number(refMatch[2]) - 1, Number(refMatch[3]))
    : new Date();
  const refYear = refDate.getFullYear();

  const lower = trimmed.toLowerCase();

  // DD Month YYYY or DD Month YY (e.g. "Sabtu, 19 Desember 2026", "19 Des 26", "18 Dec")
  const monthNamesPattern = Object.keys(MONTH_NAME_MAP).join('|');
  const namedDmyRegex = new RegExp(
    `(\\d{1,2})\\s+(${monthNamesPattern})(?:[,\\s]+(\\d{2,4}))?\\b`,
    'i',
  );
  const namedMatch = namedDmyRegex.exec(lower);
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const mo = MONTH_NAME_MAP[namedMatch[2].toLowerCase()] ?? 0;
    let yr = namedMatch[3] ? Number(namedMatch[3]) : refYear;
    if (yr < 100) yr += 2000;
    const valid = toValidIso(yr, mo, day);
    if (valid) return valid;
  }

  // Month DD, YYYY (e.g. "Dec 19, 2026", "Desember 19")
  const namedMdyRegex = new RegExp(
    `\\b(${monthNamesPattern})\\s+(\\d{1,2})(?:[,\\s]+(\\d{2,4}))?\\b`,
    'i',
  );
  const namedMdyMatch = namedMdyRegex.exec(lower);
  if (namedMdyMatch) {
    const mo = MONTH_NAME_MAP[namedMdyMatch[1].toLowerCase()] ?? 0;
    const day = Number(namedMdyMatch[2]);
    let yr = namedMdyMatch[3] ? Number(namedMdyMatch[3]) : refYear;
    if (yr < 100) yr += 2000;
    const valid = toValidIso(yr, mo, day);
    if (valid) return valid;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (with spaces or optional 2-digit/omitted year)
  const dmyMatch = /(\d{1,2})\s*[/.\-]\s*(\d{1,2})(?:\s*[/.\-]\s*(\d{2,4}))?/.exec(
    trimmed,
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const mo = Number(dmyMatch[2]);
    let yr = dmyMatch[3] ? Number(dmyMatch[3]) : refYear;
    if (yr < 100) yr += 2000;
    const valid = toValidIso(yr, mo, day);
    if (valid) return valid;
  }

  if (/\b(hari\s+ini|today)\b/.test(lower)) {
    return toValidIso(
      refDate.getFullYear(),
      refDate.getMonth() + 1,
      refDate.getDate(),
    );
  }
  if (/\b(besok|tomorrow|tmrw|bsk)\b/.test(lower)) {
    const tmr = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate() + 1,
    );
    return toValidIso(tmr.getFullYear(), tmr.getMonth() + 1, tmr.getDate());
  }
  if (/\blusa\b/.test(lower)) {
    const lusa = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate() + 2,
    );
    return toValidIso(lusa.getFullYear(), lusa.getMonth() + 1, lusa.getDate());
  }

  return '';
}

export function normalizeCover(raw: string): string {
  const digits = (raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? String(n) : '';
}

export function matchStaffName(
  rawStaff: string,
  staffOptions: string[],
): string {
  const clean = (rawStaff || '').trim();
  if (!clean) return '';
  if (staffOptions.length === 0) return clean;
  const lower = clean.toLowerCase();
  return (
    staffOptions.find((s) => s.toLowerCase() === lower) ||
    staffOptions.find(
      (s) => s.toLowerCase().includes(lower) || lower.includes(s.toLowerCase()),
    ) ||
    clean
  );
}

export function extractJsonFromModelText(
  rawText: string,
): Record<string, unknown> | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const tryParseObj = (candidate: string): Record<string, unknown> | null => {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (Array.isArray(parsed)) {
        const first = parsed[0];
        return first && typeof first === 'object' && !Array.isArray(first)
          ? (first as Record<string, unknown>)
          : null;
      }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (
          obj.data &&
          typeof obj.data === 'object' &&
          !Array.isArray(obj.data)
        ) {
          return obj.data as Record<string, unknown>;
        }
        return obj;
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParseObj(trimmed);
  if (direct) return direct;

  // Strip ```json ... ``` fences if present
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    const fenced = tryParseObj(fenceMatch[1].trim());
    if (fenced) return fenced;
  }

  // Extract outermost {...}
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return tryParseObj(trimmed.slice(firstBrace, lastBrace + 1));
  }

  return null;
}

function pickAliasValue(
  obj: Record<string, unknown>,
  aliases: string[],
): string {
  const entries = Object.entries(obj);
  for (const alias of aliases) {
    const aliasLower = alias.toLowerCase();
    for (const [k, v] of entries) {
      if (k.trim().toLowerCase() === aliasLower) {
        if (typeof v === 'string') return v.trim();
        if (typeof v === 'number' && Number.isFinite(v)) return String(v);
      }
    }
  }
  return '';
}

export function normalizeReservasiJsonInput(
  input: unknown,
  options?: { referenceDateISO?: string; staffOptions?: string[] },
): ExtractedReservasiPayload {
  let recordObj: Record<string, unknown> = {};
  if (Array.isArray(input) && input[0] && typeof input[0] === 'object') {
    recordObj = input[0] as Record<string, unknown>;
  } else if (input && typeof input === 'object') {
    const rawObj = input as Record<string, unknown>;
    if (
      rawObj.data &&
      typeof rawObj.data === 'object' &&
      !Array.isArray(rawObj.data)
    ) {
      recordObj = rawObj.data as Record<string, unknown>;
    } else {
      recordObj = rawObj;
    }
  }

  const rawTanggal = pickAliasValue(recordObj, [
    'tanggal',
    'date',
    'tgl',
    'tanggalReservasi',
    'tanggal_reservasi',
    'reservation_date',
  ]);
  const rawNama = pickAliasValue(recordObj, [
    'namaTamu',
    'nama_tamu',
    'nama',
    'name',
    'guestName',
    'guest_name',
    'customer',
    'pemesan',
  ]);
  const rawPhone = pickAliasValue(recordObj, [
    'nomorTelepon',
    'nomor_telepon',
    'noTelepon',
    'no_telepon',
    'telepon',
    'phone',
    'phoneNumber',
    'phone_number',
    'noHp',
    'no_hp',
    'hp',
    'wa',
    'whatsapp',
  ]);
  const rawCover = pickAliasValue(recordObj, [
    'coverPax',
    'cover_pax',
    'cover',
    'pax',
    'jumlahTamu',
    'jumlah_tamu',
    'guests',
  ]);
  const rawTable = pickAliasValue(recordObj, [
    'table',
    'meja',
    'noTable',
    'no_table',
    'nomorTable',
    'nomor_table',
    'tableNumber',
    'table_number',
  ]);
  const rawJam = pickAliasValue(recordObj, [
    'jam',
    'time',
    'jamReservasi',
    'jam_reservasi',
    'jamKedatangan',
    'jam_kedatangan',
    'pukul',
  ]);
  const rawWaktu = pickAliasValue(recordObj, [
    'waktu',
    'waktuReservasi',
    'waktu_reservasi',
    'slot',
    'session',
    'sesi',
  ]);
  const rawArea = pickAliasValue(recordObj, [
    'area',
    'ruangan',
    'seating',
    'smokingArea',
    'smoking_area',
  ]);
  const rawMenu = pickAliasValue(recordObj, [
    'pilihanMenu',
    'pilihan_menu',
    'menu',
    'menuChoice',
    'menu_choice',
    'orderType',
    'order_type',
  ]);
  const rawKategori = pickAliasValue(recordObj, [
    'kategoriReservasi',
    'kategori_reservasi',
    'kategori',
    'category',
    'reservationType',
    'reservation_type',
    'jenisReservasi',
    'jenis_reservasi',
    'source',
  ]);
  const rawStaff = pickAliasValue(recordObj, [
    'penerimaReservasi',
    'penerima_reservasi',
    'penerima',
    'staff',
    'pic',
    'receiver',
    'createdBy',
    'staffInput',
  ]);
  const rawRequest = pickAliasValue(recordObj, [
    'guestRequest',
    'guest_request',
    'request',
    'note',
    'notes',
    'catatan',
    'keterangan',
    'remark',
  ]);

  const normJam = normalizeJam24h(rawJam);
  const normWaktu = normalizeWaktu(rawWaktu, normJam);

  return {
    tanggal: normalizeIsoDate(rawTanggal, options?.referenceDateISO),
    namaTamu: rawNama,
    nomorTelepon: normalizePhone(rawPhone),
    coverPax: normalizeCover(rawCover),
    table: normalizeTableChoice(rawTable),
    jam: normJam,
    waktu: normWaktu,
    area: normalizeArea(rawArea),
    pilihanMenu: normalizeMenuChoice(rawMenu),
    kategoriReservasi: normalizeKategoriReservasi(rawKategori),
    penerimaReservasi: matchStaffName(rawStaff, options?.staffOptions ?? []),
    guestRequest: rawRequest,
  };
}

export function isReservasiPayloadMeaningful(
  item: ExtractedReservasiPayload,
): boolean {
  return Boolean(
    item.namaTamu.trim() ||
      item.nomorTelepon.trim() ||
      item.coverPax.trim() ||
      item.table.trim() ||
      item.jam.trim() ||
      item.guestRequest.trim(),
  );
}

export function normalizeReservasiBatchJsonInput(
  input: unknown,
  options?: { referenceDateISO?: string; staffOptions?: string[] },
): ExtractedReservasiPayload[] {
  let rawList: unknown[] = [];

  if (Array.isArray(input)) {
    rawList = input;
  } else if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    if (Array.isArray(obj.reservations)) {
      rawList = obj.reservations;
    } else if (Array.isArray(obj.data)) {
      rawList = obj.data;
    } else if (Array.isArray(obj.items)) {
      rawList = obj.items;
    } else {
      rawList = [obj];
    }
  }

  return rawList
    .filter((entry) => Boolean(entry && typeof entry === 'object'))
    .map((entry) => normalizeReservasiJsonInput(entry, options))
    .filter(isReservasiPayloadMeaningful);
}
