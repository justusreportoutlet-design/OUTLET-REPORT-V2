import { useId, useRef, useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  GripHorizontal,
  MapPin,
  Maximize2,
  Minimize2,
  Monitor,
  Move,
  RotateCw,
} from 'lucide-react';
import {
  AREA_ROOM_SHAPE_OPTIONS,
  clampCanvasHeight,
  clampCoord,
  clampElementCoord,
  getAreaRoomPolygon,
  getDefaultTablePosition,
  getFloorElementMeta,
  type AreaLayoutConfig,
  type AreaSection,
  type FloorElement,
  type SectionColor,
  type TableArea,
  type TableShape,
  type TableSize,
} from '../utils/tableCapacity';
import { TableShapeIcon } from './TableShapeIcon';

export interface FloorPlanTableItem {
  name: string;
  capacity: number;
  shape: TableShape;
  sofaSeats?: number;
  chairSeats?: number;
  rotation?: number;
  size?: TableSize;
  x?: number;
  y?: number;
  isSelected?: boolean;
  isBlocked?: boolean;
  isLocked?: boolean;
  statusLabel?: string;
  titleText?: string;
  /** Optional custom card classes when table is not selected (used for Lunch/Dinner/Merge color distinction) */
  customCardCls?: string;
  /** Optional separate badges for Lunch / Dinner / Other reservations on this table */
  slotBadges?: Array<{
    slot: 'L' | 'D' | 'O';
    label: string;
    isMerged?: boolean;
  }>;
}

interface TableFloorPlanProps {
  area: TableArea;
  tables: FloorPlanTableItem[];
  elements?: FloorElement[];
  areaLayout?: AreaLayoutConfig;
  editable?: boolean;
  snapToGrid?: boolean;
  activeTableName?: string | null;
  activeElementId?: string | null;
  activeSectionId?: string | null;
  onMoveTable?: (tableName: string, x: number, y: number) => void;
  onRotateTable?: (tableName: string, rotation: number) => void;
  onMoveElement?: (elementId: string, x: number, y: number) => void;
  onUpdateElement?: (elementId: string, patch: Partial<FloorElement>) => void;
  onUpdateSection?: (sectionId: string, patch: Partial<AreaSection>) => void;
  onResizeCanvas?: (height: number) => void;
  onSelectTable?: (tableName: string) => void;
  onActiveTableChange?: (tableName: string | null) => void;
  onActiveElementChange?: (elementId: string | null) => void;
  onActiveSectionChange?: (sectionId: string | null) => void;
}

type DragAction =
  | { kind: 'table'; id: string }
  | {
      kind: 'table-rotate';
      id: string;
      centerX: number;
      centerY: number;
      startRot: number;
    }
  | { kind: 'element'; id: string }
  | {
      kind: 'station-resize';
      id: string;
      axis: 'width' | 'height';
      side: 'start' | 'end';
      fixedX: number;
      fixedY: number;
      rotationRad: number;
      origWidth: number;
      origHeight: number;
    }
  | {
      kind: 'line-end';
      id: string;
      fixedX: number;
      fixedY: number;
      side: 'start' | 'end';
    }
  | {
      kind: 'line-curve';
      id: string;
      which: 'start' | 'end';
      centerX: number;
      centerY: number;
      rotationRad: number;
    }
  | {
      kind: 'section-move';
      id: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      width: number;
      height: number;
    }
  | {
      kind: 'section-resize';
      id: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origWidth: number;
      origHeight: number;
    }
  | {
      kind: 'canvas-resize';
      startClientY: number;
      origHeight: number;
    };

const SECTION_STYLE_MAP: Record<
  SectionColor,
  { fill: string; border: string; badge: string; dot: string }
> = {
  indigo: {
    fill: 'bg-indigo-500/[0.07]',
    border: 'border-indigo-400/80',
    badge: 'bg-[#1E2A8A] text-white',
    dot: 'bg-indigo-500',
  },
  emerald: {
    fill: 'bg-emerald-500/[0.08]',
    border: 'border-emerald-500/80',
    badge: 'bg-emerald-700 text-white',
    dot: 'bg-emerald-500',
  },
  amber: {
    fill: 'bg-amber-400/[0.11]',
    border: 'border-amber-500/80',
    badge: 'bg-amber-600 text-white',
    dot: 'bg-amber-500',
  },
  sky: {
    fill: 'bg-sky-500/[0.08]',
    border: 'border-sky-500/80',
    badge: 'bg-sky-700 text-white',
    dot: 'bg-sky-500',
  },
  violet: {
    fill: 'bg-violet-500/[0.08]',
    border: 'border-violet-500/80',
    badge: 'bg-violet-700 text-white',
    dot: 'bg-violet-500',
  },
  rose: {
    fill: 'bg-rose-500/[0.08]',
    border: 'border-rose-400/80',
    badge: 'bg-rose-700 text-white',
    dot: 'bg-rose-500',
  },
};

function PlantGraphic({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      style={{ width: size, height: size }}
      aria-hidden="true"
      className="pointer-events-none overflow-visible"
    >
      {/* 3D Floor Shadow */}
      <ellipse cx="34" cy="39" rx="22" ry="18" fill="rgba(15,23,42,0.22)" />
      {/* Terracotta pot rim depth */}
      <circle cx="32" cy="35" r="19" fill="#92400E" />
      <circle cx="32" cy="32" r="19" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="15.5" fill="#451A03" />
      {/* Layered 3D foliage */}
      <ellipse cx="32" cy="14" rx="7" ry="12" fill="#16A34A" />
      <ellipse cx="32" cy="50" rx="7" ry="11" fill="#15803D" />
      <ellipse cx="14" cy="32" rx="11" ry="7" fill="#15803D" />
      <ellipse cx="50" cy="32" rx="12" ry="7" fill="#22C55E" />
      <ellipse cx="19" cy="19" rx="7" ry="10.5" transform="rotate(-45 19 19)" fill="#4ADE80" />
      <ellipse cx="45" cy="19" rx="7" ry="10.5" transform="rotate(45 45 19)" fill="#4ADE80" />
      <ellipse cx="19" cy="45" rx="7" ry="10" transform="rotate(45 19 45)" fill="#166534" />
      <ellipse cx="45" cy="45" rx="7" ry="10" transform="rotate(-45 45 45)" fill="#166534" />
      <circle cx="30" cy="30" r="6.5" fill="#86EFAC" opacity="0.65" />
      <circle cx="32" cy="32" r="4.5" fill="#B45309" stroke="#FEF3C7" strokeWidth="1.2" />
    </svg>
  );
}

export function TableFloorPlan({
  area,
  tables,
  elements = [],
  areaLayout,
  editable = false,
  snapToGrid = true,
  activeTableName = null,
  activeElementId = null,
  activeSectionId = null,
  onMoveTable,
  onRotateTable,
  onMoveElement,
  onUpdateElement,
  onUpdateSection,
  onResizeCanvas,
  onSelectTable,
  onActiveTableChange,
  onActiveElementChange,
  onActiveSectionChange,
}: TableFloorPlanProps) {
  const uid = useId().replace(/:/g, '');
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [draggingTarget, setDraggingTarget] = useState<DragAction | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const dragMovedRef = useRef(false);
  const startPointerRef = useRef<{ x: number; y: number } | null>(null);

  const roomShape = areaLayout?.shape ?? 'rect';
  const isCustomRoomShape = roomShape !== 'rect';
  const canvasHeight = clampCanvasHeight(areaLayout?.canvasHeight);
  const sections = areaLayout?.sections ?? [];
  const polygonPoints = getAreaRoomPolygon(areaLayout);
  const polygonStr = polygonPoints.map(([x, y]) => `${x},${y}`).join(' ');
  const shapeMeta =
    AREA_ROOM_SHAPE_OPTIONS.find((o) => o.value === roomShape) ??
    AREA_ROOM_SHAPE_OPTIONS[0];

  const areaAccent =
    area === 'Area Smoking'
      ? 'border-orange-200 bg-orange-50/70 text-orange-900'
      : area === 'Lantai 2'
        ? 'border-indigo-200 bg-indigo-50/80 text-indigo-900'
        : 'border-emerald-200 bg-emerald-50/70 text-emerald-900';

  const computePercent = (
    clientX: number,
    clientY: number,
    isElement: boolean,
  ) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    let rawX = ((clientX - rect.left) / rect.width) * 100;
    let rawY = ((clientY - rect.top) / rect.height) * 100;
    if (snapToGrid) {
      rawX = Math.round(rawX / 2.5) * 2.5;
      rawY = Math.round(rawY / 2.5) * 2.5;
    }
    return {
      x: isElement ? clampElementCoord(rawX) : clampCoord(rawX),
      y: isElement ? clampElementCoord(rawY) : clampCoord(rawY),
    };
  };

  const activateTable = (id: string | null) => {
    onActiveElementChange?.(null);
    onActiveSectionChange?.(null);
    onActiveTableChange?.(id);
  };

  const activateElement = (id: string | null) => {
    onActiveTableChange?.(null);
    onActiveSectionChange?.(null);
    onActiveElementChange?.(id);
  };

  const activateSection = (id: string | null) => {
    onActiveTableChange?.(null);
    onActiveElementChange?.(null);
    onActiveSectionChange?.(id);
  };

  const handlePointerDown = (
    e: React.PointerEvent<Element>,
    kind: 'table' | 'element',
    id: string,
  ) => {
    e.stopPropagation();
    if (kind === 'table') {
      activateTable(id);
    } else {
      activateElement(id);
    }
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({ kind, id });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLineEndPointerDown = (
    e: React.PointerEvent<Element>,
    el: FloorElement,
    side: 'start' | 'end',
  ) => {
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const meta = getFloorElementMeta(el.type);
    const len = el.width ?? meta.defaultWidth;
    const rad = ((el.rotation ?? 0) * Math.PI) / 180;
    const cx = rect.left + (el.x / 100) * rect.width;
    const cy = rect.top + (el.y / 100) * rect.height;
    const half = len / 2;
    const dx = Math.cos(rad) * half;
    const dy = Math.sin(rad) * half;
    const fixedX = side === 'end' ? cx - dx : cx + dx;
    const fixedY = side === 'end' ? cy - dy : cy + dy;

    activateElement(el.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'line-end',
      id: el.id,
      fixedX,
      fixedY,
      side,
    });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLineCurvePointerDown = (
    e: React.PointerEvent<Element>,
    el: FloorElement,
    which: 'start' | 'end',
  ) => {
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + (el.x / 100) * rect.width;
    const cy = rect.top + (el.y / 100) * rect.height;
    const rad = ((el.rotation ?? 0) * Math.PI) / 180;

    activateElement(el.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'line-curve',
      id: el.id,
      which,
      centerX: cx,
      centerY: cy,
      rotationRad: rad,
    });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleStationResizePointerDown = (
    e: React.PointerEvent<Element>,
    el: FloorElement,
    axis: 'width' | 'height',
    side: 'start' | 'end',
  ) => {
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const meta = getFloorElementMeta(el.type);
    const w = el.width ?? meta.defaultWidth;
    const h = el.height ?? meta.defaultHeight;
    const rad = ((el.rotation ?? 0) * Math.PI) / 180;
    const cx = rect.left + (el.x / 100) * rect.width;
    const cy = rect.top + (el.y / 100) * rect.height;

    let fixedX = cx;
    let fixedY = cy;
    if (axis === 'width') {
      const dx = Math.cos(rad) * (w / 2);
      const dy = Math.sin(rad) * (w / 2);
      fixedX = side === 'end' ? cx - dx : cx + dx;
      fixedY = side === 'end' ? cy - dy : cy + dy;
    } else {
      const dx = -Math.sin(rad) * (h / 2);
      const dy = Math.cos(rad) * (h / 2);
      fixedX = side === 'end' ? cx - dx : cx + dx;
      fixedY = side === 'end' ? cy - dy : cy + dy;
    }

    activateElement(el.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'station-resize',
      id: el.id,
      axis,
      side,
      fixedX,
      fixedY,
      rotationRad: rad,
      origWidth: w,
      origHeight: h,
    });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleSectionMovePointerDown = (
    e: React.PointerEvent<Element>,
    sec: AreaSection,
  ) => {
    e.stopPropagation();
    activateSection(sec.id);
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'section-move',
      id: sec.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: sec.x,
      origY: sec.y,
      width: sec.width,
      height: sec.height,
    });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleSectionResizePointerDown = (
    e: React.PointerEvent<Element>,
    sec: AreaSection,
  ) => {
    e.stopPropagation();
    activateSection(sec.id);
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'section-resize',
      id: sec.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: sec.x,
      origY: sec.y,
      origWidth: sec.width,
      origHeight: sec.height,
    });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleTableRotatePointerDown = (
    e: React.PointerEvent<Element>,
    tbl: FloorPlanTableItem,
    fallbackX: number,
    fallbackY: number,
  ) => {
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const posX = tbl.x ?? fallbackX;
    const posY = tbl.y ?? fallbackY;
    const centerX = rect.left + (posX / 100) * rect.width;
    const centerY = rect.top + (posY / 100) * rect.height;

    activateTable(tbl.name);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'table-rotate',
      id: tbl.name,
      centerX,
      centerY,
      startRot: tbl.rotation ?? 0,
    });
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<Element>) => {
    if (!editable || !draggingTarget) return;
    if (startPointerRef.current) {
      const dist = Math.hypot(
        e.clientX - startPointerRef.current.x,
        e.clientY - startPointerRef.current.y,
      );
      if (dist > 3) dragMovedRef.current = true;
    }

    if (draggingTarget.kind === 'table') {
      const pos = computePercent(e.clientX, e.clientY, false);
      if (pos) onMoveTable?.(draggingTarget.id, pos.x, pos.y);
      return;
    }

    if (draggingTarget.kind === 'element') {
      const pos = computePercent(e.clientX, e.clientY, true);
      if (pos) onMoveElement?.(draggingTarget.id, pos.x, pos.y);
      return;
    }

    if (draggingTarget.kind === 'table-rotate') {
      const rawDeg =
        (Math.atan2(
          e.clientY - draggingTarget.centerY,
          e.clientX - draggingTarget.centerX,
        ) *
          180) /
          Math.PI +
        90;
      const normalized = ((Math.round(rawDeg) % 360) + 360) % 360;
      const nextDeg = snapToGrid
        ? (Math.round(normalized / 15) * 15) % 360
        : normalized;
      onRotateTable?.(draggingTarget.id, nextDeg);
      return;
    }

    if (draggingTarget.kind === 'line-end') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const vx =
        draggingTarget.side === 'end'
          ? e.clientX - draggingTarget.fixedX
          : draggingTarget.fixedX - e.clientX;
      const vy =
        draggingTarget.side === 'end'
          ? e.clientY - draggingTarget.fixedY
          : draggingTarget.fixedY - e.clientY;
      const len = Math.max(24, Math.min(1000, Math.round(Math.hypot(vx, vy))));
      let deg = ((Math.atan2(vy, vx) * 180) / Math.PI + 360) % 360;
      if (snapToGrid) {
        // Gentle magnetic snap only when very close to cardinal axes; otherwise smooth free angle
        const cardinals = [0, 90, 180, 270, 360];
        const near = cardinals.find((c) => Math.abs(deg - c) <= 2.5);
        deg = near !== undefined ? near % 360 : Math.round(deg) % 360;
      } else {
        deg = Math.round(deg) % 360;
      }
      const midX = (draggingTarget.fixedX + e.clientX) / 2;
      const midY = (draggingTarget.fixedY + e.clientY) / 2;
      const pctX = clampElementCoord(((midX - rect.left) / rect.width) * 100);
      const pctY = clampElementCoord(((midY - rect.top) / rect.height) * 100);
      onUpdateElement?.(draggingTarget.id, {
        x: pctX,
        y: pctY,
        width: len,
        rotation: deg,
      });
      return;
    }

    if (draggingTarget.kind === 'line-curve') {
      const el = elements.find((item) => item.id === draggingTarget.id);
      const lineLen = el?.width ?? getFloorElementMeta('line').defaultWidth;
      const dx = e.clientX - draggingTarget.centerX;
      const dy = e.clientY - draggingTarget.centerY;
      const cosR = Math.cos(draggingTarget.rotationRad);
      const sinR = Math.sin(draggingTarget.rotationRad);
      const localX = dx * cosR + dy * sinR;
      const localY = -dx * sinR + dy * cosR;
      let nextY = Math.max(-300, Math.min(300, Math.round(localY)));
      if (Math.abs(nextY) <= 5) nextY = 0;

      const curStart = el?.curveStart ?? el?.curve ?? 0;
      const curEnd = el?.curveEnd ?? el?.curve ?? 0;
      if (draggingTarget.which === 'start') {
        let nextX = Math.max(
          -360,
          Math.min(360, Math.round(localX + lineLen * 0.22)),
        );
        if (Math.abs(nextX) <= 5) nextX = 0;
        onUpdateElement?.(draggingTarget.id, {
          curveStart: nextY,
          curveStartX: nextX,
          curve: Math.round((nextY + curEnd) / 2),
        });
      } else {
        let nextX = Math.max(
          -360,
          Math.min(360, Math.round(localX - lineLen * 0.22)),
        );
        if (Math.abs(nextX) <= 5) nextX = 0;
        onUpdateElement?.(draggingTarget.id, {
          curveEnd: nextY,
          curveEndX: nextX,
          curve: Math.round((curStart + nextY) / 2),
        });
      }
      return;
    }

    if (draggingTarget.kind === 'station-resize') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const cosR = Math.cos(draggingTarget.rotationRad);
      const sinR = Math.sin(draggingTarget.rotationRad);
      const dx = e.clientX - draggingTarget.fixedX;
      const dy = e.clientY - draggingTarget.fixedY;

      if (draggingTarget.axis === 'width') {
        const rawProj =
          draggingTarget.side === 'end'
            ? dx * cosR + dy * sinR
            : -(dx * cosR + dy * sinR);
        const nextW = Math.max(52, Math.min(480, Math.round(rawProj)));
        const sign = draggingTarget.side === 'end' ? 1 : -1;
        const cx = draggingTarget.fixedX + cosR * (nextW / 2) * sign;
        const cy = draggingTarget.fixedY + sinR * (nextW / 2) * sign;
        onUpdateElement?.(draggingTarget.id, {
          width: nextW,
          x: clampElementCoord(((cx - rect.left) / rect.width) * 100),
          y: clampElementCoord(((cy - rect.top) / rect.height) * 100),
        });
      } else {
        const normalX = -sinR;
        const normalY = cosR;
        const rawProj =
          draggingTarget.side === 'end'
            ? dx * normalX + dy * normalY
            : -(dx * normalX + dy * normalY);
        const nextH = Math.max(26, Math.min(140, Math.round(rawProj)));
        const sign = draggingTarget.side === 'end' ? 1 : -1;
        const cx = draggingTarget.fixedX + normalX * (nextH / 2) * sign;
        const cy = draggingTarget.fixedY + normalY * (nextH / 2) * sign;
        onUpdateElement?.(draggingTarget.id, {
          height: nextH,
          x: clampElementCoord(((cx - rect.left) / rect.width) * 100),
          y: clampElementCoord(((cy - rect.top) / rect.height) * 100),
        });
      }
      return;
    }

    if (draggingTarget.kind === 'section-move') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const dxPct = ((e.clientX - draggingTarget.startClientX) / rect.width) * 100;
      const dyPct = ((e.clientY - draggingTarget.startClientY) / rect.height) * 100;
      let nextX = draggingTarget.origX + dxPct;
      let nextY = draggingTarget.origY + dyPct;
      if (snapToGrid) {
        nextX = Math.round(nextX / 1) * 1;
        nextY = Math.round(nextY / 1) * 1;
      }
      nextX = Math.max(0, Math.min(100 - draggingTarget.width, Math.round(nextX * 10) / 10));
      nextY = Math.max(0, Math.min(100 - draggingTarget.height, Math.round(nextY * 10) / 10));
      onUpdateSection?.(draggingTarget.id, { x: nextX, y: nextY });
      return;
    }

    if (draggingTarget.kind === 'section-resize') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const dxPct = ((e.clientX - draggingTarget.startClientX) / rect.width) * 100;
      const dyPct = ((e.clientY - draggingTarget.startClientY) / rect.height) * 100;
      let nextW = draggingTarget.origWidth + dxPct;
      let nextH = draggingTarget.origHeight + dyPct;
      if (snapToGrid) {
        nextW = Math.round(nextW / 1) * 1;
        nextH = Math.round(nextH / 1) * 1;
      }
      nextW = Math.max(10, Math.min(100 - draggingTarget.origX, Math.round(nextW * 10) / 10));
      nextH = Math.max(10, Math.min(100 - draggingTarget.origY, Math.round(nextH * 10) / 10));
      onUpdateSection?.(draggingTarget.id, { width: nextW, height: nextH });
      return;
    }

    if (draggingTarget.kind === 'canvas-resize') {
      const dy = e.clientY - draggingTarget.startClientY;
      const rawH = draggingTarget.origHeight + dy;
      const snappedH = snapToGrid ? Math.round(rawH / 20) * 20 : rawH;
      onResizeCanvas?.(clampCanvasHeight(snappedH));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<Element>) => {
    if (!editable) return;
    if (draggingTarget?.kind === 'table-rotate' && !dragMovedRef.current) {
      const next = (draggingTarget.startRot + 45) % 360;
      onRotateTable?.(draggingTarget.id, next);
    }
    if (draggingTarget?.kind === 'line-curve' && !dragMovedRef.current) {
      const el = elements.find((item) => item.id === draggingTarget.id);
      if (el) {
        const curStart = el.curveStart ?? el.curve ?? 0;
        const curEnd = el.curveEnd ?? el.curve ?? 0;
        const curStartX = el.curveStartX ?? 0;
        const curEndX = el.curveEndX ?? 0;
        if (draggingTarget.which === 'start') {
          const isStraight = curStart === 0 && curStartX === 0;
          const next = isStraight ? 45 : 0;
          onUpdateElement?.(el.id, {
            curveStart: next,
            curveStartX: 0,
            curve: Math.round((next + curEnd) / 2),
          });
        } else {
          const isStraight = curEnd === 0 && curEndX === 0;
          const next = isStraight ? 45 : 0;
          onUpdateElement?.(el.id, {
            curveEnd: next,
            curveEndX: 0,
            curve: Math.round((curStart + next) / 2),
          });
        }
      }
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }
    setDraggingTarget(null);
    startPointerRef.current = null;
  };

  const totalSeats = tables.reduce((s, t) => s + (t.capacity || 0), 0);

  return (
    <div
      className={
        isExpanded
          ? 'fixed inset-0 z-50 flex flex-col overflow-auto bg-slate-900/60 p-2 backdrop-blur-xs sm:p-4'
          : ''
      }
    >
      <div
        className={`rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-xs sm:p-3 ${
          isExpanded ? 'mx-auto my-auto flex max-h-[96vh] w-full max-w-[1680px] flex-col overflow-hidden shadow-2xl' : ''
        }`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${areaAccent}`}
            >
              <MapPin className="h-3 w-3 shrink-0" />
              <span>{area}</span>
            </span>
            {isCustomRoomShape && (
              <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                {shapeMeta.label}
              </span>
            )}
            <span className="text-[11px] font-semibold text-slate-500">
              {tables.length} meja ·{' '}
              <strong className="font-mono text-slate-800">{totalSeats} pax</strong>
              {elements.length > 0 ? ` · ${elements.length} elemen` : ''}
              {sections.length > 0 ? ` · ${sections.length} section` : ''}
            </span>
            {sections.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {sections.map((sec) => {
                  const st = SECTION_STYLE_MAP[sec.color];
                  return (
                    <span
                      key={`badge-${sec.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-700"
                    >
                      <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                      {sec.label}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {editable && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3B5BDB]">
                <Move className="h-3.5 w-3.5" />
                <span>Tarik ujung garis, panjangkan Checker &amp; atur section</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] transition-colors hover:bg-[#1E2A8A] hover:text-white"
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>Tutup Layar Penuh</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Perluas Denah</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Responsive 3D Blueprint Floor Plan Canvas (consistent min-w so lines/tables never drift) */}
        <div className={`overflow-x-auto pb-1 ${isExpanded ? 'flex-1 overflow-y-auto' : ''}`}>
          <div
            ref={canvasRef}
            className={`relative mx-auto w-full min-w-[1040px] rounded-2xl border-2 select-none ${
              isCustomRoomShape
                ? 'border-slate-300 bg-[#DCE3EC]'
                : 'border-slate-300/90 bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0]/70 shadow-[inset_0_4px_14px_rgba(15,23,42,0.08)]'
            }`}
          style={
            isCustomRoomShape
              ? {
                  height: `${canvasHeight}px`,
                  minHeight: `${canvasHeight}px`,
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, rgba(148,163,184,0.16) 0px, rgba(148,163,184,0.16) 2px, transparent 2px, transparent 10px)',
                }
              : {
                  height: `${canvasHeight}px`,
                  minHeight: `${canvasHeight}px`,
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.16) 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                }
          }
        >
          {/* Custom Shaped 3D Room Floor Slab (Letter L / U / T) */}
          {isCustomRoomShape && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible rounded-xl"
            >
              <defs>
                <linearGradient id={`slab-${uid}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#F8FAFC" />
                  <stop offset="55%" stopColor="#F1F5F9" />
                  <stop offset="100%" stopColor="#E2E8F0" />
                </linearGradient>
                <pattern
                  id={`grid-${uid}`}
                  width="6"
                  height="8"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 6 0 L 0 0 0 8"
                    fill="none"
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth="0.25"
                  />
                </pattern>
                <clipPath id={`clip-${uid}`}>
                  <polygon points={polygonStr} />
                </clipPath>
              </defs>
              {/* Soft outer 3D wall drop shadow */}
              <polygon
                points={polygonStr}
                fill="rgba(15,23,42,0.14)"
                transform="translate(0.7, 1.1)"
              />
              {/* Room floor slab */}
              <polygon points={polygonStr} fill={`url(#slab-${uid})`} />
              {/* Tile grid clipped inside room walls */}
              <rect
                x="0"
                y="0"
                width="100"
                height="100"
                fill={`url(#grid-${uid})`}
                clipPath={`url(#clip-${uid})`}
              />
              {/* Outer 3D structural wall border */}
              <polygon
                points={polygonStr}
                fill="none"
                stroke="#334155"
                strokeWidth="0.95"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              <polygon
                points={polygonStr}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2.4"
                strokeOpacity="0.25"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}

          {/* Layer 0: Area Section Zones (Section A, B, C, ...) */}
          {sections.map((sec) => {
            const st = SECTION_STYLE_MAP[sec.color];
            const isSecActive = activeSectionId === sec.id;
            const isSecDragging =
              (draggingTarget?.kind === 'section-move' ||
                draggingTarget?.kind === 'section-resize') &&
              draggingTarget.id === sec.id;
            return (
              <div
                key={sec.id}
                style={{
                  left: `${sec.x}%`,
                  top: `${sec.y}%`,
                  width: `${sec.width}%`,
                  height: `${sec.height}%`,
                }}
                className={`pointer-events-none absolute rounded-xl border-2 border-dashed transition-shadow ${st.fill} ${st.border} ${
                  isSecActive && editable
                    ? 'z-[3] ring-2 ring-[#6C3BFF]/45 shadow-md'
                    : isSecDragging
                      ? 'z-[4]'
                      : 'z-[1]'
                }`}
              >
                {/* Section Corner Label (draggable in edit mode without blocking tables inside) */}
                {editable ? (
                  <button
                    type="button"
                    title={`Geser ${sec.label} atau klik untuk ubah nama/warna`}
                    onPointerDown={(e) => handleSectionMovePointerDown(e, sec)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className={`pointer-events-auto absolute top-1.5 left-1.5 inline-flex cursor-grab items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black tracking-wide uppercase shadow-sm touch-none active:cursor-grabbing ${st.badge}`}
                  >
                    <Move className="h-2.5 w-2.5 opacity-80" />
                    <span>{sec.label}</span>
                  </button>
                ) : (
                  <span
                    className={`pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-black tracking-wide uppercase shadow-xs opacity-90 ${st.badge}`}
                  >
                    {sec.label}
                  </span>
                )}

                {/* Bottom-right corner resize handle for Section A/B/C */}
                {editable && (
                  <button
                    type="button"
                    aria-label={`Ubah ukuran ${sec.label}`}
                    title={`Tarik sudut untuk mengubah luas ${sec.label}`}
                    onPointerDown={(e) => handleSectionResizePointerDown(e, sec)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className={`pointer-events-auto absolute -right-1.5 -bottom-1.5 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-md border-2 border-white shadow-md touch-none transition-transform hover:scale-110 ${st.badge}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-xs bg-white" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Layer 1: Lines (straight or curved SVG with ALWAYS-accessible endpoint handles) */}
          {elements
            .filter((el) => el.type === 'line')
            .map((el) => {
              const meta = getFloorElementMeta(el.type);
              const isDragging =
                (draggingTarget?.kind === 'element' ||
                  draggingTarget?.kind === 'line-end' ||
                  draggingTarget?.kind === 'line-curve') &&
                draggingTarget.id === el.id;
              const isActive = activeElementId === el.id;
              const lineLen = el.width ?? meta.defaultWidth;
              const lineThick = el.height ?? meta.defaultHeight;
              const curveStart = el.curveStart ?? el.curve ?? 0;
              const curveEnd = el.curveEnd ?? el.curve ?? 0;
              const curveStartX = el.curveStartX ?? 0;
              const curveEndX = el.curveEndX ?? 0;
              const rot = el.rotation ?? 0;

              const maxCurve = Math.max(Math.abs(curveStart), Math.abs(curveEnd));
              const boxPadY = Math.max(22, maxCurve + lineThick + 18);
              const svgW = lineLen;
              const svgH = boxPadY * 2;
              const midY = boxPadY;
              const c1X = svgW * 0.28 + curveStartX;
              const c1Y = midY + curveStart;
              const c2X = svgW * 0.72 + curveEndX;
              const c2Y = midY + curveEnd;
              const apexX = 0.375 * (c1X + c2X) + 0.125 * svgW;
              const apexY = midY + 0.375 * (curveStart + curveEnd);
              const pathD = `M 0 ${midY} C ${c1X} ${c1Y}, ${c2X} ${c2Y}, ${svgW} ${midY}`;
              const hasAnyCurve =
                curveStart !== 0 ||
                curveEnd !== 0 ||
                curveStartX !== 0 ||
                curveEndX !== 0;

              return (
                <div
                  key={el.id}
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${svgW}px`,
                    height: `${svgH}px`,
                    transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  }}
                  className={`pointer-events-none absolute ${
                    editable ? (isDragging ? 'z-30' : isActive ? 'z-20' : 'z-[6]') : 'z-[2]'
                  }`}
                >
                  <svg
                    width={svgW}
                    height={svgH}
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="overflow-visible"
                  >
                    {/* Active tangent guide lines connecting endpoints to both 2D curve handles */}
                    {editable && isActive && hasAnyCurve && (
                      <>
                        <line
                          x1={0}
                          y1={midY}
                          x2={c1X}
                          y2={c1Y}
                          stroke="#818CF8"
                          strokeWidth={1.2}
                          strokeDasharray="4 4"
                        />
                        <line
                          x1={svgW}
                          y1={midY}
                          x2={c2X}
                          y2={c2Y}
                          stroke="#38BDF8"
                          strokeWidth={1.2}
                          strokeDasharray="4 4"
                        />
                      </>
                    )}

                    {/* Visible straight / dual-end curved line */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isActive && editable ? '#6C3BFF' : '#334155'}
                      strokeWidth={lineThick}
                      strokeLinecap="round"
                      className="transition-colors"
                    />

                    {/* Invisible wider hit target for dragging the line body */}
                    {editable && (
                      <path
                        d={pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(22, lineThick + 16)}
                        strokeLinecap="round"
                        className={`pointer-events-auto touch-none ${
                          draggingTarget?.kind === 'element' &&
                          draggingTarget.id === el.id
                            ? 'cursor-grabbing'
                            : 'cursor-grab'
                        }`}
                        onPointerDown={(e) =>
                          handlePointerDown(e, 'element', el.id)
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onClick={() => {
                          if (!dragMovedRef.current) {
                            activateElement(el.id);
                          }
                        }}
                      />
                    )}
                  </svg>

                  {/* Optional line label along curve apex */}
                  {el.label && el.label !== 'Garis' && (
                    <span
                      style={{
                        left: `${apexX}px`,
                        top: `${apexY - 14}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className="pointer-events-none absolute rounded bg-white/95 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-slate-700 whitespace-nowrap shadow-xs"
                    >
                      {el.label}
                    </span>
                  )}

                  {/* Endpoint drag handles — ALWAYS visible & grabbable in edit mode */}
                  {editable && (
                    <>
                      {/* Start endpoint (stretch/shorten/angle) */}
                      <button
                        type="button"
                        aria-label="Tarik ujung awal garis"
                        title="Tarik ujung garis untuk memanjangkan, memendekkan, atau memutar"
                        onPointerDown={(e) =>
                          handleLineEndPointerDown(e, el, 'start')
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          left: '0px',
                          top: `${midY}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="pointer-events-auto absolute flex h-7 w-7 cursor-move items-center justify-center rounded-full touch-none"
                      >
                        <span
                          className={`block rounded-full border-2 shadow-md transition-transform ${
                            isActive
                              ? 'h-4.5 w-4.5 border-[#1E2A8A] bg-white scale-105'
                              : 'h-3.5 w-3.5 border-slate-600 bg-white/95 hover:scale-125 hover:border-[#6C3BFF]'
                          }`}
                        />
                      </button>

                      {/* End endpoint (stretch/shorten/angle) */}
                      <button
                        type="button"
                        aria-label="Tarik ujung akhir garis"
                        title="Tarik ujung garis untuk memanjangkan, memendekkan, atau memutar"
                        onPointerDown={(e) =>
                          handleLineEndPointerDown(e, el, 'end')
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          left: `${svgW}px`,
                          top: `${midY}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="pointer-events-auto absolute flex h-7 w-7 cursor-move items-center justify-center rounded-full touch-none"
                      >
                        <span
                          className={`block rounded-full border-2 shadow-md transition-transform ${
                            isActive
                              ? 'h-4.5 w-4.5 border-[#1E2A8A] bg-white scale-105'
                              : 'h-3.5 w-3.5 border-slate-600 bg-white/95 hover:scale-125 hover:border-[#6C3BFF]'
                          }`}
                        />
                      </button>

                      {/* Start-side curve handle (Ujung 1 — free 2D drag) */}
                      <button
                        type="button"
                        aria-label="Tarik titik lengkung ujung 1 ke segala arah"
                        title="Tarik bebas ke mana saja untuk melengkungkan ujung 1 (klik untuk lurus/lengkung)"
                        onPointerDown={(e) =>
                          handleLineCurvePointerDown(e, el, 'start')
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          left: `${c1X}px`,
                          top: `${c1Y}px`,
                          transform: 'translate(-50%, -50%) rotate(45deg)',
                        }}
                        className={`pointer-events-auto absolute cursor-move rounded-xs border-2 border-white shadow-md touch-none transition-transform hover:scale-125 ${
                          isActive
                            ? 'h-4 w-4 bg-[#6C3BFF]'
                            : 'h-2.5 w-2.5 bg-indigo-500/85'
                        }`}
                      />

                      {/* End-side curve handle (Ujung 2 — free 2D drag) */}
                      <button
                        type="button"
                        aria-label="Tarik titik lengkung ujung 2 ke segala arah"
                        title="Tarik bebas ke mana saja untuk melengkungkan ujung 2 (klik untuk lurus/lengkung)"
                        onPointerDown={(e) =>
                          handleLineCurvePointerDown(e, el, 'end')
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          left: `${c2X}px`,
                          top: `${c2Y}px`,
                          transform: 'translate(-50%, -50%) rotate(45deg)',
                        }}
                        className={`pointer-events-auto absolute cursor-move rounded-xs border-2 border-white shadow-md touch-none transition-transform hover:scale-125 ${
                          isActive
                            ? 'h-4 w-4 bg-sky-500'
                            : 'h-2.5 w-2.5 bg-sky-500/85'
                        }`}
                      />
                    </>
                  )}
                </div>
              );
            })}

          {/* Layer 2: Non-line Floor Elements (Cashier, POS, Checker, Tanaman) */}
          {elements
            .filter((el) => el.type !== 'line')
            .map((el) => {
              const meta = getFloorElementMeta(el.type);
              const isDragging =
                (draggingTarget?.kind === 'element' ||
                  draggingTarget?.kind === 'station-resize') &&
                draggingTarget.id === el.id;
              const isActive = activeElementId === el.id;
              const w = el.width ?? meta.defaultWidth;
              const h = el.height ?? meta.defaultHeight;
              const rot = el.rotation ?? 0;

              if (el.type === 'label') {
                const st = SECTION_STYLE_MAP[el.color ?? 'emerald'];
                return (
                  <div
                    key={el.id}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${w}px`,
                      height: `${h}px`,
                      transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                    }}
                    className={`absolute ${
                      editable
                        ? isDragging
                          ? 'z-30'
                          : isActive
                            ? 'z-20'
                            : 'z-[7] hover:z-20'
                        : 'pointer-events-none z-[4]'
                    }`}
                  >
                    <div
                      role={editable ? 'button' : undefined}
                      tabIndex={editable ? 0 : -1}
                      title={
                        editable
                          ? `${el.label || 'Label Area'} — geser untuk tempel di posisi mana saja, klik untuk ubah teks & warna`
                          : el.label || 'Label Area'
                      }
                      onPointerDown={
                        editable
                          ? (e) => handlePointerDown(e, 'element', el.id)
                          : undefined
                      }
                      onPointerMove={editable ? handlePointerMove : undefined}
                      onPointerUp={editable ? handlePointerUp : undefined}
                      onPointerCancel={editable ? handlePointerUp : undefined}
                      onClick={
                        editable
                          ? () => {
                              if (!dragMovedRef.current) {
                                activateElement(el.id);
                              }
                            }
                          : undefined
                      }
                      className={`relative flex h-full w-full items-center justify-center rounded-xl border-2 border-white/85 px-3 py-1 shadow-[0_6px_14px_-4px_rgba(15,23,42,0.28)] ${st.badge} ${
                        editable
                          ? isDragging
                            ? 'cursor-grabbing scale-[1.03] shadow-xl touch-none'
                            : isActive
                              ? 'cursor-grab ring-2 ring-[#6C3BFF] ring-offset-2 touch-none'
                              : 'cursor-grab touch-none'
                          : ''
                      }`}
                    >
                      <span className="truncate text-[11px] leading-none font-black tracking-wider uppercase">
                        {el.label || 'LABEL AREA'}
                      </span>
                    </div>

                    {/* Stretch width handles when active */}
                    {editable && isActive && (
                      <>
                        <button
                          type="button"
                          aria-label="Ubah lebar label ke kiri"
                          title="Tarik untuk melebarkan / memendekkan label"
                          onPointerDown={(e) =>
                            handleStationResizePointerDown(e, el, 'width', 'start')
                          }
                          onPointerMove={handlePointerMove}
                          onPointerUp={handlePointerUp}
                          onPointerCancel={handlePointerUp}
                          className="pointer-events-auto absolute top-1/2 -left-2 flex h-7 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full touch-none"
                        >
                          <span className="block h-4 w-2 rounded-full border border-white bg-[#6C3BFF] shadow-sm" />
                        </button>
                        <button
                          type="button"
                          aria-label="Ubah lebar label ke kanan"
                          title="Tarik untuk melebarkan / memendekkan label"
                          onPointerDown={(e) =>
                            handleStationResizePointerDown(e, el, 'width', 'end')
                          }
                          onPointerMove={handlePointerMove}
                          onPointerUp={handlePointerUp}
                          onPointerCancel={handlePointerUp}
                          className="pointer-events-auto absolute top-1/2 -right-2 flex h-7 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full touch-none"
                        >
                          <span className="block h-4 w-2 rounded-full border border-white bg-[#6C3BFF] shadow-sm" />
                        </button>
                      </>
                    )}
                  </div>
                );
              }

              if (el.type === 'plant') {
                const plantSize = Math.max(26, Math.min(72, w));
                return (
                  <div
                    key={el.id}
                    role={editable ? 'button' : undefined}
                    tabIndex={editable ? 0 : -1}
                    title={
                      editable
                        ? `Tanaman — klik untuk edit, geser untuk pindah`
                        : el.label || 'Tanaman'
                    }
                    onPointerDown={
                      editable ? (e) => handlePointerDown(e, 'element', el.id) : undefined
                    }
                    onPointerMove={editable ? handlePointerMove : undefined}
                    onPointerUp={editable ? handlePointerUp : undefined}
                    onPointerCancel={editable ? handlePointerUp : undefined}
                    onClick={
                      editable
                        ? () => {
                            if (!dragMovedRef.current) {
                              activateElement(el.id);
                            }
                          }
                        : undefined
                    }
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                    }}
                    className={`absolute flex items-center justify-center rounded-full ${
                      editable
                        ? isDragging
                          ? 'z-30 cursor-grabbing scale-110 touch-none'
                          : isActive
                            ? 'z-20 cursor-grab ring-2 ring-[#6C3BFF] ring-offset-1 touch-none'
                            : 'z-10 cursor-grab hover:z-20 touch-none'
                        : 'pointer-events-none z-[5]'
                    }`}
                  >
                    <PlantGraphic size={plantSize} />
                  </div>
                );
              }

              const stationStyle =
                el.type === 'cashier'
                  ? 'border-emerald-800 border-b-4 bg-gradient-to-b from-emerald-500 to-emerald-700 text-white shadow-[0_6px_12px_-3px_rgba(6,78,59,0.45)]'
                  : el.type === 'pos'
                    ? 'border-sky-800 border-b-4 bg-gradient-to-b from-sky-400 to-sky-600 text-white shadow-[0_6px_12px_-3px_rgba(7,89,133,0.45)]'
                    : 'border-amber-800 border-b-4 bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 shadow-[0_6px_12px_-3px_rgba(146,64,14,0.4)]';

              const StationIcon =
                el.type === 'cashier'
                  ? Banknote
                  : el.type === 'pos'
                    ? Monitor
                    : ClipboardCheck;

              const isElongatedBar = w >= 115 && h < 48;
              const showStretchHandles =
                editable && (el.type === 'checker' || isActive);

              return (
                <div
                  key={el.id}
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${w}px`,
                    height: `${h}px`,
                    transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  }}
                  className={`absolute ${
                    editable
                      ? isDragging
                        ? 'z-30'
                        : isActive
                          ? 'z-20'
                          : 'z-10 hover:z-20'
                      : 'pointer-events-none z-[5]'
                  }`}
                >
                  <div
                    role={editable ? 'button' : undefined}
                    tabIndex={editable ? 0 : -1}
                    title={
                      editable
                        ? `${el.label || meta.label} — geser untuk pindah, tarik sisi kiri/kanan untuk memanjangkan`
                        : el.label || meta.label
                    }
                    onPointerDown={
                      editable ? (e) => handlePointerDown(e, 'element', el.id) : undefined
                    }
                    onPointerMove={editable ? handlePointerMove : undefined}
                    onPointerUp={editable ? handlePointerUp : undefined}
                    onPointerCancel={editable ? handlePointerUp : undefined}
                    onClick={
                      editable
                        ? () => {
                            if (!dragMovedRef.current) {
                              activateElement(el.id);
                            }
                          }
                        : undefined
                    }
                    className={`relative flex h-full w-full items-center justify-center rounded-xl border-2 px-2 py-1 ${
                      isElongatedBar ? 'flex-row gap-1.5' : 'flex-col gap-0.5'
                    } ${stationStyle} ${
                      editable
                        ? isDragging
                          ? 'cursor-grabbing shadow-xl touch-none'
                          : isActive
                            ? 'cursor-grab ring-2 ring-[#6C3BFF] ring-offset-2 touch-none'
                            : 'cursor-grab touch-none'
                        : ''
                    }`}
                  >
                    {/* Subtle 3D counter pass highlight strip */}
                    <span className="pointer-events-none absolute top-0.5 right-1.5 left-1.5 h-1 rounded-full bg-white/30" />
                    <StationIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate text-[9px] leading-none font-black tracking-wider uppercase">
                      {el.label || meta.defaultLabel}
                    </span>
                  </div>

                  {/* Direct Left/Right Stretch Handles (always shown on Checker & active Cashier/POS) */}
                  {showStretchHandles && (
                    <>
                      <button
                        type="button"
                        aria-label={`Panjangkan ${el.label || meta.label} ke kiri`}
                        title="Tarik untuk memanjangkan / memendekkan"
                        onPointerDown={(e) =>
                          handleStationResizePointerDown(e, el, 'width', 'start')
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        className="pointer-events-auto absolute top-1/2 -left-2 flex h-7 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full touch-none"
                      >
                        <span
                          className={`block h-4 w-2 rounded-full border border-white shadow-sm ${
                            isActive ? 'bg-[#6C3BFF]' : 'bg-amber-900/75 hover:bg-[#6C3BFF]'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        aria-label={`Panjangkan ${el.label || meta.label} ke kanan`}
                        title="Tarik untuk memanjangkan / memendekkan"
                        onPointerDown={(e) =>
                          handleStationResizePointerDown(e, el, 'width', 'end')
                        }
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        className="pointer-events-auto absolute top-1/2 -right-2 flex h-7 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full touch-none"
                      >
                        <span
                          className={`block h-4 w-2 rounded-full border border-white shadow-sm ${
                            isActive ? 'bg-[#6C3BFF]' : 'bg-amber-900/75 hover:bg-[#6C3BFF]'
                          }`}
                        />
                      </button>
                    </>
                  )}

                  {/* Bottom Height Stretch Handle when station is active */}
                  {editable && isActive && (
                    <button
                      type="button"
                      aria-label={`Ubah tebal ${el.label || meta.label}`}
                      title="Tarik ke atas/bawah untuk mengubah tinggi/ketebalan"
                      onPointerDown={(e) =>
                        handleStationResizePointerDown(e, el, 'height', 'end')
                      }
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className="pointer-events-auto absolute -bottom-2 left-1/2 flex h-4 w-7 -translate-x-1/2 cursor-ns-resize items-center justify-center rounded-full touch-none"
                    >
                      <span className="block h-2 w-4 rounded-full border border-white bg-[#6C3BFF] shadow-sm" />
                    </button>
                  )}
                </div>
              );
            })}

          {/* Layer 3: Tables */}
          {tables.length === 0 && elements.length === 0 && sections.length === 0 ? (
            <div className="relative z-10 flex h-full flex-col items-center justify-center gap-1 p-6 text-center text-xs font-semibold text-slate-500">
              <span>Belum ada meja yang diatur bentuknya pada area <strong>{area}</strong>.</span>
              <span className="text-[11px] font-normal text-slate-400">
                Meja hanya muncul di denah setelah bentuknya dipilih &amp; berstatus Aktif.
              </span>
            </div>
          ) : (
            tables.map((tbl, idx) => {
              const fallbackPos = getDefaultTablePosition(idx, tables.length);
              const posX = tbl.x ?? fallbackPos.x;
              const posY = tbl.y ?? fallbackPos.y;
              const tableRot = tbl.rotation ?? 0;
              const isVip = tbl.name.toLowerCase().includes('vip');
              const isDragging =
                (draggingTarget?.kind === 'table' ||
                  draggingTarget?.kind === 'table-rotate') &&
                draggingTarget.id === tbl.name;
              const isActive = activeTableName === tbl.name;

              const iconTone = tbl.isSelected
                ? tbl.isBlocked
                  ? 'blocked'
                  : 'selected'
                : tbl.isLocked
                  ? 'locked'
                  : tbl.isBlocked
                    ? 'blocked'
                    : isVip
                      ? 'vip'
                      : 'default';

              let cardCls =
                'border-slate-200/80 bg-white/85 text-slate-900 shadow-[0_6px_14px_-4px_rgba(15,23,42,0.22)] hover:border-[#6C3BFF] hover:bg-white';
              if (tbl.isSelected && tbl.isBlocked) {
                cardCls =
                  'border-red-500 bg-red-600 text-white shadow-[0_8px_18px_-4px_rgba(220,38,38,0.45)] ring-2 ring-red-300';
              } else if (tbl.isSelected) {
                cardCls =
                  'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-[0_8px_18px_-4px_rgba(30,42,138,0.5)] ring-2 ring-indigo-300';
              } else if (tbl.customCardCls) {
                cardCls = tbl.customCardCls;
              } else if (tbl.isLocked) {
                cardCls =
                  'border-amber-300 bg-amber-100/95 text-amber-950 shadow-[0_5px_12px_-4px_rgba(180,83,9,0.25)] opacity-90';
              } else if (tbl.isBlocked) {
                cardCls =
                  'border-red-200 bg-red-100/95 text-red-900 shadow-[0_5px_12px_-4px_rgba(220,38,38,0.22)] opacity-90';
              } else if (isActive && editable) {
                cardCls =
                  'border-[#6C3BFF] bg-[#FAF9FF] text-[#1E2A8A] shadow-[0_10px_20px_-4px_rgba(108,59,255,0.35)] ring-2 ring-[#6C3BFF]/40';
              } else if (isVip) {
                cardCls =
                  'border-amber-300/90 bg-amber-50/90 text-amber-950 shadow-[0_6px_14px_-4px_rgba(180,83,9,0.25)]';
              }

              return (
                <div
                  key={tbl.name}
                  style={{
                    left: `${posX}%`,
                    top: `${posY}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                    isDragging
                      ? 'z-30'
                      : isActive && editable
                        ? 'z-20'
                        : 'z-10 hover:z-20'
                  }`}
                >
                  {/* Floating Rotate Knob when table is active in editable mode */}
                  {editable && isActive && (
                    <button
                      type="button"
                      aria-label={`Putar meja ${tbl.name}`}
                      title={`Putar meja ${tbl.name} (${tableRot}°) — geser atau klik (+45°)`}
                      onPointerDown={(e) =>
                        handleTableRotatePointerDown(
                          e,
                          tbl,
                          fallbackPos.x,
                          fallbackPos.y,
                        )
                      }
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className="absolute -top-7 left-1/2 flex h-6 w-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border-2 border-white bg-[#6C3BFF] text-white shadow-md touch-none hover:scale-110 active:cursor-grabbing"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!editable && tbl.isBlocked && !tbl.isSelected}
                    title={tbl.titleText}
                    aria-pressed={!editable ? tbl.isSelected : undefined}
                    onPointerDown={(e) => handlePointerDown(e, 'table', tbl.name)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onClick={() => {
                      if (editable) {
                        if (!dragMovedRef.current) {
                          activateTable(tbl.name);
                        }
                        return;
                      }
                      onSelectTable?.(tbl.name);
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border transition-shadow ${
                      (tbl.size ?? (isVip ? 'md' : 'sm')) === 'xl'
                        ? 'px-3 py-2.5'
                        : (tbl.size ?? (isVip ? 'md' : 'sm')) === 'lg'
                          ? 'px-2.5 py-2'
                          : (tbl.size ?? (isVip ? 'md' : 'sm')) === 'md'
                            ? 'px-2 py-1.5'
                            : 'px-1.5 py-1'
                    } ${
                      editable
                        ? isDragging
                          ? 'cursor-grabbing scale-105 shadow-xl touch-none'
                          : 'cursor-grab touch-none'
                        : tbl.isBlocked && !tbl.isSelected
                          ? 'cursor-not-allowed'
                          : 'cursor-pointer'
                    } ${cardCls}`}
                  >
                    <div
                      style={{
                        transform: tableRot ? `rotate(${tableRot}deg)` : undefined,
                      }}
                      className="flex items-center justify-center transition-transform duration-100"
                    >
                      <TableShapeIcon
                        shape={tbl.shape}
                        capacity={tbl.capacity > 0 ? tbl.capacity : 2}
                        sofaSeats={tbl.sofaSeats}
                        chairSeats={tbl.chairSeats}
                        size={tbl.size ?? (isVip ? 'md' : 'sm')}
                        tone={iconTone}
                      />
                    </div>
                    <span
                      className={`mt-0.5 leading-none font-black whitespace-nowrap ${
                        (tbl.size ?? (isVip ? 'md' : 'sm')) === 'xl'
                          ? 'text-xs'
                          : (tbl.size ?? (isVip ? 'md' : 'sm')) === 'lg'
                            ? 'text-[11px]'
                            : 'text-[10px]'
                      }`}
                    >
                      {tbl.name}
                    </span>
                    <span
                      className={`mt-0.5 leading-none font-bold whitespace-nowrap tabular-nums ${
                        (tbl.size ?? (isVip ? 'md' : 'sm')) === 'xl'
                          ? 'text-[10px]'
                          : (tbl.size ?? (isVip ? 'md' : 'sm')) === 'lg'
                            ? 'text-[9px]'
                            : 'text-[8px]'
                      } ${
                        tbl.isSelected
                          ? 'text-indigo-100'
                          : tbl.isLocked || tbl.isBlocked
                            ? 'opacity-90'
                            : 'text-slate-500'
                      }`}
                    >
                      {tbl.statusLabel
                        ? tbl.statusLabel
                        : tbl.capacity > 0
                          ? `${tbl.capacity} pax`
                          : '—'}
                    </span>
                    {tbl.slotBadges && tbl.slotBadges.length > 0 && (
                      <div className="mt-0.5 flex max-w-[110px] flex-col gap-0.5">
                        {tbl.slotBadges.map((b, bIdx) => (
                          <span
                            key={`${tbl.name}-${b.slot}-${bIdx}`}
                            className={`truncate rounded px-1 py-px text-center text-[7.5px] leading-tight font-bold whitespace-nowrap ${
                              tbl.isSelected
                                ? 'bg-white/20 text-white'
                                : b.slot === 'L'
                                  ? 'bg-amber-200/95 text-amber-950'
                                  : b.slot === 'D'
                                    ? 'bg-sky-200/95 text-sky-950'
                                    : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {b.slot}: {b.label}
                            {b.isMerged ? ' (Mrg)' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Drag Handle to Resize Canvas Downward (editable mode) */}
      {editable && onResizeCanvas && (
        <button
          type="button"
          aria-label="Tarik ke bawah untuk memperluas tinggi denah"
          title="Tarik ke atas / bawah untuk menyesuaikan tinggi denah"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDraggingTarget({
              kind: 'canvas-resize',
              startClientY: e.clientY,
              origHeight: canvasHeight,
            });
            dragMovedRef.current = false;
            startPointerRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`mt-1.5 flex w-full cursor-ns-resize items-center justify-center gap-1.5 rounded-xl border border-dashed py-1.5 text-[11px] font-bold transition-colors touch-none ${
            draggingTarget?.kind === 'canvas-resize'
              ? 'border-[#6C3BFF] bg-indigo-50 text-[#1E2A8A]'
              : 'border-slate-300 bg-slate-50/80 text-slate-500 hover:border-[#6C3BFF]/60 hover:bg-indigo-50/60 hover:text-[#1E2A8A]'
          }`}
        >
          <GripHorizontal className="h-3.5 w-3.5" />
          <span>Tarik untuk atur tinggi denah ({canvasHeight} px)</span>
        </button>
      )}
      </div>
    </div>
  );
}
