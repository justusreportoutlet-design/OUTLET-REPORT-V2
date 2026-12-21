import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  X,
} from 'lucide-react';
import {
  migrateFirebaseDataToSupabase,
  type MigrationResult,
} from '../utils/firebaseToSupabaseMigration';

interface MigrationButtonCardProps {
  onMigrated?: () => void;
}

export function MigrationButtonCard({ onMigrated }: MigrationButtonCardProps) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<MigrationResult | null>(null);

  const handleMigrate = async () => {
    if (running) return;
    setRunning(true);
    setResult(null);
    try {
      const res = await migrateFirebaseDataToSupabase();
      setResult(res);
      if (res.ok) {
        onMigrated?.();
      }
    } catch (err) {
      setResult({
        ok: false,
        outletsScanned: 0,
        menuCount: 0,
        laporanSubmissionsCount: 0,
        laporanStoresCount: 0,
        dashboardStatsCount: 0,
        warnings: [],
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setRunning(false);
    }
  };

  const totalLaporan =
    (result?.laporanSubmissionsCount ?? 0) + (result?.laporanStoresCount ?? 0);

  return (
    <div className="space-y-2.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/70 px-3.5 py-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-[#1E2A8A]">
            Migrasi Sementara ke Supabase
          </p>
          <p className="text-[11px] font-medium text-slate-600">
            Salin data lama dari Firestore (menu, laporan, dan dashboard) ke tabel Supabase baru.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleMigrate()}
          disabled={running}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-[#1E2A8A] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#17206B] disabled:opacity-60 whitespace-nowrap"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Database className="h-3.5 w-3.5" />
          )}
          {running
            ? 'Memindahkan data...'
            : 'Migrasi Data Lama dari Firebase ke Supabase'}
        </button>
      </div>

      {result && result.ok && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="space-y-0.5">
              <p className="font-extrabold">
                Migrasi Selesai ({result.outletsScanned} outlet dipindai)
              </p>
              <p className="font-medium text-emerald-800">
                Menu: <strong>{result.menuCount}</strong> data · Laporan:{' '}
                <strong>{totalLaporan}</strong> data (
                {result.laporanSubmissionsCount} transaksi,{' '}
                {result.laporanStoresCount} store pendukung) · Dashboard Stats:{' '}
                <strong>{result.dashboardStatsCount}</strong> ringkasan diperbarui.
              </p>
              {result.warnings.length > 0 && (
                <p className="text-[11px] font-semibold text-amber-800">
                  Catatan: {result.warnings.slice(0, 2).join(' | ')}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setResult(null)}
            aria-label="Tutup notifikasi migrasi"
            className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {result && !result.ok && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div className="space-y-0.5">
              <p className="font-extrabold">Migrasi Gagal</p>
              <p className="font-medium text-red-800">
                {result.error || 'Terjadi kesalahan saat memindahkan data.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setResult(null)}
            aria-label="Tutup pesan gagal migrasi"
            className="rounded-md p-1 text-red-700 hover:bg-red-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
