import { useRef, useState } from 'react';
import { Loader2, Sprout } from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { UserSession } from '../types/report';
import { loginOutletWithGoogle } from '../utils/cloudSync';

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

export function LoginView({ onLogin }: LoginViewProps) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const outletSelectRef = useRef<HTMLSelectElement>(null);

  const [name, setName] = useState('');
  const [role, setRole] = useState('Staff');
  const [outlet, setOutlet] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const selectedOutlet = outlet.trim();

    if (!trimmedName) {
      setErrorMsg('Isi nama lengkap terlebih dahulu.');
      nameInputRef.current?.focus();
      return;
    }

    if (!selectedOutlet) {
      setErrorMsg('Pilih outlet terlebih dahulu.');
      outletSelectRef.current?.focus();
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    const res = await loginOutletWithGoogle({
      outlet: selectedOutlet,
    });

    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Login Google gagal. Periksa koneksi atau pengaturan Firebase.');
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
          Isi nama, jabatan &amp; outlet lalu masuk dengan Google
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
          <div>
            <label
              htmlFor="login-name"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Nama Lengkap
            </label>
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
          </div>

          <div>
            <label
              htmlFor="login-role"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Posisi / Jabatan
            </label>
            <select
              id="login-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-medium text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            >
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="login-outlet"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Nama Outlet
            </label>
            <select
              ref={outletSelectRef}
              id="login-outlet"
              value={outlet}
              onChange={(e) => {
                setOutlet(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] p-[13px] text-sm font-medium text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Outlet --</option>
              {OUTLETS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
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
