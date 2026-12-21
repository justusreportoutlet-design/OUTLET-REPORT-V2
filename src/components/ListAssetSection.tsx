import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import { getTodayDateISO } from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import {
  LIST_ASSET_UPDATED_EVENT,
  addAssetConditionLog,
  addAssetMasterItem,
  buildAssetReportRows,
  compressImageFileToDataUrl,
  deleteAssetConditionLog,
  deleteAssetMasterItem,
  formatAssetDateID,
  getAssetStockStats,
  loadListAssetStoresForOutlets,
  updateAssetConditionLog,
  updateAssetMasterItem,
  type AssetCondition,
  type AssetConditionLog,
  type AssetMasterItem,
} from '../utils/listAsset';

interface ListAssetSectionProps {
  outlet: string;
  mode: 'input' | 'report';
  editable?: boolean;
  onDataChange?: () => void;
}

type InputTab = 'addAsset' | 'inputCondition';
type ConditionFilter = 'ALL' | AssetCondition;

interface LightboxPhoto {
  src: string;
  title: string;
  subtitle?: string;
}

export function ListAssetSection({
  outlet,
  mode,
  editable = true,
  onDataChange,
}: ListAssetSectionProps) {
  const normalizedOutlet = outlet.trim();
  const targetOutlets = useMemo(
    () => (normalizedOutlet ? [normalizedOutlet] : [...OUTLETS]),
    [normalizedOutlet],
  );

  const [revision, setRevision] = useState(0);
  const [inputTab, setInputTab] = useState<InputTab>('inputCondition');
  const [searchQuery, setSearchQuery] = useState('');
  const [conditionFilter, setConditionFilter] = useState<ConditionFilter>('ALL');
  const [lightbox, setLightbox] = useState<LightboxPhoto | null>(null);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);

  // Add/Edit Master Asset state
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [assetName, setAssetName] = useState('');
  const [assetQtyAwal, setAssetQtyAwal] = useState('');
  const [assetPhotoGood, setAssetPhotoGood] = useState('');
  const [assetUploading, setAssetUploading] = useState(false);

  // Input Condition / Rusak state
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editingLogOutlet, setEditingLogOutlet] = useState('');
  const [logTanggal, setLogTanggal] = useState(() => getTodayDateISO());
  const [logAssetId, setLogAssetId] = useState('');
  const [logQtyRusak, setLogQtyRusak] = useState('');
  const [logPhotoRusak, setLogPhotoRusak] = useState('');
  const [logTemuan, setLogTemuan] = useState('');
  const [logUploading, setLogUploading] = useState(false);

  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const reload = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  useEffect(() => {
    const onUpdate = () => reload();
    window.addEventListener(LIST_ASSET_UPDATED_EVENT, onUpdate);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onUpdate);
    return () => {
      window.removeEventListener(LIST_ASSET_UPDATED_EVENT, onUpdate);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onUpdate);
    };
  }, [reload]);

  const { assets, logs } = useMemo(() => {
    void revision;
    return loadListAssetStoresForOutlets(targetOutlets);
  }, [targetOutlets, revision]);

  // If no assets yet on input mode, default to Add Barang tab
  useEffect(() => {
    if (mode === 'input' && assets.length === 0 && !editingLogId) {
      setInputTab('addAsset');
    }
  }, [mode, assets.length, editingLogId]);

  const reportRows = useMemo(
    () => buildAssetReportRows(assets, logs),
    [assets, logs],
  );

  const filteredReportRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reportRows.filter((row) => {
      if (conditionFilter !== 'ALL' && row.kondisi !== conditionFilter) return false;
      if (!q) return true;
      return `${row.namaBarang} ${row.outlet} ${row.temuanMasalah} ${row.kondisi}`
        .toLowerCase()
        .includes(q);
    });
  }, [reportRows, searchQuery, conditionFilter]);

  const summary = useMemo(() => {
    let totalStockAwal = 0;
    let totalQtyGood = 0;
    let totalQtyRusak = 0;
    for (const a of assets) {
      const stats = getAssetStockStats(a, logs);
      totalStockAwal += a.qtyStockAwal;
      totalQtyGood += stats.qtyGoodRemaining;
      totalQtyRusak += stats.totalQtyRusak;
    }
    const notGoodCount = logs.filter((l) => l.kondisi === 'Not Good').length;
    return {
      totalAssets: assets.length,
      totalStockAwal,
      totalQtyGood,
      totalQtyRusak,
      notGoodCount,
    };
  }, [assets, logs]);

  const selectedAssetForLog = useMemo(
    () => assets.find((a) => a.id === logAssetId) ?? null,
    [assets, logAssetId],
  );

  const selectedAssetStockPreview = useMemo(() => {
    if (!selectedAssetForLog) return null;
    const otherLogs = editingLogId
      ? logs.filter((l) => l.id !== editingLogId)
      : logs;
    const current = getAssetStockStats(selectedAssetForLog, otherLogs);
    const inputQty = Math.max(0, Math.round(Number(logQtyRusak) || 0));
    const afterGood = Math.max(0, current.qtyGoodRemaining - inputQty);
    return {
      currentGood: current.qtyGoodRemaining,
      inputQty,
      afterGood,
      exceedsStock: inputQty > current.qtyGoodRemaining,
    };
  }, [selectedAssetForLog, logs, editingLogId, logQtyRusak]);

  const handlePhotoUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'good' | 'rusak',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (target === 'good') setAssetUploading(true);
    else setLogUploading(true);
    setNotice(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      if (target === 'good') setAssetPhotoGood(compressed);
      else setLogPhotoRusak(compressed);
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal mengunggah foto.',
      });
    } finally {
      if (target === 'good') setAssetUploading(false);
      else setLogUploading(false);
    }
  };

  const resetAssetForm = () => {
    setEditingAssetId(null);
    setAssetName('');
    setAssetQtyAwal('');
    setAssetPhotoGood('');
  };

  const resetLogForm = () => {
    setEditingLogId(null);
    setEditingLogOutlet('');
    setLogTanggal(getTodayDateISO());
    setLogAssetId('');
    setLogQtyRusak('');
    setLogPhotoRusak('');
    setLogTemuan('');
  };

  const handleSaveAsset = () => {
    if (!normalizedOutlet) {
      setNotice({ type: 'error', message: 'Pilih nama outlet terlebih dahulu.' });
      return;
    }
    if (!assetName.trim()) {
      setNotice({ type: 'error', message: 'Nama barang wajib diisi.' });
      return;
    }
    const qtyNum = Math.max(0, Math.round(Number(assetQtyAwal) || 0));
    if (editingAssetId) {
      const ok = updateAssetMasterItem({
        outlet: normalizedOutlet,
        id: editingAssetId,
        namaBarang: assetName,
        photoGood: assetPhotoGood,
        qtyStockAwal: qtyNum,
      });
      if (ok) {
        setNotice({
          type: 'success',
          message: `Asset "${assetName.trim()}" berhasil diperbarui dan disinkronkan ke Supabase.`,
        });
        resetAssetForm();
        onDataChange?.();
      }
      return;
    }
    const created = addAssetMasterItem({
      outlet: normalizedOutlet,
      namaBarang: assetName,
      photoGood: assetPhotoGood,
      qtyStockAwal: qtyNum,
    });
    if (created) {
      setNotice({
        type: 'success',
        message: `Asset "${created.namaBarang}" (Qty Good: ${created.qtyStockAwal}) berhasil ditambahkan ke List Asset.`,
      });
      resetAssetForm();
      setLogAssetId(created.id);
      onDataChange?.();
    }
  };

  const handleSaveLog = () => {
    const targetOutlet = editingLogId ? editingLogOutlet : normalizedOutlet;
    if (!targetOutlet) {
      setNotice({ type: 'error', message: 'Pilih nama outlet terlebih dahulu.' });
      return;
    }
    if (!logAssetId) {
      setNotice({
        type: 'error',
        message: 'Pilih nama barang dari List Asset terlebih dahulu.',
      });
      return;
    }
    const qtyNum = Math.max(0, Math.round(Number(logQtyRusak) || 0));
    if (qtyNum <= 0) {
      setNotice({
        type: 'error',
        message: 'Qty barang rusak harus lebih dari 0 untuk input kondisi Not Good.',
      });
      return;
    }

    if (editingLogId) {
      const ok = updateAssetConditionLog({
        outlet: targetOutlet,
        id: editingLogId,
        assetId: logAssetId,
        tanggal: logTanggal,
        qtyRusak: qtyNum,
        photoRusak: logPhotoRusak,
        temuanMasalah: logTemuan,
      });
      if (ok) {
        setNotice({
          type: 'success',
          message:
            'Laporan kondisi asset berhasil diperbarui. Sisa Qty Good otomatis dihitung ulang.',
        });
        resetLogForm();
        onDataChange?.();
      }
      return;
    }

    const created = addAssetConditionLog({
      outlet: targetOutlet,
      assetId: logAssetId,
      tanggal: logTanggal,
      qtyRusak: qtyNum,
      photoRusak: logPhotoRusak,
      temuanMasalah: logTemuan,
    });
    if (created) {
      setNotice({
        type: 'success',
        message: `Laporan barang rusak (${qtyNum} unit Not Good) berhasil disimpan. Qty Stock Good otomatis berkurang.`,
      });
      resetLogForm();
      onDataChange?.();
    }
  };

  const handleStartEditAsset = (asset: AssetMasterItem) => {
    setEditingAssetId(asset.id);
    setAssetName(asset.namaBarang);
    setAssetQtyAwal(String(asset.qtyStockAwal));
    setAssetPhotoGood(asset.photoGood);
    setInputTab('addAsset');
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartEditLog = (log: AssetConditionLog) => {
    setEditingLogId(log.id);
    setEditingLogOutlet(log.outlet);
    setLogTanggal(log.tanggal || getTodayDateISO());
    setLogAssetId(log.assetId);
    setLogQtyRusak(String(log.qtyRusak));
    setLogPhotoRusak(log.photoRusak);
    setLogTemuan(log.temuanMasalah);
    setInputTab('inputCondition');
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderThumbnail = (
    src: string,
    title: string,
    subtitle?: string,
    emptyLabel = 'Belum ada foto',
  ) => {
    if (!src) {
      return (
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-slate-300" title={emptyLabel}>
          <ImageIcon className="h-4 w-4" />
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setLightbox({ src, title, subtitle })}
        className="group relative h-12 w-12 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-transform hover:scale-105"
        title="Klik untuk perbesar foto"
      >
        <img src={src} alt={title} className="h-full w-full object-cover" />
      </button>
    );
  };

  const renderConditionBadge = (kondisi: AssetCondition) =>
    kondisi === 'Good' ? (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" />
        Good
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3" />
        Not Good
      </span>
    );

  const renderAddAssetPanel = () => (
    <div className="space-y-4">
      <div className="space-y-4 rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/50 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#1E2A8A]">
              {editingAssetId ? 'Edit Data Asset' : 'Add Nama Barang (List Asset)'}
            </h3>
            <p className="text-[11px] font-medium text-slate-600">
              Outlet: <strong>{normalizedOutlet || 'Belum dipilih'}</strong> · Upload foto kondisi Good &amp; qty stok awal.
            </p>
          </div>
          {editingAssetId && (
            <button
              type="button"
              onClick={resetAssetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="asset-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Nama Barang <span className="text-[#FF4D2E]">*</span>
            </label>
            <input
              id="asset-name"
              type="text"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="Contoh: Piring Steak Oval, Gelas Wine, Kursi Bar..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="asset-qty-good"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Qty Stock Barang (Good) <span className="text-[#FF4D2E]">*</span>
            </label>
            <input
              id="asset-qty-good"
              type="text"
              inputMode="numeric"
              value={assetQtyAwal}
              onChange={(e) => setAssetQtyAwal(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="0"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-[#3B5BDB] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Foto Barang (Kondisi Good)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#3B5BDB] bg-white px-4 py-2 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#EEF2FF]">
                <Upload className="h-4 w-4" />
                {assetUploading
                  ? 'Mengompres foto...'
                  : assetPhotoGood
                    ? 'Ganti Foto Barang'
                    : 'Upload Foto Barang'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload(e, 'good')}
                  className="hidden"
                />
              </label>
              {assetPhotoGood && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pr-3">
                  <img
                    src={assetPhotoGood}
                    alt="Preview foto barang good"
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setAssetPhotoGood('')}
                    className="text-xs font-bold text-rose-600 hover:underline"
                  >
                    Hapus Foto
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSaveAsset}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1E2A8A] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-[#17206B]"
          >
            {editingAssetId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingAssetId ? 'Simpan Perubahan Barang' : 'Simpan ke List Asset'}
          </button>
        </div>
      </div>

      {/* Master List Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-[#1E2A8A]" />
            <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
              Daftar Master Asset ({assets.length})
            </h3>
          </div>
        </div>
        {assets.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs font-semibold text-slate-400">
            Belum ada barang di List Asset. Tambahkan barang terlebih dahulu di form atas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-xs">
              <thead className="bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="w-10 px-3 py-2.5 text-center">No</th>
                  <th className="w-20 px-3 py-2.5 text-center">Foto Good</th>
                  <th className="px-3 py-2.5 text-left">Nama Barang</th>
                  <th className="px-3 py-2.5 text-right">Stok Awal</th>
                  <th className="px-3 py-2.5 text-right">Rusak</th>
                  <th className="px-3 py-2.5 text-right">Sisa Qty Good</th>
                  {editable && <th className="w-24 px-3 py-2.5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assets.map((asset, idx) => {
                  const stats = getAssetStockStats(asset, logs);
                  return (
                    <tr key={asset.id} className="hover:bg-[#F4F5F9]/60">
                      <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {renderThumbnail(
                          asset.photoGood,
                          asset.namaBarang,
                          'Kondisi Good',
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-[#1E2A8A]">
                        {asset.namaBarang}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-600 tabular-nums">
                        {asset.qtyStockAwal}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-600 tabular-nums">
                        {stats.totalQtyRusak}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-sm font-black text-emerald-700 tabular-nums">
                        {stats.qtyGoodRemaining}
                      </td>
                      {editable && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {confirmDeleteAssetId === asset.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteAssetMasterItem(asset.outlet, asset.id);
                                  setConfirmDeleteAssetId(null);
                                  onDataChange?.();
                                }}
                                className="rounded-md bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAssetId(null)}
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Edit asset"
                                onClick={() => handleStartEditAsset(asset)}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Hapus asset"
                                onClick={() => setConfirmDeleteAssetId(asset.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
      </div>
    </div>
  );

  const renderConditionInputPanel = () => (
    <div className="space-y-4">
      <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-rose-900">
              {editingLogId
                ? 'Edit Laporan Barang Rusak (Not Good)'
                : 'Input Barang Rusak / Temuan Masalah'}
            </h3>
            <p className="text-[11px] font-medium text-slate-600">
              Setiap input <strong>Not Good</strong> otomatis mengurangi <strong>Qty Stock Good</strong> dari List Asset.
            </p>
          </div>
          {editingLogId && (
            <button
              type="button"
              onClick={resetLogForm}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="ast-log-tanggal"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Tanggal <span className="text-[#FF4D2E]">*</span>
            </label>
            <input
              id="ast-log-tanggal"
              type="date"
              value={logTanggal}
              onChange={(e) => setLogTanggal(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ast-log-item"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Nama Barang (dari List Asset) <span className="text-[#FF4D2E]">*</span>
            </label>
            <select
              id="ast-log-item"
              value={logAssetId}
              onChange={(e) => setLogAssetId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#3B5BDB] focus:outline-none"
            >
              <option value="">-- Pilih Barang Asset --</option>
              {assets.map((a) => {
                const st = getAssetStockStats(a, logs);
                return (
                  <option key={a.id} value={a.id}>
                    {a.namaBarang} (Sisa Good: {st.qtyGoodRemaining})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label
              htmlFor="ast-log-qty"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Qty Barang Rusak <span className="text-[#FF4D2E]">*</span>
            </label>
            <input
              id="ast-log-qty"
              type="text"
              inputMode="numeric"
              value={logQtyRusak}
              onChange={(e) => setLogQtyRusak(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="0"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm font-bold text-rose-700 tabular-nums focus:border-rose-500 focus:outline-none"
            />
          </div>

          {selectedAssetStockPreview && (
            <div className="sm:col-span-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-slate-600">
                Stok Good saat ini:{' '}
                <strong className="font-mono text-emerald-700">
                  {selectedAssetStockPreview.currentGood}
                </strong>
              </span>
              <span className="text-slate-300">→</span>
              <span className="font-semibold text-slate-600">
                Dikurangi rusak:{' '}
                <strong className="font-mono text-rose-600">
                  -{selectedAssetStockPreview.inputQty}
                </strong>
              </span>
              <span className="text-slate-300">→</span>
              <span className="font-bold text-[#1E2A8A]">
                Sisa Qty Good:{' '}
                <strong className="font-mono text-sm text-emerald-700">
                  {selectedAssetStockPreview.afterGood}
                </strong>
              </span>
              {selectedAssetStockPreview.exceedsStock && (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  Qty rusak melebihi stok Good (sisa dihitung 0)
                </span>
              )}
            </div>
          )}

          <div className="sm:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Foto Barang Kondisi Rusak (Opsional)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-rose-400 bg-white px-4 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-50">
                <Upload className="h-4 w-4" />
                {logUploading
                  ? 'Mengompres foto...'
                  : logPhotoRusak
                    ? 'Ganti Foto Kondisi Rusak'
                    : 'Upload Foto Kondisi Rusak'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload(e, 'rusak')}
                  className="hidden"
                />
              </label>
              {logPhotoRusak && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-white p-1.5 pr-3">
                  <img
                    src={logPhotoRusak}
                    alt="Preview foto rusak"
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setLogPhotoRusak('')}
                    className="text-xs font-bold text-rose-600 hover:underline"
                  >
                    Hapus Foto
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="ast-log-temuan"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Temuan Masalah
            </label>
            <textarea
              id="ast-log-temuan"
              rows={2}
              value={logTemuan}
              onChange={(e) => setLogTemuan(e.target.value)}
              placeholder="Contoh: Piring retak / pecah saat proses pencucian di dishwashing..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSaveLog}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-rose-700"
          >
            {editingLogId ? <Check className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {editingLogId ? 'Simpan Perubahan' : 'Simpan Kondisi Not Good'}
          </button>
        </div>
      </div>
    </div>
  );

  const renderReportTable = () => (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#C7D2FE] bg-gradient-to-br from-[#EEF2FF] to-white p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-[#3B5BDB] uppercase">
            Total Jenis Barang
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-[#1E2A8A] tabular-nums">
            {summary.totalAssets}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            Stok Awal: {summary.totalStockAwal} unit
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-emerald-700 uppercase">
            Total Qty Good (Sisa)
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-emerald-800 tabular-nums">
            {summary.totalQtyGood}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
            Otomatis terpotong rusak
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-rose-700 uppercase">
            Total Qty Rusak
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-rose-800 tabular-nums">
            {summary.totalQtyRusak}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-rose-700">
            {summary.notGoodCount} laporan Not Good
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
            Outlet Laporan
          </p>
          <p className="mt-1 truncate text-base font-black text-[#1E2A8A]">
            {normalizedOutlet || 'Semua Outlet'}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            {reportRows.length} baris laporan
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama barang atau temuan masalah..."
            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#3B5BDB] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Semua' },
              { id: 'Good', label: 'Good' },
              { id: 'Not Good', label: 'Not Good' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setConditionFilter(opt.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                conditionFilter === opt.id
                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabel Laporan */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F4F5F9]/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-[#1E2A8A]" />
            <h3 className="text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
              Tabel Laporan List Asset ({filteredReportRows.length})
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Klik foto untuk memperbesar
          </span>
        </div>

        {filteredReportRows.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs font-semibold text-slate-400">
            Belum ada data List Asset untuk ditampilkan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-xs">
              <thead className="bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                <tr className="border-b border-slate-200">
                  <th className="w-10 px-3 py-2.5 text-center">No</th>
                  <th className="px-3 py-2.5 text-left">Nama Barang</th>
                  <th className="w-24 px-3 py-2.5 text-center">Foto Good</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Qty Stock Barang
                  </th>
                  <th className="w-24 px-3 py-2.5 text-center">Foto Rusak</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Kondisi</th>
                  <th className="px-3 py-2.5 text-left">Temuan Masalah</th>
                  {editable && <th className="w-24 px-3 py-2.5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReportRows.map((row, idx) => (
                  <tr
                    key={row.key}
                    className={`hover:bg-[#F4F5F9]/60 ${
                      row.kondisi === 'Not Good' ? 'bg-rose-50/20' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-[#1E2A8A]">{row.namaBarang}</p>
                      <p className="text-[10px] font-medium text-slate-500">
                        {row.outlet}
                        {row.tanggal ? ` · ${formatAssetDateID(row.tanggal)}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {renderThumbnail(
                        row.photoGood,
                        row.namaBarang,
                        `Foto Kondisi Good · ${row.outlet}`,
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <p className="font-mono text-sm font-black text-emerald-700 tabular-nums">
                        {row.qtyGoodRemaining} Good
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                        Awal {row.qtyStockAwal}
                        {row.totalQtyRusak > 0 ? ` · Rusak ${row.totalQtyRusak}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {row.kondisi === 'Not Good'
                        ? renderThumbnail(
                            row.photoRusak,
                            `${row.namaBarang} (Rusak ${row.qtyRusakRow})`,
                            row.temuanMasalah || 'Kondisi Not Good',
                            'Belum ada foto rusak',
                          )
                        : (
                          <span className="text-slate-300">-</span>
                        )}
                    </td>
                    <td className="px-3 py-2.5">
                      {renderConditionBadge(row.kondisi)}
                      {row.kondisi === 'Not Good' && row.qtyRusakRow > 0 && (
                        <p className="mt-0.5 font-mono text-[10px] font-bold text-rose-700 tabular-nums">
                          -{row.qtyRusakRow} unit
                        </p>
                      )}
                    </td>
                    <td className="max-w-[260px] px-3 py-2.5 text-slate-700">
                      {row.temuanMasalah || (row.kondisi === 'Good' ? 'Kondisi baik' : '-')}
                    </td>
                    {editable && (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {row.log ? (
                          confirmDeleteLogId === row.log.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (row.log) {
                                    deleteAssetConditionLog(row.log.outlet, row.log.id);
                                  }
                                  setConfirmDeleteLogId(null);
                                  onDataChange?.();
                                }}
                                className="rounded-md bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteLogId(null)}
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Edit laporan rusak"
                                onClick={() => row.log && handleStartEditLog(row.log)}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Hapus laporan rusak (kembalikan stok Good)"
                                onClick={() => row.log && setConfirmDeleteLogId(row.log.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400">
                            Normal
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-md p-1 hover:bg-black/5"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {mode === 'input' ? (
        <div className="space-y-4">
          <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setInputTab('addAsset')}
              className={`rounded-lg px-3.5 py-2 text-xs font-extrabold transition-colors ${
                inputTab === 'addAsset'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              Add Nama Barang ({assets.length})
            </button>
            <button
              type="button"
              onClick={() => setInputTab('inputCondition')}
              className={`rounded-lg px-3.5 py-2 text-xs font-extrabold transition-colors ${
                inputTab === 'inputCondition'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              Input Barang Rusak ({logs.length})
            </button>
          </div>

          {editable &&
            (inputTab === 'addAsset'
              ? renderAddAssetPanel()
              : renderConditionInputPanel())}

          {inputTab === 'inputCondition' && renderReportTable()}
        </div>
      ) : (
        <div className="space-y-4">
          {editable && editingLogId && renderConditionInputPanel()}
          {renderReportTable()}
        </div>
      )}

      {/* Photo Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#1E2A8A]">
                  {lightbox.title}
                </p>
                {lightbox.subtitle && (
                  <p className="truncate text-xs text-slate-500">{lightbox.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Tutup foto"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-slate-50 p-4">
              <img
                src={lightbox.src}
                alt={lightbox.title}
                className="max-h-[70vh] rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
