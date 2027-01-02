import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import {
  BASE_MENU_CATEGORIES,
  MENU_STRATEGI_UPDATED_EVENT,
  getEffectiveMenuCatalog,
  type MenuStrategiItem,
} from '../data/menuStrategiCatalog';
import { formatRupiah, parseNumericInput } from '../utils/analytics';
import { getManpowerLeaderOptions } from '../utils/lostFound';
import { calcPriceWithTaxService } from '../utils/specialMenuPricing';
import { getManpowerStaffOptions } from './ManpowerTableSection';

interface SpecialMenuFormFieldsProps {
  menuId: string;
  outlet: string;
  values: string[];
  onChange: (idx: number, val: string) => void;
  onBatchChange: (updates: Record<number, string>) => void;
}

export function SpecialMenuFormFields({
  menuId,
  outlet,
  values,
  onChange,
  onBatchChange,
}: SpecialMenuFormFieldsProps) {
  const [dataVersion, setDataVersion] = useState(0);
  const [menuSearch, setMenuSearch] = useState('');
  const [manualMenuMode, setManualMenuMode] = useState(false);

  useEffect(() => {
    const bump = () => setDataVersion((v) => v + 1);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('manpower-updated', bump);
      window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const staffOptions = useMemo(() => {
    void dataVersion;
    return getManpowerStaffOptions(outlet);
  }, [outlet, dataVersion]);

  const leaderOpts = useMemo(() => {
    void dataVersion;
    return getManpowerLeaderOptions(outlet);
  }, [outlet, dataVersion]);

  const allPicPool = useMemo(
    () => [...leaderOpts.leaders, ...leaderOpts.others],
    [leaderOpts],
  );

  const menuCatalog = useMemo(() => {
    void dataVersion;
    return getEffectiveMenuCatalog();
  }, [dataVersion]);

  const groupedMenus = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    const map = new Map<string, MenuStrategiItem[]>();
    for (const item of menuCatalog) {
      if (q) {
        const hit =
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!hit) continue;
      }
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }

    const orderedKeys: string[] = [];
    for (const baseCat of BASE_MENU_CATEGORIES) {
      if (map.has(baseCat)) orderedKeys.push(baseCat);
    }
    for (const key of map.keys()) {
      if (!orderedKeys.includes(key)) orderedKeys.push(key);
    }

    return orderedKeys.map((category) => ({
      category,
      items: map.get(category) ?? [],
    }));
  }, [menuCatalog, menuSearch]);

  const currentStaff = values[0] ?? '';
  const currentMenuName = values[1] ?? '';
  const currentPriceRaw = values[2] ?? '';
  const currentIssue = values[3] ?? '';
  const currentPic = values[4] ?? '';

  const matchedMenuItem = useMemo(() => {
    const lower = currentMenuName.trim().toLowerCase();
    if (!lower) return null;
    return (
      menuCatalog.find((it) => it.name.trim().toLowerCase() === lower) ?? null
    );
  }, [menuCatalog, currentMenuName]);

  const staffExistsInOptions =
    !currentStaff.trim() ||
    staffOptions.some(
      (s) => s.name.toLowerCase() === currentStaff.trim().toLowerCase(),
    );

  const picExistsInOptions =
    !currentPic.trim() ||
    allPicPool.some(
      (s) => s.name.toLowerCase() === currentPic.trim().toLowerCase(),
    );

  const handleSelectMenu = (selectedName: string) => {
    if (!selectedName) {
      onBatchChange({ 1: '', 2: '' });
      return;
    }
    const found = menuCatalog.find((it) => it.name === selectedName);
    if (found) {
      onBatchChange({
        1: found.name,
        2: String(calcPriceWithTaxService(found.price)),
      });
    } else {
      onChange(1, selectedName);
    }
  };

  const handleResyncPrice = () => {
    if (!matchedMenuItem) return;
    onChange(2, String(calcPriceWithTaxService(matchedMenuItem.price)));
  };

  const handleApplyTaxToCurrent = () => {
    const base = parseNumericInput(currentPriceRaw);
    if (base <= 0) return;
    onChange(2, String(calcPriceWithTaxService(base)));
  };

  const parsedPricePreview = parseNumericInput(currentPriceRaw);
  const matchedBasePrice = matchedMenuItem
    ? Math.max(0, Math.round(matchedMenuItem.price))
    : 0;
  const matchedTotalWithTax = matchedMenuItem
    ? calcPriceWithTaxService(matchedBasePrice)
    : 0;
  const matchedTaxServiceAmount = matchedTotalWithTax - matchedBasePrice;

  useEffect(() => {
    if (!matchedMenuItem || matchedBasePrice <= 0) return;
    if (matchedTotalWithTax <= 0 || matchedTotalWithTax === matchedBasePrice) return;
    const rawDigits = currentPriceRaw.trim().replace(/[^\d]/g, '');
    if (!rawDigits) return;
    if (Number(rawDigits) === matchedBasePrice) {
      onChange(2, String(matchedTotalWithTax));
    }
  }, [matchedMenuItem, matchedBasePrice, matchedTotalWithTax, currentPriceRaw, onChange]);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {/* 0. Nama Staff (Dari Data Man Power) */}
      <div>
        <label
          htmlFor={`field-${menuId}-0`}
          className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
        >
          Nama Staff{' '}
          <span className="font-normal text-slate-400">
            (Data Man Power{outlet ? ` · ${outlet}` : ''})
          </span>
        </label>
        {staffOptions.length > 0 ? (
          <select
            id={`field-${menuId}-0`}
            value={currentStaff}
            onChange={(e) => onChange(0, e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          >
            <option value="">-- Pilih Nama Staff --</option>
            {!staffExistsInOptions && (
              <option value={currentStaff}>{currentStaff} (Tersimpan)</option>
            )}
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
              id={`field-${menuId}-0`}
              type="text"
              value={currentStaff}
              onChange={(e) => onChange(0, e.target.value)}
              placeholder="Ketik Nama Staff"
              className="min-h-[46px] w-full rounded-xl border border-amber-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
            <p className="mt-1 text-[10px] font-medium text-amber-700">
              {outlet
                ? `Data Man Power outlet ${outlet} belum diisi.`
                : 'Pilih Nama Outlet di atas untuk memuat daftar staff dari Data Man Power.'}
            </p>
          </>
        )}
      </div>

      {/* 4. PIC (Dari Data Leader) */}
      <div>
        <label
          htmlFor={`field-${menuId}-4`}
          className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
        >
          PIC{' '}
          <span className="font-normal text-slate-400">
            (Data Leader{outlet ? ` · ${outlet}` : ''})
          </span>
        </label>
        {allPicPool.length > 0 ? (
          <>
            <select
              id={`field-${menuId}-4`}
              value={currentPic}
              onChange={(e) => onChange(4, e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih PIC / Leader --</option>
              {!picExistsInOptions && (
                <option value={currentPic}>{currentPic} (Tersimpan)</option>
              )}
              {leaderOpts.leaders.length > 0 && (
                <optgroup label="Data Leader (Man Power)">
                  {leaderOpts.leaders.map((s) => (
                    <option key={`ld-${s.name}`} value={s.name}>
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
                      : 'Daftar Man Power (Jabatan Leader Belum Ditandai)'
                  }
                >
                  {leaderOpts.others.map((s) => (
                    <option key={`ot-${s.name}`} value={s.name}>
                      {s.name}
                      {s.role ? ` — ${s.role}` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {leaderOpts.leaders.length === 0 && (
              <p className="mt-1 text-[10px] font-medium text-slate-500">
                Tips: Isi jabatan Leader / SPV / Captain / Manager di Man Power Outlet agar terkelompok sebagai Data Leader.
              </p>
            )}
          </>
        ) : (
          <>
            <input
              id={`field-${menuId}-4`}
              type="text"
              value={currentPic}
              onChange={(e) => onChange(4, e.target.value)}
              placeholder="Ketik Nama PIC / Leader"
              className="min-h-[46px] w-full rounded-xl border border-amber-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
            <p className="mt-1 text-[10px] font-medium text-amber-700">
              {outlet
                ? `Data Leader (Man Power) outlet ${outlet} belum diisi.`
                : 'Pilih Nama Outlet di atas untuk memuat daftar PIC dari Data Leader.'}
            </p>
          </>
        )}
      </div>

      {/* 1. Item Menu (Dari Menu List, auto-fill Harga) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor={`field-${menuId}-1`}
            className="block text-xs font-semibold tracking-wide text-slate-600"
          >
            Item Menu{' '}
            <span className="font-normal text-slate-400">(Menu List)</span>
          </label>
          <button
            type="button"
            onClick={() => setManualMenuMode((v) => !v)}
            className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
          >
            {manualMenuMode ? 'Pilih dari Menu List' : 'Ketik manual'}
          </button>
        </div>

        {manualMenuMode ? (
          <input
            id={`field-${menuId}-1`}
            type="text"
            value={currentMenuName}
            onChange={(e) => onChange(1, e.target.value)}
            placeholder="Ketik nama menu"
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Cari menu di Menu List..."
                className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder-slate-400 focus:border-[#6C3BFF] focus:outline-none"
              />
            </div>
            <select
              id={`field-${menuId}-1`}
              value={matchedMenuItem ? matchedMenuItem.name : currentMenuName}
              onChange={(e) => handleSelectMenu(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Pilih Menu dari Menu List --</option>
              {currentMenuName.trim() !== '' && !matchedMenuItem && (
                <option value={currentMenuName}>
                  {currentMenuName} (Custom / Tersimpan)
                </option>
              )}
              {groupedMenus.map((group) => (
                <optgroup key={group.category} label={group.category}>
                  {group.items.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name} — {formatRupiah(calcPriceWithTaxService(item.price))}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {matchedMenuItem && (
              <p className="text-[10px] font-semibold text-emerald-700">
                Kategori: {matchedMenuItem.category} · Incl. Tax &amp; Service 15,5%
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Harga (Otomatis dari Menu List + Tax & Service 15,5%) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor={`field-${menuId}-2`}
            className="block text-xs font-semibold tracking-wide text-slate-600"
          >
            Harga{' '}
            <span className="font-normal text-slate-400">
              (Incl. Tax &amp; Service 15,5%)
            </span>
          </label>
          {matchedMenuItem && parsedPricePreview !== matchedTotalWithTax ? (
            <button
              type="button"
              onClick={handleResyncPrice}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#3B5BDB] hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              Ikuti harga +15,5%
            </button>
          ) : (
            !matchedMenuItem &&
            parsedPricePreview > 0 && (
              <button
                type="button"
                onClick={handleApplyTaxToCurrent}
                className="text-[10px] font-bold text-[#3B5BDB] hover:underline"
              >
                +15,5% Tax &amp; Service
              </button>
            )
          )}
        </div>
        <input
          id={`field-${menuId}-2`}
          type="text"
          inputMode="numeric"
          value={currentPriceRaw}
          onChange={(e) => onChange(2, e.target.value)}
          placeholder="Rp 0"
          className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
        {parsedPricePreview > 0 && (
          <div className="mt-1 space-y-0.5">
            <p className="font-mono text-[11px] font-bold text-[#1E2A8A] tabular-nums">
              {formatRupiah(parsedPricePreview)}
            </p>
            {matchedMenuItem && (
              <p className="font-mono text-[10px] font-medium text-slate-500 tabular-nums">
                Harga Menu {formatRupiah(matchedBasePrice)} + Tax &amp; Service 15,5% (
                {formatRupiah(matchedTaxServiceAmount)}) = {formatRupiah(matchedTotalWithTax)}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 3. Temuan Masalah */}
      <div className="sm:col-span-2">
        <label
          htmlFor={`field-${menuId}-3`}
          className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600"
        >
          Temuan Masalah
        </label>
        <textarea
          id={`field-${menuId}-3`}
          rows={3}
          value={currentIssue}
          onChange={(e) => onChange(3, e.target.value)}
          placeholder="Temuan Masalah / Detail Masalah"
          className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
        />
      </div>
    </div>
  );
}
