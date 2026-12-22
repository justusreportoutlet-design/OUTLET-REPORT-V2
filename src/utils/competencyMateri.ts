import { DEFAULT_NPD_SEED_MAP } from '../data/npdDefaultDescriptions';
import { supabase } from '../supabase';
import { emitRealtimeSignal } from './cloudSync';

export const COMPETENCY_MATERI_UPDATED_EVENT = 'competencymateri-updated';
export const COMPETENCY_MATERI_STORAGE_KEY = 'competency_materi_global_v1';
const COMPETENCY_MATERI_SUPABASE_ID = 'obj:competencyMateri:ALL';

export interface MenuDescriptionEntry {
  description: string;
  tasteNote?: string;
  alatSaji?: string;
  criticalPoint?: string;
  ingredients?: string;
  sellingPoint?: string;
  allergenNotes?: string;
  photoDataUrl?: string;
  updatedAt: number;
}

export interface SosStepItem {
  id: string;
  stepNumber: number;
  group?: string;
  title: string;
  targetTime: string;
  standard: string;
  keyPoints: string;
  updatedAt: number;
}

export interface CompetencyMateriStore {
  menuDescriptions: Record<string, MenuDescriptionEntry>;
  sosSteps: SosStepItem[];
  updatedAt: number;
}

export const DEFAULT_SOS_UPDATE_LABEL = 'UPDATE : 13 Oktober 2026';

export const DEFAULT_SOS_STEPS: SosStepItem[] = [
  // A. KEDATANGAN & PENYAMBUTAN TAMU
  {
    id: 'gsp_1',
    stepNumber: 1,
    group: 'A. KEDATANGAN & PENYAMBUTAN TAMU',
    title: 'Menyambut Tamu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_2',
    stepNumber: 2,
    group: 'A. KEDATANGAN & PENYAMBUTAN TAMU',
    title: 'Menanyakan Reservasi',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_3',
    stepNumber: 3,
    group: 'A. KEDATANGAN & PENYAMBUTAN TAMU',
    title: 'Mengantarkan Tamu Ke Meja',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_4',
    stepNumber: 4,
    group: 'A. KEDATANGAN & PENYAMBUTAN TAMU',
    title: 'Mempersilakan Tamu Duduk',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_5',
    stepNumber: 5,
    group: 'A. KEDATANGAN & PENYAMBUTAN TAMU',
    title: 'Memberikan Menu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_6',
    stepNumber: 6,
    group: 'A. KEDATANGAN & PENYAMBUTAN TAMU',
    title: 'Memperkenalkan Diri',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // B. JUSTUS MEMBERSHIP & INFORMASI PROMO
  {
    id: 'gsp_7',
    stepNumber: 7,
    group: 'B. JUSTUS MEMBERSHIP & INFORMASI PROMO',
    title: 'Menanyakan Member Justus',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_8',
    stepNumber: 8,
    group: 'B. JUSTUS MEMBERSHIP & INFORMASI PROMO',
    title: 'Menyampaikan Promo Bank',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_9',
    stepNumber: 9,
    group: 'B. JUSTUS MEMBERSHIP & INFORMASI PROMO',
    title: 'Menyampaikan Promo / NPD',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // C. MEMBUAT PESANAN & PENJUALAN
  {
    id: 'gsp_10',
    stepNumber: 10,
    group: 'C. MEMBUAT PESANAN & PENJUALAN',
    title: 'Mencatat Pesanan & Memberikan Rekomendasi',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_11',
    stepNumber: 11,
    group: 'C. MEMBUAT PESANAN & PENJUALAN',
    title: 'Menawarkan Menu Pembuka',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_12',
    stepNumber: 12,
    group: 'C. MEMBUAT PESANAN & PENJUALAN',
    title: 'Menawarkan Minuman & Menambah Penjualan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_13',
    stepNumber: 13,
    group: 'C. MEMBUAT PESANAN & PENJUALAN',
    title: 'Mengulang Pesanan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // D. DATA MEMBER & KONFIRMASI PESANAN
  {
    id: 'gsp_14',
    stepNumber: 14,
    group: 'D. DATA MEMBER & KONFIRMASI PESANAN',
    title: 'Menanyakan Data Member',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_15',
    stepNumber: 15,
    group: 'D. DATA MEMBER & KONFIRMASI PESANAN',
    title: 'Menyampaikan Waktu Penyajian',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_16',
    stepNumber: 16,
    group: 'D. DATA MEMBER & KONFIRMASI PESANAN',
    title: 'Menawarkan Bantuan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_17',
    stepNumber: 17,
    group: 'D. DATA MEMBER & KONFIRMASI PESANAN',
    title: 'Mengambil Kembali Menu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // E. PROSES PESANAN & PERSIAPAN SET UP ALAT SAJI
  {
    id: 'gsp_18',
    stepNumber: 18,
    group: 'E. PROSES PESANAN & PERSIAPAN SET UP ALAT SAJI',
    title: 'Memasukan Pesanan Ke Sistem POS',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_19',
    stepNumber: 19,
    group: 'E. PROSES PESANAN & PERSIAPAN SET UP ALAT SAJI',
    title: 'Menyiapkan Peralatan Saji',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_20',
    stepNumber: 20,
    group: 'E. PROSES PESANAN & PERSIAPAN SET UP ALAT SAJI',
    title: 'Meletakan Checkmark & Meminta Tamu Memeriksa Kembali Pesanan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // F. PENYAJIAN MINUMAN
  {
    id: 'gsp_21',
    stepNumber: 21,
    group: 'F. PENYAJIAN MINUMAN',
    title: 'Menyajikan Minuman',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_22',
    stepNumber: 22,
    group: 'F. PENYAJIAN MINUMAN',
    title: 'Mempersilakan Tamu Menikmati Minuman',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_23',
    stepNumber: 23,
    group: 'F. PENYAJIAN MINUMAN',
    title: 'Memberikan Tanda Checkmark Untuk Minuman Yang Telah Disajikan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // G. PENYAJIAN MENU PEMBUKA
  {
    id: 'gsp_24',
    stepNumber: 24,
    group: 'G. PENYAJIAN MENU PEMBUKA',
    title: 'Menyajikan Menu Pembuka',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_25',
    stepNumber: 25,
    group: 'G. PENYAJIAN MENU PEMBUKA',
    title: 'Mempersilakan Tamu Menikmati Menu Pembuka',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_26',
    stepNumber: 26,
    group: 'G. PENYAJIAN MENU PEMBUKA',
    title: 'Memberikan Tanda Checkmark Untuk Menu Pembuka',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_27',
    stepNumber: 27,
    group: 'G. PENYAJIAN MENU PEMBUKA',
    title: 'Membersihkan Alat Saji/Makan Menu Pembuka Yang Telah Selesai',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // H. PENYAJIAN MENU UTAMA
  {
    id: 'gsp_28',
    stepNumber: 28,
    group: 'H. PENYAJIAN MENU UTAMA',
    title: 'Menyajikan Menu Utama',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_29',
    stepNumber: 29,
    group: 'H. PENYAJIAN MENU UTAMA',
    title: 'Menyampaikan Tingkat Kematangan Steak Apabila Tidak Sesuai Pesanan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_30',
    stepNumber: 30,
    group: 'H. PENYAJIAN MENU UTAMA',
    title: 'Melakukan Konfirmasi Seluruh Pesanan Tamu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_31',
    stepNumber: 31,
    group: 'H. PENYAJIAN MENU UTAMA',
    title: 'Mempersilakan Tamu Menikmati Menu Utama',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_32',
    stepNumber: 32,
    group: 'H. PENYAJIAN MENU UTAMA',
    title: 'Menawarkan Bantuan Atau Kebutuhan Tambahan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_33',
    stepNumber: 33,
    group: 'H. PENYAJIAN MENU UTAMA',
    title: 'Memberikan Tanda Checkmark Untuk Pesanan Menu Utama',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // I. MEMASTIKAN PENGALAMAN TAMU
  {
    id: 'gsp_34',
    stepNumber: 34,
    group: 'I. MEMASTIKAN PENGALAMAN TAMU',
    title: 'Melakukan Table Visit & Memastikan Kepuasan Tamu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // J. CLEAR UP & DESSERT
  {
    id: 'gsp_35',
    stepNumber: 35,
    group: 'J. CLEAR UP & DESSERT',
    title: 'Membersihkan Alat Saji/Makan Menu Utama Yang Telah Selesai',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_36',
    stepNumber: 36,
    group: 'J. CLEAR UP & DESSERT',
    title: 'Menawarkan Dessert/Coffee/Tea',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // K. FEEDBACK TAMU
  {
    id: 'gsp_37',
    stepNumber: 37,
    group: 'K. FEEDBACK TAMU',
    title: 'Meminta Feedback Tamu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },

  // L. PEMBAYARAN & TAMU MENINGGALKAN RESTORAN
  {
    id: 'gsp_38',
    stepNumber: 38,
    group: 'L. PEMBAYARAN & TAMU MENINGGALKAN RESTORAN',
    title: 'Menyerahkan Bill Kepada Tamu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_39',
    stepNumber: 39,
    group: 'L. PEMBAYARAN & TAMU MENINGGALKAN RESTORAN',
    title: 'Cashier Menanyakan Pengalaman Tamu',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_40',
    stepNumber: 40,
    group: 'L. PEMBAYARAN & TAMU MENINGGALKAN RESTORAN',
    title: 'Mengingatkan Barang Bawaan',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_41',
    stepNumber: 41,
    group: 'L. PEMBAYARAN & TAMU MENINGGALKAN RESTORAN',
    title: 'Mengucapkan Terima Kasih Dan Mengundang Kembali',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
  {
    id: 'gsp_42',
    stepNumber: 42,
    group: 'L. PEMBAYARAN & TAMU MENINGGALKAN RESTORAN',
    title: 'Membersihkan Dan Menata Kembali Meja',
    targetTime: '',
    standard: '',
    keyPoints: '',
    updatedAt: 0,
  },
];

function isLegacyDefaultSosSteps(steps: SosStepItem[]): boolean {
  return (
    steps.length === 10 &&
    steps[0]?.id === 'sos_1' &&
    steps[0]?.title === 'Greeting & Welcoming' &&
    steps[4]?.id === 'sos_5' &&
    steps[4]?.title === 'Serving Food & Beverage' &&
    steps[9]?.id === 'sos_10' &&
    steps[9]?.title === 'Farewell & Thank You'
  );
}

function createDefaultStore(): CompetencyMateriStore {
  return {
    menuDescriptions: {},
    sosSteps: DEFAULT_SOS_STEPS.map((s) => ({ ...s })),
    updatedAt: 0,
  };
}

export function loadCompetencyMateriStore(): CompetencyMateriStore {
  try {
    const raw = localStorage.getItem(COMPETENCY_MATERI_STORAGE_KEY);
    if (!raw) return createDefaultStore();
    const parsed = JSON.parse(raw) as Partial<CompetencyMateriStore>;
    const rawSteps =
      Array.isArray(parsed.sosSteps) && parsed.sosSteps.length > 0
        ? parsed.sosSteps
        : null;
    const sosSteps =
      !rawSteps || isLegacyDefaultSosSteps(rawSteps)
        ? DEFAULT_SOS_STEPS.map((s) => ({ ...s }))
        : rawSteps.map((s, idx) => ({
            ...s,
            stepNumber: idx + 1,
          }));
    return {
      menuDescriptions:
        parsed.menuDescriptions && typeof parsed.menuDescriptions === 'object'
          ? parsed.menuDescriptions
          : {},
      sosSteps,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return createDefaultStore();
  }
}

async function persistCompetencyMateriStore(
  store: CompetencyMateriStore,
): Promise<void> {
  const stamped: CompetencyMateriStore = {
    ...store,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(
      COMPETENCY_MATERI_STORAGE_KEY,
      JSON.stringify(stamped),
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(COMPETENCY_MATERI_UPDATED_EVENT));
    }
  } catch {
    // Ignore storage write errors
  }

  try {
    await supabase.from('laporan').upsert(
      [
        {
          id: COMPETENCY_MATERI_SUPABASE_ID,
          jenis_laporan: 'competencyMateri',
          outlet: 'ALL',
          tanggal: '',
          data: {
            storageKey: COMPETENCY_MATERI_STORAGE_KEY,
            data: stamped,
          },
          ts: stamped.updatedAt,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' },
    );
    await emitRealtimeSignal('laporan');
  } catch {
    // Keep local cache intact on transient network failure
  }
}

export async function fetchCompetencyMateriFromSupabase(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('laporan')
      .select('data')
      .eq('id', COMPETENCY_MATERI_SUPABASE_ID)
      .limit(1);
    if (error) return false;
    const row = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (!row) return false;
    const rawObj = row.data as { data?: unknown };
    if (!rawObj?.data) return false;
    localStorage.setItem(
      COMPETENCY_MATERI_STORAGE_KEY,
      JSON.stringify(rawObj.data),
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(COMPETENCY_MATERI_UPDATED_EVENT));
    }
    return true;
  } catch {
    return false;
  }
}

export function getEffectiveMenuDescription(
  store: CompetencyMateriStore,
  menuItemId: string,
): MenuDescriptionEntry | undefined {
  const custom = store.menuDescriptions[menuItemId];
  const seed = DEFAULT_NPD_SEED_MAP[menuItemId]?.entry;
  if (!custom && !seed) return undefined;
  if (!seed) return custom;
  if (!custom) return { ...seed, updatedAt: 0 };
  return {
    description: custom.description || seed.description,
    tasteNote: custom.tasteNote ?? seed.tasteNote,
    alatSaji: custom.alatSaji ?? seed.alatSaji,
    criticalPoint: custom.criticalPoint ?? seed.criticalPoint,
    ingredients: custom.ingredients ?? seed.ingredients,
    sellingPoint: custom.sellingPoint ?? seed.sellingPoint,
    allergenNotes: custom.allergenNotes ?? seed.allergenNotes,
    photoDataUrl:
      custom.photoDataUrl !== undefined
        ? custom.photoDataUrl
        : seed.photoDataUrl,
    updatedAt: custom.updatedAt,
  };
}

export function saveMenuDescription(
  menuItemId: string,
  entry: Omit<MenuDescriptionEntry, 'updatedAt'>,
): void {
  const store = loadCompetencyMateriStore();
  const cleanCritical = (entry.criticalPoint ?? '')
    .split('\n')
    .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean)
    .join('\n');
  const next: CompetencyMateriStore = {
    ...store,
    menuDescriptions: {
      ...store.menuDescriptions,
      [menuItemId]: {
        description: entry.description.trim(),
        ...(entry.tasteNote?.trim()
          ? { tasteNote: entry.tasteNote.trim() }
          : { tasteNote: '' }),
        ...(entry.alatSaji?.trim()
          ? { alatSaji: entry.alatSaji.trim() }
          : { alatSaji: '' }),
        ...(cleanCritical ? { criticalPoint: cleanCritical } : { criticalPoint: '' }),
        ...(entry.ingredients?.trim()
          ? { ingredients: entry.ingredients.trim() }
          : {}),
        ...(entry.sellingPoint?.trim()
          ? { sellingPoint: entry.sellingPoint.trim() }
          : {}),
        ...(entry.allergenNotes?.trim()
          ? { allergenNotes: entry.allergenNotes.trim() }
          : {}),
        ...(entry.photoDataUrl !== undefined
          ? { photoDataUrl: entry.photoDataUrl }
          : {}),
        updatedAt: Date.now(),
      },
    },
  };
  void persistCompetencyMateriStore(next);
}

export function saveSosSteps(steps: SosStepItem[]): void {
  const store = loadCompetencyMateriStore();
  const normalized = steps.map((s, idx) => ({
    ...s,
    stepNumber: idx + 1,
    updatedAt: s.updatedAt || Date.now(),
  }));
  void persistCompetencyMateriStore({
    ...store,
    sosSteps: normalized,
  });
}

export function resetSosStepsToDefault(): void {
  const store = loadCompetencyMateriStore();
  void persistCompetencyMateriStore({
    ...store,
    sosSteps: DEFAULT_SOS_STEPS.map((s) => ({ ...s, updatedAt: Date.now() })),
  });
}

export async function compressMateriPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
