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

export const DEFAULT_SOS_STEPS: SosStepItem[] = [
  {
    id: 'sos_1',
    stepNumber: 1,
    title: 'Greeting & Welcoming',
    targetTime: '≤ 30 detik',
    standard:
      'Sambut tamu dengan senyum hangat, kontak mata, sikap ramah, dan sapaan standar outlet ("Selamat siang/malam Bapak/Ibu, selamat datang di..."). Tanyakan apakah sudah memiliki reservasi atau walk-in serta jumlah tamu.',
    keyPoints:
      'Grooming rapi, postur terbuka, gunakan nada suara ramah & sopan, hindari membiarkan tamu menunggu tanpa disapa.',
    updatedAt: 0,
  },
  {
    id: 'sos_2',
    stepNumber: 2,
    title: 'Seating & Escorting',
    targetTime: '≤ 1 menit',
    standard:
      'Antar tamu ke meja sesuai preferensi area (Smoking / Non-Smoking) dan jumlah pax. Tarik kursi untuk tamu (utamakan wanita/anak/lansia), tawarkan baby chair bila diperlukan.',
    keyPoints:
      'Pastikan meja, kursi, dan tableware bersih serta siap pakai sebelum tamu duduk.',
    updatedAt: 0,
  },
  {
    id: 'sos_3',
    stepNumber: 3,
    title: 'Menu Presentation',
    targetTime: '≤ 1 menit setelah duduk',
    standard:
      'Berikan buku menu dalam keadaan terbuka dari sisi kanan tamu. Perkenalkan menu promo aktif, Best Seller, dan menu NPD / Enhancement sebagai rekomendasi.',
    keyPoints:
      'Sebutkan nama menu dengan benar dan jelaskan keunggulan singkatnya. Beri tamu waktu yang cukup untuk memilih.',
    updatedAt: 0,
  },
  {
    id: 'sos_4',
    stepNumber: 4,
    title: 'Taking Order & Upselling',
    targetTime: '≤ 3–5 menit setelah duduk',
    standard:
      'Catat pesanan dengan lengkap termasuk tingkat kematangan (doneness), pilihan saus/side dish, preferensi es/gula, dan alergi makanan. Lakukan suggestive selling / upselling (appetizer, mocktail, dessert, atau combo).',
    keyPoints:
      'Selalu ulangi pesanan (repeat order) dengan jelas untuk menghindari salah input / void bill.',
    updatedAt: 0,
  },
  {
    id: 'sos_5',
    stepNumber: 5,
    title: 'Serving Food & Beverage',
    targetTime: 'Beverage ≤ 7 mnt · Food ≤ 15–20 mnt',
    standard:
      'Sajikan minuman terlebih dahulu diikuti makanan (appetizer → main course → dessert). Sajikan dari sisi kanan tamu, sebutkan nama hidangan, dan pastikan suhu serta plating sesuai standar.',
    keyPoints:
      'Pastikan peralatan makan (cutlery) dan condiment sudah tersedia di meja sebelum hidangan tiba. Ucapkan "Selamat menikmati".',
    updatedAt: 0,
  },
  {
    id: 'sos_6',
    stepNumber: 6,
    title: 'Check Back / Quality Check',
    targetTime: '2–3 menit setelah makanan disajikan',
    standard:
      'Hampiri meja dengan sopan dan tanyakan kepuasan tamu terkait rasa, tingkat kematangan, serta kelengkapan pesanan ("Bagaimana rasa hidangannya Bapak/Ibu? Apakah ada yang kurang?").',
    keyPoints:
      'Jika ada keluhan/temuan masalah, segera dengarkan tanpa membantah, minta maaf, koordinasikan ke Leader/PIC, dan tindak lanjuti secepatnya.',
    updatedAt: 0,
  },
  {
    id: 'sos_7',
    stepNumber: 7,
    title: 'Clear Up & Crumbing',
    targetTime: '≤ 2 menit setelah tamu selesai',
    standard:
      'Minta izin sebelum mengangkat piring/gelas kotor dari sisi kanan tamu. Bersihkan remah-remah di meja (crumbing) sebelum menawarkan hidangan berikutnya.',
    keyPoints:
      'Hindari menumpuk piring di depan tamu. Pastikan meja tetap rapi dan nyaman selama tamu masih berada di outlet.',
    updatedAt: 0,
  },
  {
    id: 'sos_8',
    stepNumber: 8,
    title: 'Offer Additional / Dessert & Review',
    targetTime: 'Setelah main course selesai',
    standard:
      'Tawarkan menu dessert, kopi/teh, atau minuman tambahan. Bila tamu tampak puas, arahkan dengan sopan untuk mengisi ulasan Google Review / GSI.',
    keyPoints:
      'Jangan memaksa tamu untuk review; sampaikan sebagai bentuk apresiasi atas kunjungan mereka.',
    updatedAt: 0,
  },
  {
    id: 'sos_9',
    stepNumber: 9,
    title: 'Billing & Payment',
    targetTime: '≤ 3 menit setelah diminta',
    standard:
      'Cek kembali kesesuaian item di bill sebelum menyerahkan dalam bill holder tertutup. Tanyakan promo/member yang berlaku, proses pembayaran dengan teliti, dan kembalikan kartu/uang kembalian beserta struk.',
    keyPoints:
      'Pastikan nominal pembayaran, EDC, QRIS, atau tunai dihitung ulang di depan tamu.',
    updatedAt: 0,
  },
  {
    id: 'sos_10',
    stepNumber: 10,
    title: 'Farewell & Thank You',
    targetTime: 'Saat tamu beranjak keluar',
    standard:
      'Bantu cek barang bawaan tamu agar tidak tertinggal di meja/kursi. Ucapkan terima kasih dengan tulus dan undang kembali ("Terima kasih atas kunjungannya Bapak/Ibu, ditunggu kedatangannya kembali!").',
    keyPoints:
      'Beri salam hormat dengan senyum hangat dan segera lakukan table reset untuk tamu berikutnya.',
    updatedAt: 0,
  },
];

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
    const sosSteps =
      Array.isArray(parsed.sosSteps) && parsed.sosSteps.length > 0
        ? parsed.sosSteps.map((s, idx) => ({
            ...s,
            stepNumber: idx + 1,
          }))
        : DEFAULT_SOS_STEPS.map((s) => ({ ...s }));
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
