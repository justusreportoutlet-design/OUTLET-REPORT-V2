import { getActiveSessionUser } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';
import { VALID_RESERVASI_TABLES } from './reservasiJson';

export const TABLE_CAPACITY_UPDATED_EVENT = 'tablecapacity-updated';

export type TableShape = 'round' | 'square' | 'long';

export const TABLE_SHAPE_OPTIONS: ReadonlyArray<{
  value: TableShape;
  label: string;
  shortLabel: string;
}> = [
  { value: 'round', label: 'Meja Bulat', shortLabel: 'Bulat' },
  { value: 'square', label: 'Meja Kotak', shortLabel: 'Kotak' },
  { value: 'long', label: 'Meja Panjang', shortLabel: 'Panjang' },
] as const;

export type TableArea = 'Lantai 1' | 'Lantai 2' | 'Area Smoking';

export const TABLE_AREA_OPTIONS: readonly TableArea[] = [
  'Lantai 1',
  'Lantai 2',
  'Area Smoking',
] as const;

export interface TableConfig {
  capacity: number;
  shape: TableShape;
  area: TableArea;
}

export interface TableCapacityPayload {
  outlet: string;
  capacities: Record<string, number>;
  configs?: Record<string, TableConfig>;
  updatedAt: number;
  updatedByName?: string;
  updatedByRole?: string;
}

export function normalizeTableShape(raw: unknown, tableName?: string): TableShape {
  if (raw === 'round' || raw === 'square' || raw === 'long') return raw;
  if (typeof raw === 'string') {
    const low = raw.toLowerCase();
    if (low.includes('bulat') || low.includes('round')) return 'round';
    if (low.includes('panjang') || low.includes('long')) return 'long';
    if (low.includes('kotak') || low.includes('square')) return 'square';
  }
  if (tableName && tableName.toLowerCase().includes('vip')) {
    return 'long';
  }
  return 'square';
}

export function normalizeTableArea(raw: unknown): TableArea {
  if (raw === 'Lantai 1' || raw === 'Lantai 2' || raw === 'Area Smoking') {
    return raw;
  }
  if (typeof raw === 'string') {
    const low = raw.toLowerCase();
    if (low.includes('smoking')) return 'Area Smoking';
    if (low.includes('2') || low.includes('lantai 2')) return 'Lantai 2';
  }
  return 'Lantai 1';
}

export function getTableConfig(
  payload: TableCapacityPayload,
  tableName: string,
): TableConfig {
  const saved = payload.configs?.[tableName];
  const cap = Number(saved?.capacity ?? payload.capacities[tableName] ?? 0);
  return {
    capacity: Number.isFinite(cap) && cap > 0 ? Math.round(cap) : 0,
    shape: normalizeTableShape(saved?.shape, tableName),
    area: normalizeTableArea(saved?.area),
  };
}

export function getTableCapacityStorageKey(outlet: string): string {
  return `tableCapacity_${outlet.trim()}`;
}

export function getTableCapacitySummary(
  payload: TableCapacityPayload,
): {
  totalSeats: number;
  configuredTables: number;
  regularSeats: number;
  vipSeats: number;
  byArea: Record<TableArea, { tables: number; seats: number }>;
} {
  let totalSeats = 0;
  let configuredTables = 0;
  let regularSeats = 0;
  let vipSeats = 0;
  const byArea: Record<TableArea, { tables: number; seats: number }> = {
    'Lantai 1': { tables: 0, seats: 0 },
    'Lantai 2': { tables: 0, seats: 0 },
    'Area Smoking': { tables: 0, seats: 0 },
  };

  for (const tableName of VALID_RESERVASI_TABLES) {
    const cfg = getTableConfig(payload, tableName);
    if (cfg.capacity > 0) {
      totalSeats += cfg.capacity;
      configuredTables += 1;
      if (tableName.toLowerCase().includes('vip')) {
        vipSeats += cfg.capacity;
      } else {
        regularSeats += cfg.capacity;
      }
      byArea[cfg.area].tables += 1;
      byArea[cfg.area].seats += cfg.capacity;
    }
  }

  return { totalSeats, configuredTables, regularSeats, vipSeats, byArea };
}

export function loadTableCapacity(outlet?: string): TableCapacityPayload {
  const cleanOutlet = (outlet ?? '').trim();
  const empty: TableCapacityPayload = {
    outlet: cleanOutlet,
    capacities: {},
    configs: {},
    updatedAt: 0,
  };
  if (!cleanOutlet) return empty;
  try {
    const raw = localStorage.getItem(getTableCapacityStorageKey(cleanOutlet));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<TableCapacityPayload> | null;
    if (!parsed || typeof parsed !== 'object') return empty;
    const cleanCaps: Record<string, number> = {};
    const cleanConfigs: Record<string, TableConfig> = {};

    if (parsed.capacities && typeof parsed.capacities === 'object') {
      for (const [k, v] of Object.entries(parsed.capacities)) {
        const num = Math.max(0, Math.round(Number(v) || 0));
        if (num > 0) {
          cleanCaps[k] = num;
        }
      }
    }

    if (parsed.configs && typeof parsed.configs === 'object') {
      for (const [k, v] of Object.entries(parsed.configs)) {
        if (!v || typeof v !== 'object') continue;
        const rawCfg = v as Partial<TableConfig>;
        const cap = Math.max(
          0,
          Math.round(Number(rawCfg.capacity ?? cleanCaps[k] ?? 0) || 0),
        );
        if (cap > 0) {
          cleanCaps[k] = cap;
        }
        cleanConfigs[k] = {
          capacity: cap,
          shape: normalizeTableShape(rawCfg.shape, k),
          area: normalizeTableArea(rawCfg.area),
        };
      }
    }

    for (const [k, cap] of Object.entries(cleanCaps)) {
      if (!cleanConfigs[k]) {
        cleanConfigs[k] = {
          capacity: cap,
          shape: normalizeTableShape(undefined, k),
          area: 'Lantai 1',
        };
      }
    }

    return {
      outlet: cleanOutlet,
      capacities: cleanCaps,
      configs: cleanConfigs,
      updatedAt: Number(parsed.updatedAt) || 0,
      updatedByName:
        typeof parsed.updatedByName === 'string'
          ? parsed.updatedByName
          : undefined,
      updatedByRole:
        typeof parsed.updatedByRole === 'string'
          ? parsed.updatedByRole
          : undefined,
    };
  } catch {
    return empty;
  }
}

export function saveTableCapacity(
  outlet: string,
  capacities: Record<string, number>,
  configs?: Record<string, TableConfig>,
): TableCapacityPayload {
  const cleanOutlet = outlet.trim();
  const cleanCaps: Record<string, number> = {};
  const cleanConfigs: Record<string, TableConfig> = {};

  for (const tableName of VALID_RESERVASI_TABLES) {
    const cfg = configs?.[tableName];
    const num = Math.max(
      0,
      Math.round(Number(cfg?.capacity ?? capacities[tableName]) || 0),
    );
    const shape = normalizeTableShape(cfg?.shape, tableName);
    const area = normalizeTableArea(cfg?.area);
    if (num > 0) {
      cleanCaps[tableName] = num;
    }
    if (num > 0 || cfg) {
      cleanConfigs[tableName] = {
        capacity: num,
        shape,
        area,
      };
    }
  }

  const activeUser = getActiveSessionUser();
  const payload: TableCapacityPayload = {
    outlet: cleanOutlet,
    capacities: cleanCaps,
    configs: cleanConfigs,
    updatedAt: Date.now(),
    ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
    ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
  };

  if (!cleanOutlet) return payload;
  try {
    const key = getTableCapacityStorageKey(cleanOutlet);
    localStorage.setItem(key, JSON.stringify(payload));
    window.dispatchEvent(new Event(TABLE_CAPACITY_UPDATED_EVENT));
    void syncLocalObjectStoreToCloud('tableCapacity', key, cleanOutlet);
  } catch {
    // Ignore storage write errors
  }
  return payload;
}
