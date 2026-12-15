import { useRef, useState } from 'react';
import { Loader2, Lock, LogIn, Mail, Sprout, UserPlus } from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { UserSession } from '../types/report';
import { loginOutletWithAuth } from '../utils/cloudSync';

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
];

export function LoginView({ onLogin }: LoginViewProps) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const outletSelectRef = useRef<HTMLSelectElement>(null);

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Staff');
  const [outlet, setOutlet] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const selectedOutlet = outlet.trim();

    if (!trimmedName) {
      setErrorMsg('Isi nama lengkap terlebih dahulu.');
      nameInputRef.current?.focus();
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Isi email yang valid terlebih dahulu.');
      emailInputRef.current?.focus();
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg('Isi password minimal 6 karakter.');
      passwordInputRef.current?.focus();
      return;
    }

    if (!selectedOutlet) {
      setErrorMsg('Pilih outlet terlebih dahulu.');
      outletSelectRef.current?.focus();
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    const res = await loginOutletWithAuth({
      email: trimmedEmail,
      password,
      outlet: selectedOutlet,
      mode: authMode,
    });

    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Login gagal. Periksa email, password, atau koneksi.');
      return;
    }

    onLogin({
      name: trimmedName,
      role,
      outlet: selectedOutlet,
      loggedInAt: Date.now(),
      email: res.email || trimmedEmail,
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
        <p className="mt-1.5 mb-4 text-[13px] font-medium text-slate-500">
          Masuk untuk akses Dashboard &amp; Input Laporan
        </p>

        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4F5F9] p-1">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-extrabold transition-colors ${
              authMode === 'login'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Masuk (Login)
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setErrorMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-extrabold transition-colors ${
              authMode === 'register'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Akun Baru
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs font-semibold text-red-700"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3 text-left">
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
              htmlFor="login-email"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Email Akun
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={emailInputRef}
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="nama@outlet.com"
                autoComplete="email"
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-[13px] pr-[13px] pl-10 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={passwordInputRef}
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Minimal 6 karakter"
                autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-[13px] pr-[13px] pl-10 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
            </div>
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
            className="mt-3.5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6C3BFF] to-[#3B82F6] p-[15px] text-base font-extrabold tracking-wide text-white shadow-sm transition-transform hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB]"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : authMode === 'register' ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {submitting
              ? 'MEMPROSES...'
              : authMode === 'register'
                ? 'DAFTAR & MASUK'
                : 'LOG IN'}
          </button>
        </form>

        <div className="mt-5 border-t border-dashed border-slate-200 pt-3.5 text-xs text-slate-400">
          1 Email hanya dapat login pada 1 Outlet aktif · Versi 1.0.22
        </div>
      </div>
    </div>
  );
}
