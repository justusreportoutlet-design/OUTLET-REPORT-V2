import { useEffect, useState } from 'react';
import { CalendarDays, Check, Pencil, Plus, Users, X } from 'lucide-react';
import { getActiveSessionUser } from '../utils/analytics';
import { syncLocalObjectStoreToCloud } from '../utils/cloudSync';
import {
  RSM_PROFILE_STORAGE_KEY,
  fetchRegionalServiceManagerFromSupabase,
  type RegionalServiceManagerProfile,
} from '../utils/supabaseSync';
import {
  MANPOWER_SCHEDULE_UPDATED_EVENT,
  getEffectiveResignedStaffKeySet,
  isCasualPosition,
  listStaffResignRecords,
  makeStaffScheduleKey,
  removeStaffResign,
  type OutletStaffResignRecord,
} from '../utils/manpowerSchedule';
import { ManpowerScheduleSection } from './ManpowerScheduleSection';

export const REGIONAL_SERVICE_MANAGER_ROLE = 'Regional Service Manager';
export const DEFAULT_REGIONAL_SERVICE_MANAGER_NAME = 'Christian Kaian';

export const MANPOWER_DEPARTMENT_OPTIONS = [
  'Leader',
  'Cashier',
  'Greeter',
  'Checker',
  'Service',
  'Other',
] as const;

export const MANPOWER_JABATAN_OPTIONS = [
  'Restaurant Manager',
  'Asst Restaurant Manager',
  'Restaurant Supervisor',
  'Restaurant Captain',
  'Cashier',
  'Greeter',
  'Food Checker',
  'Server',
  'Casual',
  'Other',
] as const;

const STANDARD_DEPT_OPTIONS = MANPOWER_DEPARTMENT_OPTIONS.filter(
  (opt) => opt !== 'Other',
);
const STANDARD_JABATAN_OPTIONS = MANPOWER_JABATAN_OPTIONS.filter(
  (opt) => opt !== 'Other',
);

function findMatchingOption(
  raw: string,
  options: readonly string[],
): string | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  return options.find((opt) => opt.toLowerCase() === lower) ?? null;
}

export function isRegionalServiceManagerRole(role?: string): boolean {
  return (
    (role ?? '').trim().toLowerCase() ===
    REGIONAL_SERVICE_MANAGER_ROLE.toLowerCase()
  );
}

function countOutletStaff(
  staffList?: Array<[string, string] | [string, string, string]>,
): number {
  return (staffList ?? []).filter(
    (row) => !isRegionalServiceManagerRole(row[1]),
  ).length;
}

export function getActiveRegionalServiceManager(): RegionalServiceManagerProfile {
  try {
    const active = getActiveSessionUser();
    if (isRegionalServiceManagerRole(active.role) && active.name.trim()) {
      return {
        name: active.name.trim(),
        role: REGIONAL_SERVICE_MANAGER_ROLE,
        updatedAt: Date.now(),
      };
    }
  } catch {
    // Ignore session read error
  }
  try {
    const raw = localStorage.getItem(RSM_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RegionalServiceManagerProfile>;
      if (typeof parsed?.name === 'string' && parsed.name.trim()) {
        return {
          name: parsed.name.trim(),
          role: REGIONAL_SERVICE_MANAGER_ROLE,
          updatedAt: Number(parsed.updatedAt) || 0,
        };
      }
    }
  } catch {
    // Ignore storage read error
  }
  return {
    name: DEFAULT_REGIONAL_SERVICE_MANAGER_NAME,
    role: REGIONAL_SERVICE_MANAGER_ROLE,
    updatedAt: 0,
  };
}

export interface ManpowerDepartment {
  name: string;
  budget: number;
  prevBudget?: number;
  remark?: string;
  staff: Array<[string, string] | [string, string, string]>;
}

export interface ManpowerDataPayload {
  departments: ManpowerDepartment[];
  updatedByName?: string;
  updatedByRole?: string;
  updatedAt?: number;
}

type EditableFieldKind =
  | 'dept'
  | 'budget'
  | 'prevBudget'
  | 'remark'
  | 'nama'
  | 'jabatan'
  | 'staffRemark';

interface EditModalState {
  dept: string;
  idx: number;
  field: EditableFieldKind;
  value: string;
  customValue?: string;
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

function getStorageKey(outlet?: string): string {
  const normalized = normalizeOutletScope(outlet);
  return normalized ? `manpower_${normalized}` : '';
}

export function loadManpowerData(outlet?: string): ManpowerDataPayload {
  const key = getStorageKey(outlet);
  if (!key) {
    return { departments: [] };
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as ManpowerDataPayload;
      if (parsed && Array.isArray(parsed.departments)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return { departments: [] };
}

export interface ManpowerStaffOption {
  department: string;
  name: string;
  role: string;
}

export function getManpowerStaffOptions(outlet?: string): ManpowerStaffOption[] {
  const payload = loadManpowerData(outlet);
  const result: ManpowerStaffOption[] = [];
  const seen = new Set<string>();
  for (const dept of payload.departments ?? []) {
    for (const row of dept.staff ?? []) {
      const name = (row[0] ?? '').trim();
      const role = (row[1] ?? '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        department: dept.name,
        name,
        role,
      });
    }
  }
  return result;
}

export function getManpowerTotalStaff(outlet?: string): number {
  const payload = loadManpowerData(outlet);
  return (payload.departments ?? []).reduce(
    (sum, dep) => sum + countOutletStaff(dep.staff),
    0,
  );
}

function getTodayLocalISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatShortDateID(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate ?? '').trim());
  if (!m) return isoDate;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Counts outlet manpower split into regular staff vs Casual/Daily Worker/DW.
 * Regional Service Manager is always excluded from both counts.
 * Staff who resigned are excluded ONLY once `refDateISO >= effectiveReduceDate` (next cut-off 26).
 */
export function getManpowerRegularVsCasualCounts(
  outlet?: string,
  refDateISO?: string,
): {
  regular: number;
  casual: number;
} {
  const payload = loadManpowerData(outlet);
  const checkISO = (refDateISO ?? '').trim() || getTodayLocalISO();
  const resignedKeys = getEffectiveResignedStaffKeySet(outlet, checkISO);
  let regular = 0;
  let casual = 0;
  for (const dep of payload.departments ?? []) {
    for (const row of dep.staff ?? []) {
      const name = (row[0] ?? '').trim();
      const role = row[1] ?? '';
      if (isRegionalServiceManagerRole(role)) continue;
      if (name && resignedKeys.has(makeStaffScheduleKey(name))) continue;
      if (isCasualPosition(role, dep.name)) {
        casual += 1;
      } else {
        regular += 1;
      }
    }
  }
  return { regular, casual };
}

export function getManpowerTotalStaffExcludingCasual(
  outlet?: string,
  refDateISO?: string,
): number {
  return getManpowerRegularVsCasualCounts(outlet, refDateISO).regular;
}

export function getManpowerSummary(outlet?: string): {
  totalBudget: number;
  totalActual: number;
  totalVariance: number;
} {
  const payload = loadManpowerData(outlet);
  const deps = payload.departments ?? [];
  const totalBudget = deps.reduce((sum, dep) => sum + (dep.budget || 0), 0);
  const totalActual = deps.reduce(
    (sum, dep) => sum + countOutletStaff(dep.staff),
    0,
  );
  return {
    totalBudget,
    totalActual,
    totalVariance: totalBudget - totalActual,
  };
}

function persistManpowerData(
  data: ManpowerDataPayload,
  outlet?: string,
): ManpowerDataPayload {
  const normalizedOutlet = normalizeOutletScope(outlet);
  const key = getStorageKey(normalizedOutlet);
  const activeUser = getActiveSessionUser();
  const stamped: ManpowerDataPayload = {
    ...data,
    ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
    ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
    updatedAt: Date.now(),
  };
  if (!key || !normalizedOutlet) {
    return stamped;
  }
  try {
    localStorage.setItem(key, JSON.stringify(stamped));
    window.dispatchEvent(new Event('manpower-updated'));
    void syncLocalObjectStoreToCloud('manpower', key, normalizedOutlet);
  } catch {
    // Ignore storage write errors
  }
  return stamped;
}

interface ManpowerTableSectionProps {
  outlet?: string;
  editable?: boolean;
}

export function ManpowerTableSection({
  outlet,
  editable = false,
}: ManpowerTableSectionProps) {
  const [data, setData] = useState<ManpowerDataPayload>(() =>
    loadManpowerData(outlet),
  );
  const [activeTab, setActiveTab] = useState<'manpower' | 'schedule'>('manpower');
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);
  const [newDeptName, setNewDeptName] = useState<string>('Leader');
  const [newDeptCustomName, setNewDeptCustomName] = useState('');
  const [newDeptBudget, setNewDeptBudget] = useState('0');
  const [confirmDeleteDept, setConfirmDeleteDept] = useState<string | null>(null);
  const [editModal, setEditModal] = useState<EditModalState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [scheduleTick, setScheduleTick] = useState(0);

  useEffect(() => {
    setData(loadManpowerData(outlet));
    void fetchRegionalServiceManagerFromSupabase();
  }, [outlet]);

  useEffect(() => {
    const syncData = () => {
      setData(loadManpowerData(outlet));
      setScheduleTick((t) => t + 1);
    };
    window.addEventListener('manpower-updated', syncData);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, syncData);
    window.addEventListener('storage', syncData);
    return () => {
      window.removeEventListener('manpower-updated', syncData);
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, syncData);
      window.removeEventListener('storage', syncData);
    };
  }, [outlet]);

  const resolvedOutlet = normalizeOutletScope(outlet);
  const hasValidOutlet = Boolean(resolvedOutlet);

  const departments = data.departments ?? [];
  const todayISO = getTodayLocalISO();
  const effectiveResignedKeys = getEffectiveResignedStaffKeySet(
    resolvedOutlet,
    todayISO,
  );
  const resignRecords: OutletStaffResignRecord[] = (() => {
    void scheduleTick;
    return listStaffResignRecords(resolvedOutlet);
  })();
  const resignByKey = new Map<string, OutletStaffResignRecord>(
    resignRecords.map((r) => [r.staffKey, r]),
  );

  const countEffectiveOutletStaff = (
    staffList?: Array<[string, string] | [string, string, string]>,
  ): number =>
    (staffList ?? []).filter((row) => {
      if (isRegionalServiceManagerRole(row[1])) return false;
      const nm = (row[0] ?? '').trim();
      if (nm && effectiveResignedKeys.has(makeStaffScheduleKey(nm))) return false;
      return true;
    }).length;

  const rsmProfile = getActiveRegionalServiceManager();
  const totB = departments.reduce((sum, dep) => sum + (dep.budget || 0), 0);
  const totA = departments.reduce(
    (sum, dep) => sum + countEffectiveOutletStaff(dep.staff),
    0,
  );
  const totV = totB - totA;
  const totPrev = departments.reduce(
    (sum, dep) => sum + (dep.prevBudget ?? dep.budget ?? 0),
    0,
  );

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const openFieldEditor = (
    deptName: string,
    idx: number,
    field: EditableFieldKind,
  ) => {
    if (!editable) return;
    const dep = departments.find((x) => x.name === deptName);
    if (!dep) return;

    let currentVal = '';
    let customVal = '';
    if (field === 'dept') {
      const matched = findMatchingOption(dep.name, STANDARD_DEPT_OPTIONS);
      if (matched) {
        currentVal = matched;
      } else {
        currentVal = 'Other';
        customVal = dep.name;
      }
    } else if (field === 'budget') currentVal = String(dep.budget || 0);
    else if (field === 'prevBudget')
      currentVal = String(dep.prevBudget ?? dep.budget ?? 0);
    else if (field === 'remark') currentVal = dep.remark ?? '';
    else if (field === 'nama') currentVal = dep.staff[idx]?.[0] ?? '';
    else if (field === 'jabatan') {
      const rawJabatan = (dep.staff[idx]?.[1] ?? '').trim();
      const matched = findMatchingOption(rawJabatan, STANDARD_JABATAN_OPTIONS);
      if (matched) {
        currentVal = matched;
      } else if (!rawJabatan || rawJabatan === '-') {
        currentVal = STANDARD_JABATAN_OPTIONS[0];
      } else {
        currentVal = 'Other';
        customVal = rawJabatan;
      }
    } else if (field === 'staffRemark') currentVal = dep.staff[idx]?.[2] ?? '';

    setEditModal({
      dept: deptName,
      idx,
      field,
      value: currentVal,
      customValue: customVal,
    });
  };

  const handleSaveEditedField = () => {
    if (!editModal) return;
    const { dept, idx, field, value } = editModal;

    const nextDepts = departments.map((d) => {
      if (d.name !== dept) {
        return {
          ...d,
          staff: d.staff.map(
            (s) => [...s] as [string, string] | [string, string, string],
          ),
        };
      }

      const clonedStaff = d.staff.map(
        (s) => [...s] as [string, string] | [string, string, string],
      );

      if (field === 'dept') {
        const resolved =
          value === 'Other'
            ? (editModal.customValue ?? '').trim()
            : value.trim();
        const nextName = resolved.toUpperCase();
        return {
          ...d,
          name: nextName || d.name,
          staff: clonedStaff,
        };
      }
      if (field === 'budget') {
        const parsed = Number(value);
        return {
          ...d,
          budget: !Number.isNaN(parsed) && parsed >= 0 ? Math.round(parsed) : 0,
          staff: clonedStaff,
        };
      }
      if (field === 'prevBudget') {
        const parsed = Number(value);
        return {
          ...d,
          prevBudget:
            !Number.isNaN(parsed) && parsed >= 0 ? Math.round(parsed) : 0,
          staff: clonedStaff,
        };
      }
      if (field === 'remark') {
        return {
          ...d,
          remark: value.trim(),
          staff: clonedStaff,
        };
      }
      if (clonedStaff[idx]) {
        const curName = clonedStaff[idx][0];
        const curPos = clonedStaff[idx][1];
        const curRemark = clonedStaff[idx][2];
        if (field === 'nama') {
          clonedStaff[idx] =
            curRemark !== undefined
              ? [value.trim() || curName, curPos, curRemark]
              : [value.trim() || curName, curPos];
        } else if (field === 'jabatan') {
          const resolvedJabatan =
            value === 'Other'
              ? (editModal.customValue ?? '').trim()
              : value.trim();
          clonedStaff[idx] =
            curRemark !== undefined
              ? [curName, resolvedJabatan || '-', curRemark]
              : [curName, resolvedJabatan || '-'];
        } else if (field === 'staffRemark') {
          clonedStaff[idx] = [curName, curPos, value.trim()];
        }
      }

      return {
        ...d,
        staff: clonedStaff,
      };
    });

    if (!resolvedOutlet) return;
    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, resolvedOutlet);
    setEditModal(null);
    showStatus('Disimpan!');
  };

  const addManpowerSlotInline = (deptName: string) => {
    if (!resolvedOutlet) return;
    const nextDepts = departments.map((d) => {
      const clonedStaff = d.staff.map(
        (s) => [...s] as [string, string] | [string, string, string],
      );
      if (d.name === deptName) {
        clonedStaff.push(['Nama Baru', '-']);
      }
      return {
        ...d,
        staff: clonedStaff,
      };
    });

    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, resolvedOutlet);
    showStatus(`Slot ditambah (${deptName})!`);
  };

  const deleteManpowerSlot = (deptName: string, staffIndex: number) => {
    if (!resolvedOutlet) return;
    const nextDepts = departments.map((d) => {
      if (d.name !== deptName) return d;
      return {
        ...d,
        staff: d.staff.filter((_, i) => i !== staffIndex),
      };
    });

    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, resolvedOutlet);
    showStatus('Slot dihapus!');
  };

  const confirmAndDeleteDepartment = () => {
    if (!confirmDeleteDept || !resolvedOutlet) return;
    const nextDepts = departments.filter((d) => d.name !== confirmDeleteDept);
    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, resolvedOutlet);
    showStatus(`Department ${confirmDeleteDept} dihapus`);
    setConfirmDeleteDept(null);
  };

  const handleAddDepartment = () => {
    if (!resolvedOutlet) return;
    const rawDept =
      newDeptName === 'Other' ? newDeptCustomName.trim() : newDeptName.trim();
    const trimmed = rawDept.toUpperCase();
    if (!trimmed) return;
    if (departments.some((d) => d.name.toUpperCase() === trimmed)) {
      setShowAddDeptModal(false);
      setNewDeptName('Leader');
      setNewDeptCustomName('');
      return;
    }
    const parsedBudget = Number(newDeptBudget);
    const budgetVal =
      !Number.isNaN(parsedBudget) && parsedBudget >= 0
        ? Math.round(parsedBudget)
        : 0;
    const nextPayload: ManpowerDataPayload = {
      departments: [
        ...departments,
        {
          name: trimmed,
          budget: budgetVal,
          prevBudget: budgetVal,
          remark: '',
          staff: [],
        },
      ],
    };
    setData(nextPayload);
    persistManpowerData(nextPayload, resolvedOutlet);
    setShowAddDeptModal(false);
    setNewDeptName('Leader');
    setNewDeptCustomName('');
    setNewDeptBudget('0');
    showStatus(`Department ${trimmed} ditambahkan!`);
  };

  const editModalTitleMap: Record<EditableFieldKind, string> = {
    dept: 'EDIT NAMA DEPARTMENT',
    budget: 'EDIT BUDGET',
    prevBudget: 'EDIT PREVIOUS BUDGET',
    remark: 'EDIT REMARK',
    nama: 'EDIT NAMA STAFF',
    jabatan: 'EDIT JABATAN / POSITION',
    staffRemark: 'EDIT REMARK STAFF',
  };

  const isNumericEdit =
    editModal?.field === 'budget' || editModal?.field === 'prevBudget';

  return (
    <div
      id="manpowerTable"
      className="rounded-[18px] border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h3 className="text-sm font-extrabold tracking-wide text-[#1E2A8A] uppercase sm:text-base">
            {hasValidOutlet ? `MANPOWER - ${resolvedOutlet.toUpperCase()}` : 'MANPOWER PER OUTLET'}
          </h3>
          {data.updatedByName && hasValidOutlet && (
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
              Diinput oleh: <span className="text-[#1E2A8A]">{data.updatedByName}</span>
              {data.updatedByRole ? ` (${data.updatedByRole})` : ''}
            </p>
          )}
        </div>

        {editable && hasValidOutlet && activeTab === 'manpower' && (
          <div className="flex flex-wrap items-center gap-2">
            {statusMessage && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#166534]">
                <Check className="h-3 w-3" />
                {statusMessage}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setNewDeptName('Leader');
                setNewDeptCustomName('');
                setNewDeptBudget('0');
                setShowAddDeptModal(true);
              }}
              title="Tambah Department Baru"
              aria-label="Tambah Department Baru"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1E2A8A] text-white shadow-xs transition-all hover:brightness-110 active:scale-95"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {/* Tab Switcher: Data Man Power | Schedule */}
      {hasValidOutlet && (
        <div className="mt-3 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('manpower')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              activeTab === 'manpower'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'bg-[#F4F5F9] text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Data Man Power
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
              activeTab === 'schedule'
                ? 'bg-[#6C3BFF] text-white shadow-xs'
                : 'bg-[#F5F2FF] text-[#6C3BFF] hover:bg-[#EDE9FE]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Schedule
          </button>
        </div>
      )}

      {!hasValidOutlet ? (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-4 text-xs font-semibold text-amber-900">
          Pilih nama outlet terlebih dahulu untuk melihat atau menginput Man Power outlet tersebut. Data Man Power tidak tersambung dengan outlet lain.
        </div>
      ) : activeTab === 'schedule' ? (
        <div className="mt-3">
          <ManpowerScheduleSection outlet={resolvedOutlet} editable={editable} />
        </div>
      ) : (
      <>
      {/* Main Manpower Detail Table */}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-xs">
          <thead>
            <tr className="bg-[#1E2A8A] text-[11px] font-bold tracking-wider text-white">
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-left">
                {editable ? 'DEPARTMENT / NAMA STAFF' : 'DEPARTMENT'}
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                {editable ? 'JABATAN' : 'POSITION'}
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                {editable ? 'BUDGET ✏️' : 'BUDGET'}
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                {editable ? 'ACTUAL (Otomatis)' : 'ACTUAL'}
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                VARIANCE
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                {editable ? 'REMARK ✏️' : 'REMARK'}
              </th>
              {editable && (
                <th className="w-12 border border-[#1E2A8A] px-2 py-2.5 text-center" />
              )}
            </tr>
          </thead>
          <tbody>
            {/* Position: Regional Service Manager (Non-Count for Outlet Man Power) */}
            <tr className="bg-indigo-50/90 text-[#1E2A8A]">
              <td className="border border-slate-300 border-l-4 border-l-[#3B5BDB] px-2.5 py-2 text-left">
                <p className="text-[10px] font-black tracking-wide text-[#3B5BDB] uppercase">
                  REGIONAL SERVICE MANAGER
                </p>
                <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                  {rsmProfile?.name ? (
                    rsmProfile.name
                  ) : (
                    <span className="font-medium text-slate-400 italic">
                      Belum ada login Regional Service Manager
                    </span>
                  )}
                </p>
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center font-bold text-[#1E2A8A] whitespace-nowrap">
                {REGIONAL_SERVICE_MANAGER_ROLE}
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center font-mono text-slate-400">
                -
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center font-mono text-slate-400">
                -
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center font-mono text-slate-400">
                -
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-left text-[10px] font-semibold text-indigo-800">
                Tidak menambah jumlah Man Power outlet
              </td>
              {editable && (
                <td className="border border-slate-300 px-2 py-2 text-center text-[10px] text-slate-400">
                  Auto
                </td>
              )}
            </tr>
            {departments.length === 0 ? (
              <tr>
                <td
                  colSpan={editable ? 7 : 6}
                  className="border border-slate-200 px-3 py-5 text-center text-xs text-slate-500"
                >
                  {editable
                    ? `Belum ada data Man Power untuk outlet ${resolvedOutlet} — Klik + untuk tambah Department & input data staff outlet ini.`
                    : `Belum ada data Man Power yang diinput untuk outlet ${resolvedOutlet}.`}
                </td>
              </tr>
            ) : (
              departments.flatMap((dep) => {
                const actual = countEffectiveOutletStaff(dep.staff);
                const budget = dep.budget || 0;
                const variance = budget - actual;

                const deptRow = (
                  <tr key={`dept-${dep.name}`} className="bg-[#E5E7EB] text-slate-900">
                    <td className="border border-slate-300 px-2.5 py-2 text-left font-extrabold">
                      <div className="flex items-center justify-between gap-2">
                        {editable ? (
                          <button
                            type="button"
                            onClick={() => openFieldEditor(dep.name, 0, 'dept')}
                            title="Klik untuk edit nama department"
                            className="inline-flex items-center gap-1.5 text-left font-extrabold text-slate-900 hover:text-[#1E2A8A]"
                          >
                            <span>{dep.name}</span>
                            <Pencil className="h-3 w-3 text-[#1E2A8A]" />
                          </button>
                        ) : (
                          <span>{dep.name}</span>
                        )}
                        {editable && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDept(dep.name)}
                            title="Hapus Department"
                            aria-label={`Hapus department ${dep.name}`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#DC2626] transition-colors hover:bg-red-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-center" />
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono font-extrabold tabular-nums">
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => openFieldEditor(dep.name, 0, 'budget')}
                          title="Klik untuk edit Budget"
                          className="inline-flex items-center justify-center gap-1 rounded px-2 py-0.5 font-mono font-extrabold text-[#1E2A8A] transition-colors hover:bg-white/80"
                        >
                          <span>{budget}</span>
                          <Pencil className="h-3 w-3" />
                        </button>
                      ) : (
                        budget
                      )}
                    </td>
                    <td
                      className={`border border-slate-300 px-2.5 py-2 text-center font-mono font-extrabold tabular-nums ${
                        editable ? 'bg-[#DBEAFE] text-[#1E2A8A]' : ''
                      }`}
                    >
                      {actual}
                    </td>
                    <td
                      className={`border border-slate-300 px-2.5 py-2 text-center font-mono font-extrabold tabular-nums ${
                        variance < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {variance}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-left">
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => openFieldEditor(dep.name, 0, 'remark')}
                          title="Klik untuk edit Remark"
                          className="inline-flex w-full items-center justify-between gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] font-semibold text-slate-700 transition-colors hover:bg-white/80"
                        >
                          <span className={dep.remark ? 'text-slate-900' : 'text-slate-500'}>
                            {dep.remark || '-'}
                          </span>
                          <Pencil className="h-3 w-3 shrink-0 text-[#1E2A8A]" />
                        </button>
                      ) : (
                        dep.remark || ''
                      )}
                    </td>
                    {editable && (
                      <td className="border border-slate-300 px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => addManpowerSlotInline(dep.name)}
                          title="Tambah Nama"
                          aria-label={`Tambah slot staff di ${dep.name}`}
                          className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-[#1E2A8A] text-white transition-all hover:brightness-110 active:scale-95"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                );

                const staffRows = dep.staff.map((staff, idx) => {
                  const name = staff[0];
                  const position = staff[1];
                  const customRemark = staff[2];
                  const isNew = false;
                  const remarkText = customRemark ?? '';

                  return (
                    <tr
                      key={`staff-${dep.name}-${idx}-${name}`}
                      className={
                        isNew
                          ? 'bg-[#22C55E] font-bold text-white'
                          : 'bg-white text-slate-900'
                      }
                    >
                      <td className="border border-slate-300 px-2.5 py-2 text-left">
                        <span
                          className={`inline-block w-[18px] font-mono tabular-nums ${
                            isNew ? 'text-white/90' : 'text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </span>{' '}
                        {editable ? (
                          <button
                            type="button"
                            onClick={() => openFieldEditor(dep.name, idx, 'nama')}
                            className="inline-flex items-center gap-1 text-left hover:underline"
                          >
                            <span>{name}</span>
                            <Pencil
                              className={`h-2.5 w-2.5 ${
                                isNew ? 'text-white/80' : 'text-[#1E2A8A]'
                              }`}
                            />
                          </button>
                        ) : (
                          name
                        )}
                        {(() => {
                          const resRec = resignByKey.get(makeStaffScheduleKey(name));
                          if (!resRec) return null;
                          const isReduced = resRec.effectiveReduceDate <= todayISO;
                          return (
                            <span
                              title={`Resign ${formatShortDateID(resRec.resignDate)} · Alasan: ${resRec.reason} · Efektif -1 MP: ${formatShortDateID(resRec.effectiveReduceDate)}`}
                              className={`ml-1.5 inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap ${
                                isNew
                                  ? 'bg-white/25 text-white'
                                  : isReduced
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              Resign {formatShortDateID(resRec.resignDate)}
                              {!isReduced
                                ? ` (MP aktif s/d ${formatShortDateID(resRec.effectiveReduceDate)})`
                                : ''}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-center">
                        {editable ? (
                          <button
                            type="button"
                            onClick={() => openFieldEditor(dep.name, idx, 'jabatan')}
                            className="inline-flex items-center justify-center gap-1 hover:underline"
                          >
                            <span>{position}</span>
                            <Pencil
                              className={`h-2.5 w-2.5 ${
                                isNew ? 'text-white/80' : 'text-[#1E2A8A]'
                              }`}
                            />
                          </button>
                        ) : (
                          position
                        )}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-center" />
                      <td className="border border-slate-300 px-2.5 py-2 text-center" />
                      <td className="border border-slate-300 px-2.5 py-2 text-center" />
                      <td className="border border-slate-300 px-2.5 py-2 text-left">
                        {editable ? (
                          <button
                            type="button"
                            onClick={() =>
                              openFieldEditor(dep.name, idx, 'staffRemark')
                            }
                            className={`inline-flex w-full items-center justify-between gap-1 text-left text-[11px] hover:underline ${
                              isNew
                                ? 'text-white'
                                : remarkText
                                  ? 'text-slate-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            <span>{remarkText || '-'}</span>
                            <Pencil
                              className={`h-2.5 w-2.5 shrink-0 ${
                                isNew ? 'text-white/80' : 'text-[#1E2A8A]'
                              }`}
                            />
                          </button>
                        ) : (
                          remarkText
                        )}
                      </td>
                      {editable && (
                        <td className="border border-slate-300 px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => deleteManpowerSlot(dep.name, idx)}
                            title="Hapus Nama"
                            aria-label={`Hapus slot ${name}`}
                            className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[#FEE2E2] text-[#DC2626] transition-colors hover:bg-red-200 active:scale-95"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                });

                return [deptRow, ...staffRows];
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#1E2A8A] font-extrabold text-white">
              <td
                colSpan={2}
                className="border border-[#1E2A8A] px-2.5 py-2.5 text-center"
              >
                TOTAL
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center font-mono tabular-nums">
                {totB}
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center font-mono tabular-nums">
                {totA}
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center font-mono tabular-nums">
                {totV}
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center" />
              {editable && (
                <td className="border border-[#1E2A8A] px-2 py-2.5 text-center" />
              )}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Connected Bottom Recap Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-xs">
          <thead>
            <tr className="bg-[#1E2A8A] text-[11px] font-bold tracking-wider text-white">
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                NO
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                DEPARTMENT
              </th>
              <th className="border border-[#1E2A8A] bg-[#FDE047] px-2.5 py-2.5 text-center text-slate-900">
                CURRENT BUDGET
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                ACTUAL
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                VARIANCE
              </th>
              <th className="border border-[#1E2A8A] px-2.5 py-2.5 text-center">
                {editable ? 'PREVIOUS BUDGET ✏️' : 'PREVIOUS BUDGET'}
              </th>
            </tr>
          </thead>
          <tbody>
            {departments.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="border border-slate-200 px-3 py-3 text-center text-xs text-slate-400"
                >
                  -
                </td>
              </tr>
            ) : (
              departments.map((dep, idx) => {
                const actual = countEffectiveOutletStaff(dep.staff);
                const budget = dep.budget || 0;
                const prevBudget = dep.prevBudget ?? budget;
                return (
                  <tr
                    key={`mp-recap-${dep.name}-${idx}`}
                    className="bg-white text-slate-900"
                  >
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-left font-medium">
                      {dep.name}
                    </td>
                    <td className="border border-slate-300 bg-[#FDE047] px-2.5 py-2 text-center font-mono font-extrabold text-slate-900 tabular-nums">
                      {budget}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono tabular-nums">
                      {actual}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono tabular-nums">
                      {budget - actual}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono tabular-nums">
                      {editable ? (
                        <button
                          type="button"
                          onClick={() =>
                            openFieldEditor(dep.name, 0, 'prevBudget')
                          }
                          className="inline-flex items-center justify-center gap-1 rounded px-2 py-0.5 font-mono text-slate-800 hover:bg-slate-100"
                        >
                          <span>{prevBudget}</span>
                          <Pencil className="h-2.5 w-2.5 text-[#1E2A8A]" />
                        </button>
                      ) : (
                        prevBudget
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#1E2A8A] font-extrabold text-white">
              <td
                colSpan={2}
                className="border border-[#1E2A8A] px-2.5 py-2.5 text-center"
              >
                TOTAL (Terhubung Manpower)
              </td>
              <td className="border border-[#1E2A8A] bg-[#FDE047] px-2.5 py-2.5 text-center font-mono text-slate-900 tabular-nums">
                {totB}
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center font-mono tabular-nums">
                {totA}
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center font-mono tabular-nums">
                {totV}
              </td>
              <td className="border border-[#1E2A8A] px-2.5 py-2.5 text-center font-mono tabular-nums">
                {totPrev}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Rekap Data Staff Resign (Tercatat dari Schedule) */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-purple-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-purple-900 px-3.5 py-2.5 text-white">
          <div className="text-xs font-extrabold tracking-wide uppercase">
            Rekap Data Staff Resign ({resignRecords.length})
          </div>
          <div className="text-[10px] font-medium text-purple-100">
            Pengurangan jumlah Man Power mulai berlaku di tanggal cut off 26 selanjutnya
          </div>
        </div>
        {resignRecords.length === 0 ? (
          <div className="px-3.5 py-4 text-center text-xs font-medium text-slate-500">
            Belum ada catatan staff resign untuk outlet {resolvedOutlet}. Input kode{' '}
            <b className="text-purple-800">R (Resign)</b> di tab <b>Schedule</b>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-purple-50 text-[10px] font-bold tracking-wider text-purple-900 uppercase">
                  <th className="px-2.5 py-2 text-center">NO</th>
                  <th className="px-2.5 py-2 text-left">NAMA STAFF</th>
                  <th className="px-2.5 py-2 text-left">POSISI / DEPT</th>
                  <th className="px-2.5 py-2 text-center">TGL RESIGN</th>
                  <th className="px-2.5 py-2 text-left">ALASAN / REASON</th>
                  <th className="px-2.5 py-2 text-center">EFEKTIF -1 MP (CUT OFF 26)</th>
                  <th className="px-2.5 py-2 text-center">STATUS</th>
                  {editable && <th className="px-2.5 py-2 text-center">HAPUS</th>}
                </tr>
              </thead>
              <tbody>
                {resignRecords.map((rec, idx) => {
                  const isEffective = rec.effectiveReduceDate <= todayISO;
                  return (
                    <tr
                      key={`${rec.outlet}-${rec.staffKey}`}
                      className="border-b border-slate-100 last:border-b-0"
                    >
                      <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2 font-bold text-slate-900">
                        {rec.staffName}
                      </td>
                      <td className="px-2.5 py-2 text-slate-600">
                        {[rec.position, rec.department].filter(Boolean).join(' · ') || '-'}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono font-bold text-purple-800 whitespace-nowrap">
                        {formatShortDateID(rec.resignDate)}
                      </td>
                      <td className="px-2.5 py-2 text-slate-700">{rec.reason || '-'}</td>
                      <td className="px-2.5 py-2 text-center font-mono font-bold text-[#1E2A8A] whitespace-nowrap">
                        {formatShortDateID(rec.effectiveReduceDate)}
                      </td>
                      <td className="px-2.5 py-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            isEffective
                              ? 'border-purple-200 bg-purple-50 text-purple-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isEffective ? 'Sudah Mengurangi MP' : 'Masih Dihitung Periode Ini'}
                        </span>
                      </td>
                      {editable && (
                        <td className="px-2.5 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeStaffResign(rec.outlet, rec.staffKey)}
                            title="Hapus catatan resign"
                            aria-label={`Hapus catatan resign ${rec.staffName}`}
                            className="mx-auto inline-flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-red-600 hover:bg-red-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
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

      {editable && (
        <p className="mt-2.5 text-[11px] font-medium text-slate-500">
          + = Tambah kolom Nama baru &amp; ACTUAL +1 &nbsp;|&nbsp; ✕ = Hapus Nama / Department &amp; ACTUAL -1 &nbsp;|&nbsp; Data Man Power tersimpan khusus untuk outlet <b>{resolvedOutlet}</b>.
        </p>
      )}
      </>
      )}

      {/* Modal: Inline Field Editor */}
      {editable && editModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mpEditModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditModal(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-[400px] rounded-[18px] bg-white p-5 shadow-xl">
            <h3
              id="mpEditModalTitle"
              className="mb-1 text-base font-extrabold text-[#1E2A8A]"
            >
              {editModalTitleMap[editModal.field]}
            </h3>
            <p className="mb-3 text-xs font-semibold text-slate-500">
              {editModal.dept}
            </p>
            {editModal.field === 'dept' ? (
              <div className="space-y-2.5">
                <select
                  autoFocus
                  value={editModal.value}
                  onChange={(e) =>
                    setEditModal((prev) =>
                      prev ? { ...prev, value: e.target.value } : null,
                    )
                  }
                  className="w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1E2A8A]"
                >
                  {MANPOWER_DEPARTMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {editModal.value === 'Other' && (
                  <input
                    type="text"
                    value={editModal.customValue ?? ''}
                    onChange={(e) =>
                      setEditModal((prev) =>
                        prev ? { ...prev, customValue: e.target.value } : null,
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveEditedField();
                      }
                    }}
                    placeholder="Tulis nama department lainnya..."
                    className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E2A8A]"
                  />
                )}
              </div>
            ) : editModal.field === 'jabatan' ? (
              <div className="space-y-2.5">
                <select
                  autoFocus
                  value={editModal.value}
                  onChange={(e) =>
                    setEditModal((prev) =>
                      prev ? { ...prev, value: e.target.value } : null,
                    )
                  }
                  className="w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1E2A8A]"
                >
                  {MANPOWER_JABATAN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {editModal.value === 'Other' && (
                  <input
                    type="text"
                    value={editModal.customValue ?? ''}
                    onChange={(e) =>
                      setEditModal((prev) =>
                        prev ? { ...prev, customValue: e.target.value } : null,
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveEditedField();
                      }
                    }}
                    placeholder="Tulis jabatan lainnya..."
                    className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E2A8A]"
                  />
                )}
              </div>
            ) : (
              <input
                type={isNumericEdit ? 'number' : 'text'}
                min={isNumericEdit ? '0' : undefined}
                inputMode={isNumericEdit ? 'numeric' : 'text'}
                autoFocus
                value={editModal.value}
                onChange={(e) =>
                  setEditModal((prev) =>
                    prev ? { ...prev, value: e.target.value } : null,
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveEditedField();
                  }
                }}
                className={`w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E2A8A] ${
                  isNumericEdit ? 'font-mono font-bold tabular-nums' : ''
                }`}
              />
            )}
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={handleSaveEditedField}
                className="w-full rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold text-white transition-all hover:brightness-110"
              >
                SIMPAN
              </button>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="w-full rounded-xl bg-[#F4F5F9] px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200"
              >
                BATAL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Department */}
      {editable && confirmDeleteDept && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mpConfirmDeleteTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteDept(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-[380px] rounded-[18px] bg-white p-5 shadow-xl">
            <h3
              id="mpConfirmDeleteTitle"
              className="text-base font-extrabold text-[#1E2A8A]"
            >
              HAPUS DEPARTMENT
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Hapus department <b className="text-slate-900">{confirmDeleteDept}</b>?
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={confirmAndDeleteDepartment}
                className="flex-1 rounded-xl bg-[#DC2626] px-4 py-2.5 text-sm font-extrabold text-white transition-all hover:brightness-110"
              >
                HAPUS
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteDept(null)}
                className="flex-1 rounded-xl bg-[#F4F5F9] px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200"
              >
                BATAL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add New Department */}
      {editable && showAddDeptModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mpAddDeptTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddDeptModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-[400px] rounded-[18px] bg-white p-5 shadow-xl">
            <h3
              id="mpAddDeptTitle"
              className="mb-3 text-base font-extrabold text-[#1E2A8A]"
            >
              TAMBAH DEPARTMENT BARU
            </h3>
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="mpNewDept"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  NAMA DEPARTMENT
                </label>
                <select
                  id="mpNewDept"
                  autoFocus
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1E2A8A]"
                >
                  {MANPOWER_DEPARTMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {newDeptName === 'Other' && (
                  <input
                    id="mpNewDeptCustom"
                    type="text"
                    value={newDeptCustomName}
                    onChange={(e) => setNewDeptCustomName(e.target.value)}
                    placeholder="Tulis nama department lainnya..."
                    className="mt-2 w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E2A8A]"
                  />
                )}
              </div>
              <div>
                <label
                  htmlFor="mpNewDeptBudget"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  BUDGET
                </label>
                <input
                  id="mpNewDeptBudget"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={newDeptBudget}
                  onChange={(e) => setNewDeptBudget(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDepartment();
                    }
                  }}
                  placeholder="0"
                  className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
                />
              </div>
            </div>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={handleAddDepartment}
                className="w-full rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold text-white transition-all hover:brightness-110"
              >
                SIMPAN DEPARTMENT
              </button>
              <button
                type="button"
                onClick={() => setShowAddDeptModal(false)}
                className="w-full rounded-xl bg-[#F4F5F9] px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200"
              >
                BATAL
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
