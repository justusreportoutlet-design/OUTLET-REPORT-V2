export type MenuIconName =
  | 'receipt'
  | 'clipboard'
  | 'wallet'
  | 'flask'
  | 'store'
  | 'truck'
  | 'handshake'
  | 'ban'
  | 'users'
  | 'clock'
  | 'star'
  | 'smile'
  | 'message'
  | 'building'
  | 'gift'
  | 'zap'
  | 'alert'
  | 'target'
  | 'calendar'
  | 'package'
  | 'shield'
  | 'boxes'
  | 'graduation';

export interface FormFieldConfig {
  label: string;
  placeholder: string;
  inputMode?: 'text' | 'numeric' | 'decimal';
  multiline?: boolean;
  quickOptions?: string[];
  selectOptions?: readonly string[];
}

export interface MatrixConfig {
  heading: string;
  rows: string[];
  cols: string[];
}

export interface MenuDefinition {
  id: string;
  label: string;
  icon: MenuIconName;
  accentColor: string;
  type: 'fields' | 'gsi' | 'google';
  fields?: FormFieldConfig[];
  matrix?: MatrixConfig;
}

export const DEFAULT_OUTLETS: readonly string[] = [
  'SH Kemang',
  'SH The Barn',
  'SH Lebak Bulus',
  'SH Cipete',
  'SH Bintaro',
  'SH Alam Sutera',
  'SH SMB',
  'SH Cibubur',
];

export const OUTLETS_STORAGE_KEY = 'app_outlets_list';
export const OUTLETS_UPDATED_EVENT = 'outlets-updated';
const REGIONAL_SERVICE_MANAGER_ROLE_KEY = 'regional service manager';

export function normalizeOutletsList(raw: unknown): string[] {
  const source = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of source) {
    const clean = typeof entry === 'string' ? entry.trim().replace(/\s+/g, ' ') : '';
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (lower === 'all' || lower === 'semua outlet' || lower === 'default') continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(clean);
  }
  return result;
}

function readStoredOutletsPayload(): { items: string[]; updatedAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(OUTLETS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const items = normalizeOutletsList(parsed);
    if (items.length === 0) return null;
    const updatedAt =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? Number((parsed as { updatedAt?: number }).updatedAt ?? 0)
        : 0;
    return { items, updatedAt };
  } catch {
    return null;
  }
}

export const OUTLETS: string[] = (() => {
  const stored = readStoredOutletsPayload();
  return stored ? [...stored.items] : [...DEFAULT_OUTLETS];
})();

export function getOutlets(): string[] {
  return [...OUTLETS];
}

export function applyOutletsList(
  nextList: unknown,
  options?: { persist?: boolean; updatedAt?: number },
): string[] {
  const cleaned = normalizeOutletsList(nextList);
  const finalList = cleaned.length > 0 ? cleaned : [...DEFAULT_OUTLETS];
  OUTLETS.splice(0, OUTLETS.length, ...finalList);
  if (options?.persist !== false && typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        OUTLETS_STORAGE_KEY,
        JSON.stringify({
          items: finalList,
          updatedAt: options?.updatedAt ?? Date.now(),
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OUTLETS_UPDATED_EVENT));
  }
  return [...finalList];
}

export function addOutletItem(
  rawName: string,
  role?: string,
): { ok: boolean; error?: string; outlet?: string; outlets?: string[] } {
  if ((role ?? '').trim().toLowerCase() !== REGIONAL_SERVICE_MANAGER_ROLE_KEY) {
    return {
      ok: false,
      error: 'Hanya Regional Service Manager yang dapat menambah outlet.',
    };
  }
  const clean = rawName.trim().replace(/\s+/g, ' ');
  if (!clean) {
    return { ok: false, error: 'Nama outlet wajib diisi.' };
  }
  const lower = clean.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return { ok: false, error: 'Nama outlet tersebut tidak diperbolehkan.' };
  }
  if (OUTLETS.some((item) => item.trim().toLowerCase() === lower)) {
    return { ok: false, error: `Outlet "${clean}" sudah ada di daftar.` };
  }
  const next = applyOutletsList([...OUTLETS, clean]);
  return { ok: true, outlet: clean, outlets: next };
}

export function removeOutletItem(
  rawName: string,
  role?: string,
): { ok: boolean; error?: string; outlets?: string[] } {
  if ((role ?? '').trim().toLowerCase() !== REGIONAL_SERVICE_MANAGER_ROLE_KEY) {
    return {
      ok: false,
      error: 'Hanya Regional Service Manager yang dapat menghapus outlet.',
    };
  }
  const clean = rawName.trim().toLowerCase();
  if (!clean || clean === 'all' || clean === 'semua outlet') {
    return { ok: false, error: 'Pilih nama outlet spesifik yang ingin dihapus.' };
  }
  if (OUTLETS.length <= 1) {
    return { ok: false, error: 'Minimal harus tersisa 1 outlet aktif.' };
  }
  const filtered = OUTLETS.filter((item) => item.trim().toLowerCase() !== clean);
  if (filtered.length === OUTLETS.length) {
    return { ok: false, error: 'Outlet tidak ditemukan.' };
  }
  const next = applyOutletsList(filtered);
  return { ok: true, outlets: next };
}

export const GSI_ROWS = [
  'QUALITY OF SERVICE',
  'QUALITY OF FOOD',
  'QUALITY OF BEVERAGE',
  'QUALITY OF CLEANLINESS',
  'ATTENTIVENESS OF STAFF',
  'VALUE FOR MONEY',
];

export const GSI_COLS = ['EXCELLENT', 'GOOD', 'AVERAGE', 'POOR', 'ABSTAIN'];

export const GR_ROWS = [
  'SERVICE',
  'FOOD',
  'BEVERAGE',
  'CLEANLINESS',
  'VALUE',
  'OVERALL',
];

export const GR_COLS = ['5 ★', '4 ★', '3 ★', '2 ★', '1 ★'];

export const PC_CATS = [
  'Commodity (Bar/Kitchen)',
  'Non Commodity',
  'Asset',
  'Casual Expense',
  'Maintenance',
  'ATK',
] as const;

export const MENUS: MenuDefinition[] = [
  {
    id: 'dailyRevenue',
    label: 'DAILY REVENUE',
    icon: 'receipt',
    accentColor: '#22C55E',
    type: 'fields',
    fields: [
      { label: 'Today Target', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Revenue Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Cover Lunch', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Discount Lunch (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Revenue Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Cover Dinner (Auto)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Discount Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Patty Cash', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Setor Tunai', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Notes', placeholder: 'NOTES', multiline: true },
      { label: 'MTD Budget Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Total Revenue (Net)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Total Pax', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Total Discount (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'GrabFood Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Go-Food Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Take Away Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'GrabFood Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Go-Food Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Take Away Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Banking Promo - Nama Bank', placeholder: 'Nama Bank' },
      { label: 'Banking Promo - Lunch Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Banking Promo - Lunch Cover', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Banking Promo - Dinner Revenue (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Banking Promo - Closing Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Banking Promo - Closing Cover', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Banking Promo - Dinner Cover (Auto)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Entitle CEO - Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Entitle CEO - Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Entitle CEO - Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 1 - Nama', placeholder: 'INVESTOR 1' },
      { label: 'Investor 1 - Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 1 - Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 1 - Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 1 - Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 2 - Nama', placeholder: 'INVESTOR 2' },
      { label: 'Investor 2 - Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 2 - Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 2 - Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 2 - Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 3 - Nama', placeholder: 'INVESTOR 3' },
      { label: 'Investor 3 - Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 3 - Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 3 - Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Investor 3 - Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Member - Lunch Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Member - Lunch Cover', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Member - Dinner Revenue (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Member - Dinner Cover (Auto)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Member - Closing Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Member - Closing Cover', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Customer Satisfaction - Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Justus Member - Cover Lunch', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Justus Member - Cover Dinner (Auto)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Justus Member - Cover Closing', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Justus Member - Revenue Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Justus Member - Revenue Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Justus Member - Revenue Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Nama Bank', placeholder: 'DBS' },
      { label: 'Bank 1 (DBS) - Cover Lunch', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Cover Dinner (Auto)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Cover Closing', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Revenue Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Revenue Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Revenue Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 1 (DBS) - Custom / Tambahan', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Nama Bank', placeholder: 'Bank Mega' },
      { label: 'Bank 2 (Mega) - Cover Lunch', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Cover Dinner (Auto)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Cover Closing', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Revenue Lunch', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Revenue Dinner (Auto)', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Revenue Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Bank 2 (Mega) - Custom / Tambahan', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'GrabFood Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Go-Food Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Take Away Closing', placeholder: 'Rp 0', inputMode: 'numeric' },
    ],
  },
  {
    id: 'mtdBudgetMenu',
    label: 'MTD BUDGET & TARGET',
    icon: 'target',
    accentColor: '#3B5BDB',
    type: 'fields',
    fields: [
      { label: 'MTD Budget Revenue', placeholder: 'Rp 0', inputMode: 'numeric' },
      { label: 'Target Revenue Harian', placeholder: 'Rp 0', inputMode: 'numeric' },
    ],
  },
  {
    id: 'reservasi',
    label: 'RESERVASI',
    icon: 'calendar',
    accentColor: '#0EA5E9',
    type: 'fields',
    fields: [
      { label: 'Nama', placeholder: 'Nama Tamu / Pemesan' },
      { label: 'Table', placeholder: 'Nomor / Nama Table' },
      {
        label: 'Waktu Reservasi',
        placeholder: 'Lunch / Dinner',
      },
      { label: 'Cover (Pax)', placeholder: '0 Pax', inputMode: 'numeric' },
      { label: 'Area', placeholder: 'Smoking / Non Smoking' },
      { label: 'Guest Request', placeholder: 'Guest Request', multiline: true },
      { label: 'Penerima Reservasi', placeholder: 'Pilih Staff Man Power' },
      { label: 'Jam Kedatangan', placeholder: 'HH:MM' },
      { label: 'Nomor Telepon', placeholder: '08xx-xxxx-xxxx', inputMode: 'numeric' },
      { label: 'Pilihan Menu', placeholder: 'On the spot / Menu di awal' },
      { label: 'Status / Remark', placeholder: 'Cancel / Reschedule / Check in' },
      { label: 'Check-in Timestamp', placeholder: 'Timestamp' },
      { label: 'Catatan Remark', placeholder: 'Keterangan status' },
      { label: 'Kategori Reservasi', placeholder: 'Sales Manager / Regular' },
    ],
  },
  {
    id: 'pettyCash',
    label: 'PATTY CASH EXPENSE',
    icon: 'wallet',
    accentColor: '#F97316',
    type: 'fields',
    fields: [
      {
        label: 'Kategori Belanja',
        placeholder: '-- Pilih Kategori --',
        selectOptions: PC_CATS,
      },
      { label: 'Keterangan / Item', placeholder: 'Contoh: Susu, Kopi, Gas' },
      { label: 'Nominal', placeholder: 'Rp 0', inputMode: 'numeric' },
    ],
  },
  {
    id: 'thirdParty',
    label: 'THIRD PARTY',
    icon: 'handshake',
    accentColor: '#F59E0B',
    type: 'fields',
    fields: [
      { label: 'Vendor', placeholder: 'Vendor' },
      { label: 'Keterangan', placeholder: 'Keterangan', multiline: true },
      { label: 'Nominal', placeholder: 'Nominal', inputMode: 'numeric' },
    ],
  },
  {
    id: 'voidBill',
    label: 'VOID BILL',
    icon: 'ban',
    accentColor: '#EF4444',
    type: 'fields',
    fields: [
      { label: 'No Bill', placeholder: 'No Bill' },
      { label: 'Alasan', placeholder: 'Alasan', multiline: true },
      { label: 'Nominal', placeholder: 'Nominal', inputMode: 'numeric' },
    ],
  },
  {
    id: 'manPower',
    label: 'MAN POWER OUTLET',
    icon: 'users',
    accentColor: '#06B6D4',
    type: 'fields',
    fields: [
      { label: 'Nama Staff', placeholder: 'Nama Staff' },
      { label: 'Posisi', placeholder: 'Posisi' },
      {
        label: 'Shift / Status',
        placeholder: 'Shift / Status',
        quickOptions: ['Shift Pagi', 'Middle', 'Closing', 'Off', 'Izin', 'Sakit', 'Alfa', 'Resign'],
      },
    ],
  },
  {
    id: 'overtime',
    label: 'WEEKLY OVERTIME',
    icon: 'clock',
    accentColor: '#EAB308',
    type: 'fields',
    fields: [
      { label: 'Nama Staff', placeholder: 'Nama Staff' },
      { label: 'Jam Lembur', placeholder: 'Jam Lembur', inputMode: 'decimal' },
      { label: 'Rate', placeholder: 'Rate', inputMode: 'numeric' },
    ],
  },
  {
    id: 'googleReview',
    label: 'GOOGLE REVIEW',
    icon: 'star',
    accentColor: '#22C55E',
    type: 'google',
    matrix: {
      heading: 'GOOGLE REVIEW - TABEL MATRIK HARIAN',
      rows: GR_ROWS,
      cols: GR_COLS,
    },
  },
  {
    id: 'gsi',
    label: 'GSI',
    icon: 'smile',
    accentColor: '#22C55E',
    type: 'gsi',
    matrix: {
      heading: 'GSI - TABEL MATRIK HARIAN',
      rows: GSI_ROWS,
      cols: GSI_COLS,
    },
  },
  {
    id: 'customerSatisfaction',
    label: 'CUSTOMER SATISFACTION',
    icon: 'message',
    accentColor: '#8B5CF6',
    type: 'fields',
    fields: [
      { label: 'Nama Staff', placeholder: 'Nama Staff' },
      { label: 'Item Menu', placeholder: 'Item Menu' },
      { label: 'Harga', placeholder: 'Rp 0', inputMode: 'numeric' },
      {
        label: 'Temuan Masalah',
        placeholder: 'Temuan Masalah / Detail Masalah',
        multiline: true,
      },
      { label: 'PIC', placeholder: 'PIC' },
    ],
  },
  {
    id: 'cityLedger',
    label: 'CITY LEDGER',
    icon: 'building',
    accentColor: '#0EA5E9',
    type: 'fields',
    fields: [
      { label: 'Nama Staff', placeholder: 'Nama Staff' },
      { label: 'Item Menu', placeholder: 'Item Menu' },
      { label: 'Harga', placeholder: 'Rp 0', inputMode: 'numeric' },
      {
        label: 'Temuan Masalah',
        placeholder: 'Temuan Masalah / Detail Masalah',
        multiline: true,
      },
      { label: 'PIC', placeholder: 'PIC' },
    ],
  },
  {
    id: 'complimentary',
    label: 'COMPLIMENTARY',
    icon: 'gift',
    accentColor: '#EC4899',
    type: 'fields',
    fields: [
      { label: 'Nama Staff', placeholder: 'Nama Staff' },
      { label: 'Item Menu', placeholder: 'Item Menu' },
      { label: 'Harga', placeholder: 'Rp 0', inputMode: 'numeric' },
      {
        label: 'Temuan Masalah',
        placeholder: 'Temuan Masalah / Detail Masalah',
        multiline: true,
      },
      { label: 'PIC', placeholder: 'PIC' },
    ],
  },
  {
    id: 'energyCost',
    label: 'ENERGY COST',
    icon: 'zap',
    accentColor: '#F59E0B',
    type: 'fields',
    fields: [
      {
        label: 'Jenis: Air / Gas / Listrik',
        placeholder: 'Air / Gas / Listrik',
        quickOptions: ['Air', 'Gas', 'Listrik'],
      },
      { label: 'Meter Awal', placeholder: 'Meter Awal', inputMode: 'decimal' },
      { label: 'Meter Akhir', placeholder: 'Meter Akhir', inputMode: 'decimal' },
      { label: 'Biaya', placeholder: 'Biaya', inputMode: 'numeric' },
    ],
  },
  {
    id: 'operationalIssue',
    label: 'OPERATIONAL ISSUE',
    icon: 'alert',
    accentColor: '#EF4444',
    type: 'fields',
    fields: [
      { label: 'Kategori', placeholder: 'Kategori' },
      { label: 'Deskripsi', placeholder: 'Deskripsi', multiline: true },
      {
        label: 'Status Open / Closed',
        placeholder: 'Open / Closed',
        quickOptions: ['Open', 'Closed'],
      },
    ],
  },
  {
    id: 'menuStrategi',
    label: 'MENU STRATEGI',
    icon: 'target',
    accentColor: '#F97316',
    type: 'fields',
    fields: [
      { label: 'Target', placeholder: 'Target', inputMode: 'numeric' },
      { label: 'Actual', placeholder: 'Actual', inputMode: 'numeric' },
      { label: 'Keterangan', placeholder: 'Keterangan', multiline: true },
    ],
  },
  {
    id: 'menuProjection',
    label: 'ACHIEVEMENT MENU PROJECTION',
    icon: 'target',
    accentColor: '#10B981',
    type: 'fields',
    fields: [],
  },
  {
    id: 'lostFound',
    label: 'LOST & FOUND',
    icon: 'package',
    accentColor: '#14B8A6',
    type: 'fields',
    fields: [
      { label: 'Tanggal Input', placeholder: 'YYYY-MM-DD' },
      { label: 'Tanggal Temuan', placeholder: 'YYYY-MM-DD' },
      { label: 'Jenis Barang', placeholder: 'Jenis / Deskripsi Barang' },
      { label: 'PIC / Leader Temuan', placeholder: 'Pilih Leader Man Power' },
    ],
  },
  {
    id: 'qualityAssurance',
    label: 'QUALITY ASSURANCE',
    icon: 'shield',
    accentColor: '#10B981',
    type: 'fields',
    fields: [
      { label: 'Divisi Service', placeholder: 'Service' },
      { label: 'Tanggal Visit', placeholder: 'YYYY-MM-DD' },
      { label: 'Percentage (%)', placeholder: '0 - 100', inputMode: 'decimal' },
      { label: 'Catatan', placeholder: 'Catatan / Temuan QA', multiline: true },
    ],
  },
  {
    id: 'listAsset',
    label: 'LIST ASSET',
    icon: 'boxes',
    accentColor: '#6366F1',
    type: 'fields',
    fields: [
      { label: 'Nama Barang', placeholder: 'Pilih dari List Asset' },
      { label: 'Qty Barang Rusak', placeholder: '0', inputMode: 'numeric' },
      { label: 'Temuan Masalah', placeholder: 'Detail kerusakan', multiline: true },
    ],
  },
  {
    id: 'competencyTest',
    label: 'COMPETENCY TEST',
    icon: 'graduation',
    accentColor: '#8B5CF6',
    type: 'fields',
    fields: [
      { label: 'Nama Staff', placeholder: 'Pilih Staff Man Power' },
      { label: 'PIC / Penguji', placeholder: 'Pilih Leader' },
      { label: 'Kategori Menu', placeholder: 'Pilih Kategori dari Menu List' },
      { label: 'Nama Menu', placeholder: 'Pilih Menu dari Menu List' },
      { label: 'Skor (0 - 100)', placeholder: '0 - 100', inputMode: 'numeric' },
      { label: 'Catatan', placeholder: 'Catatan Product Knowledge', multiline: true },
    ],
  },
  {
    id: 'managerTableVisit',
    label: 'MANAGER TABLE VISIT',
    icon: 'message',
    accentColor: '#6C3BFF',
    type: 'fields',
    fields: [],
  },
  {
    id: 'guestComplaintReport',
    label: 'GUEST EXPERIENCE COMPLAINT REPORT',
    icon: 'alert',
    accentColor: '#E11D48',
    type: 'fields',
    fields: [],
  },
];
