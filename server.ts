import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  RESERVASI_JSON_SCHEMA,
  extractJsonFromModelText,
  normalizeReservasiJsonInput,
} from './src/utils/reservasiJson.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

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

function extractInteractionOutputText(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  const direct = interaction.output_text?.trim();
  if (direct) return direct;
  const parts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          parts.push(block.text);
        }
      }
    }
  }
  return parts.join('').trim();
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
        'Baca foto atau gambar kamera data reservasi restoran ini secara teliti (bisa berupa chat WhatsApp, form reservasi, catatan tulisan tangan, buku reservasi, atau struk booking) dan keluarkan hasilnya sebagai JSON sesuai skema.',
        `Tanggal referensi hari ini: ${currentDate}. ${outlet ? `Outlet: ${outlet}.` : ''}`,
        'Isi setiap kategori hanya berdasarkan informasi yang terlihat di foto/gambar. Jika tidak ditemukan, isi dengan string kosong "".',
        'Aturan mapping JSON wajib:',
        '- tanggal: format YYYY-MM-DD. Jika di foto hanya ada tanggal & bulan tanpa tahun, gunakan tahun dari tanggal referensi. Jika tertulis "besok"/"tomorrow" hitung +1 hari dari tanggal referensi.',
        '- namaTamu: nama tamu/pemesan bersih tanpa label seperti "Nama:", "Guest Name:", atau "An.".',
        '- nomorTelepon: nomor HP/WA tamu (misal 0812xxxx atau +62812xxxx).',
        '- coverPax: jumlah tamu / pax berupa angka bulat saja sebagai string (misal "6").',
        '- table: pilih salah satu yang paling cocok dari T1 sampai T40, "Vip Small", atau "Vip Large" (contoh: "Table 5" / "Meja 5" -> "T5", "VIP Kecil" -> "Vip Small", "VIP Besar" -> "Vip Large"). Kosongkan "" jika tidak ada nomor meja.',
        '- jam: format 24 jam HH.MM antara 00.01 - 23.59 (tanpa AM/PM, contoh: "15.00", "19.30"; ubah 7 PM / 7 malam -> "19.00", 12:30 -> "12.30").',
        '- waktu: "Lunch" (jam 10.00-15.59 atau tertulis Lunch/Siang), "Dinner" (jam 16.00-23.59 atau tertulis Dinner/Malam), atau "".',
        '- area: "Smoking" (atau outdoor/smoking/teras) atau "Non Smoking" (atau indoor/AC/non smoking/NS), atau "".',
        '- pilihanMenu: "On the spot" (atau OTS / pesan di tempat) atau "Menu di awal" (atau Pre-order / PO / sudah pesan menu), atau "".',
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
          'You are an accurate restaurant reservation OCR and JSON extraction engine. Read uploaded photos and camera images carefully (including Indonesian/English handwriting and WhatsApp chats) and output strict JSON matching the schema.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESERVASI_JSON_SCHEMA,
        },
      });

      const rawText = extractInteractionOutputText(
        interaction as {
          output_text?: string;
          steps?: Array<{
            type?: string;
            content?: Array<{ type?: string; text?: string }>;
          }>;
        },
      );
      const parsedObj = extractJsonFromModelText(rawText) ?? {};
      const data = normalizeReservasiJsonInput(parsedObj, {
        referenceDateISO: currentDate,
        staffOptions,
      });

      res.json({
        data,
        rawJson: JSON.stringify(data, null, 2),
      });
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
