import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Braces,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  MessageSquareText,
  Save,
  ScanText,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { MENUS, OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import { getActiveSessionUser, getTodayDateISO } from '../utils/analytics';
import { syncLocalArrayStoreToCloud } from '../utils/cloudSync';
import {
  createReservasiJsonTemplate,
  extractJsonFromModelText,
  normalizeReservasiBatchJsonInput,
  type ExtractedReservasiPayload,
} from '../utils/reservasiJson';
import {
  mergeOcrWithAiReservations,
  parseReservasiFromOcrText,
  preprocessPhotoForOcr,
  runBrowserOcr,
} from '../utils/reservasiOcr';

export interface AiItemConflictStatus {
  lockedMessage?: string;
  conflictMessages: string[];
}

export interface ReservasiAiUploadCoreProps {
  mode: 'form' | 'modal';
  outlet: string;
  isOutletLocked?: boolean;
  isEditing?: boolean;
  date: string;
  staffOptions: Array<{ name: string; role: string; department: string }>;
  onSelectOutlet?: (outlet: string) => void;
  onApplySingleToForm?: (payload: {
    item: ExtractedReservasiPayload;
    replaceEmpty: boolean;
  }) => { skippedLockedTable?: string };
  onBatchSaved?: (savedCount: number, skippedMessages: string[]) => void;
  checkItemLockOrConflict: (
    item: ExtractedReservasiPayload,
    targetDate: string,
    targetOutlet: string,
  ) => AiItemConflictStatus;
  currentFormSnapshot?: ExtractedReservasiPayload;
}

function formatShortDateBadge(isoDate: string): {
  label: string;
  tone: 'today' | 'tomorrow' | 'other';
} {
  const today = getTodayDateISO();
  const [y, m, d] = today.split('-').map(Number);
  const tmrDate = new Date(y, m - 1, d + 1);
  const tomorrow = `${tmrDate.getFullYear()}-${String(tmrDate.getMonth() + 1).padStart(2, '0')}-${String(tmrDate.getDate()).padStart(2, '0')}`;
  if (isoDate === today) return { label: `Today (${isoDate})`, tone: 'today' };
  if (isoDate === tomorrow)
    return { label: `Tomorrow (${isoDate})`, tone: 'tomorrow' };
  return { label: isoDate, tone: 'other' };
}

async function prepareNonImageUploadPayload(file: File): Promise<{
  fileBase64?: string;
  mimeType?: string;
  rawText?: string;
}> {
  const lowerName = file.name.toLowerCase();
  const isPdf =
    file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isTextLike =
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    /\.(txt|csv|json|md|log)$/i.test(lowerName);

  if (isTextLike) {
    const textContent = await file.text();
    return { rawText: textContent };
  }

  if (isPdf) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
      reader.readAsDataURL(file);
    });
    const commaIdx = dataUrl.indexOf(',');
    return {
      fileBase64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: 'application/pdf',
    };
  }

  return {};
}

export function ReservasiAiUploadCore({
  mode,
  outlet,
  isOutletLocked = false,
  isEditing = false,
  date,
  staffOptions,
  onSelectOutlet,
  onApplySingleToForm,
  onBatchSaved,
  checkItemLockOrConflict,
  currentFormSnapshot,
}: ReservasiAiUploadCoreProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [processing, setProcessing] = useState(false);
  const [ocrProgressLabel, setOcrProgressLabel] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showTextPanel, setShowTextPanel] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [showKeterangan, setShowKeterangan] = useState(false);

  const [showOcrPanel, setShowOcrPanel] = useState(false);
  const [ocrText, setOcrText] = useState('');

  const [showJsonPanel, setShowJsonPanel] = useState(false);
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(createReservasiJsonTemplate(date), null, 2),
  );
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonCopied, setJsonCopied] = useState(false);

  const [extractedItems, setExtractedItems] = useState<
    ExtractedReservasiPayload[]
  >([]);
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [aiSummary, setAiSummary] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const clearState = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setSourceLabel('');
    setOcrProgressLabel('');
    setErrorMsg(null);
    setInfoMsg(null);
    setSuccessMsg(null);
    setOcrText('');
    setExtractedItems([]);
    setSelectedIndexes(new Set());
    setAiSummary('');
  };

  const applyNormalizedExtractionResult = (params: {
    list: ExtractedReservasiPayload[];
    summary: string;
    resolvedOcrText: string;
    usedOfflineOcr?: boolean;
  }) => {
    const { list, summary, resolvedOcrText, usedOfflineOcr } = params;
    setExtractedItems(list);
    setSelectedIndexes(new Set(list.map((_, i) => i)));
    setAiSummary(summary);
    if (resolvedOcrText) {
      setOcrText(resolvedOcrText);
    }

    const formattedJson =
      list.length === 1
        ? JSON.stringify(list[0], null, 2)
        : JSON.stringify(
            {
              ocrText: resolvedOcrText,
              summary,
              reservations: list,
            },
            null,
            2,
          );
    setJsonText(formattedJson);

    if (list.length === 0) {
      setInfoMsg(
        'OCR selesai membaca sumber, namun belum menemukan detail reservasi yang jelas. Periksa Teks OCR atau edit Data JSON secara manual.',
      );
      if (resolvedOcrText) setShowOcrPanel(true);
      else setShowJsonPanel(true);
      return;
    }

    if (mode === 'form' && list.length === 1 && onApplySingleToForm) {
      const targetItem = list[0];
      const res = onApplySingleToForm({
        item: targetItem,
        replaceEmpty: !isEditing,
      });
      const resolvedDate = targetItem.tanggal?.trim() || date;
      const engineLabel = usedOfflineOcr ? 'OCR Foto Lokal' : 'OCR + AI';
      setSuccessMsg(
        res.skippedLockedTable
          ? `${engineLabel} mengisi data reservasi untuk tanggal ${resolvedDate} (Table ${res.skippedLockedTable} dilewati karena terkunci Check-in 3 jam).`
          : `${engineLabel} membaca semua kategori & otomatis mengisi form untuk Tanggal Reservasi ${resolvedDate}.`,
      );
    } else {
      const uniqueDates = Array.from(
        new Set(list.map((it) => it.tanggal?.trim() || date)),
      );
      setSuccessMsg(
        `OCR menemukan ${list.length} reservasi (${uniqueDates.join(', ')}) siap disimpan otomatis sesuai tanggal masing-masing.`,
      );
    }
  };

  const runHybridOcrAndAi = async (requestBody: {
    fileBase64?: string;
    mimeType?: string;
    ocrImageUrl?: string;
    rawText?: string;
    label: string;
    nextPreviewUrl?: string | null;
  }) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSuccessMsg(null);
    setJsonError(null);
    setProcessing(true);
    setOcrProgressLabel(
      requestBody.ocrImageUrl ? 'Membaca teks OCR foto...' : 'Memproses OCR & AI...',
    );
    setSourceLabel(requestBody.label);

    if (requestBody.nextPreviewUrl !== undefined) {
      if (previewUrl && previewUrl !== requestBody.nextPreviewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(requestBody.nextPreviewUrl ?? null);
    }

    const staffNames = staffOptions.map((s) => s.name);

    try {
      // Run browser OCR (if photo) AND server Vision OCR + extraction in parallel
      const browserOcrPromise = requestBody.ocrImageUrl
        ? runBrowserOcr(requestBody.ocrImageUrl, (pct) => {
            setOcrProgressLabel(`Scan OCR Foto (${pct}%)...`);
          })
        : Promise.resolve('');

      const serverAiPromise = (async () => {
        const response = await fetch('/api/reservasi/ai-upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileBase64: requestBody.fileBase64,
            mimeType: requestBody.mimeType,
            rawText: requestBody.rawText,
            currentDate: date,
            outlet,
            staffOptions: staffNames,
          }),
        });

        const responseText = await response.text();
        let payload: {
          ocrText?: string;
          summary?: string;
          reservations?: unknown[];
          data?: Record<string, unknown>;
          rawJson?: string;
          error?: string;
        } = {};

        try {
          payload = JSON.parse(responseText) as typeof payload;
        } catch {
          throw new Error(
            response.ok
              ? 'Respons server OCR/AI tidak berbentuk JSON yang valid.'
              : `Gagal menghubungi endpoint OCR Reservasi (${response.status}).`,
          );
        }

        if (!response.ok) {
          throw new Error(
            payload.error || 'Gagal memproses data reservasi dengan OCR/AI.',
          );
        }
        return payload;
      })();

      const [browserOcrSettled, serverAiSettled] = await Promise.allSettled([
        browserOcrPromise,
        serverAiPromise,
      ]);

      const browserOcrText =
        browserOcrSettled.status === 'fulfilled'
          ? browserOcrSettled.value.trim()
          : '';
      const serverPayload =
        serverAiSettled.status === 'fulfilled' ? serverAiSettled.value : null;

      const serverOcrText = serverPayload?.ocrText?.trim() || '';
      const combinedOcrText =
        serverOcrText || browserOcrText || requestBody.rawText?.trim() || '';

      const ocrFallbackList = parseReservasiFromOcrText(
        combinedOcrText || browserOcrText,
        {
          referenceDateISO: date,
          staffOptions: staffNames,
        },
      );

      if (serverPayload) {
        const serverNormalized = normalizeReservasiBatchJsonInput(
          serverPayload.reservations ?? serverPayload.data ?? [],
          {
            referenceDateISO: date,
            staffOptions: staffNames,
          },
        );
        const mergedList = mergeOcrWithAiReservations({
          aiList: serverNormalized,
          ocrFallbackList,
        });

        applyNormalizedExtractionResult({
          list: mergedList,
          summary: serverPayload.summary?.trim() || '',
          resolvedOcrText: combinedOcrText,
          usedOfflineOcr: false,
        });
        return;
      }

      // Server AI failed — fall back seamlessly to local Tesseract OCR + Category Parser
      if (ocrFallbackList.length > 0 || combinedOcrText) {
        applyNormalizedExtractionResult({
          list: ocrFallbackList,
          summary:
            ocrFallbackList.length > 0
              ? `OCR lokal membaca ${ocrFallbackList.length} reservasi dari foto.`
              : '',
          resolvedOcrText: combinedOcrText,
          usedOfflineOcr: true,
        });
        if (ocrFallbackList.length === 0 && serverAiSettled.status === 'rejected') {
          setErrorMsg(
            serverAiSettled.reason instanceof Error
              ? serverAiSettled.reason.message
              : 'Gagal memproses data dengan server AI.',
          );
        }
        return;
      }

      if (serverAiSettled.status === 'rejected') {
        throw serverAiSettled.reason;
      }
      throw new Error('Tidak ada teks atau data reservasi yang berhasil dibaca OCR.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memproses OCR data reservasi.',
      );
    } finally {
      setProcessing(false);
      setOcrProgressLabel('');
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(lower);
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const isTextLike =
      file.type.startsWith('text/') ||
      file.type === 'application/json' ||
      /\.(txt|csv|json|md|log)$/i.test(lower);

    if (!isImage && !isPdf && !isTextLike) {
      setErrorMsg(
        'Format file tidak didukung. Gunakan Foto (JPG/PNG/WEBP), PDF, atau TXT/CSV.',
      );
      return;
    }

    try {
      if (isImage) {
        const pre = await preprocessPhotoForOcr(file);
        await runHybridOcrAndAi({
          fileBase64: pre.fileBase64,
          mimeType: pre.mimeType,
          ocrImageUrl: pre.ocrImageUrl,
          label: `OCR Foto · ${file.name}`,
          nextPreviewUrl: pre.previewUrl,
        });
      } else {
        const prepared = await prepareNonImageUploadPayload(file);
        await runHybridOcrAndAi({
          fileBase64: prepared.fileBase64,
          mimeType: prepared.mimeType,
          rawText: prepared.rawText,
          label: file.name,
          nextPreviewUrl: null,
        });
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membaca file upload.',
      );
    }
  };

  const handleProcessText = async () => {
    const clean = pastedText.trim();
    if (!clean) {
      setErrorMsg(
        'Tempel chat WhatsApp atau teks catatan reservasi terlebih dahulu.',
      );
      return;
    }
    await runHybridOcrAndAi({
      rawText: clean,
      label: 'Teks / Chat WhatsApp',
      nextPreviewUrl: null,
    });
  };

  const handleReparseOcrText = () => {
    const clean = ocrText.trim();
    if (!clean) {
      setErrorMsg('Teks OCR masih kosong.');
      return;
    }
    setErrorMsg(null);
    const staffNames = staffOptions.map((s) => s.name);
    const parsedList = parseReservasiFromOcrText(clean, {
      referenceDateISO: date,
      staffOptions: staffNames,
    });
    applyNormalizedExtractionResult({
      list: parsedList,
      summary:
        parsedList.length > 0
          ? `Dipetakan ulang dari Teks OCR: ${parsedList.length} reservasi.`
          : '',
      resolvedOcrText: clean,
      usedOfflineOcr: true,
    });
  };

  const handleLoadJsonFromForm = () => {
    const snap = currentFormSnapshot ?? createReservasiJsonTemplate(date);
    setJsonText(JSON.stringify(snap, null, 2));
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

  const handleApplyJson = () => {
    const parsedObj = extractJsonFromModelText(jsonText);
    if (!parsedObj) {
      setJsonError(
        'Format JSON tidak valid. Pastikan tanda kurung kurawal { ... } atau array [ ... ] sudah benar.',
      );
      return;
    }

    const list = normalizeReservasiBatchJsonInput(parsedObj, {
      referenceDateISO: date,
      staffOptions: staffOptions.map((s) => s.name),
    });

    if (list.length === 0) {
      setJsonError('JSON valid, namun tidak ada data reservasi yang terisi.');
      return;
    }

    setJsonError(null);
    setExtractedItems(list);
    setSelectedIndexes(new Set(list.map((_, i) => i)));

    if (mode === 'form' && list.length === 1 && onApplySingleToForm) {
      const res = onApplySingleToForm({
        item: list[0],
        replaceEmpty: true,
      });
      setSuccessMsg(
        res.skippedLockedTable
          ? `JSON diterapkan ke form (Table ${res.skippedLockedTable} dilewati karena terkunci Check-in 3 jam).`
          : 'JSON berhasil diterapkan ke form reservasi sesuai tanggalnya.',
      );
    } else {
      setSuccessMsg(`${list.length} data reservasi dari JSON siap disimpan.`);
    }
  };

  const handleToggleIndex = (idx: number) => {
    setSelectedIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleSaveSelectedBatch = () => {
    const targetOutlet = outlet.trim();
    if (!targetOutlet) {
      setErrorMsg('Pilih Outlet terlebih dahulu sebelum menyimpan data reservasi.');
      return;
    }

    const chosen = extractedItems
      .map((item, idx) => ({ item, idx }))
      .filter(({ idx }) => selectedIndexes.has(idx));

    if (chosen.length === 0) {
      setErrorMsg('Pilih minimal 1 data reservasi yang ingin disimpan.');
      return;
    }

    const reservasiMenu = MENUS.find((m) => m.id === 'reservasi');
    const menuLabel = reservasiMenu?.label ?? 'RESERVASI';
    const activeUser = getActiveSessionUser();
    const skippedMessages: string[] = [];
    const recordsToAdd: SubmissionRecord[] = [];
    const baseTs = Date.now();

    chosen.forEach(({ item }, seq) => {
      const itemDate = item.tanggal?.trim() || date;
      const conflictInfo = checkItemLockOrConflict(item, itemDate, targetOutlet);
      let resolvedTable = item.table.trim();

      if (conflictInfo.lockedMessage && resolvedTable) {
        skippedMessages.push(
          `${item.namaTamu || 'Tamu'}: Table ${resolvedTable} dilewati (${conflictInfo.lockedMessage})`,
        );
        resolvedTable = '';
      }

      const vals = [
        item.namaTamu.trim(),
        resolvedTable,
        item.waktu.trim(),
        item.coverPax.trim(),
        item.area.trim(),
        item.guestRequest.trim(),
        item.penerimaReservasi.trim(),
        item.jam.trim(),
        item.nomorTelepon.trim(),
        item.pilihanMenu.trim(),
        '',
        '',
        '',
        item.kategoriReservasi.trim(),
      ];

      recordsToAdd.push({
        menu: 'reservasi',
        label: menuLabel,
        outlet: targetOutlet,
        date: itemDate,
        ts: baseTs + seq,
        vals,
        ...(activeUser.name ? { submittedByName: activeUser.name } : {}),
        ...(activeUser.role ? { submittedByRole: activeUser.role } : {}),
      });
    });

    try {
      const raw = localStorage.getItem('v2_data');
      const existing: SubmissionRecord[] = raw ? JSON.parse(raw) : [];
      existing.push(...recordsToAdd);
      localStorage.setItem('v2_data', JSON.stringify(existing));
    } catch {
      localStorage.setItem('v2_data', JSON.stringify(recordsToAdd));
    }

    void syncLocalArrayStoreToCloud('v2_data', targetOutlet);
    const savedDates = Array.from(new Set(recordsToAdd.map((r) => r.date)));
    setSuccessMsg(
      `${recordsToAdd.length} reservasi berhasil disimpan ke ${targetOutlet} sesuai tanggal (${savedDates.join(', ')})!`,
    );
    onBatchSaved?.(recordsToAdd.length, skippedMessages);
  };

  const selectedCount = selectedIndexes.size;

  return (
    <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-[#EEF2FF]/80 via-white to-sky-50/70 p-4 shadow-2xs space-y-3.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf,.txt,.csv,.json"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Header & Input Buttons */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C3BFF] to-[#1E2A8A] text-white shadow-xs">
            {processing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ScanText className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                OCR &amp; AI Khusus Upload Data Reservasi
              </p>
              <button
                type="button"
                onClick={() => setShowKeterangan((prev) => !prev)}
                aria-expanded={showKeterangan}
                aria-label="Baca keterangan AI OCR"
                title="Baca keterangan AI OCR"
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  showKeterangan
                    ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white'
                    : 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <AlertCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            {showKeterangan && (
              <div className="mt-1.5 rounded-xl border border-indigo-200/80 bg-white/95 px-3 py-2 text-xs leading-relaxed text-slate-600 shadow-2xs">
                Upload foto catatan/WA, kamera, atau PDF — OCR otomatis membaca semua kategori (Nama, Telp, Pax, Table, Jam, Lunch/Dinner, Area, Menu, Kategori Sales Manager / Regular, PIC, Request) dan langsung mengisi sesuai tanggal reservasi.
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#5B2BE8] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {processing ? ocrProgressLabel || 'Scan OCR...' : 'Upload Foto OCR / PDF'}
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
          >
            <Camera className="h-4 w-4" />
            Kamera OCR
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => setShowTextPanel((prev) => !prev)}
            aria-expanded={showTextPanel}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              showTextPanel
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-sky-200 bg-white text-sky-800 hover:bg-sky-50'
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
            Tempel Chat / Teks
          </button>

          <button
            type="button"
            onClick={() => setShowOcrPanel((prev) => !prev)}
            aria-expanded={showOcrPanel}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              showOcrPanel
                ? 'border-violet-700 bg-violet-700 text-white'
                : 'border-indigo-200 bg-white text-[#1E2A8A] hover:bg-indigo-50'
            }`}
          >
            <ScanText className="h-4 w-4" />
            Teks OCR
          </button>

          <button
            type="button"
            onClick={() => setShowJsonPanel((prev) => !prev)}
            aria-expanded={showJsonPanel}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              showJsonPanel
                ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                : 'border-indigo-200 bg-white text-[#1E2A8A] hover:bg-indigo-50'
            }`}
          >
            <Braces className="h-4 w-4" />
            Data JSON
          </button>

          {(previewUrl || extractedItems.length > 0 || ocrText) && !processing && (
            <button
              type="button"
              onClick={clearState}
              aria-label="Bersihkan hasil OCR"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
              Bersihkan
            </button>
          )}
        </div>
      </div>

      {/* Modal Outlet Picker when not locked */}
      {mode === 'modal' && onSelectOutlet && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <span className="text-xs font-bold text-slate-600">Outlet Tujuan:</span>
          {isOutletLocked ? (
            <span className="rounded-lg bg-[#EEF2FF] px-2.5 py-1 text-xs font-extrabold text-[#1E2A8A]">
              {outlet}
            </span>
          ) : (
            <select
              value={outlet}
              onChange={(e) => onSelectOutlet(e.target.value)}
              className="min-h-[36px] rounded-lg border border-slate-200 bg-[#F4F5F9] px-3 py-1 text-xs font-bold text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
            >
              <option value="">-- Pilih Outlet --</option>
              {OUTLETS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Text / WhatsApp Chat Input Mode */}
      {showTextPanel && (
        <div className="space-y-2 rounded-xl border border-sky-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="ai-reservasi-text"
              className="flex items-center gap-1.5 text-xs font-extrabold text-sky-900"
            >
              <FileText className="h-3.5 w-3.5 text-sky-600" />
              Tempel Pesan WhatsApp / Daftar Reservasi
            </label>
            <span className="text-[11px] text-slate-400">
              Bisa berisi 1 atau banyak reservasi sekaligus
            </span>
          </div>
          <textarea
            id="ai-reservasi-text"
            rows={4}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder={
              'Contoh:\n1. An. Bpk Hendra, 6 pax, tgl 19 Des jam 19.00, Non Smoking, T12, Menu di awal, 08123456789, req birthday cake\n2. Ibu Sari 4 pax besok Lunch 12.30 Smoking'
            }
            className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={processing}
              onClick={handleProcessText}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-sky-700 disabled:opacity-60"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Proses Teks dengan OCR &amp; AI
            </button>
          </div>
        </div>
      )}

      {/* Raw OCR Text Inspector / Reparser */}
      {showOcrPanel && (
        <div className="space-y-2 rounded-xl border border-violet-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="ocr-reservasi-raw"
              className="flex items-center gap-1.5 text-xs font-extrabold text-violet-900"
            >
              <ScanText className="h-3.5 w-3.5 text-violet-600" />
              Teks Hasil OCR Foto (Bisa Diedit &amp; Dipetakan Ulang)
            </label>
            <span className="text-[11px] text-slate-400">
              Otomatis terbaca saat upload foto/kamera
            </span>
          </div>
          <textarea
            id="ocr-reservasi-raw"
            rows={5}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="Hasil pembacaan teks OCR dari foto akan muncul di sini..."
            className="w-full rounded-xl border border-violet-200 bg-[#F4F5F9] p-3 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!ocrText.trim()}
              onClick={handleReparseOcrText}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-violet-800 disabled:opacity-50"
            >
              <ScanText className="h-3.5 w-3.5" />
              Petakan Ulang OCR ke Kategori
            </button>
          </div>
        </div>
      )}

      {/* Preview / Feedback */}
      {(previewUrl || sourceLabel || errorMsg || infoMsg || successMsg) && (
        <div className="flex flex-col gap-2.5 border-t border-indigo-100 pt-3 sm:flex-row sm:items-start">
          {previewUrl && (
            <img
              src={previewUrl}
              alt={sourceLabel || 'Foto reservasi'}
              className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover shadow-2xs"
            />
          )}
          <div className="flex-1 space-y-1.5 text-xs">
            {sourceLabel && (
              <p className="text-[11px] font-semibold text-slate-500">
                Sumber: {sourceLabel}
              </p>
            )}
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
              >
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                {infoMsg}
              </p>
            )}
            {successMsg && (
              <div className="flex items-start gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p>{successMsg}</p>
                  {aiSummary && (
                    <p className="mt-0.5 text-[11px] font-normal text-emerald-800">
                      {aiSummary}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Extracted Reservations Checklist & Batch Save */}
      {extractedItems.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-indigo-200/80 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#1E2A8A]">
              Hasil Pembacaan OCR ({extractedItems.length} Reservasi)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {extractedItems.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIndexes(
                      selectedCount === extractedItems.length
                        ? new Set()
                        : new Set(extractedItems.map((_, i) => i)),
                    )
                  }
                  className="text-[11px] font-bold text-[#6C3BFF] hover:underline"
                >
                  {selectedCount === extractedItems.length
                    ? 'Batal Pilih Semua'
                    : 'Pilih Semua'}
                </button>
              )}
              {(mode === 'modal' || extractedItems.length > 1) && (
                <button
                  type="button"
                  onClick={handleSaveSelectedBatch}
                  disabled={selectedCount === 0}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan Sesuai Tanggal ({selectedCount})
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
            {extractedItems.map((item, idx) => {
              const checked = selectedIndexes.has(idx);
              const itemDate = item.tanggal?.trim() || date;
              const dateBadge = formatShortDateBadge(itemDate);
              const status = checkItemLockOrConflict(item, itemDate, outlet);
              return (
                <div
                  key={`ai-res-${idx}`}
                  className={`rounded-xl border p-2.5 text-xs transition-colors ${
                    checked
                      ? 'border-indigo-200 bg-indigo-50/40'
                      : 'border-slate-200 bg-slate-50/60 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleIndex(idx)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6C3BFF] focus:ring-[#6C3BFF]"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-extrabold text-slate-900">
                            {idx + 1}. {item.namaTamu || '(Tanpa Nama)'}{' '}
                            {item.coverPax && (
                              <span className="font-mono text-[#1E2A8A]">
                                · {item.coverPax} Pax
                              </span>
                            )}
                          </p>
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              dateBadge.tone === 'today'
                                ? 'bg-sky-100 text-sky-900'
                                : dateBadge.tone === 'tomorrow'
                                  ? 'bg-indigo-100 text-indigo-900'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {dateBadge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          Waktu:{' '}
                          <span className="font-semibold">
                            {[item.waktu, item.jam].filter(Boolean).join(' ') || '-'}
                          </span>{' '}
                          · Table:{' '}
                          <span className="font-semibold">{item.table || '-'}</span>{' '}
                          · Area:{' '}
                          <span className="font-semibold">{item.area || '-'}</span>
                        </p>
                        {(item.nomorTelepon ||
                          item.pilihanMenu ||
                          item.kategoriReservasi ||
                          item.penerimaReservasi ||
                          item.guestRequest) && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {[
                              item.kategoriReservasi &&
                                `Kategori: ${item.kategoriReservasi}`,
                              item.nomorTelepon && `Telp: ${item.nomorTelepon}`,
                              item.pilihanMenu && `Menu: ${item.pilihanMenu}`,
                              item.penerimaReservasi &&
                                `PIC: ${item.penerimaReservasi}`,
                              item.guestRequest && `Req: ${item.guestRequest}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </label>

                    {mode === 'form' && onApplySingleToForm && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onApplySingleToForm({
                            item,
                            replaceEmpty: true,
                          });
                          setSuccessMsg(
                            res.skippedLockedTable
                              ? `Data #${idx + 1} diisi ke form tanggal ${itemDate} (Table ${res.skippedLockedTable} dilewati karena terkunci 3 jam).`
                              : `Data #${idx + 1} (${item.namaTamu || 'Tamu'}) otomatis diisi ke form tanggal ${itemDate}.`,
                          );
                        }}
                        className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-indigo-50 whitespace-nowrap"
                      >
                        Isi ke Form
                      </button>
                    )}
                  </div>

                  {(status.lockedMessage || status.conflictMessages.length > 0) && (
                    <div className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <div>
                        {status.lockedMessage && (
                          <p>Terkunci 3 jam: {status.lockedMessage}</p>
                        )}
                        {status.conflictMessages.map((m, mi) => (
                          <p key={mi}>Bentrok table: {m}</p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* JSON Inspector / Importer */}
      {showJsonPanel && (
        <div className="space-y-2.5 border-t border-indigo-100 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Braces className="h-4 w-4 text-[#6C3BFF]" />
              <span className="text-xs font-extrabold text-[#1E2A8A]">
                Data JSON Reservasi (Hasil OCR / Edit Manual)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {mode === 'form' && currentFormSnapshot && (
                <button
                  type="button"
                  onClick={handleLoadJsonFromForm}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Ambil dari Form
                </button>
              )}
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
            rows={8}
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
              Mendukung 1 objek JSON atau array `reservations` untuk banyak reservasi sekaligus.
            </p>
            <button
              type="button"
              onClick={handleApplyJson}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1E2A8A] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#17206B]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {mode === 'form' ? 'Terapkan JSON ke Form' : 'Muat JSON'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
