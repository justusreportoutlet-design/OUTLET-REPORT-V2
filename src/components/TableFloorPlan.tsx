import { useRef, useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  MapPin,
  Monitor,
  Move,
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
  onMoveElement?: (elementId: string, x: number, y: number) => void;
  onSelectTable?: (tableName: string) => void;
  onActiveTableChange?: (tableName: string | null) => void;
  onActiveElementChange?: (elementId: string | null) => void;
}

function PlantGraphic({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      style={{ width: size, height: size }}
      aria-hidden="true"
      className="pointer-events-none drop-shadow-xs"
    >
      <circle cx="32" cy="32" r="24" fill="#DCFCE7" stroke="#16A34A" strokeWidth="2.5" />
      <ellipse cx="32" cy="14" rx="7" ry="11" fill="#22C55E" />
      <ellipse cx="32" cy="50" rx="7" ry="11" fill="#16A34A" />
      <ellipse cx="14" cy="32" rx="11" ry="7" fill="#16A34A" />
      <ellipse cx="50" cy="32" rx="11" ry="7" fill="#22C55E" />
      <ellipse cx="19" cy="19" rx="7" ry="10" transform="rotate(-45 19 19)" fill="#4ADE80" />
      <ellipse cx="45" cy="19" rx="7" ry="10" transform="rotate(45 45 19)" fill="#4ADE80" />
      <ellipse cx="19" cy="45" rx="7" ry="10" transform="rotate(45 19 45)" fill="#15803D" />
      <ellipse cx="45" cy="45" rx="7" ry="10" transform="rotate(-45 45 45)" fill="#15803D" />
      <circle cx="32" cy="32" r="8" fill="#B45309" stroke="#FEF3C7" strokeWidth="2" />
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
  onMoveElement,
  onSelectTable,
  onActiveTableChange,
  onActiveElementChange,
}: TableFloorPlanProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [draggingTarget, setDraggingTarget] = useState<{
    kind: 'table' | 'element';
    id: string;
  } | null>(null);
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
    e: React.PointerEvent<HTMLElement>,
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

  const handlePointerMove = (
    e: React.PointerEvent<HTMLElement>,
    kind: 'table' | 'element',
    id: string,
  ) => {
    if (
      !editable ||
      !draggingTarget ||
      draggingTarget.kind !== kind ||
      draggingTarget.id !== id
    ) {
      return;
    }
    if (startPointerRef.current) {
      const dist = Math.hypot(
        e.clientX - startPointerRef.current.x,
        e.clientY - startPointerRef.current.y,
      );
      if (dist > 3) dragMovedRef.current = true;
    }
    const pos = computePercent(e.clientX, e.clientY, kind === 'element');
    if (pos) {
      if (kind === 'table') {
        onMoveTable?.(id, pos.x, pos.y);
      } else {
        onMoveElement?.(id, pos.x, pos.y);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!editable) return;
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

      {/* Responsive Blueprint Floor Plan Canvas */}
      <div className="overflow-x-auto pb-1">
        <div
          ref={canvasRef}
          className="relative mx-auto min-h-[380px] w-full min-w-[540px] rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] select-none sm:min-h-[440px] lg:min-h-[500px]"
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(148,163,184,0.35) 1.2px, transparent 1.2px)',
            backgroundSize: '22px 22px',
          }}
        >
          {/* Layer 1: Lines (behind stations & tables) */}
          {elements
            .filter((el) => el.type === 'line')
            .map((el) => {
              const meta = getFloorElementMeta(el.type);
              const isDragging =
                draggingTarget?.kind === 'element' && draggingTarget.id === el.id;
              const isActive = activeElementId === el.id;
              const lineLen = el.width ?? meta.defaultWidth;
              const lineThick = el.height ?? meta.defaultHeight;
              const rot = el.rotation ?? 0;

              return (
                <div
                  key={el.id}
                  role={editable ? 'button' : undefined}
                  tabIndex={editable ? 0 : -1}
                  title={
                    editable
                      ? `Garis ${el.label && el.label !== 'Garis' ? `(${el.label}) ` : ''}— klik untuk edit, geser untuk pindah`
                      : el.label && el.label !== 'Garis'
                        ? el.label
                        : undefined
                  }
                  onPointerDown={
                    editable ? (e) => handlePointerDown(e, 'element', el.id) : undefined
                  }
                  onPointerMove={
                    editable ? (e) => handlePointerMove(e, 'element', el.id) : undefined
                  }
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
                    width: `${lineLen}px`,
                    height: `${Math.max(editable ? 20 : lineThick, lineThick)}px`,
                    transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  }}
                  className={`absolute flex items-center justify-center ${
                    editable
                      ? isDragging
                        ? 'z-30 cursor-grabbing touch-none'
                        : 'z-5 cursor-grab touch-none'
                      : 'pointer-events-none z-0'
                  }`}
                >
                  <div
                    style={{ height: `${lineThick}px` }}
                    className={`w-full rounded-full transition-colors ${
                      isActive && editable
                        ? 'bg-[#6C3BFF] ring-2 ring-[#6C3BFF]/40'
                        : 'bg-slate-600/80'
                    }`}
                  />
                  {el.label && el.label !== 'Garis' && (
                    <span className="absolute -top-4 rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-slate-600 whitespace-nowrap shadow-xs">
                      {el.label}
                    </span>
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
                    onPointerMove={
                      editable ? (e) => handlePointerMove(e, 'element', el.id) : undefined
                    }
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
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : el.type === 'pos'
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-amber-600 bg-amber-500 text-amber-950';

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
                  onPointerMove={
                    editable ? (e) => handlePointerMove(e, 'element', el.id) : undefined
                  }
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
                  className={`absolute flex flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-2 py-1 shadow-sm ${stationStyle} ${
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
            <div className="flex h-[380px] items-center justify-center p-6 text-center text-xs font-semibold text-slate-500 sm:h-[440px]">
              Belum ada meja atau elemen pada area <strong>{area}</strong>.
            </div>
          ) : (
            tables.map((tbl, idx) => {
              const fallbackPos = getDefaultTablePosition(idx, tables.length);
              const posX = tbl.x ?? fallbackPos.x;
              const posY = tbl.y ?? fallbackPos.y;
              const isVip = tbl.name.toLowerCase().includes('vip');
              const isDragging =
                draggingTarget?.kind === 'table' && draggingTarget.id === tbl.name;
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
                'border-slate-200/90 bg-white/95 text-slate-900 shadow-xs hover:border-[#6C3BFF]';
              if (tbl.isSelected && tbl.isBlocked) {
                cardCls =
                  'border-red-500 bg-red-600 text-white shadow-md ring-2 ring-red-300';
              } else if (tbl.isSelected) {
                cardCls =
                  'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-md ring-2 ring-indigo-300';
              } else if (tbl.isLocked) {
                cardCls =
                  'border-amber-300 bg-amber-100/95 text-amber-950 opacity-90';
              } else if (tbl.isBlocked) {
                cardCls =
                  'border-red-200 bg-red-100/95 text-red-900 opacity-90';
              } else if (isActive && editable) {
                cardCls =
                  'border-[#6C3BFF] bg-[#FAF9FF] text-[#1E2A8A] shadow-md ring-2 ring-[#6C3BFF]/40';
              } else if (isVip) {
                cardCls =
                  'border-amber-300 bg-amber-50/95 text-amber-950 shadow-xs';
              }

              return (
                <button
                  key={tbl.name}
                  type="button"
                  disabled={!editable && tbl.isBlocked && !tbl.isSelected}
                  title={tbl.titleText}
                  aria-pressed={!editable ? tbl.isSelected : undefined}
                  onPointerDown={(e) => handlePointerDown(e, 'table', tbl.name)}
                  onPointerMove={(e) => handlePointerMove(e, 'table', tbl.name)}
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
                  style={{
                    left: `${posX}%`,
                    top: `${posY}%`,
                  }}
                  className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-xl border px-1.5 py-1 transition-shadow ${
                    editable
                      ? isDragging
                        ? 'z-30 cursor-grabbing scale-105 shadow-xl touch-none'
                        : 'z-10 cursor-grab hover:z-20 touch-none'
                      : tbl.isBlocked && !tbl.isSelected
                        ? 'z-10 cursor-not-allowed'
                        : 'z-10 cursor-pointer hover:z-20'
                  } ${cardCls}`}
                >
                  <TableShapeIcon
                    shape={tbl.shape}
                    capacity={tbl.capacity > 0 ? tbl.capacity : 2}
                    sofaSeats={tbl.sofaSeats}
                    chairSeats={tbl.chairSeats}
                    size={isVip ? 'md' : 'sm'}
                    tone={iconTone}
                  />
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
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
