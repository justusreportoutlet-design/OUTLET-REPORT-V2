import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Minus,
  PackageCheck,
  PackagePlus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getTodayDateISO } from '../utils/analytics';
import {
  LOST_FOUND_UPDATED_EVENT,
  addLostFoundItem,
  claimLostFoundItem,
  deleteLostFoundItem,
  formatLostFoundDateID,
  getLostFoundExpiryDate,
  getLostFoundStatus,
  getManpowerLeaderOptions,
  loadLostFoundItems,
  revertLostFoundClaim,
  type LostFoundItem,
  type LostFoundStatus,
} from '../utils/lostFound';
import type { ManpowerStaffOption } from './ManpowerTableSection';

interface LostFoundSectionProps {
  outlet: string;
  mode: 'input' | 'report';
  editable?: boolean;
  onDataChange?: () => void;
}

type InputTab = 'temuan' | 'pengambilan';
type ReportFilter = 'all' | LostFoundStatus;

const JAMINAN_QUICK_OPTIONS = ['KTP', 'SIM', 'Paspor', 'Foto / Struk'];

export function LostFoundSection({
  outlet,
  mode,
  editable = true,
  onDataChange,
}: LostFoundSectionProps) {
  const normalizedOutlet = outlet.trim();
  const todayISO = getTodayDateISO();

  const [items, setItems] = useState<LostFoundItem[]>(() =>
    loadLostFoundItems(normalizedOutlet),
  );
  const [leaderOpts, setLeaderOpts] = useState<{
    leaders: ManpowerStaffOption[];
    others: ManpowerStaffOption[];
  }>(() => getManpowerLeaderOptions(normalizedOutlet));

  // Input mode state
  const [inputTab, setInputTab] = useState<InputTab>('temuan');
  const [tanggalInput, setTanggalInput] = useState(todayISO);
  const [tanggalTemuan, setTanggalTemuan] = useState(todayISO);
  const [jenisBarang, setJenisBarang] = useState('');
  const [picTemuan, setPicTemuan] = useState('');
  const [picTemuanManual, setPicTemuanManual] = useState('');

  const [tanggalPengambilan, setTanggalPengambilan] = useState(todayISO);
  const [namaTamu, setNamaTamu] = useState('');
  const [jaminanPengambilan, setJaminanPengambilan] = useState('');
  const [selectedClaimItemId, setSelectedClaimItemId] = useState('');
  const [picPengambilan, setPicPengambilan] = useState('');
  const [picPengambilanManual, setPicPengambilanManual] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Report mode state
  const [statusFilter, setStatusFilter] = useState<ReportFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const reloadAll = useCallback(() => {
    setItems(loadLostFoundItems(normalizedOutlet));
    setLeaderOpts(getManpowerLeaderOptions(normalizedOutlet));
  }, [normalizedOutlet]);

  useEffect(() => {
    reloadAll();
    setSelectedClaimItemId('');
    setPendingDeleteId(null);
    setFeedback(null);
  }, [reloadAll]);

  useEffect(() => {
    const handleLfUpdate = () => setItems(loadLostFoundItems(normalizedOutlet));
    const handleMpUpdate = () => setLeaderOpts(getManpowerLeaderOptions(normalizedOutlet));
    window.addEventListener(LOST_FOUND_UPDATED_EVENT, handleLfUpdate);
    window.addEventListener('manpower-updated', handleMpUpdate);
    return () => {
      window.removeEventListener(LOST_FOUND_UPDATED_EVENT, handleLfUpdate);
      window.removeEventListener('manpower-updated', handleMpUpdate);
    };
  }, [normalizedOutlet]);

  const allManpowerStaff = useMemo(
    () => [...leaderOpts.leaders, ...leaderOpts.others],
    [leaderOpts],
  );
  const hasAnyManpower = allManpowerStaff.length > 0;

  const findStaffRole = (name: string): string => {
    const found = allManpowerStaff.find(
      (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    return found?.role ?? '';
  };

  const enrichedItems = useMemo(
    () =>
      items.map((item) => ({
        item,
        status: getLostFoundStatus(item, todayISO),
        expiryDate: getLostFoundExpiryDate(item.tanggalInput),
      })),
    [items, todayISO],
  );

  const summary = useMemo(() => {
    let sudahDiambil = 0;
    let belumDiambil = 0;
    let expired = 0;
    for (const row of enrichedItems) {
      if (row.status === 'sudah_diambil') sudahDiambil += 1;
      else if (row.status === 'expired') expired += 1;
      else belumDiambil += 1;
    }
    return {
      total: enrichedItems.length,
      sudahDiambil,
      belumDiambil,
      expired,
    };
  }, [enrichedItems]);

  const unclaimedItems = useMemo(
    () => enrichedItems.filter((row) => row.status !== 'sudah_diambil'),
    [enrichedItems],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedItems.filter(({ item, status }) => {
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        item.jenisBarang,
        item.picTemuan,
        item.namaTamu,
        item.jaminanPengambilan,
        item.picPengambilan,
        item.tanggalTemuan,
        item.tanggalInput,
        item.tanggalPengambilan,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enrichedItems, statusFilter, searchQuery]);

  const handleSaveTemuan = () => {
    setFeedback(null);
    if (!normalizedOutlet) {
      setFeedback({ type: 'err', text: 'Pilih nama outlet terlebih dahulu.' });
      return;
    }
    if (!tanggalInput) {
      setFeedback({ type: 'err', text: 'Tanggal input wajib diisi.' });
      return;
    }
    if (!tanggalTemuan) {
      setFeedback({ type: 'err', text: 'Tanggal temuan wajib diisi.' });
      return;
    }
    if (!jenisBarang.trim()) {
      setFeedback({ type: 'err', text: 'Jenis barang wajib diisi.' });
      return;
    }
    const chosenPic = hasAnyManpower ? picTemuan.trim() : picTemuanManual.trim();
    if (!chosenPic) {
      setFeedback({
        type: 'err',
        text: 'PIC / Leader (saksi pertama temuan) wajib dipilih.',
      });
      return;
    }

    const saved = addLostFoundItem({
      outlet: normalizedOutlet,
      tanggalInput,
      tanggalTemuan,
      jenisBarang,
      picTemuan: chosenPic,
      picTemuanRole: hasAnyManpower ? findStaffRole(chosenPic) : '',
    });

    if (!saved) {
      setFeedback({ type: 'err', text: 'Gagal menyimpan data temuan.' });
      return;
    }

    setJenisBarang('');
    setPicTemuan('');
    setPicTemuanManual('');
    setFeedback({
      type: 'ok',
      text: `Temuan "${saved.jenisBarang}" berhasil disimpan untuk ${normalizedOutlet}. Batas expired: ${formatLostFoundDateID(getLostFoundExpiryDate(saved.tanggalInput))}.`,
    });
    reloadAll();
    onDataChange?.();
  };

  const handleSavePengambilan = () => {
    setFeedback(null);
    if (!normalizedOutlet) {
      setFeedback({ type: 'err', text: 'Pilih nama outlet terlebih dahulu.' });
      return;
    }
    if (!selectedClaimItemId) {
      setFeedback({
        type: 'err',
        text: 'Pilih jenis barang dari list temuan Lost & Found terlebih dahulu.',
      });
      return;
    }
    if (!tanggalPengambilan) {
      setFeedback({ type: 'err', text: 'Tanggal pengambilan wajib diisi.' });
      return;
    }
    if (!namaTamu.trim()) {
      setFeedback({ type: 'err', text: 'Nama tamu wajib diisi.' });
      return;
    }
    if (!jaminanPengambilan.trim()) {
      setFeedback({ type: 'err', text: 'Jaminan pengambilan wajib diisi.' });
      return;
    }
    const chosenPic = hasAnyManpower
      ? picPengambilan.trim()
      : picPengambilanManual.trim();
    if (!chosenPic) {
      setFeedback({
        type: 'err',
        text: 'PIC / Leader (saksi pengambilan) wajib dipilih.',
      });
      return;
    }

    const updated = claimLostFoundItem({
      outlet: normalizedOutlet,
      itemId: selectedClaimItemId,
      tanggalPengambilan,
      namaTamu,
      jaminanPengambilan,
      picPengambilan: chosenPic,
      picPengambilanRole: hasAnyManpower ? findStaffRole(chosenPic) : '',
    });

    if (!updated) {
      setFeedback({ type: 'err', text: 'Barang tidak ditemukan atau gagal diperbarui.' });
      return;
    }

    setSelectedClaimItemId('');
    setNamaTamu('');
    setJaminanPengambilan('');
    setPicPengambilan('');
    setPicPengambilanManual('');
    setFeedback({
      type: 'ok',
      text: `Pengambilan "${updated.jenisBarang}" oleh ${updated.namaTamu} berhasil dicatat.`,
    });
    reloadAll();
    onDataChange?.();
  };

  const handleDelete = (itemId: string) => {
    if (!normalizedOutlet) return;
    deleteLostFoundItem(normalizedOutlet, itemId);
    setPendingDeleteId(null);
    if (selectedClaimItemId === itemId) setSelectedClaimItemId('');
    reloadAll();
    onDataChange?.();
  };

  const handleRevertClaim = (itemId: string) => {
    if (!normalizedOutlet) return;
    revertLostFoundClaim(normalizedOutlet, itemId);
    reloadAll();
    onDataChange?.();
  };

  const renderLeaderSelect = (params: {
    id: string;
    value: string;
    onChange: (val: string) => void;
    manualValue: string;
    onManualChange: (val: string) => void;
    placeholder: string;
  }) => {
    if (!hasAnyManpower) {
      return (
        <div>
          <input
            id={params.id}
            type="text"
            value={params.manualValue}
            onChange={(e) => params.onManualChange(e.target.value)}
            placeholder="Ketik nama Leader / PIC"
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-teal-600 focus:bg-white focus:outline-none"
          />
          <p className="mt-1 text-[11px] font-medium text-amber-700">
            Data Man Power outlet {normalizedOutlet || 'ini'} belum diisi. Anda dapat mengetik manual atau mengisi menu Man Power Outlet terlebih dahulu.
          </p>
        </div>
      );
    }

    return (
      <div>
        <select
          id={params.id}
          value={params.value}
          onChange={(e) => params.onChange(e.target.value)}
          className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-teal-600 focus:bg-white focus:outline-none"
        >
          <option value="">{params.placeholder}</option>
          {leaderOpts.leaders.length > 0 && (
            <optgroup label="Man Power Leader / Supervisor / Manager">
              {leaderOpts.leaders.map((s) => (
                <option key={`lead-${s.name}`} value={s.name}>
                  {s.name}
                  {s.role ? ` — ${s.role}` : ''}
                </option>
              ))}
            </optgroup>
          )}
          {leaderOpts.others.length > 0 && (
            <optgroup
              label={
                leaderOpts.leaders.length > 0
                  ? 'Staff Man Power Lainnya'
                  : 'Daftar Man Power Outlet (Jabatan Leader Belum Ditandai)'
              }
            >
              {leaderOpts.others.map((s) => (
                <option key={`oth-${s.name}`} value={s.name}>
                  {s.name}
                  {s.role ? ` — ${s.role}` : ''}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {leaderOpts.leaders.length === 0 && (
          <p className="mt-1 text-[11px] font-medium text-slate-500">
            Tips: Tambahkan jabatan seperti Leader / SPV / Captain / Manager di menu Man Power Outlet agar otomatis terkelompok sebagai Leader.
          </p>
        )}
      </div>
    );
  };

  if (!normalizedOutlet) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-600">
        Pilih nama outlet terlebih dahulu untuk mengelola data Lost &amp; Found.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Outlet Scope Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200/80 bg-teal-50/70 px-4 py-3">
        <div className="text-xs font-semibold text-teal-900">
          Outlet Aktif: <span className="font-black">{normalizedOutlet}</span>
          <span className="ml-2 text-teal-700">
            (Data Lost &amp; Found tersimpan terpisah per outlet)
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-bold tabular-nums">
          <span className="text-emerald-700">Sudah Diambil: {summary.sudahDiambil}</span>
          <span className="text-amber-700">Belum (-): {summary.belumDiambil}</span>
          <span className="text-red-700">Expired (x): {summary.expired}</span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span className="flex-1">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pesan"
            className="rounded p-0.5 opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* INPUT MODE */}
      {mode === 'input' && editable && (
        <div className="space-y-5">
          {/* Tab Switcher: Input Temuan vs Input Pengambilan */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F4F5F9] p-1.5">
            <button
              type="button"
              onClick={() => {
                setInputTab('temuan');
                setFeedback(null);
              }}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold tracking-wide transition-all sm:text-sm ${
                inputTab === 'temuan'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <PackagePlus className="h-4 w-4 shrink-0" />
              Input Temuan
            </button>
            <button
              type="button"
              onClick={() => {
                setInputTab('pengambilan');
                setFeedback(null);
              }}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold tracking-wide transition-all sm:text-sm ${
                inputTab === 'pengambilan'
                  ? 'bg-[#1E2A8A] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <PackageCheck className="h-4 w-4 shrink-0" />
              Input Pengambilan
              {unclaimedItems.length > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    inputTab === 'pengambilan'
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {unclaimedItems.length}
                </span>
              )}
            </button>
          </div>

          {inputTab === 'temuan' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-black tracking-wide text-teal-800 uppercase">
                  Form Input Temuan — {normalizedOutlet}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Barang otomatis berstatus Expired (x) merah setelah 3 bulan dari tanggal input jika belum diambil.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lf-tanggal-input"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Tanggal Input <span className="text-[#FF4D2E]">*</span>
                  </label>
                  <input
                    id="lf-tanggal-input"
                    type="date"
                    value={tanggalInput}
                    onChange={(e) => setTanggalInput(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                  {tanggalInput && (
                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                      Batas Expired (3 bln):{' '}
                      <span className="font-bold text-red-600">
                        {formatLostFoundDateID(getLostFoundExpiryDate(tanggalInput))}
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="lf-tanggal-temuan"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Tanggal Temuan <span className="text-[#FF4D2E]">*</span>
                  </label>
                  <input
                    id="lf-tanggal-temuan"
                    type="date"
                    value={tanggalTemuan}
                    onChange={(e) => setTanggalTemuan(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lf-jenis-barang"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Jenis Barang <span className="text-[#FF4D2E]">*</span>
                  </label>
                  <input
                    id="lf-jenis-barang"
                    type="text"
                    value={jenisBarang}
                    onChange={(e) => setJenisBarang(e.target.value)}
                    placeholder="Contoh: Payung hitam, Power bank, Dompet coklat, Kacamata"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lf-pic-temuan"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    PIC / Leader (Dari List Man Power Leader) — Saksi Pertama Temuan{' '}
                    <span className="text-[#FF4D2E]">*</span>
                  </label>
                  {renderLeaderSelect({
                    id: 'lf-pic-temuan',
                    value: picTemuan,
                    onChange: setPicTemuan,
                    manualValue: picTemuanManual,
                    onManualChange: setPicTemuanManual,
                    placeholder: '-- Pilih PIC / Leader Temuan --',
                  })}
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveTemuan}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-teal-700"
                >
                  <PackagePlus className="h-4 w-4" />
                  Simpan Temuan
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-black tracking-wide text-[#1E2A8A] uppercase">
                  Form Input Pengambilan — {normalizedOutlet}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pilih barang dari list temuan Lost &amp; Found outlet {normalizedOutlet} yang belum diambil.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lf-tanggal-ambil"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Tanggal Pengambilan <span className="text-[#FF4D2E]">*</span>
                  </label>
                  <input
                    id="lf-tanggal-ambil"
                    type="date"
                    value={tanggalPengambilan}
                    onChange={(e) => setTanggalPengambilan(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lf-nama-tamu"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Nama Tamu <span className="text-[#FF4D2E]">*</span>
                  </label>
                  <input
                    id="lf-nama-tamu"
                    type="text"
                    value={namaTamu}
                    onChange={(e) => setNamaTamu(e.target.value)}
                    placeholder="Nama tamu yang mengambil barang"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lf-jaminan"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Jaminan Pengambilan <span className="text-[#FF4D2E]">*</span>
                  </label>
                  <input
                    id="lf-jaminan"
                    type="text"
                    value={jaminanPengambilan}
                    onChange={(e) => setJaminanPengambilan(e.target.value)}
                    placeholder="Contoh: KTP, SIM, Paspor, atau Foto/Struk"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {JAMINAN_QUICK_OPTIONS.map((opt) => {
                      const active = jaminanPengambilan.trim().toLowerCase() === opt.toLowerCase();
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setJaminanPengambilan(opt)}
                          className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#3B5BDB] bg-[#EEF2FF] text-[#1E2A8A]'
                              : 'border-slate-200 bg-[#F4F5F9] text-slate-600 hover:border-slate-300 hover:text-slate-900'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lf-select-barang"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    Jenis Barang (Dari List Temuan Lost &amp; Found){' '}
                    <span className="text-[#FF4D2E]">*</span>
                  </label>
                  {unclaimedItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-[#F4F5F9] px-4 py-3 text-xs font-semibold text-slate-600">
                      Belum ada barang temuan yang belum diambil di outlet {normalizedOutlet}. Input barang temuan terlebih dahulu.
                    </div>
                  ) : (
                    <select
                      id="lf-select-barang"
                      value={selectedClaimItemId}
                      onChange={(e) => setSelectedClaimItemId(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                    >
                      <option value="">-- Pilih Barang Temuan --</option>
                      {unclaimedItems.map(({ item, status }) => (
                        <option key={item.id} value={item.id}>
                          {item.jenisBarang} — Temuan {formatLostFoundDateID(item.tanggalTemuan)} (PIC: {item.picTemuan})
                          {status === 'expired' ? ' [EXPIRED]' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lf-pic-ambil"
                    className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
                  >
                    PIC / Leader (Dari Man Power Leader) — Saksi Pengambilan{' '}
                    <span className="text-[#FF4D2E]">*</span>
                  </label>
                  {renderLeaderSelect({
                    id: 'lf-pic-ambil',
                    value: picPengambilan,
                    onChange: setPicPengambilan,
                    manualValue: picPengambilanManual,
                    onManualChange: setPicPengambilanManual,
                    placeholder: '-- Pilih PIC / Leader Pengambilan --',
                  })}
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={handleSavePengambilan}
                  disabled={unclaimedItems.length === 0}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1E2A8A] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#17206B] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PackageCheck className="h-4 w-4" />
                  Simpan Pengambilan
                </button>
              </div>
            </div>
          )}

          {/* Quick list of unclaimed items in input view */}
          {unclaimedItems.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="mb-2.5 text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                Daftar Temuan Belum Diambil ({unclaimedItems.length})
              </p>
              <div className="divide-y divide-slate-100">
                {unclaimedItems.slice(0, 8).map(({ item, status, expiryDate }) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900">{item.jenisBarang}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        Temuan: {formatLostFoundDateID(item.tanggalTemuan)} · PIC: {item.picTemuan} · Exp: {formatLostFoundDateID(expiryDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {status === 'expired' ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-2.5 py-1 text-[11px] font-extrabold text-red-700">
                          <X className="h-3 w-3" />
                          Expired
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
                          <Minus className="h-3 w-3" />
                          Belum Diambil
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClaimItemId(item.id);
                          setInputTab('pengambilan');
                          setFeedback(null);
                        }}
                        className="rounded-lg bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] hover:bg-[#E0E7FF]"
                      >
                        Proses Ambil
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* REPORT MODE */}
      {mode === 'report' && (
        <div className="space-y-4">
          {/* Laporan Data Summary Cards */}
          <div>
            <p className="mb-2 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
              Laporan Data Lost &amp; Found — {normalizedOutlet}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  statusFilter === 'all'
                    ? 'border-[#1E2A8A] bg-[#EEF2FF] shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                  Total Temuan
                </p>
                <p className="mt-1 font-mono text-2xl font-black text-[#1E2A8A] tabular-nums">
                  {summary.total}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('sudah_diambil')}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  statusFilter === 'sudah_diambil'
                    ? 'border-emerald-600 bg-emerald-50 shadow-xs'
                    : 'border-emerald-200/80 bg-white hover:border-emerald-300'
                }`}
              >
                <p className="text-[11px] font-bold tracking-wide text-emerald-700 uppercase">
                  Sudah Diambil
                </p>
                <p className="mt-1 font-mono text-2xl font-black text-emerald-700 tabular-nums">
                  {summary.sudahDiambil}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('belum_diambil')}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  statusFilter === 'belum_diambil'
                    ? 'border-amber-500 bg-amber-50 shadow-xs'
                    : 'border-amber-200/80 bg-white hover:border-amber-300'
                }`}
              >
                <p className="flex items-center gap-1 text-[11px] font-bold tracking-wide text-amber-700 uppercase">
                  <Minus className="h-3.5 w-3.5" />
                  Belum Diambil
                </p>
                <p className="mt-1 font-mono text-2xl font-black text-amber-700 tabular-nums">
                  {summary.belumDiambil}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('expired')}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  statusFilter === 'expired'
                    ? 'border-red-600 bg-red-50 shadow-xs'
                    : 'border-red-200/80 bg-white hover:border-red-300'
                }`}
              >
                <p className="flex items-center gap-1 text-[11px] font-bold tracking-wide text-red-700 uppercase">
                  <X className="h-3.5 w-3.5" />
                  Expired (&ge;3 Bln)
                </p>
                <p className="mt-1 font-mono text-2xl font-black text-red-700 tabular-nums">
                  {summary.expired}
                </p>
              </button>
            </div>
          </div>

          {/* Search & Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari barang, nama tamu, atau PIC..."
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
              {(
                [
                  { id: 'all', label: `Semua (${summary.total})` },
                  { id: 'sudah_diambil', label: `Sudah Diambil (${summary.sudahDiambil})` },
                  { id: 'belum_diambil', label: `Belum Diambil (${summary.belumDiambil})` },
                  { id: 'expired', label: `Expired (${summary.expired})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? tab.id === 'sudah_diambil'
                        ? 'bg-emerald-600 text-white'
                        : tab.id === 'belum_diambil'
                          ? 'bg-amber-500 text-white'
                          : tab.id === 'expired'
                            ? 'bg-red-600 text-white'
                            : 'bg-[#1E2A8A] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Main Report Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#F4F5F9]/70 px-4 py-3">
              <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
                Table Laporan LOST &amp; FOUND — {normalizedOutlet}
              </h3>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                {filteredRows.length} data ditampilkan
              </span>
            </div>

            {filteredRows.length === 0 ? (
              <div className="p-8 text-center">
                <Clock className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                <p className="text-sm font-bold text-slate-700">
                  {items.length === 0
                    ? `Belum ada data Lost & Found di outlet ${normalizedOutlet}`
                    : 'Tidak ada data yang sesuai dengan filter saat ini'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {items.length === 0
                    ? 'Silakan tambahkan temuan baru melalui menu Input Data → Lost & Found.'
                    : 'Coba ubah filter status atau kata kunci pencarian.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                      <th className="w-10 px-3 py-3 text-center">No</th>
                      <th className="px-3 py-3 text-left whitespace-nowrap">
                        Tanggal Temuan
                      </th>
                      <th className="px-3 py-3 text-left">Jenis Barang</th>
                      <th className="px-3 py-3 text-left">
                        PIC / Leader
                        <span className="block text-[9px] font-semibold text-slate-400 normal-case">
                          Saksi Pertama Temuan
                        </span>
                      </th>
                      <th className="px-3 py-3 text-left">
                        Nama Tamu
                        <span className="block text-[9px] font-semibold text-slate-400 normal-case">
                          Apabila Ada Pengambilan
                        </span>
                      </th>
                      <th className="px-3 py-3 text-left">
                        PIC / Leader
                        <span className="block text-[9px] font-semibold text-slate-400 normal-case">
                          Saksi Pengambilan
                        </span>
                      </th>
                      <th className="px-3 py-3 text-left whitespace-nowrap">
                        Status Barang
                      </th>
                      {editable && (
                        <th className="w-24 px-3 py-3 text-right whitespace-nowrap">
                          Aksi
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map(({ item, status, expiryDate }, idx) => {
                      const isConfirmingDelete = pendingDeleteId === item.id;
                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-50/70 ${
                            status === 'expired'
                              ? 'bg-red-50/25'
                              : status === 'belum_diambil'
                                ? 'bg-amber-50/15'
                                : ''
                          }`}
                        >
                          <td className="px-3 py-3 text-center font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <p className="font-mono font-bold text-slate-900 tabular-nums">
                              {formatLostFoundDateID(item.tanggalTemuan)}
                            </p>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                              Input: {formatLostFoundDateID(item.tanggalInput)}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-bold text-[#1E2A8A]">{item.jenisBarang}</p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-slate-800">{item.picTemuan}</p>
                            {item.picTemuanRole && (
                              <p className="mt-0.5 text-[10px] text-slate-500">
                                {item.picTemuanRole}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {item.namaTamu ? (
                              <>
                                <p className="font-semibold text-slate-900">{item.namaTamu}</p>
                                {item.jaminanPengambilan && (
                                  <p className="mt-0.5 text-[10px] text-slate-500">
                                    Jaminan: {item.jaminanPengambilan}
                                  </p>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {item.picPengambilan ? (
                              <>
                                <p className="font-semibold text-slate-800">
                                  {item.picPengambilan}
                                </p>
                                {item.picPengambilanRole && (
                                  <p className="mt-0.5 text-[10px] text-slate-500">
                                    {item.picPengambilanRole}
                                  </p>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {status === 'sudah_diambil' ? (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  Sudah diambil
                                </span>
                                <p className="mt-1 font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                                  Tgl: {formatLostFoundDateID(item.tanggalPengambilan)}
                                </p>
                              </div>
                            ) : status === 'expired' ? (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-extrabold text-red-700">
                                  <span className="font-mono font-black">x</span>
                                  Expired
                                </span>
                                <p className="mt-1 font-mono text-[10px] font-semibold text-red-600 tabular-nums">
                                  Exp: {formatLostFoundDateID(expiryDate)}
                                </p>
                              </div>
                            ) : (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                                  <span className="font-mono font-black">-</span>
                                  Belum diambil
                                </span>
                                <p className="mt-1 font-mono text-[10px] text-slate-500 tabular-nums">
                                  Exp: {formatLostFoundDateID(expiryDate)}
                                </p>
                              </div>
                            )}
                          </td>
                          {editable && (
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(item.id)}
                                    className="rounded-md bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                                  >
                                    Ya
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteId(null)}
                                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  {status === 'sudah_diambil' && (
                                    <button
                                      type="button"
                                      title="Batalkan status pengambilan"
                                      onClick={() => handleRevertClaim(item.id)}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    title="Hapus data"
                                    onClick={() => setPendingDeleteId(item.id)}
                                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Sudah diambil (disertai tanggal pengambilan)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-100 font-mono text-[10px] font-black text-amber-800">
                  -
                </span>
                Belum diambil
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-red-100 font-mono text-[10px] font-black text-red-700">
                  x
                </span>
                Expired (3 bulan dari tanggal input)
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
