import { useEffect, useState } from 'react';
import { AlertCircle, Sparkles, X } from 'lucide-react';
import type { SubmissionRecord } from '../types/report';
import { getTodayDateISO, loadAllSubmissions } from '../utils/analytics';
import type { ExtractedReservasiPayload } from '../utils/reservasiJson';
import { getManpowerStaffOptions } from './ManpowerTableSection';
import { ReservasiAiUploadCore } from './ReservasiAiUploadCore';
import { findReservasiConflicts } from './ReservasiFormFields';

interface ReservasiAiUploadModalProps {
  open: boolean;
  initialOutlet: string;
  isOutletLocked?: boolean;
  defaultDate?: string;
  onClose: () => void;
  onSaved?: (savedCount: number) => void;
}

export function ReservasiAiUploadModal({
  open,
  initialOutlet,
  isOutletLocked = false,
  defaultDate,
  onClose,
  onSaved,
}: ReservasiAiUploadModalProps) {
  const [selectedOutlet, setSelectedOutlet] = useState(initialOutlet);
  const [records, setRecords] = useState<SubmissionRecord[]>(() =>
    loadAllSubmissions(),
  );
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);
  const [showModalInfo, setShowModalInfo] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedOutlet(initialOutlet);
      setRecords(loadAllSubmissions());
      setBatchFeedback(null);
    }
  }, [open, initialOutlet]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeDate = defaultDate || getTodayDateISO();
  const staffOptions = getManpowerStaffOptions(selectedOutlet);

  const checkItemLockOrConflict = (
    item: ExtractedReservasiPayload,
    targetDate: string,
    targetOutlet: string,
  ) => {
    if (!targetOutlet || !item.table.trim()) {
      return { conflictMessages: [] };
    }
    const conflicts = findReservasiConflicts({
      records,
      outlet: targetOutlet,
      date: targetDate,
      table: item.table,
      waktu: item.waktu,
      jam: item.jam,
      nowMs: Date.now(),
    });
    const lockConflict = conflicts.find((c) => c.isCheckinLock);
    const mergedConflict = conflicts.find((c) => c.isMergedConflict);
    const otherConflicts = conflicts
      .filter((c) => !c.isCheckinLock)
      .map(
        (c) =>
          `${c.guestName} (${c.pax} Pax · ${c.table}${c.isMergedConflict ? ' [MERGE]' : ''} · ${c.waktuDisplay})`,
      );
    return {
      lockedMessage: lockConflict
        ? `s/d ${lockConflict.unlockTimeLabel} (${lockConflict.guestName})`
        : mergedConflict
          ? `Sudah di-merge (${mergedConflict.table}) oleh ${mergedConflict.guestName}`
          : undefined,
      conflictMessages: otherConflicts,
    };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Khusus Upload Data Reservasi"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C3BFF] to-[#1E2A8A] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  AI Upload Data Reservasi
                </h2>
                <button
                  type="button"
                  onClick={() => setShowModalInfo((prev) => !prev)}
                  aria-expanded={showModalInfo}
                  aria-label="Baca keterangan AI Upload Data Reservasi"
                  title="Baca keterangan AI Upload Data Reservasi"
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    showModalInfo
                      ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white'
                      : 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                  }`}
                >
                  <AlertCircle className="h-3.5 w-3.5" />
                </button>
              </div>
              {showModalInfo && (
                <p className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                  Upload foto, kamera, PDF jadwal, atau tempel chat WA lalu simpan langsung ke data reservasi sesuai tanggal masing-masing.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal AI Upload Reservasi"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ReservasiAiUploadCore
          mode="modal"
          outlet={selectedOutlet}
          isOutletLocked={isOutletLocked}
          date={activeDate}
          staffOptions={staffOptions}
          onSelectOutlet={setSelectedOutlet}
          checkItemLockOrConflict={checkItemLockOrConflict}
          onBatchSaved={(savedCount, skippedMessages) => {
            setRecords(loadAllSubmissions());
            if (skippedMessages.length > 0) {
              setBatchFeedback(
                `${savedCount} reservasi tersimpan. Catatan table terkunci: ${skippedMessages.join(' | ')}`,
              );
            } else {
              setBatchFeedback(
                `${savedCount} reservasi berhasil ditambahkan ke daftar reservasi.`,
              );
            }
            onSaved?.(savedCount);
          }}
        />

        {batchFeedback && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
            <span>{batchFeedback}</span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-800"
            >
              Selesai &amp; Tutup
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
