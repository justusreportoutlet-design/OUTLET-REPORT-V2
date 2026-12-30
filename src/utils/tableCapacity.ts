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

export type TableSize = 'sm' | 'md' | 'lg' | 'xl';

export const TABLE_SIZE_OPTIONS: ReadonlyArray<{
  value: TableSize;
  label: string;
  shortLabel: string;
}> = [
  { value: 'sm', label: 'Kecil', shortLabel: 'S' },
  { value: 'md', label: 'Sedang', shortLabel: 'M' },
  { value: 'lg', label: 'Besar', shortLabel: 'L' },
  { value: 'xl', label: 'Ekstra Besar', shortLabel: 'XL' },
] as const;

export function normalizeTableSize(raw: unknown): TableSize | undefined {
  if (raw === 'sm' || raw === 'md' || raw === 'lg' || raw === 'xl') {
    return raw;
  }
  return undefined;
}

export type TableArea = 'Lantai 1' | 'Lantai 2' | 'Area Smoking';

export const TABLE_AREA_OPTIONS: readonly TableArea[] = [
  'Lantai 1',
  'Lantai 2',
  'Area Smoking',
] as const;

export type FloorElementType =
  | 'cashier'
  | 'pos'
  | 'plant'
  | 'line'
  | 'checker'
  | 'label';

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
  {
    type: 'label',
    label: 'Label Area',
    defaultLabel: 'NON SMOKING AREA',
    defaultWidth: 164,
    defaultHeight: 34,
  },
] as const;

export interface FloorElement {
  id: string;
  type: FloorElementType;
  area: TableArea;
  label?: string;
  /** Optional color theme (used by draggable area label elements) */
  color?: SectionColor;
  /** Horizontal center inside area floor plan (3-97%) */
  x: number;
  /** Vertical center inside area floor plan (3-97%) */
  y: number;
  /** Width/length in pixels on canvas */
  width?: number;
  /** Height/thickness in pixels on canvas */
  height?: number;
  /** Curve offset in pixels for line elements (-300..300; legacy symmetric fallback) */
  curve?: number;
  /** Independent vertical/normal curve offset near start endpoint (-300..300; 0 = straight) */
  curveStart?: number;
  /** Independent vertical/normal curve offset near end endpoint (-300..300; 0 = straight) */
  curveEnd?: number;
  /** Independent horizontal/tangent curve offset near start endpoint (-360..360; 0 = default anchor) */
  curveStartX?: number;
  /** Independent horizontal/tangent curve offset near end endpoint (-360..360; 0 = default anchor) */
  curveEndX?: number;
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
  /** Visual size preset on floor plan (sm | md | lg | xl) */
  size?: TableSize;
}

export type AreaRoomShape =
  | 'rect'
  | 'l-br'
  | 'l-bl'
  | 'l-tr'
  | 'l-tl'
  | 'u-shape'
  | 't-shape';

export const AREA_ROOM_SHAPE_OPTIONS: ReadonlyArray<{
  value: AreaRoomShape;
  label: string;
  shortLabel: string;
}> = [
  { value: 'rect', label: 'Persegi / Standar', shortLabel: 'Kotak' },
  { value: 'l-br', label: 'Letter L (Bawah Kiri)', shortLabel: 'L ┏' },
  { value: 'l-bl', label: 'Letter L (Bawah Kanan)', shortLabel: 'L ┓' },
  { value: 'l-tr', label: 'Letter L (Atas Kiri)', shortLabel: 'L ┗' },
  { value: 'l-tl', label: 'Letter L (Atas Kanan)', shortLabel: 'L ┛' },
  { value: 'u-shape', label: 'Letter U', shortLabel: 'Letter U' },
  { value: 't-shape', label: 'Letter T', shortLabel: 'Letter T' },
] as const;

export type SectionColor =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet';

export const SECTION_COLOR_OPTIONS: ReadonlyArray<{
  value: SectionColor;
  label: string;
}> = [
  { value: 'indigo', label: 'Biru' },
  { value: 'emerald', label: 'Hijau' },
  { value: 'amber', label: 'Kuning' },
  { value: 'rose', label: 'Merah' },
  { value: 'sky', label: 'Biru Muda' },
  { value: 'violet', label: 'Ungu' },
] as const;

export interface AreaSection {
  id: string;
  label: string;
  color: SectionColor;
  /** Left position in % (0-90) */
  x: number;
  /** Top position in % (0-90) */
  y: number;
  /** Width in % (10-100) */
  width: number;
  /** Height in % (10-100) */
  height: number;
}

export const DEFAULT_CANVAS_HEIGHT = 720;
export const MIN_CANVAS_HEIGHT = 480;
export const MAX_CANVAS_HEIGHT = 1400;

export function clampCanvasHeight(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_CANVAS_HEIGHT;
  return Math.max(MIN_CANVAS_HEIGHT, Math.min(MAX_CANVAS_HEIGHT, Math.round(n)));
}

export interface AreaLayoutConfig {
  shape: AreaRoomShape;
  /** Horizontal notch / wing proportion (30-70%) */
  cutX?: number;
  /** Vertical notch / wing proportion (30-70%) */
  cutY?: number;
  /** Floor plan canvas height in pixels (480-1400, default 720) */
  canvasHeight?: number;
  sections: AreaSection[];
}

export interface TableCapacityPayload {
  outlet: string;
  capacities: Record<string, number>;
  configs?: Record<string, TableConfig>;
  elements?: FloorElement[];
  areaLayouts?: Partial<Record<TableArea, AreaLayoutConfig>>;
  /** Custom user-added table names beyond the default T1..T40 / Vip Small / Vip Large */
  customTables?: string[];
  updatedAt: number;
  updatedByName?: string;
  updatedByRole?: string;
}

export function sanitizeCustomTables(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const baseLower = new Set(VALID_RESERVASI_TABLES.map((t) => t.toLowerCase()));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 24);
    if (!clean) continue;
    const low = clean.toLowerCase();
    if (baseLower.has(low) || seen.has(low)) continue;
    seen.add(low);
    out.push(clean);
  }
  return out;
}

export function getAllOutletTables(
  payload?: { customTables?: string[] } | null,
): string[] {
  const extras = sanitizeCustomTables(payload?.customTables);
  return extras.length > 0
    ? [...VALID_RESERVASI_TABLES, ...extras]
    : [...VALID_RESERVASI_TABLES];
}

export function getNextSuggestedTableName(existingTables: string[]): string {
  let maxNum = 40;
  for (const name of existingTables) {
    const m = /^t\s*(\d+)$/i.exec(name.trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `T${maxNum + 1}`;
}

export function generateTableNumberRange(
  prefix: string,
  startNum: number,
  endNum: number,
  existingTables: string[],
): string[] {
  const cleanPrefix = prefix.trim().slice(0, 12);
  const s = Math.max(1, Math.round(startNum));
  const e = Math.max(s, Math.round(endNum));
  const maxBatch = 30;
  const existingLower = new Set(existingTables.map((t) => t.toLowerCase()));
  const out: string[] = [];
  for (let n = s; n <= e && out.length < maxBatch; n += 1) {
    const candidate = `${cleanPrefix}${n}`.slice(0, 24);
    const low = candidate.toLowerCase();
    if (!candidate || existingLower.has(low)) continue;
    existingLower.add(low);
    out.push(candidate);
  }
  return out;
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
    raw === 'checker' ||
    raw === 'label'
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

function clampLineCurve(raw: unknown, fallback = 0, limit = 300): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-limit, Math.min(limit, Math.round(n)));
}

export function createFloorElement(
  type: FloorElementType,
  area: TableArea,
  overrides?: Partial<FloorElement>,
): FloorElement {
  const meta = getFloorElementMeta(type);
  const baseCurve = clampLineCurve(overrides?.curve, 0, 300);
  const curveStart =
    overrides?.curveStart !== undefined
      ? clampLineCurve(overrides.curveStart, baseCurve, 300)
      : baseCurve;
  const curveEnd =
    overrides?.curveEnd !== undefined
      ? clampLineCurve(overrides.curveEnd, baseCurve, 300)
      : baseCurve;
  const curveStartX = clampLineCurve(overrides?.curveStartX, 0, 360);
  const curveEndX = clampLineCurve(overrides?.curveEndX, 0, 360);
  return {
    id:
      overrides?.id ??
      `el_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    area,
    label: overrides?.label ?? meta.defaultLabel,
    ...(type === 'label'
      ? { color: normalizeSectionColor(overrides?.color ?? 'emerald') }
      : {}),
    x: clampElementCoord(overrides?.x ?? 50),
    y: clampElementCoord(overrides?.y ?? (type === 'line' ? 50 : 14)),
    width: overrides?.width ?? meta.defaultWidth,
    height: overrides?.height ?? meta.defaultHeight,
    ...(type === 'line'
      ? {
          curve: baseCurve,
          curveStart,
          curveEnd,
          curveStartX,
          curveEndX,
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
    const legacyCurve = clampLineCurve(obj.curve, 0, 300);
    const curveStart =
      obj.curveStart !== undefined
        ? clampLineCurve(obj.curveStart, legacyCurve, 300)
        : legacyCurve;
    const curveEnd =
      obj.curveEnd !== undefined
        ? clampLineCurve(obj.curveEnd, legacyCurve, 300)
        : legacyCurve;
    const curveStartX = clampLineCurve(obj.curveStartX, 0, 360);
    const curveEndX = clampLineCurve(obj.curveEndX, 0, 360);
    out.push({
      id,
      type,
      area: normalizeTableArea(obj.area),
      label:
        typeof obj.label === 'string' && obj.label.trim()
          ? obj.label.trim().slice(0, 40)
          : meta.defaultLabel,
      ...(type === 'label'
        ? { color: normalizeSectionColor(obj.color ?? 'emerald') }
        : {}),
      x: clampElementCoord(Number(obj.x) || 50),
      y: clampElementCoord(Number(obj.y) || 50),
      width: Number.isFinite(widthRaw)
        ? Math.max(24, Math.min(1000, Math.round(widthRaw)))
        : meta.defaultWidth,
      height: Number.isFinite(heightRaw)
        ? Math.max(2, Math.min(160, Math.round(heightRaw)))
        : meta.defaultHeight,
      ...(type === 'line'
        ? {
            curve: legacyCurve,
            curveStart,
            curveEnd,
            curveStartX,
            curveEndX,
          }
        : {}),
      rotation: Number.isFinite(rotRaw) ? ((Math.round(rotRaw) % 360) + 360) % 360 : 0,
    });
  }
  return out;
}

export function normalizeAreaRoomShape(raw: unknown): AreaRoomShape {
  if (
    raw === 'rect' ||
    raw === 'l-br' ||
    raw === 'l-bl' ||
    raw === 'l-tr' ||
    raw === 'l-tl' ||
    raw === 'u-shape' ||
    raw === 't-shape'
  ) {
    return raw;
  }
  return 'rect';
}

export function normalizeSectionColor(raw: unknown): SectionColor {
  if (
    raw === 'indigo' ||
    raw === 'emerald' ||
    raw === 'amber' ||
    raw === 'rose' ||
    raw === 'sky' ||
    raw === 'violet'
  ) {
    return raw;
  }
  return 'indigo';
}

export function createDefaultAreaLayout(): AreaLayoutConfig {
  return {
    shape: 'rect',
    cutX: 50,
    cutY: 50,
    canvasHeight: DEFAULT_CANVAS_HEIGHT,
    sections: [],
  };
}

export function getAreaRoomPolygon(
  config?: AreaLayoutConfig,
): Array<[number, number]> {
  const shape = config?.shape ?? 'rect';
  const cutX = Math.max(30, Math.min(70, Math.round(config?.cutX ?? 50)));
  const cutY = Math.max(30, Math.min(70, Math.round(config?.cutY ?? 50)));

  switch (shape) {
    case 'l-br':
      return [
        [0, 0],
        [100, 0],
        [100, cutY],
        [cutX, cutY],
        [cutX, 100],
        [0, 100],
      ];
    case 'l-bl':
      return [
        [0, 0],
        [100, 0],
        [100, 100],
        [100 - cutX, 100],
        [100 - cutX, cutY],
        [0, cutY],
      ];
    case 'l-tr':
      return [
        [0, 0],
        [cutX, 0],
        [cutX, 100 - cutY],
        [100, 100 - cutY],
        [100, 100],
        [0, 100],
      ];
    case 'l-tl':
      return [
        [100 - cutX, 0],
        [100, 0],
        [100, 100],
        [0, 100],
        [0, 100 - cutY],
        [100 - cutX, 100 - cutY],
      ];
    case 'u-shape': {
      const legW = Math.max(20, Math.min(38, Math.round(cutX * 0.6)));
      const innerTop = Math.max(38, Math.min(75, cutY));
      return [
        [0, 0],
        [legW, 0],
        [legW, innerTop],
        [100 - legW, innerTop],
        [100 - legW, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ];
    }
    case 't-shape': {
      const sideInset = Math.max(15, Math.min(35, Math.round(cutX * 0.55)));
      const barBottom = Math.max(30, Math.min(65, cutY));
      return [
        [0, 0],
        [100, 0],
        [100, barBottom],
        [100 - sideInset, barBottom],
        [100 - sideInset, 100],
        [sideInset, 100],
        [sideInset, barBottom],
        [0, barBottom],
      ];
    }
    default:
      return [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ];
  }
}

export function createAreaSection(
  index: number,
  overrides?: Partial<AreaSection>,
): AreaSection {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letter = letters[index % letters.length] ?? String(index + 1);
  const colors: SectionColor[] = [
    'indigo',
    'emerald',
    'amber',
    'sky',
    'violet',
    'rose',
  ];
  const color = overrides?.color ?? colors[index % colors.length] ?? 'indigo';
  const x = Math.max(0, Math.min(90, Math.round((overrides?.x ?? 4 + (index % 3) * 32) * 10) / 10));
  const y = Math.max(0, Math.min(90, Math.round((overrides?.y ?? 6 + Math.floor(index / 3) * 44) * 10) / 10));
  const width = Math.max(10, Math.min(100 - x, Math.round((overrides?.width ?? 28) * 10) / 10));
  const height = Math.max(10, Math.min(100 - y, Math.round((overrides?.height ?? 42) * 10) / 10));
  return {
    id:
      overrides?.id ??
      `sec_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    label: (overrides?.label ?? `Section ${letter}`).slice(0, 28),
    color,
    x,
    y,
    width,
    height,
  };
}

export function createSectionPresetABC(
  config?: AreaLayoutConfig,
): AreaSection[] {
  const shape = config?.shape ?? 'rect';
  const cutX = Math.max(30, Math.min(70, Math.round(config?.cutX ?? 50)));
  const cutY = Math.max(30, Math.min(70, Math.round(config?.cutY ?? 50)));
  const ts = Date.now();

  if (shape === 'l-br') {
    return [
      createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 2, y: 3, width: cutX - 3, height: cutY - 5 }),
      createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: cutX + 1, y: 3, width: 97 - cutX, height: cutY - 5 }),
      createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: 2, y: cutY + 2, width: cutX - 3, height: 95 - cutY }),
    ];
  }
  if (shape === 'l-bl') {
    return [
      createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 2, y: 3, width: 97 - cutX, height: cutY - 5 }),
      createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: 100 - cutX + 1, y: 3, width: cutX - 3, height: cutY - 5 }),
      createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: 100 - cutX + 1, y: cutY + 2, width: cutX - 3, height: 95 - cutY }),
    ];
  }
  if (shape === 'l-tr') {
    const topH = 100 - cutY;
    return [
      createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 2, y: 3, width: cutX - 3, height: topH - 5 }),
      createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: 2, y: topH + 1, width: cutX - 3, height: cutY - 4 }),
      createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: cutX + 1, y: topH + 1, width: 97 - cutX, height: cutY - 4 }),
    ];
  }
  if (shape === 'l-tl') {
    const topH = 100 - cutY;
    return [
      createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 100 - cutX + 1, y: 3, width: cutX - 3, height: topH - 5 }),
      createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: 2, y: topH + 1, width: 97 - cutX, height: cutY - 4 }),
      createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: 100 - cutX + 1, y: topH + 1, width: cutX - 3, height: cutY - 4 }),
    ];
  }
  if (shape === 'u-shape') {
    const legW = Math.max(20, Math.min(38, Math.round(cutX * 0.6)));
    const innerTop = Math.max(38, Math.min(75, cutY));
    return [
      createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 2, y: 3, width: legW - 4, height: innerTop - 3 }),
      createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: 2, y: innerTop + 2, width: 96, height: 95 - innerTop }),
      createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: 100 - legW + 2, y: 3, width: legW - 4, height: innerTop - 3 }),
    ];
  }
  if (shape === 't-shape') {
    const sideInset = Math.max(15, Math.min(35, Math.round(cutX * 0.55)));
    const barBottom = Math.max(30, Math.min(65, cutY));
    return [
      createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 2, y: 3, width: 47, height: barBottom - 5 }),
      createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: 51, y: 3, width: 47, height: barBottom - 5 }),
      createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: sideInset + 2, y: barBottom + 2, width: 100 - sideInset * 2 - 4, height: 95 - barBottom }),
    ];
  }

  return [
    createAreaSection(0, { id: `sec_a_${ts}`, label: 'Section A', color: 'indigo', x: 2, y: 4, width: 30, height: 92 }),
    createAreaSection(1, { id: `sec_b_${ts}`, label: 'Section B', color: 'emerald', x: 35, y: 4, width: 30, height: 92 }),
    createAreaSection(2, { id: `sec_c_${ts}`, label: 'Section C', color: 'amber', x: 68, y: 4, width: 30, height: 92 }),
  ];
}

export function createSmokingNonSmokingSections(): AreaSection[] {
  const ts = Date.now();
  return [
    createAreaSection(0, {
      id: `sec_nonsmoking_${ts}`,
      label: 'Non Smoking Area',
      color: 'emerald',
      x: 2,
      y: 4,
      width: 47,
      height: 92,
    }),
    createAreaSection(1, {
      id: `sec_smoking_${ts}`,
      label: 'Smoking Area',
      color: 'amber',
      x: 51,
      y: 4,
      width: 47,
      height: 92,
    }),
  ];
}

export function sanitizeAreaLayouts(
  raw: unknown,
): Partial<Record<TableArea, AreaLayoutConfig>> {
  const out: Partial<Record<TableArea, AreaLayoutConfig>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const areaName of TABLE_AREA_OPTIONS) {
    const entry = obj[areaName];
    if (!entry || typeof entry !== 'object') continue;
    const rawLayout = entry as Partial<AreaLayoutConfig>;
    const shape = normalizeAreaRoomShape(rawLayout.shape);
    const cutX = Math.max(30, Math.min(70, Math.round(Number(rawLayout.cutX) || 50)));
    const cutY = Math.max(30, Math.min(70, Math.round(Number(rawLayout.cutY) || 50)));
    const sections: AreaSection[] = [];
    const seen = new Set<string>();
    if (Array.isArray(rawLayout.sections)) {
      rawLayout.sections.forEach((sec, idx) => {
        if (!sec || typeof sec !== 'object') return;
        const s = sec as Partial<AreaSection>;
        const id =
          typeof s.id === 'string' && s.id.trim()
            ? s.id.trim()
            : `sec_${areaName}_${idx}`;
        if (seen.has(id)) return;
        seen.add(id);
        const x = Math.max(0, Math.min(90, Math.round((Number(s.x) || 0) * 10) / 10));
        const y = Math.max(0, Math.min(90, Math.round((Number(s.y) || 0) * 10) / 10));
        const width = Math.max(
          10,
          Math.min(100 - x, Math.round((Number(s.width) || 30) * 10) / 10),
        );
        const height = Math.max(
          10,
          Math.min(100 - y, Math.round((Number(s.height) || 40) * 10) / 10),
        );
        sections.push({
          id,
          label:
            typeof s.label === 'string' && s.label.trim()
              ? s.label.trim().slice(0, 28)
              : `Section ${idx + 1}`,
          color: normalizeSectionColor(s.color),
          x,
          y,
          width,
          height,
        });
      });
    }
    const canvasHeight =
      rawLayout.canvasHeight !== undefined
        ? clampCanvasHeight(rawLayout.canvasHeight)
        : undefined;
    out[areaName] = {
      shape,
      cutX,
      cutY,
      ...(canvasHeight !== undefined ? { canvasHeight } : {}),
      sections,
    };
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
  const size = normalizeTableSize(saved?.size);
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
    ...(size !== undefined ? { size } : {}),
  };
}

export function hasCustomFloorLayout(payload: TableCapacityPayload): boolean {
  if (payload.elements && payload.elements.length > 0) return true;
  if (payload.areaLayouts) {
    const hasAreaCustomization = Object.values(payload.areaLayouts).some(
      (l) => l && (l.shape !== 'rect' || l.sections.length > 0),
    );
    if (hasAreaCustomization) return true;
  }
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

  for (const tableName of getAllOutletTables(payload)) {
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
    areaLayouts: {},
    customTables: [],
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
        const size = normalizeTableSize(rawCfg.size);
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
          ...(size !== undefined ? { size } : {}),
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
      areaLayouts: sanitizeAreaLayouts(parsed.areaLayouts),
      customTables: sanitizeCustomTables(parsed.customTables),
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
  areaLayouts?: Partial<Record<TableArea, AreaLayoutConfig>>,
  customTables?: string[],
): TableCapacityPayload {
  const cleanOutlet = outlet.trim();
  const cleanCustomTables = sanitizeCustomTables(customTables);
  const allTables =
    cleanCustomTables.length > 0
      ? [...VALID_RESERVASI_TABLES, ...cleanCustomTables]
      : VALID_RESERVASI_TABLES;
  const cleanCaps: Record<string, number> = {};
  const cleanConfigs: Record<string, TableConfig> = {};

  for (const tableName of allTables) {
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
    const size = normalizeTableSize(cfg?.size);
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
        ...(size !== undefined ? { size } : {}),
      };
    }
  }

  const activeUser = getActiveSessionUser();
  const payload: TableCapacityPayload = {
    outlet: cleanOutlet,
    capacities: cleanCaps,
    configs: cleanConfigs,
    elements: sanitizeFloorElements(elements),
    areaLayouts: sanitizeAreaLayouts(areaLayouts),
    ...(cleanCustomTables.length > 0 ? { customTables: cleanCustomTables } : {}),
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

export function addCustomTableToOutlet(
  outlet: string,
  rawName: string,
  options?: {
    capacity?: number;
    shape?: TableShape;
    size?: TableSize;
    area?: TableArea;
    shapeConfigured?: boolean;
  },
): {
  payload: TableCapacityPayload;
  addedName: string | null;
  error?: string;
} {
  const cleanOutlet = outlet.trim();
  const current = loadTableCapacity(cleanOutlet);
  const allExisting = getAllOutletTables(current);
  const suggested = getNextSuggestedTableName(allExisting);
  const trimmed = rawName.trim().slice(0, 24) || suggested;
  if (allExisting.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
    return {
      payload: current,
      addedName: null,
      error: `Nomor meja "${trimmed}" sudah ada.`,
    };
  }
  const existingCustom = sanitizeCustomTables(current.customTables);
  const nextCustom = [...existingCustom, trimmed];
  const nextCaps: Record<string, number> = { ...current.capacities };
  const nextConfigs: Record<string, TableConfig> = { ...(current.configs ?? {}) };
  const capNum = Math.max(1, Math.round(Number(options?.capacity) || 4));
  const shape: TableShape = options?.shape ?? 'square';
  const area: TableArea = options?.area ?? 'Lantai 1';
  const size: TableSize = options?.size ?? 'sm';
  const offsetIdx = existingCustom.length % 6;
  nextCaps[trimmed] = capNum;
  nextConfigs[trimmed] = {
    capacity: capNum,
    shape,
    area,
    size,
    shapeConfigured: options?.shapeConfigured ?? true,
    enabled: true,
    x: 42 + offsetIdx * 4,
    y: 44 + (offsetIdx % 3) * 6,
  };
  const saved = saveTableCapacity(
    cleanOutlet,
    nextCaps,
    nextConfigs,
    current.elements,
    current.areaLayouts,
    nextCustom,
  );
  return { payload: saved, addedName: trimmed };
}
