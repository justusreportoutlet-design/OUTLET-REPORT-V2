import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  RESERVASI_BATCH_JSON_SCHEMA,
  extractJsonFromModelText,
  normalizeReservasiBatchJsonInput,
  normalizeReservasiJsonInput,
  type ExtractedReservasiPayload,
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

async function runReservationAiExtraction(params: {
  fileBase64?: string;
  mimeType?: string;
  rawText?: string;
  clientOcrText?: string;
  currentDate: string;
  outlet: string;
  staffOptions: string[];
}): Promise<{
  ocrText: string;
  reservations: ExtractedReservasiPayload[];
  summary: string;
}> {
  const ai = createGeminiClient();
  const staffHint =
    params.staffOptions.length > 0
      ? `Daftar nama staff Man Power outlet saat ini: ${params.staffOptions.join(', ')}. Jika ada nama staff penerima/PIC yang cocok atau mirip, gunakan nama persis dari daftar ini.`
      : 'Jika tertulis nama staff penerima reservasi / PIC, ekstrak namanya.';

  const instructionText = [
    'Kamu adalah sistem OCR & ekstraksi AI khusus reservasi restoran.',
    'Langkah 1 (OCR): Baca dan transkripsikan SEMUA teks yang terlihat pada foto/kamera/PDF secara verbatim ke field `ocrText` (termasuk tulisan tangan, header tanggal di atas halaman/chat, nomor meja, jam, pax, nomor telepon, area, pilihan menu, nama PIC/staff, dan catatan permintaan tamu).',
    'Langkah 2 (Mapping Kategori): Petakan setiap reservasi ke semua kategori pada array `reservations` (jika ada lebih dari 1 tamu/kelompok dalam 1 foto/PDF/chat, masukkan semuanya sebagai item terpisah).',
    `Tanggal referensi hari ini: ${params.currentDate}. ${params.outlet ? `Outlet: ${params.outlet}.` : ''}`,
    'Aturan mapping wajib per item reservasi:',
    '- tanggal: format YYYY-MM-DD. Jika ada header tanggal di atas daftar/chat (misal "Sabtu, 19 Des 2026" atau "Besok"), terapkan tanggal tersebut ke semua reservasi di bawahnya kecuali baris tersebut menyebut tanggal berbeda. Jika hanya tanggal & bulan tanpa tahun, pakai tahun referensi. "hari ini"/"today" -> tanggal referensi; "besok"/"tomorrow" -> +1 hari; "lusa" -> +2 hari. Jika sama sekali tidak ada tanggal di foto/teks, kosongkan "" atau gunakan tanggal referensi jika konteks jelas untuk hari ini.',
    '- namaTamu: nama tamu/pemesan bersih tanpa label seperti "Nama:", "Guest Name:", atau "An.".',
    '- nomorTelepon: nomor HP/WA tamu (misal 0812xxxx atau +62812xxxx), kosong "" jika tidak ada.',
    '- coverPax: jumlah tamu / pax berupa angka bulat saja sebagai string (misal "6").',
    '- table: pilih salah satu yang paling cocok dari T1 sampai T40, "Vip Small", atau "Vip Large" (contoh: "Table 5" / "Meja 5" -> "T5", "VIP Kecil" -> "Vip Small", "VIP Besar" -> "Vip Large"). Kosongkan "" jika tidak ada nomor meja.',
    '- jam: format 24 jam HH.MM antara 00.01 - 23.59 (tanpa AM/PM, contoh: "15.00", "19.30"; ubah 7 PM / 7 malam -> "19.00", 12:30 -> "12.30").',
    '- waktu: "Lunch" (jam 10.00-15.59 atau tertulis Lunch/Siang), "Dinner" (jam 16.00-23.59 atau tertulis Dinner/Malam), atau "".',
    '- area: "Smoking" (outdoor/smoking/teras) atau "Non Smoking" (indoor/AC/non smoking/NS), atau "".',
    '- pilihanMenu: "On the spot" (OTS / pesan di tempat) atau "Menu di awal" (Pre-order / PO / sudah pesan menu), atau "".',
    '- kategoriReservasi: "Sales Manager" (jika reservasi melalui Sales Manager / corporate / sales) atau "Regular" (tamu regular/biasa), atau "".',
    `- penerimaReservasi: ${staffHint}`,
    '- guestRequest: permintaan khusus tamu (misal birthday cake, baby chair, dekorasi, alergi, request menu, dll).',
    params.clientOcrText
      ? `\nReferensi teks OCR awal dari foto (gunakan gambar sebagai sumber utama untuk memverifikasi atau melengkapi karakter yang samar):\n"""\n${params.clientOcrText}\n"""`
      : '',
    params.rawText
      ? `\nTeks / Chat WhatsApp / Catatan Reservasi yang harus diekstrak:\n"""\n${params.rawText}\n"""`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const inputBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (params.fileBase64 && params.mimeType) {
    if (params.mimeType.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        mime_type: params.mimeType,
        data: params.fileBase64,
      });
    } else if (params.mimeType === 'application/pdf') {
      inputBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: params.fileBase64,
      });
    }
  }
  inputBlocks.push({ type: 'text', text: instructionText });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: inputBlocks,
    system_instruction:
      'You are an accurate restaurant reservation OCR and structured extraction engine. First perform faithful verbatim OCR of every visible line, header date, handwritten note, phone number, table, time, menu choice, area, and request, then output strict JSON matching the schema.',
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RESERVASI_BATCH_JSON_SCHEMA,
    },
  });

  const modelText = extractInteractionOutputText(
    interaction as {
      output_text?: string;
      steps?: Array<{
        type?: string;
        content?: Array<{ type?: string; text?: string }>;
      }>;
    },
  );
  const parsedObj = extractJsonFromModelText(modelText) ?? {};
  const ocrTextRaw =
    typeof parsedObj.ocrText === 'string' ? parsedObj.ocrText.trim() : '';
  const ocrText =
    ocrTextRaw || params.clientOcrText?.trim() || params.rawText?.trim() || '';
  const reservations = normalizeReservasiBatchJsonInput(parsedObj, {
    referenceDateISO: params.currentDate,
    staffOptions: params.staffOptions,
  });
  const summaryRaw =
    typeof parsedObj.summary === 'string' ? parsedObj.summary.trim() : '';
  const summary =
    summaryRaw ||
    (reservations.length > 0
      ? `OCR berhasil membaca ${reservations.length} data reservasi.`
      : 'Tidak ditemukan data reservasi yang jelas.');

  return { ocrText, reservations, summary };
}

function handleAiRouteError(res: Response, err: unknown, contextLabel: string): void {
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
      ? (err as { status: number }).status
      : 500;

  if (
    status === 403 ||
    status === 400 ||
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED')
  ) {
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

  console.error(`Error in ${contextLabel}:`, err);
  res.status(500).json({
    error: `Gagal memproses data reservasi dengan AI: ${message || 'Kesalahan server'}`,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/reservasi/ai-upload', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        fileBase64?: unknown;
        imageBase64?: unknown;
        mimeType?: unknown;
        rawText?: unknown;
        clientOcrText?: unknown;
        currentDate?: unknown;
        outlet?: unknown;
        staffOptions?: unknown;
      };

      const fileBase64 =
        typeof body.fileBase64 === 'string' && body.fileBase64.trim()
          ? body.fileBase64.trim()
          : typeof body.imageBase64 === 'string'
            ? body.imageBase64.trim()
            : '';
      const mimeType =
        typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const rawText =
        typeof body.rawText === 'string' ? body.rawText.trim() : '';
      const clientOcrText =
        typeof body.clientOcrText === 'string' ? body.clientOcrText.trim() : '';

      const hasValidFile =
        Boolean(fileBase64) &&
        (mimeType.startsWith('image/') || mimeType === 'application/pdf');
      if (!hasValidFile && !rawText && !clientOcrText) {
        res.status(400).json({
          error:
            'Kirim foto/kamera OCR, file PDF, atau teks/chat WhatsApp reservasi terlebih dahulu.',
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
        ? body.staffOptions.filter(
            (s): s is string => typeof s === 'string' && s.trim().length > 0,
          )
        : [];

      const { ocrText, reservations, summary } = await runReservationAiExtraction({
        fileBase64: hasValidFile ? fileBase64 : undefined,
        mimeType: hasValidFile ? mimeType : undefined,
        rawText,
        clientOcrText,
        currentDate,
        outlet,
        staffOptions,
      });

      const payloadJson =
        reservations.length === 1
          ? reservations[0]
          : { summary, reservations };

      res.json({
        ocrText,
        summary,
        reservations,
        data: reservations[0] ?? normalizeReservasiJsonInput({}),
        rawJson: JSON.stringify(payloadJson, null, 2),
      });
    } catch (err: unknown) {
      handleAiRouteError(res, err, '/api/reservasi/ai-upload');
    }
  });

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
        ? body.staffOptions.filter(
            (s): s is string => typeof s === 'string' && s.trim().length > 0,
          )
        : [];

      const { ocrText, reservations, summary } = await runReservationAiExtraction({
        fileBase64: imageBase64,
        mimeType,
        currentDate,
        outlet,
        staffOptions,
      });

      const first = reservations[0] ?? normalizeReservasiJsonInput({});
      const payloadJson =
        reservations.length > 1 ? { summary, reservations } : first;

      res.json({
        ocrText,
        summary,
        data: first,
        reservations,
        rawJson: JSON.stringify(payloadJson, null, 2),
      });
    } catch (err: unknown) {
      handleAiRouteError(res, err, '/api/reservasi/extract-photo');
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
