import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sprout } from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { UserSession } from '../types/report';
import { loginOutletWithGoogle } from '../utils/cloudSync';
import { fetchManpowerForOutletFromSupabase } from '../utils/supabaseSync';
import {
  DEFAULT_REGIONAL_SERVICE_MANAGER_NAME,
  REGIONAL_SERVICE_MANAGER_ROLE,
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from './ManpowerTableSection';

interface LoginViewProps {
  onLogin: (session: UserSession) => void;
}

const ROLES = [
  'Staff',
  REGIONAL_SERVICE_MANAGER_ROLE,
  'Restaurant Manager',
  'Asst Restaurant Manager',
  'Restaurant Supervisor',
  'Restaurant Captain',
  'Cashier',
  'Greeter',
  'Checker',
  'Server',
] as const;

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

function matchesSelectedRole(staff: ManpowerStaffOption, selectedRole: string): boolean {
  const r = (staff.role || '').trim().toLowerCase();
  const target = selectedRole.trim().toLowerCase();
  if (!target || target === 'staff') return true;

  if (target === 'restaurant manager') {
    return (
      (r.includes('restaurant manager') || r === 'rm' || r.includes('manager')) &&
      !r.includes('asst') &&
      !r.includes('ass.') &&
      !r.includes('assistant') &&
      !r.includes('regional')
    );
  }
  if (target === 'asst restaurant manager') {
    return (
      r.includes('asst') ||
      r.includes('ass.') ||
      r.includes('assistant') ||
      r === 'arm'
    );
  }
  if (target === 'restaurant supervisor') {
    return r.includes('supervisor') || r.includes('spv');
  }
  if (target === 'restaurant captain') {
    return r.includes('captain') || r.includes('capt');
  }
  if (target === 'cashier') {
    return r.includes('cashier') || r.includes('kasir');
  }
  if (target === 'greeter') {
    return r.includes('greeter') || r.includes('host') || r.includes('hostess');
  }
  if (target === 'checker') {
    return r.includes('checker');
  }
  if (target === 'server') {
    return r.includes('server') || r.includes('waiter') || r.includes('waitress');
  }
  return r.includes(target);
}

export function LoginView({ onLogin }: LoginViewProps) {
  const roleSelectRef = useRef<HTMLSelectElement>(null);
  const outletSelectRef = useRef<HTMLSelectElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const nameSelectRef = useRef<HTMLSelectElement>(null);

  const [role, setRole] = useState('');
  const [outlet, setOutlet] = useState('');
  const [name, setName] = useState('');
  const [manualNameMode, setManualNameMode] = useState(false);
  const [mpVersion, setMpVersion] = useState(0);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRsmSelected =
    role.trim().toLowerCase() === REGIONAL_SERVICE_MANAGER_ROLE.toLowerCase();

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

  // Immediately pull Man Power for selected outlet from Supabase (except RSM which appears across all outlets)
  useEffect(() => {
    const selected = outlet.trim();
    if (!selected || isRsmSelected) {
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
  }, [outlet, isRsmSelected]);

  const allOutletStaff = useMemo(() => {
    void mpVersion;
    if (!outlet.trim()) return [];
    return getManpowerStaffOptions(outlet.trim());
  }, [outlet, mpVersion]);

  const { matchedStaff, otherStaff } = useMemo(() => {
    if (!role || isRsmSelected || role === 'Staff') {
      return { matchedStaff: allOutletStaff, otherStaff: [] as ManpowerStaffOption[] };
    }
    const matched: ManpowerStaffOption[] = [];
    const others: ManpowerStaffOption[] = [];
    for (const s of allOutletStaff) {
      if (matchesSelectedRole(s, role)) matched.push(s);
      else others.push(s);
    }
    return { matchedStaff: matched, otherStaff: others };
  }, [allOutletStaff, role, isRsmSelected]);

  const showOutletStaffDropdown =
    Boolean(role) &&
    !isRsmSelected &&
    Boolean(outlet.trim()) &&
    allOutletStaff.length > 0 &&
    !manualNameMode;

  const handleRoleChange = (nextRole: string) => {
    setRole(nextRole);
    setManualNameMode(false);
    if (errorMsg) setErrorMsg('');
    if (nextRole === REGIONAL_SERVICE_MANAGER_ROLE) {
      setName(DEFAULT_REGIONAL_SERVICE_MANAGER_NAME);
      setOutlet('ALL');
    } else {
      setName('');
      if (outlet === 'ALL') {
        setOutlet('');
      }
    }
  };

  const handleOutletChange = (nextOutlet: string) => {
    setOutlet(nextOutlet);
    setManualNameMode(false);
    if (errorMsg) setErrorMsg('');
    if (isRsmSelected) {
      setName(DEFAULT_REGIONAL_SERVICE_MANAGER_NAME);
    } else {
      setName('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const selectedRole = role.trim();
    const selectedOutlet = outlet.trim();
    const trimmedName = (
      isRsmSelected && !manualNameMode
        ? name.trim() || DEFAULT_REGIONAL_SERVICE_MANAGER_NAME
        : name.trim()
    );

    if (!selectedRole) {
      setErrorMsg('Pilih jabatan terlebih dahulu.');
      roleSelectRef.current?.focus();
      return;
    }

    if (!selectedOutlet) {
      setErrorMsg('Pilih outlet terlebih dahulu.');
      outletSelectRef.current?.focus();
      return;
    }

    if (!trimmedName) {
      setErrorMsg('Pilih atau isi nama lengkap terlebih dahulu.');
      if (showOutletStaffDropdown) {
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
      role: selectedRole,
      outlet: selectedOutlet,
      loggedInAt: Date.now(),
      email: res.email,
      uid: res.uid,
    });
  };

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
          Pilih jabatan, lalu pilih outlet agar nama langsung muncul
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
          {/* 1. POSISI / JABATAN */}
          <div>
            <label
              htmlFor="login-role"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              1. Posisi / Jabatan <span className="text-[#FF4D2E]">*</span>
            </label>
            <select
              ref={roleSelectRef}
              id="login-role"
              value={role}
              onChange={(e) => handleRoleChange(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Jabatan Terlebih Dahulu --</option>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            {isRsmSelected && (
              <p className="mt-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[10px] font-semibold text-indigo-800">
                Posisi ini tampil di seluruh outlet, dapat memilih <b>Semua Outlet</b> untuk input data di setiap outlet tanpa logout, dan tidak menambah jumlah Man Power outlet.
              </p>
            )}
          </div>

          {/* 2. NAMA OUTLET */}
          <div>
            <label
              htmlFor="login-outlet"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              2. Nama Outlet <span className="text-[#FF4D2E]">*</span>
            </label>
            <select
              ref={outletSelectRef}
              id="login-outlet"
              value={outlet}
              onChange={(e) => handleOutletChange(e.target.value)}
              disabled={!role}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-bold text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">
                {role ? '-- Pilih Outlet --' : '-- Pilih Jabatan Terlebih Dahulu --'}
              </option>
              {isRsmSelected && (
                <option value="ALL">Semua Outlet (Input Semua Outlet)</option>
              )}
              {OUTLETS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {/* 3. NAMA LENGKAP */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="login-name"
                className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
              >
                3. Nama Lengkap <span className="text-[#FF4D2E]">*</span>
              </label>
              {!isRsmSelected && outlet.trim() && allOutletStaff.length > 0 && (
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

            {!role ? (
              <div className="flex min-h-[48px] w-full items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 text-xs font-medium text-slate-400">
                Pilih Jabatan terlebih dahulu...
              </div>
            ) : isRsmSelected ? (
              <select
                ref={nameSelectRef}
                id="login-name"
                value={name || DEFAULT_REGIONAL_SERVICE_MANAGER_NAME}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                className="min-h-[48px] w-full rounded-xl border border-indigo-200 bg-indigo-50/70 p-[13px] text-sm font-bold text-[#1E2A8A] transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              >
                <option value={DEFAULT_REGIONAL_SERVICE_MANAGER_NAME}>
                  {DEFAULT_REGIONAL_SERVICE_MANAGER_NAME}
                </option>
              </select>
            ) : !outlet.trim() ? (
              <div className="flex min-h-[48px] w-full items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 text-xs font-medium text-slate-400">
                Pilih Outlet agar daftar nama langsung muncul...
              </div>
            ) : loadingStaff && allOutletStaff.length === 0 ? (
              <div className="flex min-h-[48px] w-full items-center gap-2 rounded-xl border border-slate-200 bg-[#F4F5F9] px-3.5 text-xs font-semibold text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
                Memuat daftar nama dari Data Man Power {outlet}...
              </div>
            ) : showOutletStaffDropdown ? (
              <>
                <select
                  ref={nameSelectRef}
                  id="login-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-medium text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                >
                  <option value="">
                    -- Pilih Nama ({role} · {outlet}) --
                  </option>
                  {matchedStaff.length > 0 && (
                    <optgroup
                      label={
                        role === 'Staff'
                          ? `Data Man Power (${outlet})`
                          : `${role} (${outlet})`
                      }
                    >
                      {matchedStaff.map((s) => (
                        <option key={`m-${s.department}-${s.name}`} value={s.name}>
                          {s.name}
                          {s.role ? ` — ${s.role}` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherStaff.length > 0 && (
                    <optgroup
                      label={
                        matchedStaff.length > 0
                          ? `Staff Man Power Lainnya (${outlet})`
                          : `Semua Man Power (${outlet}) — Jabatan "${role}" Belum Cocok`
                      }
                    >
                      {otherStaff.map((s) => (
                        <option key={`o-${s.department}-${s.name}`} value={s.name}>
                          {s.name}
                          {s.role ? ` — ${s.role}` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {matchedStaff.length === 0 && (
                  <p className="mt-1 text-[10px] font-medium text-amber-700">
                    Belum ada staff berjabatan &ldquo;{role}&rdquo; di Man Power {outlet}. Menampilkan semua nama di outlet ini.
                  </p>
                )}
              </>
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
                {allOutletStaff.length === 0 && !loadingStaff && (
                  <p className="mt-1 text-[10px] font-medium text-amber-700">
                    Data Man Power {outlet} belum tersedia. Silakan ketik nama lengkap.
                  </p>
                )}
              </>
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
