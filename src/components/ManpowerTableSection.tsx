import { useEffect, useState } from 'react';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { getActiveSessionUser } from '../utils/analytics';
import { syncLocalObjectStoreToCloud } from '../utils/cloudSync';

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

declare global {
  interface Window {
    _manpower?: ManpowerDataPayload;
  }
}

const DEFAULT_DEPARTMENTS: ManpowerDepartment[] = [
  {
    name: 'SERVICE LEADER',
    budget: 4,
    staff: [
      ['Rheza Sidharta', 'Restaurant Manager'],
      ['Raju Andriani', 'Restaurant Supervisor'],
      ['Niken Ayu Kinasih', 'Restaurant Captain'],
      ['Ahmad Fariz', 'Restaurant Captain'],
    ],
  },
  {
    name: 'GREETER',
    budget: 2,
    staff: [
      ['Nayla Amelia Putri', 'Greeter'],
      ['Dea Apriyanti - Trainee', 'Greeter'],
    ],
  },
  {
    name: 'FB CASHIER',
    budget: 2,
    staff: [
      ['Firda Afifah', 'Cashier'],
      ['Meylinda Maemunnah', 'Cashier'],
    ],
  },
  {
    name: 'FOOD CHECKER',
    budget: 2,
    staff: [
      ['Julius', 'Food Checker'],
      ['Dava Syahputra Rizky', 'Food Checker'],
    ],
  },
  {
    name: 'SERVER',
    budget: 5,
    staff: [
      ['Muhammad Alif Akbar', 'Waiter'],
      ['Richie Yanuar', 'Waiter'],
      ['Firmansyah - Trainee', 'Waiter'],
      ['Agus Handika - Trainee', 'Waiter'],
      ['Devi Wul Apriliyani - Trainee', 'Waitress'],
    ],
  },
  {
    name: 'BAR',
    budget: 4,
    staff: [
      ['Latiful hasym', 'Bar Captain'],
      ['M.Suci Nasir Fadilah', 'Barista'],
      ['Ni wayan mayang cana dewi', 'Barista'],
      ['Rifky', 'Barista'],
    ],
  },
  {
    name: 'KITCHEN LEADER',
    budget: 4,
    staff: [
      ['Boy Shandi Adhari', 'Sous chef'],
      ['Tri Sudrajat', 'CDP'],
      ['Krisna Andika Respati', 'Demi Chef'],
      ['Rahmat Hidayat', 'Demi Chef'],
    ],
  },
  {
    name: 'GRILL SECTION',
    budget: 2,
    staff: [
      ['Muhammad Zulfikar', 'Cook'],
      ['Izhar Padillah', 'Cook'],
    ],
  },
  {
    name: 'ASIAN SECTION',
    budget: 3,
    staff: [
      ['Shabrina Adelia Putri', 'Cook'],
      ['Muhamad Baqir', 'Cook'],
      ['Ratna Ayu', 'Cook'],
    ],
  },
  {
    name: 'FRYER SECTION',
    budget: 3,
    staff: [
      ['Muhammad Rizki', 'Cook'],
      ['Edila Putra', 'Cook'],
      ['Muhammad Faldi', 'Cook'],
    ],
  },
  {
    name: 'PREPARATION SECTION',
    budget: 2,
    staff: [
      ['Renita Cahyani', 'Cook'],
      ['Okan Cesar Cornelius', 'Cook'],
    ],
  },
  {
    name: 'STEWARD',
    budget: 4,
    staff: [
      ['Ayub Ramadhan Aditya', 'Steward'],
      ['Muhammad Rian Ramdan', 'Steward'],
      ['Pikri', 'Steward'],
      ['Fikar Firdaus', 'Steward'],
    ],
  },
  {
    name: 'PUBLIC AREA',
    budget: 3,
    staff: [['EGS', 'PA']],
  },
  {
    name: 'SECURITY',
    budget: 4,
    staff: [['EPJ', 'Security']],
  },
  {
    name: 'STORE ADMIN',
    budget: 1,
    staff: [['Ferdi sanita', 'Store Admin']],
  },
];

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
}

function getStorageKey(outlet?: string): string {
  const normalized = outlet?.trim();
  if (normalized) return `manpower_${normalized}`;
  try {
    const savedOutlet = localStorage.getItem('inputOutlet')?.trim();
    return `manpower_${savedOutlet || 'default'}`;
  } catch {
    return 'manpower_default';
  }
}

export function loadManpowerData(outlet?: string): ManpowerDataPayload {
  try {
    const raw = localStorage.getItem(getStorageKey(outlet));
    if (raw) {
      const parsed = JSON.parse(raw) as ManpowerDataPayload;
      if (parsed && Array.isArray(parsed.departments)) {
        if (typeof window !== 'undefined') {
          window._manpower = parsed;
        }
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  if (typeof window !== 'undefined' && window._manpower?.departments) {
    return window._manpower;
  }

  return {
    departments: DEFAULT_DEPARTMENTS.map((dep) => ({
      ...dep,
      staff: dep.staff.map((s) => [...s] as [string, string]),
    })),
  };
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
    (sum, dep) => sum + (dep.staff?.length ?? 0),
    0,
  );
}

export function getManpowerSummary(outlet?: string): {
  totalBudget: number;
  totalActual: number;
  totalVariance: number;
} {
  const payload = loadManpowerData(outlet);
  const deps = payload.departments ?? [];
  const totalBudget = deps.reduce((sum, dep) => sum + (dep.budget || 0), 0);
  const totalActual = deps.reduce((sum, dep) => sum + (dep.staff?.length ?? 0), 0);
  return {
    totalBudget,
    totalActual,
    totalVariance: totalBudget - totalActual,
  };
}

function persistManpowerData(data: ManpowerDataPayload, outlet?: string): ManpowerDataPayload {
  const activeUser = getActiveSessionUser();
  const stamped: ManpowerDataPayload = {
    ...data,
    ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
    ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    window._manpower = stamped;
  }
  try {
    const key = getStorageKey(outlet);
    localStorage.setItem(key, JSON.stringify(stamped));
    window.dispatchEvent(new Event('manpower-updated'));
    void syncLocalObjectStoreToCloud('manpower', key, outlet);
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
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptBudget, setNewDeptBudget] = useState('0');
  const [confirmDeleteDept, setConfirmDeleteDept] = useState<string | null>(null);
  const [editModal, setEditModal] = useState<EditModalState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setData(loadManpowerData(outlet));
  }, [outlet]);

  useEffect(() => {
    const syncData = () => {
      setData(loadManpowerData(outlet));
    };
    window.addEventListener('manpower-updated', syncData);
    window.addEventListener('storage', syncData);
    return () => {
      window.removeEventListener('manpower-updated', syncData);
      window.removeEventListener('storage', syncData);
    };
  }, [outlet]);

  const resolvedOutlet = (() => {
    if (outlet?.trim()) return outlet.trim();
    try {
      return (
        localStorage.getItem('inputOutlet') ||
        localStorage.getItem('selectedOutlet') ||
        'SH ASTHANA KEMANG'
      );
    } catch {
      return 'SH ASTHANA KEMANG';
    }
  })();

  const departments = data.departments ?? [];

  const totB = departments.reduce((sum, dep) => sum + (dep.budget || 0), 0);
  const totA = departments.reduce((sum, dep) => sum + dep.staff.length, 0);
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
    if (field === 'dept') currentVal = dep.name;
    else if (field === 'budget') currentVal = String(dep.budget || 0);
    else if (field === 'prevBudget')
      currentVal = String(dep.prevBudget ?? dep.budget ?? 0);
    else if (field === 'remark') currentVal = dep.remark ?? '';
    else if (field === 'nama') currentVal = dep.staff[idx]?.[0] ?? '';
    else if (field === 'jabatan') currentVal = dep.staff[idx]?.[1] ?? '';
    else if (field === 'staffRemark') currentVal = dep.staff[idx]?.[2] ?? '';

    setEditModal({ dept: deptName, idx, field, value: currentVal });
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
        const nextName = value.trim().toUpperCase();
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
          clonedStaff[idx] =
            curRemark !== undefined
              ? [curName, value.trim() || '-', curRemark]
              : [curName, value.trim() || '-'];
        } else if (field === 'staffRemark') {
          clonedStaff[idx] = [curName, curPos, value.trim()];
        }
      }

      return {
        ...d,
        staff: clonedStaff,
      };
    });

    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, outlet);
    setEditModal(null);
    showStatus('Disimpan!');
  };

  const addManpowerSlotInline = (deptName: string) => {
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
    persistManpowerData(nextPayload, outlet);
    showStatus(`Slot ditambah (${deptName})!`);
  };

  const deleteManpowerSlot = (deptName: string, staffIndex: number) => {
    const nextDepts = departments.map((d) => {
      if (d.name !== deptName) return d;
      return {
        ...d,
        staff: d.staff.filter((_, i) => i !== staffIndex),
      };
    });

    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, outlet);
    showStatus('Slot dihapus!');
  };

  const confirmAndDeleteDepartment = () => {
    if (!confirmDeleteDept) return;
    const nextDepts = departments.filter((d) => d.name !== confirmDeleteDept);
    const nextPayload: ManpowerDataPayload = { departments: nextDepts };
    setData(nextPayload);
    persistManpowerData(nextPayload, outlet);
    showStatus(`Department ${confirmDeleteDept} dihapus`);
    setConfirmDeleteDept(null);
  };

  const handleAddDepartment = () => {
    const trimmed = newDeptName.trim().toUpperCase();
    if (!trimmed) return;
    if (departments.some((d) => d.name.toUpperCase() === trimmed)) {
      setShowAddDeptModal(false);
      setNewDeptName('');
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
    persistManpowerData(nextPayload, outlet);
    setShowAddDeptModal(false);
    setNewDeptName('');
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
            MANPOWER - {resolvedOutlet.toUpperCase()}
          </h3>
          {data.updatedByName && (
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
              Diinput oleh: <span className="text-[#1E2A8A]">{data.updatedByName}</span>
              {data.updatedByRole ? ` (${data.updatedByRole})` : ''}
            </p>
          )}
        </div>

        {editable && (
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
                setNewDeptName('');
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
            {departments.length === 0 ? (
              <tr>
                <td
                  colSpan={editable ? 7 : 6}
                  className="border border-slate-200 px-3 py-5 text-center text-xs text-slate-400"
                >
                  Belum ada data - Klik + untuk tambah Department
                </td>
              </tr>
            ) : (
              departments.flatMap((dep) => {
                const actual = dep.staff.length;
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
                  const isNew = name.includes('Fikar');
                  const remarkText =
                    customRemark ??
                    (isNew ? 'Replacement M.rian Move to Cibubur' : '');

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
                const actual = dep.staff.length;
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

      {editable && (
        <p className="mt-2.5 text-[11px] font-medium text-slate-500">
          + = Tambah kolom Nama baru &amp; ACTUAL +1 &nbsp;|&nbsp; ✕ = Hapus Nama / Department &amp; ACTUAL -1 &nbsp;|&nbsp; Rekap bawah otomatis ikut total Budget &amp; Actual di atas.
        </p>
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
                <input
                  id="mpNewDept"
                  type="text"
                  autoFocus
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="Contoh: PASTRY SECTION"
                  className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E2A8A]"
                />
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
