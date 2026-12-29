import { useRef, useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  MapPin,
  Monitor,
  Move,
  RotateCw,
} from 'lucide-react';
import {
  clampCoord,
  clampElementCoord,
  getDefaultTablePosition,
  getFloorElementMeta,
  type FloorElement,
  type TableArea,
  type TableShape,
} from '../utils/tableCapacity';
import { TableShapeIcon } from './TableShapeIcon';

export interface FloorPlanTableItem {
  name: string;
  capacity: number;
  shape: TableShape;
  sofaSeats?: number;
  chairSeats?: number;
  rotation?: number;
  x?: number;
  y?: number;
  isSelected?: boolean;
  isBlocked?: boolean;
  isLocked?: boolean;
  statusLabel?: string;
  titleText?: string;
}

interface TableFloorPlanProps {
  area: TableArea;
  tables: FloorPlanTableItem[];
  elements?: FloorElement[];
  editable?: boolean;
  snapToGrid?: boolean;
  activeTableName?: string | null;
  activeElementId?: string | null;
  onMoveTable?: (tableName: string, x: number, y: number) => void;
  onRotateTable?: (tableName: string, rotation: number) => void;
  onMoveElement?: (elementId: string, x: number, y: number) => void;
  onUpdateElement?: (elementId: string, patch: Partial<FloorElement>) => void;
  onSelectTable?: (tableName: string) => void;
  onActiveTableChange?: (tableName: string | null) => void;
  onActiveElementChange?: (elementId: string | null) => void;
}

type DragAction =
  | { kind: 'table'; id: string }
  | { kind: 'table-rotate'; id: string; centerX: number; centerY: number; startRot: number }
  | { kind: 'element'; id: string }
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
      centerX: number;
      centerY: number;
      rotationRad: number;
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
  editable = false,
  snapToGrid = true,
  activeTableName = null,
  activeElementId = null,
  onMoveTable,
  onRotateTable,
  onMoveElement,
  onUpdateElement,
  onSelectTable,
  onActiveTableChange,
  onActiveElementChange,
}: TableFloorPlanProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [draggingTarget, setDraggingTarget] = useState<DragAction | null>(null);
  const dragMovedRef = useRef(false);
  const startPointerRef = useRef<{ x: number; y: number } | null>(null);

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

  const handlePointerDown = (
    e: React.PointerEvent<Element>,
    kind: 'table' | 'element',
    id: string,
  ) => {
    e.stopPropagation();
    if (kind === 'table') {
      onActiveElementChange?.(null);
      onActiveTableChange?.(id);
    } else {
      onActiveTableChange?.(null);
      onActiveElementChange?.(id);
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
    // Pin opposite endpoint so dragging stretches, shortens, or tilts the line
    const fixedX = side === 'end' ? cx - dx : cx + dx;
    const fixedY = side === 'end' ? cy - dy : cy + dy;

    onActiveTableChange?.(null);
    onActiveElementChange?.(el.id);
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
  ) => {
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + (el.x / 100) * rect.width;
    const cy = rect.top + (el.y / 100) * rect.height;
    const rad = ((el.rotation ?? 0) * Math.PI) / 180;

    onActiveTableChange?.(null);
    onActiveElementChange?.(el.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget({
      kind: 'line-curve',
      id: el.id,
      centerX: cx,
      centerY: cy,
      rotationRad: rad,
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

    onActiveElementChange?.(null);
    onActiveTableChange?.(tbl.name);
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
      const len = Math.max(40, Math.min(560, Math.round(Math.hypot(vx, vy))));
      let deg = ((Math.atan2(vy, vx) * 180) / Math.PI + 360) % 360;
      if (snapToGrid) {
        deg = (Math.round(deg / 5) * 5) % 360;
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
      const dx = e.clientX - draggingTarget.centerX;
      const dy = e.clientY - draggingTarget.centerY;
      // Project pointer offset onto line normal (-sin θ, cos θ)
      const normalOffset =
        -dx * Math.sin(draggingTarget.rotationRad) +
        dy * Math.cos(draggingTarget.rotationRad);
      let curveVal = Math.max(-120, Math.min(120, Math.round(normalOffset)));
      if (Math.abs(curveVal) <= 5) curveVal = 0; // Easy snap back to straight
      onUpdateElement?.(draggingTarget.id, { curve: curveVal });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<Element>) => {
    if (!editable) return;
    if (draggingTarget?.kind === 'table-rotate' && !dragMovedRef.current) {
      // Quick tap on rotate knob rotates table +45°
      const next = (draggingTarget.startRot + 45) % 360;
      onRotateTable?.(draggingTarget.id, next);
    }
    if (draggingTarget?.kind === 'line-curve' && !dragMovedRef.current) {
      // Quick tap on curve handle toggles straight <-> gentle curve
      const el = elements.find((item) => item.id === draggingTarget.id);
      if (el) {
        onUpdateElement?.(el.id, { curve: (el.curve ?? 0) === 0 ? 40 : 0 });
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
    <div className="rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-xs sm:p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${areaAccent}`}
          >
            <MapPin className="h-3 w-3 shrink-0" />
            <span>{area}</span>
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            {tables.length} meja ·{' '}
            <strong className="font-mono text-slate-800">{totalSeats} pax</strong>
            {elements.length > 0 ? ` · ${elements.length} elemen` : ''}
          </span>
        </div>
        {editable && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3B5BDB]">
            <Move className="h-3.5 w-3.5" />
            <span>Geser meja &amp; elemen untuk mengatur denah</span>
          </span>
        )}
      </div>

      {/* Responsive 3D Blueprint Floor Plan Canvas */}
      <div className="overflow-x-auto pb-1">
        <div
          ref={canvasRef}
          className="relative mx-auto min-h-[380px] w-full min-w-[540px] rounded-2xl border-2 border-slate-300/90 bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0]/70 shadow-[inset_0_4px_14px_rgba(15,23,42,0.08)] select-none sm:min-h-[440px] lg:min-h-[500px]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.16) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        >
          {/* Layer 1: Lines (straight or curved SVG with stretch & bend handles) */}
          {elements
            .filter((el) => el.type === 'line')
            .map((el) => {
              const meta = getFloorElementMeta(el.type);
              const isDragging =
                draggingTarget?.id === el.id &&
                (draggingTarget.kind === 'element' ||
                  draggingTarget.kind === 'line-end' ||
                  draggingTarget.kind === 'line-curve');
              const isActive = activeElementId === el.id;
              const lineLen = el.width ?? meta.defaultWidth;
              const lineThick = el.height ?? meta.defaultHeight;
              const curve = el.curve ?? 0;
              const rot = el.rotation ?? 0;

              const boxPadY = Math.max(18, Math.abs(curve) + lineThick + 14);
              const svgW = lineLen;
              const svgH = boxPadY * 2;
              const midY = boxPadY;
              const ctrlX = svgW / 2;
              const ctrlY = midY + curve * 2; // Bezier apex sits right at midY + curve!
              const apexY = midY + curve;
              const pathD = `M 0 ${midY} Q ${ctrlX} ${ctrlY} ${svgW} ${midY}`;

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
                    editable ? (isDragging ? 'z-30' : isActive ? 'z-20' : 'z-5') : 'z-0'
                  }`}
                >
                  <svg
                    width={svgW}
                    height={svgH}
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="overflow-visible"
                  >
                    {/* Active guide line connecting endpoints to curve knob */}
                    {editable && isActive && curve !== 0 && (
                      <path
                        d={`M 0 ${midY} L ${ctrlX} ${apexY} L ${svgW} ${midY}`}
                        fill="none"
                        stroke="#818CF8"
                        strokeWidth={1.2}
                        strokeDasharray="4 4"
                      />
                    )}

                    {/* Visible straight / curved line */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isActive && editable ? '#6C3BFF' : '#475569'}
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
                            onActiveTableChange?.(null);
                            onActiveElementChange?.(el.id);
                          }
                        }}
                      />
                    )}
                  </svg>

                  {/* Optional line label along curve apex */}
                  {el.label && el.label !== 'Garis' && (
                    <span
                      style={{
                        left: '50%',
                        top: `${apexY - 14}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className="pointer-events-none absolute rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-slate-600 whitespace-nowrap shadow-xs"
                    >
                      {el.label}
                    </span>
                  )}

                  {/* Direct drag handles when active in editable mode */}
                  {editable && isActive && (
                    <>
                      {/* Start endpoint (stretch/shorten/angle) */}
                      <button
                        type="button"
                        aria-label="Tarik ujung awal garis"
                        title="Tarik untuk memanjangkan, memendekkan, atau memutar garis"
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
                        className="pointer-events-auto absolute h-5 w-5 cursor-ew-resize rounded-full border-2 border-[#1E2A8A] bg-white shadow-md touch-none hover:scale-110"
                      />

                      {/* End endpoint (stretch/shorten/angle) */}
                      <button
                        type="button"
                        aria-label="Tarik ujung akhir garis"
                        title="Tarik untuk memanjangkan, memendekkan, atau memutar garis"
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
                        className="pointer-events-auto absolute h-5 w-5 cursor-ew-resize rounded-full border-2 border-[#1E2A8A] bg-white shadow-md touch-none hover:scale-110"
                      />

                      {/* Center curve bend handle */}
                      <button
                        type="button"
                        aria-label="Tarik untuk melengkungkan garis"
                        title="Tarik ke atas/bawah untuk melengkungkan garis (klik untuk lurus/lengkung)"
                        onPointerDown={(e) => handleLineCurvePointerDown(e, el)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          left: '50%',
                          top: `${apexY}px`,
                          transform: 'translate(-50%, -50%) rotate(45deg)',
                        }}
                        className="pointer-events-auto absolute h-4 w-4 cursor-ns-resize rounded-xs border-2 border-white bg-[#6C3BFF] shadow-md touch-none hover:scale-110"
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
                draggingTarget?.kind === 'element' && draggingTarget.id === el.id;
              const isActive = activeElementId === el.id;
              const w = el.width ?? meta.defaultWidth;
              const h = el.height ?? meta.defaultHeight;
              const rot = el.rotation ?? 0;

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
                              onActiveTableChange?.(null);
                              onActiveElementChange?.(el.id);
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
                        : 'pointer-events-none z-5'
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

              return (
                <div
                  key={el.id}
                  role={editable ? 'button' : undefined}
                  tabIndex={editable ? 0 : -1}
                  title={
                    editable
                      ? `${el.label || meta.label} — klik untuk edit, geser untuk pindah`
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
                            onActiveTableChange?.(null);
                            onActiveElementChange?.(el.id);
                          }
                        }
                      : undefined
                  }
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    minWidth: `${w}px`,
                    minHeight: `${h}px`,
                    transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  }}
                  className={`absolute flex flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-2 py-1 ${stationStyle} ${
                    editable
                      ? isDragging
                        ? 'z-30 cursor-grabbing scale-105 shadow-xl touch-none'
                        : isActive
                          ? 'z-20 cursor-grab ring-2 ring-[#6C3BFF] ring-offset-2 touch-none'
                          : 'z-10 cursor-grab hover:z-20 touch-none'
                      : 'pointer-events-none z-5'
                  }`}
                >
                  <StationIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[110px] truncate text-[9px] leading-none font-black tracking-wider uppercase">
                    {el.label || meta.defaultLabel}
                  </span>
                </div>
              );
            })}

          {/* Layer 3: Tables */}
          {tables.length === 0 && elements.length === 0 ? (
            <div className="flex h-[380px] flex-col items-center justify-center gap-1 p-6 text-center text-xs font-semibold text-slate-500 sm:h-[440px]">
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
                          onActiveElementChange?.(null);
                          onActiveTableChange?.(tbl.name);
                        }
                        return;
                      }
                      onSelectTable?.(tbl.name);
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-1 transition-shadow ${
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
                        size={isVip ? 'md' : 'sm'}
                        tone={iconTone}
                      />
                    </div>
                    <span className="mt-0.5 text-[10px] leading-none font-black whitespace-nowrap">
                      {tbl.name}
                    </span>
                    <span
                      className={`mt-0.5 text-[8px] leading-none font-bold whitespace-nowrap tabular-nums ${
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
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
