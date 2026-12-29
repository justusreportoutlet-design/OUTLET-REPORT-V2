import { useRef, useState } from 'react';
import { MapPin, Move } from 'lucide-react';
import {
  clampCoord,
  getDefaultTablePosition,
  type TableArea,
  type TableShape,
} from '../utils/tableCapacity';
import { TableShapeIcon } from './TableShapeIcon';

export interface FloorPlanTableItem {
  name: string;
  capacity: number;
  shape: TableShape;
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
  editable?: boolean;
  snapToGrid?: boolean;
  activeTableName?: string | null;
  onMoveTable?: (tableName: string, x: number, y: number) => void;
  onSelectTable?: (tableName: string) => void;
  onActiveTableChange?: (tableName: string) => void;
}

export function TableFloorPlan({
  area,
  tables,
  editable = false,
  snapToGrid = true,
  activeTableName = null,
  onMoveTable,
  onSelectTable,
  onActiveTableChange,
}: TableFloorPlanProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [draggingName, setDraggingName] = useState<string | null>(null);
  const dragMovedRef = useRef(false);
  const startPointerRef = useRef<{ x: number; y: number } | null>(null);

  const areaAccent =
    area === 'Area Smoking'
      ? 'border-orange-200 bg-orange-50/70 text-orange-900'
      : area === 'Lantai 2'
        ? 'border-indigo-200 bg-indigo-50/80 text-indigo-900'
        : 'border-emerald-200 bg-emerald-50/70 text-emerald-900';

  const computePercent = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    let rawX = ((clientX - rect.left) / rect.width) * 100;
    let rawY = ((clientY - rect.top) / rect.height) * 100;
    if (snapToGrid) {
      rawX = Math.round(rawX / 2.5) * 2.5;
      rawY = Math.round(rawY / 2.5) * 2.5;
    }
    return {
      x: clampCoord(rawX),
      y: clampCoord(rawY),
    };
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    tableName: string,
  ) => {
    onActiveTableChange?.(tableName);
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingName(tableName);
    dragMovedRef.current = false;
    startPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (
    e: React.PointerEvent<HTMLButtonElement>,
    tableName: string,
  ) => {
    if (!editable || draggingName !== tableName) return;
    if (startPointerRef.current) {
      const dist = Math.hypot(
        e.clientX - startPointerRef.current.x,
        e.clientY - startPointerRef.current.y,
      );
      if (dist > 3) dragMovedRef.current = true;
    }
    const pos = computePercent(e.clientX, e.clientY);
    if (pos) {
      onMoveTable?.(tableName, pos.x, pos.y);
    }
  };

  const handlePointerUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    tableName: string,
  ) => {
    if (!editable) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }
    setDraggingName(null);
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
          </span>
        </div>
        {editable && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3B5BDB]">
            <Move className="h-3.5 w-3.5" />
            <span>Geser meja untuk mengatur denah</span>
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
          {tables.length === 0 ? (
            <div className="flex h-[380px] items-center justify-center p-6 text-center text-xs font-semibold text-slate-500 sm:h-[440px]">
              Belum ada meja pada area <strong>{area}</strong>.
            </div>
          ) : (
            tables.map((tbl, idx) => {
              const fallbackPos = getDefaultTablePosition(idx, tables.length);
              const posX = tbl.x ?? fallbackPos.x;
              const posY = tbl.y ?? fallbackPos.y;
              const isVip = tbl.name.toLowerCase().includes('vip');
              const isDragging = draggingName === tbl.name;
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
                  onPointerDown={(e) => handlePointerDown(e, tbl.name)}
                  onPointerMove={(e) => handlePointerMove(e, tbl.name)}
                  onPointerUp={(e) => handlePointerUp(e, tbl.name)}
                  onPointerCancel={(e) => handlePointerUp(e, tbl.name)}
                  onClick={() => {
                    if (editable) {
                      if (!dragMovedRef.current) {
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
