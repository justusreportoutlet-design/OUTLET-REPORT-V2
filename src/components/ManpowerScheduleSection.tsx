import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Paintbrush,
  RotateCcw,
} from 'lucide-react';
import {
  ALL_SCHEDULE_CODES,
  MANPOWER_SCHEDULE_UPDATED_EVENT,
  SCHEDULE_EXTRA_CODES,
  SCHEDULE_SHIFT_CODES,
  clearManpowerScheduleMonth,
  formatMonthLabelID,
  getCurrentMonthKey,
  getCutOffPeriodEndBefore26ISO,
  getDaysInMonthInfo,
  getNextCutOff26DateISO,
  getScheduleCodeDef,
  isOffShiftCode,
  isResignShiftCode,
  isWorkShiftCode,
  loadManpowerScheduleStore,
  makeStaffScheduleKey,
  recordStaffResign,
  removeStaffResign,
  setManpowerScheduleCell,
  shiftMonthKey,
  type ManpowerScheduleStore,
} from '../utils/manpowerSchedule';
import {
  isRegionalServiceManagerRole,
  loadManpowerData,
  type ManpowerDataPayload,
} from './ManpowerTableSection';

interface ManpowerScheduleSectionProps {
  outlet?: string;
  editable?: boolean;
}

interface ScheduleStaffRow {
  key: string;
  name: string;
  role: string; // Department / Role in Man Power list
  jabatan: string; // Exact position in Man Power list
}

function normalizeOutletScope(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return '';
  }
  return trimmed;
}

export function ManpowerScheduleSection({
  outlet,
  editable = false,
}: ManpowerScheduleSectionProps) {
  const resolvedOutlet = normalizeOutletScope(outlet);
  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [manpowerData, setManpowerData] = useState<ManpowerDataPayload>(() =>
    loadManpowerData(resolvedOutlet),
  );
  const [scheduleStore, setScheduleStore] = useState<ManpowerScheduleStore>(() =>
    loadManpowerScheduleStore(resolvedOutlet),
  );
  const [activeBrush, setActiveBrush] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [resignModal, setResignModal] = useState<{
    staffName: string;
    role: string;
    jabatan: string;
    resignDate: string;
    reason: string;
  } | null>(null);

  useEffect(() => {
    setManpowerData(loadManpowerData(resolvedOutlet));
    setScheduleStore(loadManpowerScheduleStore(resolvedOutlet));
  }, [resolvedOutlet]);

  useEffect(() => {
    const syncManpower = () => setManpowerData(loadManpowerData(resolvedOutlet));
    const syncSchedule = () =>
      setScheduleStore(loadManpowerScheduleStore(resolvedOutlet));
    window.addEventListener('manpower-updated', syncManpower);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, syncSchedule);
    window.addEventListener('storage', syncManpower);
    window.addEventListener('storage', syncSchedule);
    return () => {
      window.removeEventListener('manpower-updated', syncManpower);
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, syncSchedule);
      window.removeEventListener('storage', syncManpower);
      window.removeEventListener('storage', syncSchedule);
    };
  }, [resolvedOutlet]);

  const days = useMemo(() => getDaysInMonthInfo(monthKey), [monthKey]);

  // Preserve exact department & position order from Man Power list
  const staffRows: ScheduleStaffRow[] = useMemo(() => {
    const rows: ScheduleStaffRow[] = [];
    const seen = new Set<string>();
    for (const dept of manpowerData.departments ?? []) {
      for (const s of dept.staff ?? []) {
        const name = (s[0] ?? '').trim();
        const jabatan = (s[1] ?? '').trim();
        if (!name || isRegionalServiceManagerRole(jabatan)) continue;
        const key = makeStaffScheduleKey(name);
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({
          key,
          name,
          role: dept.name.trim() || '-',
          jabatan: jabatan || '-',
        });
      }
    }
    return rows;
  }, [manpowerData]);

  // Group rows visually by Role / Department while keeping exact order
  const groupedByRole = useMemo(() => {
    const groups: Array<{ role: string; rows: ScheduleStaffRow[] }> = [];
    for (const row of staffRows) {
      const last = groups[groups.length - 1];
      if (last && last.role === row.role) {
        last.rows.push(row);
      } else {
        groups.push({ role: row.role, rows: [row] });
      }
    }
    return groups;
  }, [staffRows]);

  const monthMap = useMemo(
    () => scheduleStore.months[monthKey] ?? {},
    [scheduleStore, monthKey],
  );

  const getCellCode = (staffKey: string, dayStr: string): string =>
    (monthMap[staffKey]?.[dayStr] ?? '').trim().toUpperCase();

  const handleCellChange = (staffName: string, day: number, nextCode: string) => {
    if (!editable || !resolvedOutlet) return;
    const cleanNext = nextCode.trim().toUpperCase();
    if (isResignShiftCode(cleanNext)) {
      const isoDate = `${monthKey}-${String(day).padStart(2, '0')}`;
      const matched = staffRows.find((r) => r.name === staffName);
      const existingRec = scheduleStore.resigns?.[makeStaffScheduleKey(staffName)];
      setResignModal({
        staffName,
        role: matched?.role ?? '',
        jabatan: matched?.jabatan ?? '',
        resignDate: existingRec?.resignDate || isoDate,
        reason: existingRec?.reason && existingRec.reason !== '-' ? existingRec.reason : '',
      });
      return;
    }

    const staffKey = makeStaffScheduleKey(staffName);
    const prevCode = getCellCode(staffKey, String(day));
    if (isResignShiftCode(prevCode) && !isResignShiftCode(cleanNext)) {
      removeStaffResign(resolvedOutlet, staffName);
    }
    setManpowerScheduleCell(resolvedOutlet, monthKey, staffName, day, nextCode);
  };

  const handleSaveResign = () => {
    if (!resignModal || !resolvedOutlet) return;
    recordStaffResign({
      outlet: resolvedOutlet,
      staffName: resignModal.staffName,
      department: resignModal.role,
      position: resignModal.jabatan,
      resignDate: resignModal.resignDate,
      reason: resignModal.reason,
    });
    setResignModal(null);
  };

  const handleBrushCellClick = (staffName: string, day: number, current: string) => {
    if (!editable || !resolvedOutlet || activeBrush === null) return;
    if (activeBrush === '__CLEAR__') {
      handleCellChange(staffName, day, '');
      return;
    }
    // Clicking same code clears it for effortless toggling
    handleCellChange(staffName, day, current === activeBrush ? '' : activeBrush);
  };

  const handleConfirmClearMonth = () => {
    if (!resolvedOutlet) return;
    clearManpowerScheduleMonth(resolvedOutlet, monthKey);
    setConfirmClearOpen(false);
  };

  // Daily coverage counts per shift code
  const dailyTotals = useMemo(() => {
    const workByDay: Record<string, number> = {};
    const offByDay: Record<string, number> = {};
    const codeByDay: Record<string, Record<string, number>> = {};
    for (const d of days) {
      workByDay[d.dayStr] = 0;
      offByDay[d.dayStr] = 0;
      const cMap: Record<string, number> = {};
      for (const def of SCHEDULE_SHIFT_CODES) cMap[def.code] = 0;
      codeByDay[d.dayStr] = cMap;
    }

    for (const row of staffRows) {
      const sMap = monthMap[row.key] ?? {};
      for (const d of days) {
        const code = (sMap[d.dayStr] ?? '').trim().toUpperCase();
        if (!code) continue;
        if (isWorkShiftCode(code)) {
          workByDay[d.dayStr] = (workByDay[d.dayStr] || 0) + 1;
        } else if (isOffShiftCode(code)) {
          offByDay[d.dayStr] = (offByDay[d.dayStr] || 0) + 1;
        }
        if (codeByDay[d.dayStr]?.[code] !== undefined) {
          codeByDay[d.dayStr][code] += 1;
        }
      }
    }
    return { workByDay, offByDay, codeByDay };
  }, [days, staffRows, monthMap]);

  const handleExportCsv = () => {
    if (!resolvedOutlet || staffRows.length === 0) return;
    const esc = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headerRow1 = [
      'Nama',
      'Role',
      'Jabatan',
      ...days.map((d) => d.dayStr),
      'Kerja',
      'Libur/Izin',
    ];
    const headerRow2 = [
      '',
      '',
      '',
      ...days.map((d) => d.weekdayShort),
      '',
      '',
    ];
    const bodyRows = staffRows.map((r) => {
      let work = 0;
      let off = 0;
      const cells = days.map((d) => {
        const code = getCellCode(r.key, d.dayStr);
        if (isWorkShiftCode(code)) work += 1;
        else if (code) off += 1;
        return code;
      });
      return [r.name, r.role, r.jabatan, ...cells, work, off];
    });
    const summaryRows = [
      [],
      ['TOTAL MAN POWER', '', '', ...days.map(() => staffRows.length)],
      [
        'TOTAL MAN INCHARGE',
        '',
        '',
        ...days.map((d) => dailyTotals.workByDay[d.dayStr] || 0),
      ],
      [
        'TOTAL MAN POWER OFF',
        '',
        '',
        ...days.map((d) => dailyTotals.offByDay[d.dayStr] || 0),
      ],
    ];
    const legendLines = [
      [],
      ['KETERANGAN CODE SHIFT'],
      ...SCHEDULE_SHIFT_CODES.map((c) => [c.code, c.time]),
      ...SCHEDULE_EXTRA_CODES.map((c) => [c.code, c.time]),
    ];

    const csv = [headerRow1, headerRow2, ...bodyRows, ...summaryRows, ...legendLines]
      .map((line) => line.map(esc).join(','))
      .join('\n');

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Schedule-${resolvedOutlet.replace(/\s+/g, '-')}-${monthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!resolvedOutlet) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-xs font-semibold text-amber-800">
        Pilih outlet terlebih dahulu untuk menampilkan atau mengisi Schedule Man Power.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Controls & Month Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C3BFF] to-[#1E2A8A] text-white">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-black text-[#1E2A8A] sm:text-base">
              SCHEDULE MAN POWER — {resolvedOutlet}
            </h3>
            <p className="text-[11px] font-medium text-slate-500">
              {formatMonthLabelID(monthKey)} · Urutan sesuai Jabatan di Man Power List ({staffRows.length} Staff)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F4F5F9] p-1">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              aria-label="Bulan sebelumnya"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1E2A8A]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => e.target.value && setMonthKey(e.target.value)}
              aria-label="Pilih bulan schedule"
              className="bg-transparent px-2 text-xs font-extrabold text-[#1E2A8A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              aria-label="Bulan berikutnya"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1E2A8A]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMonthKey(getCurrentMonthKey())}
            className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-[#EEF2FF] hover:text-[#1E2A8A]"
          >
            Bulan Ini
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={staffRows.length === 0}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#1E2A8A] hover:bg-[#E0E7FF] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Kosongkan
            </button>
          )}
        </div>
      </div>

      {/* Shift Code Legend + Quick Fill Brush */}
      <div className="rounded-2xl border border-slate-200 bg-[#F8F9FC] p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
            <Paintbrush className="h-3.5 w-3.5 text-[#6C3BFF]" />
            Code Shift &amp; Jam Masuk
          </p>
          {editable && (
            <p className="text-[11px] font-medium text-slate-500">
              {activeBrush !== null
                ? activeBrush === '__CLEAR__'
                  ? 'Mode Hapus aktif — klik sel di tabel untuk mengosongkan.'
                  : `Mode Isi Cepat: ${activeBrush} — klik sel di tabel untuk mengisi langsung.`
                : 'Klik salah satu kode untuk isi cepat, atau pilih langsung di dalam tabel.'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SCHEDULE_SHIFT_CODES.map((def) => {
            const isSelected = editable && activeBrush === def.code;
            return editable ? (
              <button
                key={def.code}
                type="button"
                onClick={() =>
                  setActiveBrush((prev) => (prev === def.code ? null : def.code))
                }
                className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold transition-colors ${
                  isSelected ? def.pillActiveClasses : def.pillInactiveClasses
                }`}
              >
                {def.label}
              </button>
            ) : (
              <span
                key={def.code}
                className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold ${def.pillInactiveClasses}`}
              >
                {def.label}
              </span>
            );
          })}

          <span className="mx-1 hidden h-5 w-px bg-slate-300 sm:inline-block" />

          {SCHEDULE_EXTRA_CODES.map((def) => {
            const isSelected = editable && activeBrush === def.code;
            return editable ? (
              <button
                key={def.code}
                type="button"
                onClick={() =>
                  setActiveBrush((prev) => (prev === def.code ? null : def.code))
                }
                className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                  isSelected ? def.pillActiveClasses : def.pillInactiveClasses
                }`}
              >
                {def.code}{' '}
                <span className="font-normal opacity-80">({def.time})</span>
              </button>
            ) : (
              <span
                key={def.code}
                className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold ${def.pillInactiveClasses}`}
              >
                {def.code} ({def.time})
              </span>
            );
          })}

          {editable && (
            <button
              type="button"
              onClick={() =>
                setActiveBrush((prev) => (prev === '__CLEAR__' ? null : '__CLEAR__'))
              }
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                activeBrush === '__CLEAR__'
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Eraser className="h-3 w-3" />
              Hapus
            </button>
          )}
        </div>
      </div>

      {/* Main Schedule Matrix Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {staffRows.length === 0 ? (
          <div className="p-8 text-center text-xs font-medium text-slate-500">
            Data Man Power outlet ini masih kosong. Tambahkan daftar staff di tab{' '}
            <b className="text-[#1E2A8A]">Data Man Power</b> terlebih dahulu.
          </div>
        ) : (
          <div className="max-h-[680px] overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-20">
                {/* Row 1: Tanggal */}
                <tr className="bg-[#1E2A8A] text-[11px] font-extrabold text-white">
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-30 min-w-[170px] border-r border-b border-white/15 bg-[#1E2A8A] px-3 py-2.5 text-left"
                  >
                    Nama
                  </th>
                  <th
                    rowSpan={2}
                    className="sticky left-[170px] z-30 min-w-[110px] border-r border-b border-white/15 bg-[#1E2A8A] px-2.5 py-2.5 text-left"
                  >
                    Role
                  </th>
                  <th
                    rowSpan={2}
                    className="sticky left-[280px] z-30 min-w-[155px] border-r-2 border-b border-white/25 bg-[#1E2A8A] px-2.5 py-2.5 text-left"
                  >
                    Jabatan
                  </th>
                  {days.map((d) => (
                    <th
                      key={`d-${d.day}`}
                      className={`min-w-[54px] border-r border-b border-white/15 px-1 py-1.5 text-center font-mono tabular-nums ${
                        d.isSunday
                          ? 'bg-rose-700/90'
                          : d.isWeekend
                            ? 'bg-[#2C3AA8]'
                            : ''
                      }`}
                    >
                      {d.day}
                    </th>
                  ))}
                  <th
                    rowSpan={2}
                    className="min-w-[52px] border-b border-l-2 border-white/25 bg-[#1E2A8A] px-2 py-2 text-center"
                  >
                    Kerja
                  </th>
                  <th
                    rowSpan={2}
                    className="min-w-[52px] border-b border-l border-white/15 bg-[#1E2A8A] px-2 py-2 text-center"
                  >
                    Libur
                  </th>
                </tr>

                {/* Row 2: Hari */}
                <tr className="bg-[#28359D] text-[10px] font-bold text-white/95">
                  {days.map((d) => (
                    <th
                      key={`w-${d.day}`}
                      className={`border-r border-b border-white/15 px-1 py-1 text-center ${
                        d.isSunday
                          ? 'bg-rose-600/90 font-extrabold text-white'
                          : d.isWeekend
                            ? 'bg-[#3644B4]'
                            : ''
                      }`}
                    >
                      {d.weekdayShort}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {groupedByRole.map((group) => (
                  <Fragment key={group.role}>
                    {/* Subtle Role Section Divider */}
                    <tr className="border-b border-[#1E2A8A]/12 bg-[#EEF2FF]/75">
                      <td
                        colSpan={3}
                        className="sticky left-0 z-10 border-r-2 border-l-4 border-r-slate-200 border-l-[#1E2A8A] bg-[#EEF2FF] px-3 py-1.5 text-[10px] font-black tracking-wide text-[#1E2A8A] uppercase"
                      >
                        {group.role} ({group.rows.length})
                      </td>
                      <td colSpan={days.length + 2} className="bg-[#EEF2FF]/60" />
                    </tr>

                    {group.rows.map((row, idx) => {
                      let workCount = 0;
                      let offCount = 0;
                      const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-[#F8F9FC]';

                      return (
                        <tr
                          key={row.key}
                          className={`border-b border-slate-200/80 ${rowBg} hover:bg-[#F5F2FF]/35`}
                        >
                          <td
                            className={`sticky left-0 z-10 border-r border-slate-200 ${rowBg} px-3 py-2 font-bold text-slate-900 whitespace-nowrap`}
                          >
                            {row.name}
                          </td>
                          <td
                            className={`sticky left-[170px] z-10 border-r border-slate-200 ${rowBg} px-2.5 py-2 text-[11px] font-semibold text-slate-600 whitespace-nowrap`}
                          >
                            {row.role}
                          </td>
                          <td
                            className={`sticky left-[280px] z-10 border-r-2 border-slate-200 ${rowBg} px-2.5 py-2 text-[11px] font-bold text-[#1E2A8A] whitespace-nowrap`}
                          >
                            {row.jabatan}
                          </td>

                          {days.map((d) => {
                            const code = getCellCode(row.key, d.dayStr);
                            const def = getScheduleCodeDef(code);
                            if (def?.isWorkShift) workCount += 1;
                            else if (code) offCount += 1;

                            const cellTone = def
                              ? def.cellClasses
                              : d.isSunday
                                ? 'bg-rose-50/40 text-slate-400'
                                : d.isWeekend
                                  ? 'bg-slate-50/80 text-slate-400'
                                  : 'text-slate-400';

                            return (
                              <td
                                key={`${row.key}-${d.day}`}
                                className={`h-9 border-r border-slate-200/70 p-0 text-center align-middle ${cellTone}`}
                              >
                                {editable ? (
                                  activeBrush !== null ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleBrushCellClick(
                                          row.name,
                                          d.day,
                                          code,
                                        )
                                      }
                                      title={`${row.name} · ${d.day} ${d.weekdayShort}`}
                                      className="h-9 w-full font-mono text-[11px] transition-opacity hover:opacity-75"
                                    >
                                      {code || '·'}
                                    </button>
                                  ) : (
                                    <select
                                      value={code}
                                      onChange={(e) =>
                                        handleCellChange(
                                          row.name,
                                          d.day,
                                          e.target.value,
                                        )
                                      }
                                      aria-label={`Shift ${row.name} tanggal ${d.day}`}
                                      className="h-9 w-full cursor-pointer appearance-none bg-transparent text-center font-mono text-[11px] focus:bg-white focus:ring-2 focus:ring-[#6C3BFF] focus:outline-none focus:ring-inset"
                                    >
                                      <option value="">-</option>
                                      {ALL_SCHEDULE_CODES.map((opt) => (
                                        <option key={opt.code} value={opt.code}>
                                          {opt.code}
                                        </option>
                                      ))}
                                    </select>
                                  )
                                ) : (
                                  <span className="font-mono text-[10px]">
                                    {code || '-'}
                                  </span>
                                )}
                              </td>
                            );
                          })}

                          <td className="border-l-2 border-slate-200 bg-emerald-50/60 px-2 py-2 text-center font-mono text-[11px] font-black text-emerald-800 tabular-nums">
                            {workCount}
                          </td>
                          <td className="border-l border-slate-200 bg-rose-50/50 px-2 py-2 text-center font-mono text-[11px] font-black text-rose-700 tabular-nums">
                            {offCount}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}

                {/* 3 Explicit Summary Rows: TOTAL MAN POWER / INCHARGE / OFF */}
                <tr className="border-t-2 border-[#1E2A8A]/40 bg-[#EEF2FF] font-extrabold text-[#1E2A8A]">
                  <td
                    colSpan={3}
                    className="sticky left-0 z-10 border-r-2 border-slate-300 bg-[#EEF2FF] px-3 py-2 text-[11px] uppercase"
                  >
                    TOTAL MAN POWER
                  </td>
                  {days.map((d) => (
                    <td
                      key={`tmp-${d.day}`}
                      className="border-r border-slate-200 px-1 py-2 text-center font-mono text-[11px] font-black tabular-nums"
                    >
                      {staffRows.length}
                    </td>
                  ))}
                  <td
                    colSpan={2}
                    className="border-l-2 border-slate-300 bg-[#EEF2FF]"
                  />
                </tr>

                <tr className="border-t border-emerald-200 bg-emerald-50 font-extrabold text-emerald-900">
                  <td
                    colSpan={3}
                    className="sticky left-0 z-10 border-r-2 border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] uppercase"
                  >
                    TOTAL MAN INCHARGE
                  </td>
                  {days.map((d) => (
                    <td
                      key={`tmi-${d.day}`}
                      className="border-r border-emerald-200/80 px-1 py-2 text-center font-mono text-[11px] font-black tabular-nums"
                    >
                      {dailyTotals.workByDay[d.dayStr] || 0}
                    </td>
                  ))}
                  <td
                    colSpan={2}
                    className="border-l-2 border-emerald-200 bg-emerald-50"
                  />
                </tr>

                <tr className="border-t border-rose-200 bg-rose-50 font-extrabold text-rose-800">
                  <td
                    colSpan={3}
                    className="sticky left-0 z-10 border-r-2 border-rose-200 bg-rose-50 px-3 py-2 text-[11px] uppercase"
                  >
                    TOTAL MAN POWER OFF
                  </td>
                  {days.map((d) => (
                    <td
                      key={`tmo-${d.day}`}
                      className="border-r border-rose-200/80 px-1 py-2 text-center font-mono text-[11px] font-black tabular-nums"
                    >
                      {dailyTotals.offByDay[d.dayStr] || 0}
                    </td>
                  ))}
                  <td
                    colSpan={2}
                    className="border-l-2 border-rose-200 bg-rose-50"
                  />
                </tr>

                {/* Breakdown per Shift Code */}
                {SCHEDULE_SHIFT_CODES.map((def) => (
                  <tr
                    key={`sum-${def.code}`}
                    className="border-b border-slate-100 bg-slate-50/60 text-[10px]"
                  >
                    <td
                      colSpan={3}
                      className="sticky left-0 z-10 border-r-2 border-slate-200 bg-slate-50 px-3 py-1 font-mono font-bold text-slate-700"
                    >
                      {def.label}
                    </td>
                    {days.map((d) => {
                      const cnt = dailyTotals.codeByDay[d.dayStr]?.[def.code] || 0;
                      return (
                        <td
                          key={`sc-${def.code}-${d.day}`}
                          className={`border-r border-slate-200/60 px-1 py-1 text-center font-mono tabular-nums ${
                            cnt > 0
                              ? 'font-extrabold text-slate-900'
                              : 'text-slate-300'
                          }`}
                        >
                          {cnt > 0 ? cnt : '-'}
                        </td>
                      );
                    })}
                    <td colSpan={2} className="border-l-2 border-slate-200" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm Clear Month Modal */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setConfirmClearOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              Kosongkan Schedule {formatMonthLabelID(monthKey)}?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Seluruh jadwal shift bulan ini untuk outlet{' '}
              <b>{resolvedOutlet}</b> akan dihapus.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmClearMonth}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
              >
                Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Resign Date & Reason Modal */}
      {resignModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setResignModal(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="scheduleResignTitle"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="scheduleResignTitle"
              className="text-sm font-extrabold text-purple-900 uppercase"
            >
              Catat Staff Resign (Schedule)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Staff: <b className="text-slate-900">{resignModal.staffName}</b>
              {resignModal.jabatan && resignModal.jabatan !== '-'
                ? ` · ${resignModal.jabatan}`
                : ''}
            </p>

            <div className="mt-3 space-y-3">
              <div>
                <label
                  htmlFor="resignDateInput"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Tanggal Resign
                </label>
                <input
                  id="resignDateInput"
                  type="date"
                  value={resignModal.resignDate}
                  onChange={(e) =>
                    setResignModal((prev) =>
                      prev ? { ...prev, resignDate: e.target.value } : prev,
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="resignReasonInput"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Alasan Resign / Reason
                </label>
                <textarea
                  id="resignReasonInput"
                  rows={3}
                  value={resignModal.reason}
                  onChange={(e) =>
                    setResignModal((prev) =>
                      prev ? { ...prev, reason: e.target.value } : prev,
                    )
                  }
                  placeholder="Contoh: Pindah kerja, alasan keluarga, dll."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-[11px] font-medium text-purple-900">
                Status schedule otomatis terisi <b>R (Resign)</b> dari{' '}
                <b className="font-mono">{resignModal.resignDate}</b> sampai akhir periode cut
                off{' '}
                <b className="font-mono">
                  {getCutOffPeriodEndBefore26ISO(resignModal.resignDate)}
                </b>
                . Jumlah Man Power pada periode berjalan &amp; bulan sebelumnya{' '}
                <b>tidak langsung berkurang</b>, dan baru berkurang mulai cut off 26:{' '}
                <b className="font-mono">
                  {getNextCutOff26DateISO(resignModal.resignDate)}
                </b>
                .
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResignModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveResign}
                disabled={!resignModal.resignDate}
                className="rounded-xl bg-purple-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-purple-800 disabled:opacity-50"
              >
                Simpan Resign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
