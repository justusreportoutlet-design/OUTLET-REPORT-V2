import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  MapPin,
  MessageSquareText,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import {
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from './ManpowerTableSection';

interface ReservasiFormFieldsProps {
  values: string[];
  outlet: string;
  date: string;
  onChange: (idx: number, val: string) => void;
}

export const RESERVASI_WAKTU_LUNCH = 'Lunch (10.00 - 15.59)';
export const RESERVASI_WAKTU_DINNER = 'Dinner (16.00 - 22.00)';

const QUICK_TABLES = [
  'T1',
  'T2',
  'T3',
  'T4',
  'T5',
  'T6',
  'T7',
  'T8',
  'VIP 1',
  'VIP 2',
  'Sofa',
];

const QUICK_PAX = ['2', '4', '6', '8', '10', '12', '15', '20'];

const QUICK_REQUESTS = [
  'Birthday',
  'Anniversary',
  'Baby Chair',
  'Window Seat',
  'No Pork / Allergy',
  'Private / Meeting',
  'No Request',
];

export function formatReservasiDateLabel(isoDate: string): {
  headline: string;
  idFull: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) {
    return { headline: '-', idFull: '-' };
  }
  const yr = Number(match[1]);
  const mo = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(yr, mo - 1, day);
  if (Number.isNaN(dt.getTime())) {
    return { headline: isoDate, idFull: isoDate };
  }
  const weekdayEn = dt.toLocaleDateString('en-US', { weekday: 'long' });
  const idFull = dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return {
    headline: `Tanggal ${day}, ${weekdayEn} ${yr}`,
    idFull,
  };
}

export function classifyWaktuReservasi(
  waktuVal?: string,
  jamVal?: string,
): 'lunch' | 'dinner' | 'other' {
  const w = (waktuVal ?? '').trim().toLowerCase();
  if (w.includes('lunch')) return 'lunch';
  if (w.includes('dinner')) return 'dinner';
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec((jamVal ?? '').trim());
  if (timeMatch) {
    const hh = Number(timeMatch[1]);
    if (hh >= 10 && hh < 16) return 'lunch';
    if (hh >= 16 && hh <= 23) return 'dinner';
  }
  return 'other';
}

export function ReservasiFormFields({
  values,
  outlet,
  date,
  onChange,
}: ReservasiFormFieldsProps) {
  const [staffOptions, setStaffOptions] = useState<ManpowerStaffOption[]>(() =>
    getManpowerStaffOptions(outlet),
  );

  useEffect(() => {
    const reload = () => setStaffOptions(getManpowerStaffOptions(outlet));
    reload();
    window.addEventListener('manpower-updated', reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener('manpower-updated', reload);
      window.removeEventListener('storage', reload);
    };
  }, [outlet]);

  const groupedStaff = useMemo(() => {
    const map = new Map<string, ManpowerStaffOption[]>();
    for (const s of staffOptions) {
      const list = map.get(s.department) ?? [];
      list.push(s);
      map.set(s.department, list);
    }
    return Array.from(map.entries());
  }, [staffOptions]);

  const nama = values[0] ?? '';
  const tableVal = values[1] ?? '';
  const waktuVal = values[2] ?? '';
  const coverVal = values[3] ?? '';
  const areaVal = values[4] ?? '';
  const guestRequestVal = values[5] ?? '';
  const penerimaVal = values[6] ?? '';
  const jamVal = values[7] ?? '';

  const dateFormatted = useMemo(() => formatReservasiDateLabel(date), [date]);
  const isLunch = waktuVal.toLowerCase().includes('lunch');
  const isDinner = waktuVal.toLowerCase().includes('dinner');
  const areaLower = areaVal.trim().toLowerCase();
  const isNonSmoking = areaLower.includes('non');
  const isSmoking = areaLower !== '' && !isNonSmoking && areaLower.includes('smoking');

  const hasCurrentPenerimaInList = useMemo(() => {
    if (!penerimaVal.trim()) return true;
    return staffOptions.some(
      (s) => s.name.toLowerCase() === penerimaVal.trim().toLowerCase(),
    );
  }, [penerimaVal, staffOptions]);

  const handleJamChange = (nextJam: string) => {
    onChange(7, nextJam);
    const match = /^(\d{1,2}):(\d{2})$/.exec(nextJam.trim());
    if (match) {
      const hh = Number(match[1]);
      if (hh >= 10 && hh <= 15) {
        onChange(2, RESERVASI_WAKTU_LUNCH);
      } else if (hh >= 16 && hh <= 22) {
        onChange(2, RESERVASI_WAKTU_DINNER);
      }
    }
  };

  const handleToggleRequestTag = (tag: string) => {
    if (tag === 'No Request') {
      onChange(5, guestRequestVal.trim() === 'No Request' ? '' : 'No Request');
      return;
    }
    const existing = guestRequestVal
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s !== '' && s.toLowerCase() !== 'no request');
    const idx = existing.findIndex((s) => s.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) {
      existing.splice(idx, 1);
    } else {
      existing.push(tag);
    }
    onChange(5, existing.join(', '));
  };

  return (
    <div className="space-y-5">
      {/* Tanggal Reservasi Formatted Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white shadow-xs">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-wider text-sky-800 uppercase">
              Tanggal Reservasi
            </p>
            <p className="text-sm font-extrabold text-slate-900 sm:text-base">
              {dateFormatted.headline}
            </p>
          </div>
        </div>
        <span className="rounded-lg border border-sky-200 bg-white px-3 py-1 font-mono text-xs font-bold text-sky-900 tabular-nums">
          {dateFormatted.idFull}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Nama */}
        <div>
          <label
            htmlFor="res-nama"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600"
          >
            <Users className="h-3.5 w-3.5 text-sky-600" />
            Nama Tamu / Pemesan
          </label>
          <input
            id="res-nama"
            type="text"
            value={nama}
            onChange={(e) => onChange(0, e.target.value)}
            placeholder="Contoh: Bpk. Andi / Ibu Rina"
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Cover (Pax) */}
        <div>
          <label
            htmlFor="res-cover"
            className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-600"
          >
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-sky-600" />
              Cover (Pax)
            </span>
            {coverVal && (
              <span className="font-mono text-[11px] font-bold text-[#1E2A8A] tabular-nums">
                {coverVal} Pax
              </span>
            )}
          </label>
          <div className="relative">
            <input
              id="res-cover"
              type="number"
              min="1"
              inputMode="numeric"
              value={coverVal}
              onChange={(e) => onChange(3, e.target.value.replace(/[^\d]/g, ''))}
              placeholder="0"
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] py-3 pr-14 pl-4 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs font-bold text-slate-500">
              Pax
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_PAX.map((pax) => {
              const active = coverVal.trim() === pax;
              return (
                <button
                  key={pax}
                  type="button"
                  onClick={() => onChange(3, active ? '' : pax)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pax} Pax
                </button>
              );
            })}
          </div>
        </div>

        {/* Table */}
        <div className="sm:col-span-2">
          <label
            htmlFor="res-table"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600"
          >
            <Utensils className="h-3.5 w-3.5 text-sky-600" />
            Table
          </label>
          <input
            id="res-table"
            type="text"
            value={tableVal}
            onChange={(e) => onChange(1, e.target.value)}
            placeholder="Nomor atau nama table (contoh: T4, VIP 1)"
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_TABLES.map((tbl) => {
              const active = tableVal.trim().toLowerCase() === tbl.toLowerCase();
              return (
                <button
                  key={tbl}
                  type="button"
                  onClick={() => onChange(1, active ? '' : tbl)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                    active
                      ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* Waktu Reservasi */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5">
          <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
            <Clock className="h-3.5 w-3.5 text-sky-600" />
            Waktu Reservasi
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                onChange(2, isLunch ? '' : RESERVASI_WAKTU_LUNCH)
              }
              aria-pressed={isLunch}
              className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors ${
                isLunch
                  ? 'border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-400/50'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="text-xs font-extrabold">Lunch</span>
              <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                Pukul 10.00 - 15.59
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChange(2, isDinner ? '' : RESERVASI_WAKTU_DINNER)
              }
              aria-pressed={isDinner}
              className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors ${
                isDinner
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-500/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="text-xs font-extrabold">Dinner</span>
              <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                Pukul 16.00 - 22.00
              </span>
            </button>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <label
              htmlFor="res-jam"
              className="text-[11px] font-semibold text-slate-500 whitespace-nowrap"
            >
              Jam Spesifik (Opsional):
            </label>
            <input
              id="res-jam"
              type="time"
              value={jamVal}
              onChange={(e) => handleJamChange(e.target.value)}
              className="min-h-[38px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-[#6C3BFF] focus:outline-none"
            />
          </div>
        </div>

        {/* Area (Smoking / Non Smoking) */}
        <div className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/60 p-3.5">
          <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600">
            <MapPin className="h-3.5 w-3.5 text-sky-600" />
            Area
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange(4, isSmoking ? '' : 'Smoking')}
              aria-pressed={isSmoking}
              className={`min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                isSmoking
                  ? 'border-orange-500 bg-orange-50 text-orange-950 ring-2 ring-orange-400/50'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Smoking
            </button>

            <button
              type="button"
              onClick={() => onChange(4, isNonSmoking ? '' : 'Non Smoking')}
              aria-pressed={isNonSmoking}
              className={`min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                isNonSmoking
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/40'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Non Smoking
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Area terpilih:{' '}
            <span className="font-bold text-slate-800">
              {areaVal.trim() || '-'}
            </span>
          </p>
        </div>

        {/* Penerima Reservasi (Staff Man Power) */}
        <div className="sm:col-span-2">
          <label
            htmlFor="res-penerima"
            className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-slate-600"
          >
            <span className="flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-sky-600" />
              Penerima Reservasi
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              Sumber: Man Power {outlet ? `(${outlet})` : 'Outlet'}
            </span>
          </label>
          <select
            id="res-penerima"
            value={penerimaVal}
            onChange={(e) => onChange(6, e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          >
            <option value="">-- Pilih Staff Man Power --</option>
            {!hasCurrentPenerimaInList && penerimaVal.trim() && (
              <option value={penerimaVal}>{penerimaVal}</option>
            )}
            {groupedStaff.map(([dept, list]) => (
              <optgroup key={dept} label={dept}>
                {list.map((staff) => (
                  <option key={`${dept}-${staff.name}`} value={staff.name}>
                    {staff.name}
                    {staff.role ? ` — ${staff.role}` : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Guest Request */}
        <div className="sm:col-span-2">
          <label
            htmlFor="res-request"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-sky-600" />
            Guest Request
          </label>
          <textarea
            id="res-request"
            rows={2}
            value={guestRequestVal}
            onChange={(e) => onChange(5, e.target.value)}
            placeholder="Catatan permintaan tamu (contoh: Birthday cake, Baby chair, Window seat)"
            className="w-full rounded-xl border border-slate-200 bg-[#F4F5F9] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_REQUESTS.map((tag) => {
              const active = guestRequestVal
                .toLowerCase()
                .includes(tag.toLowerCase());
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleToggleRequestTag(tag)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  + {tag}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
