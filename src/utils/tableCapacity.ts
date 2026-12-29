import { getActiveSessionUser } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';
import { VALID_RESERVASI_TABLES } from './reservasiJson';

export const TABLE_CAPACITY_UPDATED_EVENT = 'tablecapacity-updated';

export type TableShape = 'round' | 'square' | 'long' | 'sofa';

export const TABLE_SHAPE_OPTIONS: ReadonlyArray<{
  value: TableShape;
  label: string;
  shortLabel: string;
}> = [
  { value: 'round', label: 'Meja Bulat', shortLabel: 'Bulat' },
  { value: 'square', label: 'Meja Kotak', shortLabel: 'Kotak' },
  { value: 'long', label: 'Meja Panjang', shortLabel: 'Panjang' },
  { value: 'sofa', label: 'Sofa + Kursi', shortLabel: 'Sofa' },
] as const;

export type TableArea = 'Lantai 1' | 'Lantai 2' | 'Area Smoking';

export const TABLE_AREA_OPTIONS: readonly TableArea[] = [
  'Lantai 1',
  'Lantai 2',
  'Area Smoking',
] as const;

export type FloorElementType = 'cashier' | 'pos' | 'plant' | 'line' | 'checker';

export const FLOOR_ELEMENT_OPTIONS: ReadonlyArray<{
  type: FloorElementType;
  label: string;
  defaultLabel: string;
  defaultWidth: number;
  defaultHeight: number;
}> = [
  {
    type: 'cashier',
    label: 'Cashier',
    defaultLabel: 'CASHIER',
    defaultWidth: 86,
    defaultHeight: 40,
  },
  {
    type: 'pos',
    label: 'POS',
    defaultLabel: 'POS',
    defaultWidth: 64,
    defaultHeight: 36,
  },
  {
    type: 'checker',
    label: 'Checker',
    defaultLabel: 'CHECKER',
    defaultWidth: 84,
    defaultHeight: 38,
  },
  {
    type: 'plant',
    label: 'Tanaman',
    defaultLabel: 'Tanaman',
    defaultWidth: 36,
    defaultHeight: 36,
  },
  {
    type: 'line',
    label: 'Garis',
    defaultLabel: 'Garis',
    defaultWidth: 140,
    defaultHeight: 4,
  },
] as const;

export interface FloorElement {
  id: string;
  type: FloorElementType;
  area: TableArea;
  label?: string;
  /** Horizontal center inside area floor plan (3-97%) */
  x: number;
  /** Vertical center inside area floor plan (3-97%) */
  y: number;
  /** Width/length in pixels on canvas */
  width?: number;
  /** Height/thickness in pixels on canvas */
  height?: number;
  /** Curve offset in pixels for line elements (-120..120; 0 = straight) */
  curve?: number;
  /** Rotation in degrees (0-359) */
  rotation?: number;
}

export interface TableConfig {
  capacity: number;
  shape: TableShape;
  area: TableArea;
  /** Whether the user has explicitly configured/chosen the table shape */
  shapeConfigured?: boolean;
  /** Whether this table number is active (false = disabled & hidden from layout/reservasi) */
  enabled?: boolean;
  /** Number of sofa seats when shape is 'sofa' */
  sofaSeats?: number;
  /** Number of combined chair seats when shape is 'sofa' */
  chairSeats?: number;
  /** Horizontal position inside area floor plan (0-100%) */
  x?: number;
  /** Vertical position inside area floor plan (0-100%) */
  y?: number;
  /** Table rotation in degrees (0-359) */
  rotation?: number;
}

export interface TableCapacityPayload {
  outlet: string;
  capacities: Record<string, number>;
  configs?: Record<string, TableConfig>;
  elements?: FloorElement[];
  updatedAt: number;
  updatedByName?: string;
  updatedByRole?: string;
}

export function clampCoord(val: number): number {
  if (!Number.isFinite(val)) return 50;
  return Math.max(7, Math.min(93, Math.round(val * 10) / 10));
}

export function clampElementCoord(val: number): number {
  if (!Number.isFinite(val)) return 50;
  return Math.max(3, Math.min(97, Math.round(val * 10) / 10));
}

export function getDefaultTablePosition(
  indexInArea: number,
  totalInArea: number = 10,
): { x: number; y: number } {
  const cols = totalInArea <= 6 ? 3 : totalInArea <= 12 ? 4 : totalInArea <= 20 ? 5 : 6;
  const rows = Math.max(1, Math.ceil(totalInArea / cols));
  const col = indexInArea % cols;
  const row = Math.floor(indexInArea / cols);
  const padX = cols >= 6 ? 9 : 12;
  const padY = rows >= 5 ? 11 : 15;
  const stepX = cols > 1 ? (100 - padX * 2) / (cols - 1) : 0;
  const stepY = rows > 1 ? (100 - padY * 2) / (rows - 1) : 0;
  return {
    x: clampCoord(cols > 1 ? padX + col * stepX : 50),
    y: clampCoord(rows > 1 ? padY + row * stepY : 50),
  };
}

export function normalizeTableShape(raw: unknown, tableName?: string): TableShape {
  if (raw === 'round' || raw === 'square' || raw === 'long' || raw === 'sofa') return raw;
  if (typeof raw === 'string') {
    const low = raw.toLowerCase();
    if (low.includes('sofa') || low.includes('booth')) return 'sofa';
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

export function normalizeFloorElementType(raw: unknown): FloorElementType | null {
  if (
    raw === 'cashier' ||
    raw === 'pos' ||
    raw === 'plant' ||
    raw === 'line' ||
    raw === 'checker'
  ) {
    return raw;
  }
  return null;
}

export function getFloorElementMeta(type: FloorElementType) {
  return (
    FLOOR_ELEMENT_OPTIONS.find((opt) => opt.type === type) ??
    FLOOR_ELEMENT_OPTIONS[0]
  );
}

export function createFloorElement(
  type: FloorElementType,
  area: TableArea,
  overrides?: Partial<FloorElement>,
): FloorElement {
  const meta = getFloorElementMeta(type);
  return {
    id:
      overrides?.id ??
      `el_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    area,
    label: overrides?.label ?? meta.defaultLabel,
    x: clampElementCoord(overrides?.x ?? 50),
    y: clampElementCoord(overrides?.y ?? (type === 'line' ? 50 : 14)),
    width: overrides?.width ?? meta.defaultWidth,
    height: overrides?.height ?? meta.defaultHeight,
    ...(type === 'line'
      ? {
          curve: Math.max(-120, Math.min(120, Math.round(Number(overrides?.curve) || 0))),
        }
      : {}),
    rotation: ((Number(overrides?.rotation) || 0) % 360 + 360) % 360,
  };
}

function sanitizeFloorElements(raw: unknown): FloorElement[] {
  if (!Array.isArray(raw)) return [];
  const out: FloorElement[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<FloorElement>;
    const type = normalizeFloorElementType(obj.type);
    if (!type) continue;
    const meta = getFloorElementMeta(type);
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `el_${type}_${out.length}_${Date.now()}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const widthRaw = Number(obj.width);
    const heightRaw = Number(obj.height);
    const rotRaw = Number(obj.rotation);
    const curveRaw = Number(obj.curve);
    out.push({
      id,
      type,
      area: normalizeTableArea(obj.area),
      label:
        typeof obj.label === 'string' && obj.label.trim()
          ? obj.label.trim().slice(0, 32)
          : meta.defaultLabel,
      x: clampElementCoord(Number(obj.x) || 50),
      y: clampElementCoord(Number(obj.y) || 50),
      width: Number.isFinite(widthRaw)
        ? Math.max(24, Math.min(560, Math.round(widthRaw)))
        : meta.defaultWidth,
      height: Number.isFinite(heightRaw)
        ? Math.max(2, Math.min(120, Math.round(heightRaw)))
        : meta.defaultHeight,
      ...(type === 'line'
        ? {
            curve: Number.isFinite(curveRaw)
              ? Math.max(-120, Math.min(120, Math.round(curveRaw)))
              : 0,
          }
        : {}),
      rotation: Number.isFinite(rotRaw) ? ((Math.round(rotRaw) % 360) + 360) % 360 : 0,
    });
  }
  return out;
}

function normalizeOptionalNonNegativeInt(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(0, Math.min(20, Math.round(n)));
}

export function resolveSofaComposition(
  capacity: number,
  sofaSeats?: number,
  chairSeats?: number,
): { sofa: number; chairs: number } {
  const safeCap = Math.max(0, Math.round(capacity));
  const hasExplicitSofa = typeof sofaSeats === 'number' && Number.isFinite(sofaSeats);
  const hasExplicitChair = typeof chairSeats === 'number' && Number.isFinite(chairSeats);
  if (hasExplicitSofa || hasExplicitChair) {
    return {
      sofa: Math.max(0, Math.round(sofaSeats ?? 0)),
      chairs: Math.max(0, Math.round(chairSeats ?? 0)),
    };
  }
  if (safeCap <= 0) return { sofa: 2, chairs: 2 };
  if (safeCap === 1) return { sofa: 1, chairs: 0 };
  const sofa = Math.ceil(safeCap / 2);
  const chairs = safeCap - sofa;
  return { sofa, chairs };
}

function normalizeOptionalCoord(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return clampCoord(raw);
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    if (Number.isFinite(n)) return clampCoord(n);
  }
  return undefined;
}

function normalizeOptionalRotation(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return ((Math.round(n) % 360) + 360) % 360;
}

export function isTableVisibleOnLayout(cfg: TableConfig): boolean {
  return cfg.enabled !== false && cfg.shapeConfigured === true;
}

export function getTableConfig(
  payload: TableCapacityPayload,
  tableName: string,
): TableConfig {
  const saved = payload.configs?.[tableName];
  const cap = Number(saved?.capacity ?? payload.capacities[tableName] ?? 0);
  const shape = normalizeTableShape(saved?.shape, tableName);
  const x = normalizeOptionalCoord(saved?.x);
  const y = normalizeOptionalCoord(saved?.y);
  const rotation = normalizeOptionalRotation(saved?.rotation);
  const sofaSeats = normalizeOptionalNonNegativeInt(saved?.sofaSeats);
  const chairSeats = normalizeOptionalNonNegativeInt(saved?.chairSeats);
  const shapeConfigured = saved?.shapeConfigured === true;
  const enabled = saved?.enabled !== false;
  return {
    capacity: Number.isFinite(cap) && cap > 0 ? Math.round(cap) : 0,
    shape,
    area: normalizeTableArea(saved?.area),
    shapeConfigured,
    enabled,
    ...(sofaSeats !== undefined ? { sofaSeats } : {}),
    ...(chairSeats !== undefined ? { chairSeats } : {}),
    ...(x !== undefined ? { x } : {}),
    ...(y !== undefined ? { y } : {}),
    ...(rotation !== undefined ? { rotation } : {}),
  };
}

export function hasCustomFloorLayout(payload: TableCapacityPayload): boolean {
  if (payload.elements && payload.elements.length > 0) return true;
  if (!payload.configs) return false;
  return Object.values(payload.configs).some(
    (c) =>
      c &&
      c.enabled !== false &&
      c.shapeConfigured === true,
  );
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
    if (cfg.enabled === false) continue;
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
    elements: [],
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
        const x = normalizeOptionalCoord(rawCfg.x);
        const y = normalizeOptionalCoord(rawCfg.y);
        const rotation = normalizeOptionalRotation(rawCfg.rotation);
        const sofaSeats = normalizeOptionalNonNegativeInt(rawCfg.sofaSeats);
        const chairSeats = normalizeOptionalNonNegativeInt(rawCfg.chairSeats);
        const enabled = rawCfg.enabled !== false;
        const shapeConfigured =
          typeof rawCfg.shapeConfigured === 'boolean'
            ? rawCfg.shapeConfigured
            : cap > 0 || x !== undefined || y !== undefined;
        cleanConfigs[k] = {
          capacity: cap,
          shape: normalizeTableShape(rawCfg.shape, k),
          area: normalizeTableArea(rawCfg.area),
          shapeConfigured,
          enabled,
          ...(sofaSeats !== undefined ? { sofaSeats } : {}),
          ...(chairSeats !== undefined ? { chairSeats } : {}),
          ...(x !== undefined ? { x } : {}),
          ...(y !== undefined ? { y } : {}),
          ...(rotation !== undefined ? { rotation } : {}),
        };
      }
    }

    for (const [k, cap] of Object.entries(cleanCaps)) {
      if (!cleanConfigs[k]) {
        cleanConfigs[k] = {
          capacity: cap,
          shape: normalizeTableShape(undefined, k),
          area: 'Lantai 1',
          shapeConfigured: true,
          enabled: true,
        };
      }
    }

    return {
      outlet: cleanOutlet,
      capacities: cleanCaps,
      configs: cleanConfigs,
      elements: sanitizeFloorElements(parsed.elements),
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
  elements?: FloorElement[],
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
    const x = normalizeOptionalCoord(cfg?.x);
    const y = normalizeOptionalCoord(cfg?.y);
    const rotation = normalizeOptionalRotation(cfg?.rotation);
    const enabled = cfg?.enabled !== false;
    const shapeConfigured = cfg?.shapeConfigured === true;
    const sofaSeats =
      shape === 'sofa' ? normalizeOptionalNonNegativeInt(cfg?.sofaSeats) : undefined;
    const chairSeats =
      shape === 'sofa' ? normalizeOptionalNonNegativeInt(cfg?.chairSeats) : undefined;
    if (num > 0 && enabled) {
      cleanCaps[tableName] = num;
    }
    if (num > 0 || cfg) {
      cleanConfigs[tableName] = {
        capacity: num,
        shape,
        area,
        shapeConfigured,
        enabled,
        ...(sofaSeats !== undefined ? { sofaSeats } : {}),
        ...(chairSeats !== undefined ? { chairSeats } : {}),
        ...(x !== undefined ? { x } : {}),
        ...(y !== undefined ? { y } : {}),
        ...(rotation !== undefined ? { rotation } : {}),
      };
    }
  }

  const activeUser = getActiveSessionUser();
  const payload: TableCapacityPayload = {
    outlet: cleanOutlet,
    capacities: cleanCaps,
    configs: cleanConfigs,
    elements: sanitizeFloorElements(elements),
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
