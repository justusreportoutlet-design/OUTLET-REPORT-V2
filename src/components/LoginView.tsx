import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sprout } from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { UserSession } from '../types/report';
import { loginOutletWithGoogle } from '../utils/cloudSync';
import { fetchManpowerForOutletFromSupabase } from '../utils/supabaseSync';
import {
  REGIONAL_SERVICE_MANAGER_ROLE,
  getManpowerStaffOptions,
} from './ManpowerTableSection';

interface LoginViewProps {
  onLogin: (session: UserSession) => void;
}

const ROLES = [
  'Staff',
  'Captain',
  'Server',
  'Cashier',
  'Kitchen',
  'Bar',
  'Supervisor',
  'Manager',
  REGIONAL_SERVICE_MANAGER_ROLE,
  'Regional Manager',
];

function GoogleLogoIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-2H12z"
      />
      <path
        fill="#34A853"
        d="M3.2 7.3l3.2 2.3C7.3 7.4 9.5 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2 12 2 8.2 2 4.9 4.2 3.2 7.3z"
      />
      <path
        fill="#FBBC05"
        d="M12 22c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.9 19.8 8.2 22 12 22z"
      />
      <path
        fill="#4285F4"
        d="M21.6 12.2c0-.7-.1-1.2-.2-2H12v3.9h5.4c-.3 1.4-1.1 2.5-2 3.1l3 2.5c1.8-1.6 3.2-4.1 3.2-7.5z"
      />
    </svg>
  );
}

function matchLoginRole(rawRole?: string): string {
  const clean = (rawRole ?? '').trim().toLowerCase();
  if (!clean) return 'Staff';
  const exact = ROLES.find((r) => r.toLowerCase() === clean);
  if (exact) return exact;
  if (clean.includes('regional service')) return REGIONAL_SERVICE_MANAGER_ROLE;
  if (clean.includes('regional')) return 'Regional Manager';
  if (clean.includes('manager') || clean.includes('mgr')) return 'Manager';
  if (clean.includes('supervisor') || clean.includes('spv')) return 'Supervisor';
  if (clean.includes('captain') || clean.includes('capt')) return 'Captain';
  if (clean.includes('cashier') || clean.includes('kasir')) return 'Cashier';
  if (clean.includes('bar') || clean.includes('bartender') || clean.includes('barista')) {
    return 'Bar';
  }
  if (
    clean.includes('kitchen') ||
    clean.includes('chef') ||
    clean.includes('cook') ||
    clean.includes('steward')
  ) {
    return 'Kitchen';
  }
  if (clean.includes('server') || clean.includes('waiter') || clean.includes('waitress')) {
    return 'Server';
  }
  return 'Staff';
}

export function LoginView({ onLogin }: LoginViewProps) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const nameSelectRef = useRef<HTMLSelectElement>(null);
  const outletSelectRef = useRef<HTMLSelectElement>(null);

  const [outlet, setOutlet] = useState('');
  const [name, setName] = useState('');
  const [manualNameMode, setManualNameMode] = useState(false);
  const [role, setRole] = useState('Staff');
  const [mpVersion, setMpVersion] = useState(0);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sync live updates when manpower cache updates
  useEffect(() => {
    const bump = () => setMpVersion((v) => v + 1);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('manpower-updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  // Immediately pull Man Power for selected outlet from Supabase so Name options appear right away
  useEffect(() => {
    const selected = outlet.trim();
    if (!selected) {
      setLoadingStaff(false);
      return;
    }
    let cancelled = false;
    setLoadingStaff(true);
    void fetchManpowerForOutletFromSupabase(selected).finally(() => {
      if (!cancelled) {
        setLoadingStaff(false);
        setMpVersion((v) => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [outlet]);

  const staffOptions = useMemo(() => {
    void mpVersion;
    if (!outlet.trim()) return [];
    return getManpowerStaffOptions(outlet.trim());
  }, [outlet, mpVersion]);

  const showNameDropdown =
    Boolean(outlet.trim()) && staffOptions.length > 0 && !manualNameMode;

  const handleOutletChange = (nextOutlet: string) => {
    setOutlet(nextOutlet);
    setName('');
    setManualNameMode(false);
    if (errorMsg) setErrorMsg('');
  };

  const handleSelectStaff = (selectedName: string) => {
    setName(selectedName);
    if (errorMsg) setErrorMsg('');
    const matched = staffOptions.find(
      (s) => s.name.toLowerCase() === selectedName.trim().toLowerCase(),
    );
    if (matched?.role) {
      setRole(matchLoginRole(matched.role));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const selectedOutlet = outlet.trim();
    const trimmedName = name.trim();

    if (!selectedOutlet) {
      setErrorMsg('Pilih outlet terlebih dahulu.');
      outletSelectRef.current?.focus();
      return;
    }

    if (!trimmedName) {
      setErrorMsg('Pilih atau isi nama lengkap terlebih dahulu.');
      if (showNameDropdown) {
        nameSelectRef.current?.focus();
      } else {
        nameInputRef.current?.focus();
      }
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    const res = await loginOutletWithGoogle({
      outlet: selectedOutlet,
    });

    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(
        res.error || 'Login Google gagal. Periksa koneksi atau pengaturan Firebase.',
      );
      return;
    }

    onLogin({
      name: trimmedName,
      role,
      outlet: selectedOutlet,
      loggedInAt: Date.now(),
      email: res.email,
      uid: res.uid,
    });
  };

  const isRsmSelected =
    role.trim().toLowerCase() === REGIONAL_SERVICE_MANAGER_ROLE.toLowerCase();

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#1E2A8A] to-[#3B5BDB] p-5">
      <div className="w-full max-w-[400px] rounded-[22px] bg-white px-6 py-7 text-center shadow-[0_10px_30px_rgba(0,0,0,0.2)]">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#1E2A8A]">
          <Sprout className="h-6 w-6 text-emerald-600" />
        </div>

        <h1 className="text-[28px] font-black tracking-tight text-[#1E2A8A] leading-tight">
          REPORT <span className="text-[#3B5BDB]">OUTLET</span>
        </h1>
        <p className="mt-1.5 mb-5 text-[13px] font-medium text-slate-500">
          Pilih outlet terlebih dahulu agar pilihan nama langsung muncul
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mb-3.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs font-semibold text-red-700"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5 text-left">
          {/* 1. WAJIB PILIH OUTLET TERLEBIH DAHULU */}
          <div>
            <label
              htmlFor="login-outlet"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              1. Nama Outlet <span className="text-[#FF4D2E]">*</span>
            </label>
            <select
              ref={outletSelectRef}
              id="login-outlet"
              value={outlet}
              onChange={(e) => handleOutletChange(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Outlet Terlebih Dahulu --</option>
              {OUTLETS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {/* 2. NAMA LENGKAP (MUNCUL LANGSUNG DARI DATA MAN POWER SETELAH PILIH OUTLET) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="login-name"
                className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                2. Nama Lengkap <span className="text-[#FF4D2E]">*</span>
              </label>
              {outlet.trim() && staffOptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setManualNameMode((v) => !v);
                    setName('');
                  }}
                  className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
                >
                  {manualNameMode ? 'Pilih dari daftar' : 'Ketik manual'}
                </button>
              )}
            </div>

            {!outlet.trim() ? (
              <div className="flex min-h-[48px] w-full items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 text-xs font-medium text-slate-400">
                Pilih Nama Outlet terlebih dahulu...
              </div>
            ) : loadingStaff && staffOptions.length === 0 ? (
              <div className="flex min-h-[48px] w-full items-center gap-2 rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 text-xs font-semibold text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
                Memuat daftar nama dari Data Man Power {outlet}...
              </div>
            ) : showNameDropdown ? (
              <select
                ref={nameSelectRef}
                id="login-name"
                value={name}
                onChange={(e) => handleSelectStaff(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-medium text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              >
                <option value="">-- Pilih Nama Staff ({outlet}) --</option>
                {staffOptions.map((s) => (
                  <option key={`${s.department}-${s.name}`} value={s.name}>
                    {s.name}
                    {s.role ? ` — ${s.role}` : ''}
                    {s.department ? ` (${s.department})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  ref={nameInputRef}
                  id="login-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Contoh: Budi Santoso"
                  autoComplete="name"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />
                {staffOptions.length === 0 && !loadingStaff && (
                  <p className="mt-1 text-[10px] font-medium text-amber-700">
                    Data Man Power {outlet} belum tersedia. Silakan ketik nama lengkap.
                  </p>
                )}
              </>
            )}
          </div>

          {/* 3. POSISI / JABATAN */}
          <div>
            <label
              htmlFor="login-role"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              3. Posisi / Jabatan
            </label>
            <select
              id="login-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={!outlet.trim()}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-medium text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            {isRsmSelected && (
              <p className="mt-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[10px] font-semibold text-indigo-800">
                Nama &amp; jabatan Anda tampil di posisi Regional Service Manager pada tabel Man Power setiap outlet tanpa menambah jumlah Man Power outlet.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-4 flex min-h-[50px] w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-extrabold tracking-wide text-slate-800 shadow-sm transition-all hover:border-[#3B5BDB] hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#3B5BDB]" />
            ) : (
              <GoogleLogoIcon />
            )}
            <span>{submitting ? 'MENGHUBUNGKAN GOOGLE...' : 'MASUK DENGAN GOOGLE'}</span>
          </button>
        </form>

        <div className="mt-5 border-t border-dashed border-slate-200 pt-3.5 text-xs text-slate-400">
          Login cepat tanpa daftar · 1 Akun Google per Outlet aktif
        </div>
      </div>
    </div>
  );
}
