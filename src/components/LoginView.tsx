import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Plus, Sprout, Trash2, User, X } from 'lucide-react';
import {
  OUTLETS,
  OUTLETS_UPDATED_EVENT,
  addOutletItem,
  removeOutletItem,
} from '../data/menus';
import type { UserSession } from '../types/report';
import { loginOutletWithGoogle } from '../utils/cloudSync';
import {
  fetchManpowerForOutletFromSupabase,
  fetchOutletsFromSupabase,
  refreshAllFromSupabase,
  saveOutletsToSupabase,
} from '../utils/supabaseSync';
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
  const [idleNotice, setIdleNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [guestSubmitting, setGuestSubmitting] = useState(false);

  // RSM-only outlet management state
  const [outletsVersion, setOutletsVersion] = useState(0);
  const [outletManageMode, setOutletManageMode] = useState<'none' | 'add' | 'delete'>('none');
  const [newOutletName, setNewOutletName] = useState('');
  const [confirmDeleteOutlet, setConfirmDeleteOutlet] = useState<string | null>(null);
  const [outletFeedback, setOutletFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const isRsmSelected =
    role.trim().toLowerCase() === REGIONAL_SERVICE_MANAGER_ROLE.toLowerCase();

  const availableOutlets = useMemo(() => {
    void outletsVersion;
    return [...OUTLETS];
  }, [outletsVersion]);

  // Sync live updates when manpower or outlets cache updates
  useEffect(() => {
    try {
      const notice = sessionStorage.getItem('v2_auto_logout_notice');
      if (notice) {
        setIdleNotice(notice);
        sessionStorage.removeItem('v2_auto_logout_notice');
      }
    } catch {
      // Ignore storage errors
    }
    const bumpMp = () => setMpVersion((v) => v + 1);
    const bumpOutlets = () => setOutletsVersion((v) => v + 1);
    window.addEventListener('manpower-updated', bumpMp);
    window.addEventListener(OUTLETS_UPDATED_EVENT, bumpOutlets);
    window.addEventListener('storage', bumpMp);
    window.addEventListener('storage', bumpOutlets);
    void fetchOutletsFromSupabase();
    return () => {
      window.removeEventListener('manpower-updated', bumpMp);
      window.removeEventListener(OUTLETS_UPDATED_EVENT, bumpOutlets);
      window.removeEventListener('storage', bumpMp);
      window.removeEventListener('storage', bumpOutlets);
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
    setOutletManageMode('none');
    setNewOutletName('');
    setConfirmDeleteOutlet(null);
    setOutletFeedback(null);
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
    setConfirmDeleteOutlet(null);
    setOutletFeedback(null);
    if (errorMsg) setErrorMsg('');
    if (isRsmSelected) {
      setName(DEFAULT_REGIONAL_SERVICE_MANAGER_NAME);
    } else {
      setName('');
    }
  };

  const handleAddOutlet = () => {
    if (!isRsmSelected) {
      setOutletFeedback({
        tone: 'error',
        text: 'Hanya Regional Service Manager yang dapat menambah outlet.',
      });
      return;
    }
    const res = addOutletItem(newOutletName, role);
    if (!res.ok || !res.outlet || !res.outlets) {
      setOutletFeedback({
        tone: 'error',
        text: res.error || 'Gagal menambah outlet.',
      });
      return;
    }
    void saveOutletsToSupabase(res.outlets);
    setOutletsVersion((v) => v + 1);
    setOutlet(res.outlet);
    setNewOutletName('');
    setOutletManageMode('none');
    setOutletFeedback({
      tone: 'success',
      text: `Outlet "${res.outlet}" berhasil ditambahkan.`,
    });
  };

  const handleDeleteOutlet = (targetOutlet: string) => {
    if (!isRsmSelected) {
      setOutletFeedback({
        tone: 'error',
        text: 'Hanya Regional Service Manager yang dapat menghapus outlet.',
      });
      return;
    }
    const res = removeOutletItem(targetOutlet, role);
    if (!res.ok || !res.outlets) {
      setOutletFeedback({
        tone: 'error',
        text: res.error || 'Gagal menghapus outlet.',
      });
      return;
    }
    void saveOutletsToSupabase(res.outlets);
    setOutletsVersion((v) => v + 1);
    if (outlet.trim().toLowerCase() === targetOutlet.trim().toLowerCase()) {
      setOutlet('ALL');
    }
    setConfirmDeleteOutlet(null);
    setOutletManageMode('none');
    setOutletFeedback({
      tone: 'success',
      text: `Outlet "${targetOutlet}" berhasil dihapus.`,
    });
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
      isGuest: false,
    });
  };

  const handleGuestLogin = async () => {
    if (submitting || guestSubmitting) return;

    const selectedRole = role.trim();
    const selectedOutlet = outlet.trim();
    const trimmedName =
      isRsmSelected && !manualNameMode
        ? name.trim() || DEFAULT_REGIONAL_SERVICE_MANAGER_NAME
        : name.trim();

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
    setGuestSubmitting(true);

    if (selectedOutlet === 'ALL') {
      localStorage.removeItem('inputOutlet');
    } else {
      localStorage.setItem('inputOutlet', selectedOutlet);
    }

    try {
      await refreshAllFromSupabase();
    } catch {
      // Allow offline/local Guest login seamlessly
    }

    setGuestSubmitting(false);
    onLogin({
      name: trimmedName,
      role: selectedRole,
      outlet: selectedOutlet,
      loggedInAt: Date.now(),
      isGuest: true,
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

        {idleNotice && !errorMsg && (
          <div
            role="status"
            className="mb-3.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-semibold text-amber-800"
          >
            {idleNotice}
          </div>
        )}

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
              {availableOutlets.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            {isRsmSelected && (
              <div className="mt-2 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOutletFeedback(null);
                      setConfirmDeleteOutlet(null);
                      setOutletManageMode((m) => (m === 'add' ? 'none' : 'add'));
                    }}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                      outletManageMode === 'add'
                        ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                        : 'border-indigo-200 bg-indigo-50 text-[#1E2A8A] hover:bg-indigo-100'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Outlet
                  </button>
                  <button
                    type="button"
                    disabled={availableOutlets.length <= 1}
                    onClick={() => {
                      setOutletFeedback(null);
                      setNewOutletName('');
                      if (outletManageMode === 'delete') {
                        setOutletManageMode('none');
                        setConfirmDeleteOutlet(null);
                      } else {
                        setOutletManageMode('delete');
                        setConfirmDeleteOutlet(
                          outlet && outlet !== 'ALL' ? outlet : null,
                        );
                      }
                    }}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      outletManageMode === 'delete'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Outlet
                  </button>
                </div>

                {outletFeedback && (
                  <p
                    role={outletFeedback.tone === 'error' ? 'alert' : 'status'}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      outletFeedback.tone === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {outletFeedback.text}
                  </p>
                )}

                {outletManageMode === 'add' && (
                  <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                    <label
                      htmlFor="login-new-outlet"
                      className="block text-[10px] font-extrabold tracking-wide text-[#1E2A8A] uppercase"
                    >
                      Nama Outlet Baru
                    </label>
                    <input
                      id="login-new-outlet"
                      type="text"
                      value={newOutletName}
                      onChange={(e) => {
                        setNewOutletName(e.target.value);
                        if (outletFeedback?.tone === 'error') setOutletFeedback(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddOutlet();
                        }
                      }}
                      placeholder="Contoh: SH Senopati"
                      className="min-h-[40px] w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOutletManageMode('none');
                          setNewOutletName('');
                          setOutletFeedback(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                      >
                        <X className="h-3 w-3" />
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleAddOutlet}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1E2A8A] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#17206B]"
                      >
                        <Check className="h-3 w-3" />
                        Simpan Outlet
                      </button>
                    </div>
                  </div>
                )}

                {outletManageMode === 'delete' && (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                    {confirmDeleteOutlet ? (
                      <>
                        <p className="text-[11px] font-bold text-rose-900">
                          Hapus outlet <b>{confirmDeleteOutlet}</b> dari daftar login?
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOutlet(null)}
                            className="text-[10px] font-bold text-rose-700 underline"
                          >
                            Pilih outlet lain
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteOutlet(null);
                                setOutletManageMode('none');
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOutlet(confirmDeleteOutlet)}
                              className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-700"
                            >
                              Ya, Hapus
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-extrabold tracking-wide text-rose-800 uppercase">
                            Pilih Outlet yang Akan Dihapus
                          </p>
                          <button
                            type="button"
                            onClick={() => setOutletManageMode('none')}
                            aria-label="Tutup panel hapus outlet"
                            className="rounded p-0.5 text-rose-700 hover:bg-rose-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                          {availableOutlets.map((item) => (
                            <div
                              key={`del-${item}`}
                              className="flex items-center justify-between gap-2 rounded-lg border border-rose-100 bg-white px-2.5 py-1.5"
                            >
                              <span className="truncate text-xs font-bold text-slate-800">
                                {item}
                              </span>
                              <button
                                type="button"
                                disabled={availableOutlets.length <= 1}
                                onClick={() => setConfirmDeleteOutlet(item)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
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
            disabled={submitting || guestSubmitting}
            className="mt-4 flex min-h-[50px] w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-extrabold tracking-wide text-slate-800 shadow-sm transition-all hover:border-[#3B5BDB] hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#3B5BDB]" />
            ) : (
              <GoogleLogoIcon />
            )}
            <span>{submitting ? 'MENGHUBUNGKAN GOOGLE...' : 'MASUK DENGAN GOOGLE'}</span>
          </button>

          <div className="relative my-2 flex items-center justify-center">
            <div className="w-full border-t border-slate-200" />
            <span className="bg-white px-2.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              atau
            </span>
            <div className="w-full border-t border-slate-200" />
          </div>

          <button
            type="button"
            disabled={submitting || guestSubmitting}
            onClick={() => void handleGuestLogin()}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-4 py-2.5 text-sm font-extrabold tracking-wide text-[#1E2A8A] transition-all hover:border-[#3B5BDB] hover:bg-indigo-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap"
          >
            {guestSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#1E2A8A]" />
            ) : (
              <User className="h-4 w-4 text-[#1E2A8A]" />
            )}
            <span>
              {guestSubmitting ? 'MASUK SEBAGAI GUEST...' : 'MASUK SEBAGAI GUEST'}
            </span>
          </button>
          <p className="text-center text-[10px] font-medium text-slate-500">
            Gunakan Jabatan, Outlet &amp; Nama di atas tanpa login email Google
          </p>
        </form>

        <div className="mt-4 border-t border-dashed border-slate-200 pt-3.5 text-xs text-slate-400">
          Login cepat tanpa daftar · Google atau Guest tanpa email
        </div>
      </div>
    </div>
  );
}
