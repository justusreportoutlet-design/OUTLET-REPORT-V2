import {
  isReservasiPayloadMeaningful,
  matchStaffName,
  normalizeArea,
  normalizeCover,
  normalizeIsoDate,
  normalizeJam24h,
  normalizeKategoriReservasi,
  normalizeMenuChoice,
  normalizePhone,
  normalizeReservasiJsonInput,
  normalizeTableChoice,
  normalizeWaktu,
  type ExtractedReservasiPayload,
} from './reservasiJson';

export interface PreprocessedPhoto {
  fileBase64: string;
  mimeType: string;
  ocrImageUrl?: string;
  previewUrl: string;
}

export async function preprocessPhotoForOcr(
  file: File,
): Promise<PreprocessedPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat pratinjau foto.'));
      el.src = objectUrl;
    });

    const maxDim = 2200;
    const scale = Math.min(
      1,
      maxDim / Math.max(img.width || 1, img.height || 1),
    );
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    // 1. Standard crisp JPEG for Vision OCR
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = width;
    colorCanvas.height = height;
    const colorCtx = colorCanvas.getContext('2d');
    if (colorCtx) {
      colorCtx.fillStyle = '#FFFFFF';
      colorCtx.fillRect(0, 0, width, height);
      colorCtx.drawImage(img, 0, 0, width, height);
    }
    const colorDataUrl = colorCanvas.toDataURL('image/jpeg', 0.92);
    const colorBase64 = colorDataUrl.split(',')[1] ?? '';

    // 2. High-contrast grayscale image for Tesseract OCR accuracy
    let ocrImageUrl: string | undefined;
    try {
      const ocrCanvas = document.createElement('canvas');
      ocrCanvas.width = width;
      ocrCanvas.height = height;
      const ocrCtx = ocrCanvas.getContext('2d');
      if (ocrCtx) {
        ocrCtx.fillStyle = '#FFFFFF';
        ocrCtx.fillRect(0, 0, width, height);
        ocrCtx.filter = 'grayscale(100%) contrast(135%) brightness(105%)';
        ocrCtx.drawImage(img, 0, 0, width, height);
        ocrImageUrl = ocrCanvas.toDataURL('image/png');
      }
    } catch {
      ocrImageUrl = colorDataUrl;
    }

    if (colorBase64) {
      return {
        fileBase64: colorBase64,
        mimeType: 'image/jpeg',
        ocrImageUrl,
        previewUrl: objectUrl,
      };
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
    fileBase64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
    mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
    ocrImageUrl: dataUrl,
    previewUrl: objectUrl,
  };
}

export async function runBrowserOcr(
  imageSource: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  if (!imageSource) return '';
  try {
    const Tesseract = await import('tesseract.js');
    const ocrPromise = Tesseract.recognize(imageSource, 'eng', {
      logger: (msg: { status?: string; progress?: number }) => {
        if (
          msg.status === 'recognizing text' &&
          typeof msg.progress === 'number'
        ) {
          onProgress?.(Math.min(99, Math.round(msg.progress * 100)));
        }
      },
    }).then((result) => (result?.data?.text ?? '').trim());

    const timeoutPromise = new Promise<string>((resolve) => {
      window.setTimeout(() => resolve(''), 14000);
    });

    const text = await Promise.race([ocrPromise, timeoutPromise]);
    onProgress?.(100);
    return text;
  } catch {
    return '';
  }
}

function cleanLabelValue(raw: string): string {
  return raw
    .replace(/^[\s*•\-:>]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectDateInLine(
  line: string,
  referenceDateISO?: string,
): string {
  const clean = line.trim();
  if (!clean) return '';
  // Explicit date label
  const labeled =
    /(?:tanggal|tgl|date|hari|reservasi\s+tgl|reservasi\s+tanggal)\s*[:=\-]?\s*(.+)$/i.exec(
      clean,
    );
  if (labeled?.[1]) {
    const parsed = normalizeIsoDate(labeled[1], referenceDateISO);
    if (parsed) return parsed;
  }
  return normalizeIsoDate(clean, referenceDateISO);
}

function splitOcrIntoBlocks(
  rawText: string,
  referenceDateISO?: string,
): Array<{ blockText: string; inheritedDate: string }> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\u00a0/g, ' ').trim());

  let sectionDate = '';
  const blocks: Array<{ blockText: string; inheritedDate: string }> = [];
  let currentLines: string[] = [];
  let currentBlockDate = '';

  const flushBlock = () => {
    const joined = currentLines.join('\n').trim();
    if (joined) {
      blocks.push({
        blockText: joined,
        inheritedDate: currentBlockDate || sectionDate,
      });
    }
    currentLines = [];
    currentBlockDate = '';
  };

  for (const line of lines) {
    if (!line) {
      flushBlock();
      continue;
    }

    // Detect standalone section date headers (e.g. "*RESERVASI TODAY*", "Date,day : 19 Desember 2026", "Tanggal: 20/12/2026")
    const isHeaderDateLine =
      /^(?:\*?\s*reservasi\b|(?:tanggal|tgl|date|date\s*,?\s*day)\s*[:=\-]|(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b)/i.test(
        line.replace(/[*_]/g, ''),
      );
    const detectedDate = detectDateInLine(
      line.replace(/[*_]/g, ''),
      referenceDateISO,
    );

    if (
      isHeaderDateLine &&
      detectedDate &&
      !/\bpax\b|\bt\d{1,2}\b|\b08\d{6,}/i.test(line)
    ) {
      flushBlock();
      sectionDate = detectedDate;
      continue;
    }

    if (/^\*?_?Total\s+Reservasi/i.test(line)) {
      flushBlock();
      break;
    }

    // Numbered list item like "1." or "1. Bpk Andi" or "2)"
    const isNumberedStart = /^\d{1,2}\s*[.)]\s*/.test(line);
    const isGuestLabelStart =
      /^[*•\-\s]*(?:guest\s*name|nama\s*tamu|nama\s*pemesan|nama)\s*[:=\-]/i.test(
        line,
      ) &&
      currentLines.some((prev) =>
        /(?:guest\s*name|nama\s*tamu|nama\s*pemesan|nama)\s*[:=\-]/i.test(
          prev,
        ),
      );

    if (isNumberedStart || isGuestLabelStart) {
      flushBlock();
      currentBlockDate = sectionDate;
    }

    if (!currentBlockDate && detectedDate && isHeaderDateLine) {
      currentBlockDate = detectedDate;
    }
    currentLines.push(line);
  }
  flushBlock();

  return blocks;
}

function parseSingleOcrBlock(
  blockText: string,
  inheritedDate: string,
  options?: { referenceDateISO?: string; staffOptions?: string[] },
): ExtractedReservasiPayload | null {
  const refDate = options?.referenceDateISO;
  const staffOptions = options?.staffOptions ?? [];
  const lines = blockText
    .split(/\r?\n/)
    .map((l) => l.replace(/^\d{1,2}\s*[.)]\s*/, '').trim())
    .filter(Boolean);

  const rawFields: Record<string, string> = {};
  const unlabeledLines: string[] = [];

  for (const line of lines) {
    const cleaned = line.replace(/^[*•\-]\s*/, '').trim();
    const kv = /^([a-zA-Z\s/()._-]{2,28}?)\s*[:=]\s*(.+)$/.exec(cleaned);
    if (kv) {
      const key = kv[1].trim().toLowerCase();
      const val = cleanLabelValue(kv[2]);
      if (
        key.includes('nama') ||
        key.includes('guest name') ||
        key === 'guest' ||
        key === 'pemesan'
      ) {
        rawFields.namaTamu = val;
        continue;
      }
      if (
        key.includes('telp') ||
        key.includes('telepon') ||
        key.includes('phone') ||
        key.includes('hp') ||
        key === 'wa' ||
        key.includes('whatsapp')
      ) {
        rawFields.nomorTelepon = val;
        continue;
      }
      if (key.includes('cover') || key.includes('pax') || key.includes('jumlah')) {
        rawFields.coverPax = val;
        continue;
      }
      if (key.includes('table') || key.includes('meja') || key === 'tbl') {
        rawFields.table = val;
        continue;
      }
      if (key.includes('time') || key.includes('waktu') || key === 'sesi') {
        rawFields.waktuOrJam = val;
        continue;
      }
      if (key === 'jam' || key.includes('jam kedatangan') || key === 'pukul') {
        rawFields.jam = val;
        continue;
      }
      if (key.includes('tanggal') || key === 'tgl' || key.includes('date')) {
        rawFields.tanggal = val;
        continue;
      }
      if (key.includes('area') || key.includes('ruang') || key.includes('seat')) {
        rawFields.area = val;
        continue;
      }
      if (key.includes('menu') || key.includes('order')) {
        rawFields.pilihanMenu = val;
        continue;
      }
      if (
        key.includes('kategori') ||
        key.includes('category') ||
        key.includes('jenis') ||
        key === 'type' ||
        key === 'tipe'
      ) {
        rawFields.kategoriReservasi = val;
        continue;
      }
      if (
        key.includes('penerima') ||
        key.includes('staff') ||
        key.includes('pic')
      ) {
        rawFields.penerimaReservasi = val;
        continue;
      }
      if (
        key.includes('request') ||
        key.includes('catatan') ||
        key.includes('note') ||
        key.includes('ket') ||
        key.includes('remark')
      ) {
        rawFields.guestRequest = val;
        continue;
      }
    }
    unlabeledLines.push(cleaned);
  }

  const fullText = [blockText, ...unlabeledLines].join(' ');

  // Extract date
  const parsedDate =
    normalizeIsoDate(rawFields.tanggal ?? '', refDate) ||
    normalizeIsoDate(fullText, refDate) ||
    inheritedDate ||
    '';

  // Extract phone
  const phoneMatch =
    /(?:\+62|62|0)[\s-]?8\d{1,3}(?:[\s-]?\d{2,5}){2,3}/.exec(fullText);
  const rawPhone = rawFields.nomorTelepon || phoneMatch?.[0] || '';

  // Extract pax
  const paxMatch =
    /\b(\d{1,3})\s*(?:pax|orang|org|tamu|guests?|person|people|cover)\b/i.exec(
      fullText,
    );
  const rawCover = rawFields.coverPax || paxMatch?.[1] || '';

  // Extract table
  const vipMatch = /\bvip\s*(?:small|kecil|large|besar|big|s|l)\b/i.exec(fullText);
  const tableMatch =
    /(?:^|[\s,(])(?:table|meja|tbl|t)\s*[-.:#]?\s*(?:no\.?\s*)?0?(\d{1,2})\b/i.exec(
      fullText,
    );
  const rawTable = rawFields.table || vipMatch?.[0] || tableMatch?.[0] || '';

  // Extract jam & waktu
  const timeFromKv = rawFields.jam || rawFields.waktuOrJam || '';
  const timeTokenMatch =
    /(?:(?:jam|pukul|pkl)\s*)?(\d{1,2}\s*[:.;,]\s*\d{2}\s*(?:wib|wita|wit|am|pm|pagi|siang|sore|malam|mlm)?|\b\d{1,2}\s*(?:am|pm|pagi|siang|sore|malam|mlm)\b|(?:jam|pukul|pkl)\s*\d{1,2}\b)/i.exec(
      timeFromKv || fullText,
    );
  const rawJam = rawFields.jam || timeTokenMatch?.[0] || '';
  const rawWaktu =
    rawFields.waktuOrJam ||
    (/\blunch\b|\bsiang\b/i.test(fullText)
      ? 'Lunch'
      : /\bdinner\b|\bmalam\b/i.test(fullText)
        ? 'Dinner'
        : '');

  // Extract area
  const rawArea =
    rawFields.area ||
    (/\b(?:non[\s-]*smoking|no[\s-]*smoking|indoor|bebas rokok|\bns\b)\b/i.test(
      fullText,
    )
      ? 'Non Smoking'
      : /\b(?:smoking|outdoor|teras|\bsm\b)\b/i.test(fullText)
        ? 'Smoking'
        : '');

  // Extract pilihan menu
  const rawMenu =
    rawFields.pilihanMenu ||
    (/\b(?:on\s*the\s*spot|\bots\b|pesan di tempat)\b/i.test(fullText)
      ? 'On the spot'
      : /\b(?:menu\s*di\s*awal|pre[\s-]*order|preorder|\bpo\b|sudah pesan)\b/i.test(
            fullText,
          )
        ? 'Menu di awal'
        : '');

  // Extract kategori reservasi (Sales Manager / Regular)
  const rawKategori =
    rawFields.kategoriReservasi ||
    (/\b(?:sales\s*manager|marketing|corporate)\b/i.test(fullText)
      ? 'Sales Manager'
      : /\b(?:regular|reguler)\b/i.test(fullText)
        ? 'Regular'
        : '');

  // Extract staff PIC from Man Power list if mentioned in text
  let rawStaff = rawFields.penerimaReservasi || '';
  if (!rawStaff && staffOptions.length > 0) {
    const lowerAll = fullText.toLowerCase();
    const matchedStaff = staffOptions.find((name) => {
      const cleanName = name.trim().toLowerCase();
      return cleanName.length >= 3 && lowerAll.includes(cleanName);
    });
    if (matchedStaff) rawStaff = matchedStaff;
  }

  // Extract Guest Name fallback from first unlabeled line if not labeled
  let rawNama = rawFields.namaTamu || '';
  if (!rawNama && unlabeledLines.length > 0) {
    let candidate = unlabeledLines[0]
      .replace(/(?:\+62|62|0)[\s-]?8\d{1,3}(?:[\s-]?\d{2,5}){2,3}/g, ' ')
      .replace(/\b\d{1,3}\s*(?:pax|orang|org|tamu|guests?|cover)\b/gi, ' ')
      .replace(/(?:table|meja|tbl|t)\s*[-.:#]?\s*0?\d{1,2}\b/gi, ' ')
      .replace(/\bvip\s*(?:small|kecil|large|besar|big)\b/gi, ' ')
      .replace(/(?:jam|pukul|pkl)?\s*\d{1,2}\s*[:.;,]\s*\d{2}\s*(?:wib|wita|wit|am|pm)?/gi, ' ')
      .replace(/\b(?:jam|pukul|pkl)\b/gi, ' ')
      .replace(/\b(?:hari\s+ini|besok|lusa|today|tomorrow|tmrw|bsk)\b/gi, ' ')
      .replace(/\b(?:non[\s-]*smoking|smoking|indoor|outdoor|lunch|dinner|on the spot|menu di awal|ots|po|sales manager|regular|reguler)\b/gi, ' ')
      .replace(/\b(?:an\.?|a\.?n\.?)\b/gi, ' ')
      .replace(/[,/|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate.length > 60) {
      candidate = candidate.split(/[,.;]/)[0]?.trim() ?? candidate.slice(0, 60);
    }
    rawNama = candidate;
  } else if (rawNama) {
    rawNama = rawNama.replace(/^(?:an\.?|a\.?n\.?|atas nama)\s+/i, '').trim();
  }

  // Guest request fallback
  let rawRequest = rawFields.guestRequest || '';
  if (!rawRequest) {
    const reqMatch =
      /\b(?:req(?:uest)?|note|catatan|btuh|butuh|minta)\s*[:\-]?\s*([^\n,;]+)/i.exec(
        fullText,
      );
    if (reqMatch?.[1]) {
      rawRequest = reqMatch[1].trim();
    } else if (/birthday|anniversary|baby\s*chair|window|alergi|no\s*pork|cake|dekor/i.test(fullText)) {
      const tags: string[] = [];
      if (/birthday|ultah|cake/i.test(fullText)) tags.push('Birthday');
      if (/anniversary|anniv/i.test(fullText)) tags.push('Anniversary');
      if (/baby\s*chair|kursi bayi/i.test(fullText)) tags.push('Baby Chair');
      if (/window/i.test(fullText)) tags.push('Window Seat');
      if (/no\s*pork|alergi/i.test(fullText)) tags.push('No Pork / Allergy');
      if (/dekor/i.test(fullText)) tags.push('Dekorasi');
      rawRequest = tags.join(', ');
    }
  }

  const normalized = normalizeReservasiJsonInput(
    {
      tanggal: parsedDate,
      namaTamu: rawNama,
      nomorTelepon: normalizePhone(rawPhone),
      coverPax: normalizeCover(rawCover),
      table: normalizeTableChoice(rawTable),
      jam: normalizeJam24h(rawJam),
      waktu: normalizeWaktu(rawWaktu, normalizeJam24h(rawJam)),
      area: normalizeArea(rawArea),
      pilihanMenu: normalizeMenuChoice(rawMenu),
      kategoriReservasi: normalizeKategoriReservasi(rawKategori),
      penerimaReservasi: matchStaffName(rawStaff, staffOptions),
      guestRequest: rawRequest,
    },
    { referenceDateISO: refDate, staffOptions },
  );

  return isReservasiPayloadMeaningful(normalized) ? normalized : null;
}

export function parseReservasiFromOcrText(
  rawText: string,
  options?: { referenceDateISO?: string; staffOptions?: string[] },
): ExtractedReservasiPayload[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return [];

  const blocks = splitOcrIntoBlocks(trimmed, options?.referenceDateISO);
  const results: ExtractedReservasiPayload[] = [];
  for (const { blockText, inheritedDate } of blocks) {
    const parsed = parseSingleOcrBlock(blockText, inheritedDate, options);
    if (parsed) {
      results.push(parsed);
    }
  }
  return results;
}

export function mergeOcrWithAiReservations(params: {
  aiList: ExtractedReservasiPayload[];
  ocrFallbackList: ExtractedReservasiPayload[];
}): ExtractedReservasiPayload[] {
  if (params.aiList.length === 0) return params.ocrFallbackList;
  if (params.ocrFallbackList.length === 0) return params.aiList;

  return params.aiList.map((aiItem, idx) => {
    const ocrItem =
      params.ocrFallbackList[idx] ??
      params.ocrFallbackList.find(
        (o) =>
          o.namaTamu &&
          aiItem.namaTamu &&
          o.namaTamu.toLowerCase() === aiItem.namaTamu.toLowerCase(),
      );
    if (!ocrItem) return aiItem;
    return {
      tanggal: aiItem.tanggal || ocrItem.tanggal,
      namaTamu: aiItem.namaTamu || ocrItem.namaTamu,
      nomorTelepon: aiItem.nomorTelepon || ocrItem.nomorTelepon,
      coverPax: aiItem.coverPax || ocrItem.coverPax,
      table: aiItem.table || ocrItem.table,
      jam: aiItem.jam || ocrItem.jam,
      waktu: aiItem.waktu || ocrItem.waktu,
      area: aiItem.area || ocrItem.area,
      pilihanMenu: aiItem.pilihanMenu || ocrItem.pilihanMenu,
      kategoriReservasi: aiItem.kategoriReservasi || ocrItem.kategoriReservasi,
      penerimaReservasi: aiItem.penerimaReservasi || ocrItem.penerimaReservasi,
      guestRequest: aiItem.guestRequest || ocrItem.guestRequest,
    };
  });
}
