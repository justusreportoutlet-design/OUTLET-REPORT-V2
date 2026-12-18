import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const VALID_TABLES = [
  ...Array.from({ length: 40 }, (_, i) => `T${i + 1}`),
  'Vip Small',
  'Vip Large',
];

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeTableChoice(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
  if (lower.includes('vip')) {
    if (lower.includes('small') || lower.includes('kecil')) return 'Vip Small';
    if (lower.includes('large') || lower.includes('besar') || lower.includes('big')) {
      return 'Vip Large';
    }
  }
  const numMatch = /(?:table|meja|tbl|t)?\s*#?\s*(\d{1,2})\b/i.exec(lower);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 40) {
      return `T${n}`;
    }
  }
  const exact = VALID_TABLES.find((t) => t.toLowerCase() === lower);
  return exact ?? '';
}

function normalizeJam24h(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  const isPm = lower.includes('pm') || lower.includes('malam') || lower.includes('sore');
  const isAm = lower.includes('am') || lower.includes('pagi');
  const match = /(\d{1,2})[:.](\d{2})/.exec(lower);
  if (!match) {
    const hourOnly = /\b(\d{1,2})\s*(?:pm|am)\b/i.exec(lower);
    if (!hourOnly) return '';
    let hh = Number(hourOnly[1]);
    if (isPm && hh < 12) hh += 12;
    if (isAm && hh === 12) hh = 0;
    if (hh < 0 || hh > 23) return '';
    return hh === 0 ? '00.01' : `${String(hh).padStart(2, '0')}.00`;
  }
  let hh = Number(match[1]);
  const mm = Number(match[2]);
  if (isPm && hh < 12) hh += 12;
  if (isAm && hh === 12) hh = 0;
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return '';
  }
  if (hh === 0 && mm === 0) return '00.01';
  return `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`;
}

function normalizeWaktu(rawWaktu: string, normalizedJam: string): '' | 'Lunch' | 'Dinner' {
  if (normalizedJam) {
    const hh = Number(normalizedJam.slice(0, 2));
    if (Number.isInteger(hh)) {
      if (hh >= 10 && hh <= 15) return 'Lunch';
      if (hh >= 16 && hh <= 23) return 'Dinner';
    }
  }
  const lower = (rawWaktu || '').trim().toLowerCase();
  if (lower.includes('lunch') || lower.includes('siang')) return 'Lunch';
  if (lower.includes('dinner') || lower.includes('malam')) return 'Dinner';
  return '';
}

function normalizeArea(raw: string): '' | 'Smoking' | 'Non Smoking' {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.includes('non') || lower.includes('no smok') || lower.includes('indoor') || lower.includes('ac')) {
    return 'Non Smoking';
  }
  if (lower.includes('smok') || lower.includes('outdoor')) {
    return 'Smoking';
  }
  return '';
}

function normalizeMenuChoice(raw: string): '' | 'On the spot' | 'Menu di awal' {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.includes('spot') || lower.includes('ots') || lower.includes('di tempat')) {
    return 'On the spot';
  }
  if (lower.includes('awal') || lower.includes('pre') || lower.includes('order')) {
    return 'Menu di awal';
  }
  return '';
}

function normalizePhone(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/[^\d+\-\s]/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeIsoDate(raw: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function normalizeCover(raw: string): string {
  const digits = (raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? String(n) : '';
}

interface ExtractedReservasiPayload {
  tanggal: string;
  namaTamu: string;
  nomorTelepon: string;
  coverPax: string;
  table: string;
  jam: string;
  waktu: '' | 'Lunch' | 'Dinner';
  area: '' | 'Smoking' | 'Non Smoking';
  pilihanMenu: '' | 'On the spot' | 'Menu di awal';
  penerimaReservasi: string;
  guestRequest: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/reservasi/extract-photo', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        currentDate?: unknown;
        outlet?: unknown;
        staffOptions?: unknown;
      };

      const imageBase64 =
        typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType =
        typeof body.mimeType === 'string' ? body.mimeType.trim() : '';

      if (!imageBase64 || !mimeType.startsWith('image/')) {
        res.status(400).json({
          error: 'File foto tidak valid. Unggah gambar JPG, PNG, atau WEBP.',
        });
        return;
      }

      const currentDate =
        typeof body.currentDate === 'string' && body.currentDate.trim()
          ? body.currentDate.trim()
          : new Date().toISOString().slice(0, 10);
      const outlet =
        typeof body.outlet === 'string' ? body.outlet.trim() : '';
      const staffOptions = Array.isArray(body.staffOptions)
        ? body.staffOptions.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        : [];

      const ai = createGeminiClient();

      const staffHint =
        staffOptions.length > 0
          ? `Daftar nama staff Man Power outlet saat ini: ${staffOptions.join(', ')}. Jika ada nama staff penerima/PIC yang cocok atau mirip, gunakan nama persis dari daftar ini.`
          : 'Jika tertulis nama staff penerima reservasi / PIC, ekstrak namanya.';

      const prompt = [
        'Baca foto/screenshot data reservasi restoran ini secara teliti (bisa berupa chat WhatsApp, form reservasi, catatan tulisan tangan, atau struk booking).',
        `Tanggal referensi hari ini: ${currentDate}. ${outlet ? `Outlet: ${outlet}.` : ''}`,
        'Isi setiap kategori hanya berdasarkan informasi yang terlihat di foto. Jika tidak ditemukan di foto, isi dengan string kosong "".',
        'Aturan format wajib:',
        '- tanggal: format YYYY-MM-DD. Jika di foto hanya ada tanggal & bulan tanpa tahun, gunakan tahun dari tanggal referensi.',
        '- namaTamu: nama tamu/pemesan (bersih tanpa label "Nama:").',
        '- nomorTelepon: nomor HP/WA tamu (misal 0812xxxx atau +62812xxxx).',
        '- coverPax: jumlah tamu / pax berupa angka bulat saja sebagai string (misal "6").',
        '- table: pilih salah satu yang paling cocok dari T1 sampai T40, "Vip Small", atau "Vip Large" (contoh: "Table 5" / "Meja 5" -> "T5", "VIP Kecil" -> "Vip Small", "VIP Besar" -> "Vip Large"). Kosongkan "" jika tidak ada nomor meja.',
        '- jam: format 24 jam HH.MM antara 00.01 - 23.59 (tanpa AM/PM, contoh: "15.00", "19.30"; ubah 7 PM -> "19.00", 12:30 -> "12.30").',
        '- waktu: "Lunch" (jam 10.00-15.59 atau tertulis Lunch/Siang), "Dinner" (jam 16.00-23.59 atau tertulis Dinner/Malam), atau "".',
        '- area: "Smoking" (atau outdoor/smoking) atau "Non Smoking" (atau indoor/AC/non smoking), atau "".',
        '- pilihanMenu: "On the spot" atau "Menu di awal", atau "".',
        `- penerimaReservasi: ${staffHint}`,
        '- guestRequest: permintaan khusus tamu (misal birthday cake, baby chair, dekorasi, alergi, request menu, dll).',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction:
          'You are an accurate restaurant reservation OCR and data extraction engine. Extract only facts visible in the image and follow the JSON schema strictly.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              tanggal: {
                type: 'string',
                description: 'Tanggal reservasi format YYYY-MM-DD atau kosong.',
              },
              namaTamu: {
                type: 'string',
                description: 'Nama tamu atau pemesan.',
              },
              nomorTelepon: {
                type: 'string',
                description: 'Nomor telepon/WA pemesan.',
              },
              coverPax: {
                type: 'string',
                description: 'Jumlah pax berupa angka saja, contoh "6".',
              },
              table: {
                type: 'string',
                description: 'Nomor table (T1-T40, Vip Small, Vip Large) atau kosong.',
              },
              jam: {
                type: 'string',
                description: 'Jam spesifik 24 jam format HH.MM (00.01 - 23.59) atau kosong.',
              },
              waktu: {
                type: 'string',
                description: '"Lunch", "Dinner", atau "".',
              },
              area: {
                type: 'string',
                description: '"Smoking", "Non Smoking", atau "".',
              },
              pilihanMenu: {
                type: 'string',
                description: '"On the spot", "Menu di awal", atau "".',
              },
              penerimaReservasi: {
                type: 'string',
                description: 'Nama staff penerima reservasi atau kosong.',
              },
              guestRequest: {
                type: 'string',
                description: 'Catatan atau permintaan khusus tamu.',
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
              'penerimaReservasi',
              'guestRequest',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText) as Partial<Record<keyof ExtractedReservasiPayload, unknown>>;

      const str = (key: keyof ExtractedReservasiPayload): string =>
        typeof parsed[key] === 'string' ? (parsed[key] as string).trim() : '';

      const normJam = normalizeJam24h(str('jam'));
      const normWaktu = normalizeWaktu(str('waktu'), normJam);

      const rawStaff = str('penerimaReservasi');
      const matchedStaff =
        rawStaff && staffOptions.length > 0
          ? staffOptions.find((s) => s.toLowerCase() === rawStaff.toLowerCase()) ||
            staffOptions.find(
              (s) =>
                s.toLowerCase().includes(rawStaff.toLowerCase()) ||
                rawStaff.toLowerCase().includes(s.toLowerCase()),
            ) ||
            rawStaff
          : rawStaff;

      const data: ExtractedReservasiPayload = {
        tanggal: normalizeIsoDate(str('tanggal')),
        namaTamu: str('namaTamu'),
        nomorTelepon: normalizePhone(str('nomorTelepon')),
        coverPax: normalizeCover(str('coverPax')),
        table: normalizeTableChoice(str('table')),
        jam: normJam,
        waktu: normWaktu,
        area: normalizeArea(str('area')),
        pilihanMenu: normalizeMenuChoice(str('pilihanMenu')),
        penerimaReservasi: matchedStaff,
        guestRequest: str('guestRequest'),
      };

      res.json({ data });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'MISSING_API_KEY') {
        res.status(500).json({
          error:
            'GEMINI_API_KEY belum tersedia. Periksa konfigurasi di panel Settings > Secrets.',
        });
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? ((err as { status: number }).status)
          : 500;

      if (status === 403 || status === 400 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(status >= 400 && status < 600 ? status : 400).json({
          error:
            'Akses Gemini API ditolak atau kunci API tidak valid. Silakan periksa API key pada panel Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Batas kuota permintaan Gemini API tercapai. Coba lagi beberapa saat lagi atau periksa paket billing pada panel Settings > Secrets.',
        });
        return;
      }

      console.error('Error extracting reservation photo:', err);
      res.status(500).json({
        error: `Gagal membaca foto reservasi: ${message || 'Kesalahan server'}`,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
