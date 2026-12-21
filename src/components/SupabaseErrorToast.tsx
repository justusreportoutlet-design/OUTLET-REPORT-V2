import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import {
  SUPABASE_ERROR_EVENT,
  SUPABASE_OK_EVENT,
  refreshAllFromSupabase,
  type SupabaseErrorDetail,
} from '../utils/supabaseSync';

export function SupabaseErrorToast() {
  const [errorDetail, setErrorDetail] = useState<SupabaseErrorDetail | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const onError = (event: Event) => {
      const custom = event as CustomEvent<SupabaseErrorDetail>;
      if (custom?.detail) {
        setErrorDetail(custom.detail);
      }
    };
    const onOk = () => {
      setErrorDetail(null);
    };
    window.addEventListener(SUPABASE_ERROR_EVENT, onError);
    window.addEventListener(SUPABASE_OK_EVENT, onOk);
    return () => {
      window.removeEventListener(SUPABASE_ERROR_EVENT, onError);
      window.removeEventListener(SUPABASE_OK_EVENT, onOk);
    };
  }, []);

  if (!errorDetail) return null;

  const isPermissionDenied = errorDetail.code === '42501';
  const isMissingTable =
    errorDetail.code === 'PGRST205' || errorDetail.code === '42P01';

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await refreshAllFromSupabase();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed right-4 bottom-4 left-4 z-50 mx-auto max-w-xl rounded-2xl border border-red-300 bg-white p-4 shadow-xl ring-1 ring-red-100 sm:left-auto"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-extrabold text-red-900">
            {isPermissionDenied
              ? 'Akses Tabel Supabase Ditolak (Error 42501)'
              : isMissingTable
                ? 'Tabel Supabase Belum Ditemukan'
                : `Gagal Sinkron Supabase (${errorDetail.context})`}
          </p>
          <p className="text-xs leading-relaxed text-slate-700 break-words">
            {errorDetail.message}
          </p>
          {errorDetail.hint && (
            <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800">
              {errorDetail.hint}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1.5">
            <button
              type="button"
              onClick={() => void handleRetry()}
              disabled={retrying}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E2A8A] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#17206B] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Mencoba ulang...' : 'Coba Lagi'}
            </button>
            <button
              type="button"
              onClick={() => setErrorDetail(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Tutup
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setErrorDetail(null)}
          aria-label="Tutup peringatan error Supabase"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
