import { useId } from 'react';
import { resolveSofaComposition, type TableShape } from '../utils/tableCapacity';

interface TableShapeIconProps {
  shape: TableShape;
  capacity: number;
  sofaSeats?: number;
  chairSeats?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'default' | 'selected' | 'blocked' | 'locked' | 'vip';
}

const MAX_VISUAL_CHAIRS = 20;

interface Tone3DPalette {
  shadow: string;
  tableTopA: string;
  tableTopB: string;
  tableSide: string;
  tableStroke: string;
  tableHighlight: string;
  chairTopA: string;
  chairTopB: string;
  chairSide: string;
  chairBack: string;
  chairStroke: string;
  sofaTopA: string;
  sofaTopB: string;
  sofaSide: string;
  sofaBack: string;
  sofaArm: string;
  sofaStroke: string;
}

function getTonePalette(tone: NonNullable<TableShapeIconProps['tone']>): Tone3DPalette {
  if (tone === 'selected') {
    return {
      shadow: 'rgba(15, 23, 42, 0.35)',
      tableTopA: '#FFFFFF',
      tableTopB: '#DBEAFE',
      tableSide: '#93C5FD',
      tableStroke: '#E0E7FF',
      tableHighlight: 'rgba(255,255,255,0.9)',
      chairTopA: '#E0E7FF',
      chairTopB: '#A5B4FC',
      chairSide: '#6366F1',
      chairBack: '#FFFFFF',
      chairStroke: '#FFFFFF',
      sofaTopA: '#A5B4FC',
      sofaTopB: '#6366F1',
      sofaSide: '#3730A3',
      sofaBack: '#EEF2FF',
      sofaArm: '#C7D2FE',
      sofaStroke: '#FFFFFF',
    };
  }
  if (tone === 'locked') {
    return {
      shadow: 'rgba(146, 64, 14, 0.28)',
      tableTopA: '#FEF3C7',
      tableTopB: '#FCD34D',
      tableSide: '#B45309',
      tableStroke: '#92400E',
      tableHighlight: 'rgba(255,255,255,0.65)',
      chairTopA: '#FDE68A',
      chairTopB: '#F59E0B',
      chairSide: '#92400E',
      chairBack: '#B45309',
      chairStroke: '#78350F',
      sofaTopA: '#FBBF24',
      sofaTopB: '#D97706',
      sofaSide: '#78350F',
      sofaBack: '#92400E',
      sofaArm: '#B45309',
      sofaStroke: '#78350F',
    };
  }
  if (tone === 'blocked') {
    return {
      shadow: 'rgba(153, 27, 27, 0.28)',
      tableTopA: '#FEE2E2',
      tableTopB: '#FCA5A5',
      tableSide: '#B91C1C',
      tableStroke: '#991B1B',
      tableHighlight: 'rgba(255,255,255,0.55)',
      chairTopA: '#FECACA',
      chairTopB: '#F87171',
      chairSide: '#991B1B',
      chairBack: '#DC2626',
      chairStroke: '#7F1D1D',
      sofaTopA: '#F87171',
      sofaTopB: '#DC2626',
      sofaSide: '#7F1D1D',
      sofaBack: '#991B1B',
      sofaArm: '#B91C1C',
      sofaStroke: '#7F1D1D',
    };
  }
  if (tone === 'vip') {
    return {
      shadow: 'rgba(120, 53, 15, 0.30)',
      tableTopA: '#FEF9E7',
      tableTopB: '#E7C17A',
      tableSide: '#92400E',
      tableStroke: '#78350F',
      tableHighlight: 'rgba(255,255,255,0.72)',
      chairTopA: '#FDE68A',
      chairTopB: '#D9A043',
      chairSide: '#78350F',
      chairBack: '#92400E',
      chairStroke: '#78350F',
      sofaTopA: '#D97706',
      sofaTopB: '#92400E',
      sofaSide: '#451A03',
      sofaBack: '#78350F',
      sofaArm: '#B45309',
      sofaStroke: '#451A03',
    };
  }
  // Default: warm natural oak tabletop + crisp indigo upholstered chairs & deep navy sofa
  return {
    shadow: 'rgba(15, 23, 42, 0.28)',
    tableTopA: '#FDF8F2',
    tableTopB: '#DCC3A1',
    tableSide: '#8C6239',
    tableStroke: '#6B4423',
    tableHighlight: 'rgba(255,255,255,0.78)',
    chairTopA: '#E0E7FF',
    chairTopB: '#94A3F5',
    chairSide: '#312E81',
    chairBack: '#1E2A8A',
    chairStroke: '#1E2A8A',
    sofaTopA: '#4F46E5',
    sofaTopB: '#312E81',
    sofaSide: '#1E1B4B',
    sofaBack: '#1E2A8A',
    sofaArm: '#3730A3',
    sofaStroke: '#1E1B4B',
  };
}

export function TableShapeIcon({
  shape,
  capacity,
  sofaSeats,
  chairSeats,
  size = 'md',
  tone = 'default',
}: TableShapeIconProps) {
  const uid = useId().replace(/:/g, '');
  const tGradId = `tt_${uid}`;
  const cGradId = `ct_${uid}`;
  const sGradId = `st_${uid}`;
  const chairCount = Math.max(0, Math.min(MAX_VISUAL_CHAIRS, Math.round(capacity)));
  const p = getTonePalette(tone);

  const dims =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'xl'
        ? 'h-20 w-28'
        : size === 'lg'
          ? 'h-16 w-22'
          : 'h-12 w-16';

  const renderDefs = () => (
    <defs>
      <linearGradient id={tGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={p.tableTopA} />
        <stop offset="100%" stopColor={p.tableTopB} />
      </linearGradient>
      <linearGradient id={cGradId} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={p.chairTopA} />
        <stop offset="100%" stopColor={p.chairTopB} />
      </linearGradient>
      <linearGradient id={sGradId} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={p.sofaTopA} />
        <stop offset="100%" stopColor={p.sofaTopB} />
      </linearGradient>
    </defs>
  );

  // Helper: 3D upholstered chair with extruded side, seat cushion, and outer backrest
  const renderChair3D = (
    cx: number,
    cy: number,
    w: number,
    h: number,
    deg: number,
    key: number | string,
  ) => (
    <g key={key} transform={`translate(${cx}, ${cy}) rotate(${deg})`}>
      {/* Soft cast shadow */}
      <rect
        x={-w / 2 + 0.6}
        y={-h / 2 + 2.4}
        width={w}
        height={h}
        rx={2.8}
        fill={p.shadow}
      />
      {/* 3D seat thickness skirt */}
      <rect
        x={-w / 2}
        y={-h / 2 + 1.8}
        width={w}
        height={h}
        rx={2.5}
        fill={p.chairSide}
      />
      {/* Cushioned seat top */}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={2.5}
        fill={`url(#${cGradId})`}
        stroke={p.chairStroke}
        strokeWidth={1.1}
      />
      {/* Curved 3D backrest along outer edge (top in local space) */}
      <rect
        x={-w / 2 - 0.3}
        y={-h / 2 - 1.2}
        width={w + 0.6}
        height={Math.max(2.8, h * 0.36)}
        rx={1.8}
        fill={p.chairBack}
        stroke={p.chairStroke}
        strokeWidth={0.7}
      />
      {/* Top specular highlight on backrest */}
      <line
        x1={-w / 2 + 1.6}
        y1={-h / 2 - 0.2}
        x2={w / 2 - 1.6}
        y2={-h / 2 - 0.2}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth={0.9}
        strokeLinecap="round"
      />
    </g>
  );

  // Helper: 3D plush sofa with shadow, extruded base, armrests, cushion seams & raised backrest
  const renderSofa3D = (
    x: number,
    y: number,
    w: number,
    h: number,
    backOnTop: boolean,
    segments: number,
  ) => {
    const segCount = Math.max(1, Math.min(6, segments));
    const armW = 4.6;
    const innerX = x + armW - 0.5;
    const innerW = w - (armW - 0.5) * 2;
    const dividers = Array.from(
      { length: segCount - 1 },
      (_, i) => innerX + (innerW / segCount) * (i + 1),
    );
    const backH = 6.2;
    const backY = backOnTop ? y - 1.2 : y + h - backH + 1.2;

    return (
      <g>
        {/* Floor cast shadow */}
        <rect
          x={x + 1.4}
          y={y + 4.4}
          width={w}
          height={h}
          rx={5}
          fill={p.shadow}
        />
        {/* Extruded 3D base skirt */}
        <rect
          x={x}
          y={y + 3.2}
          width={w}
          height={h}
          rx={4.5}
          fill={p.sofaSide}
        />
        {/* Main plush seat body */}
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={4.5}
          fill={`url(#${sGradId})`}
          stroke={p.sofaStroke}
          strokeWidth={1.3}
        />
        {/* Left & Right 3D Armrests */}
        <rect
          x={x - 1}
          y={y + 0.5}
          width={armW}
          height={h - 0.5}
          rx={2.2}
          fill={p.sofaArm}
          stroke={p.sofaStroke}
          strokeWidth={1}
        />
        <rect
          x={x + w - armW + 1}
          y={y + 0.5}
          width={armW}
          height={h - 0.5}
          rx={2.2}
          fill={p.sofaArm}
          stroke={p.sofaStroke}
          strokeWidth={1}
        />
        {/* Raised 3D backrest bolster */}
        <rect
          x={x + 0.8}
          y={backY}
          width={w - 1.6}
          height={backH}
          rx={3}
          fill={p.sofaBack}
          stroke={p.sofaStroke}
          strokeWidth={1}
        />
        {/* Specular cushion sheen */}
        <line
          x1={x + 5}
          y1={backY + 1.6}
          x2={x + w - 5}
          y2={backY + 1.6}
          stroke="rgba(255,255,255,0.42)"
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        {/* Tufted cushion divider creases */}
        {dividers.map((dx, i) => (
          <line
            key={i}
            x1={dx}
            y1={backOnTop ? y + backH : y + 1.5}
            x2={dx}
            y2={backOnTop ? y + h - 1.5 : y + h - backH + 0.5}
            stroke={p.sofaStroke}
            strokeWidth={1.3}
            strokeOpacity={0.65}
          />
        ))}
      </g>
    );
  };

  if (shape === 'sofa') {
    const comp = resolveSofaComposition(capacity, sofaSeats, chairSeats);
    const visualSofa = Math.max(0, Math.min(12, comp.sofa));
    const visualChairs = Math.max(0, Math.min(16, comp.chairs));

    const tableX = 18;
    const tableY = 34;
    const tableW = 64;
    const tableH = 30;

    const showFacingSofas = visualSofa >= 3 && visualChairs === 0;
    const showTopSofa = visualSofa > 0;
    const topSofaSegments = showFacingSofas ? Math.ceil(visualSofa / 2) : visualSofa;
    const bottomSofaSegments = showFacingSofas ? Math.floor(visualSofa / 2) : 0;

    let leftCount = 0;
    let rightCount = 0;
    let bottomCount = visualChairs;
    if (bottomCount >= 5) {
      leftCount = 1;
      rightCount = 1;
      bottomCount -= 2;
    }
    const chairW = Math.min(12.5, Math.max(6, (tableW - 6) / Math.max(bottomCount, 1) - 3));
    const chairH = 9.5;

    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dims} shrink-0 overflow-visible`}
        aria-hidden="true"
      >
        {renderDefs()}
        {showTopSofa && renderSofa3D(tableX - 3, 12, tableW + 6, 17, true, topSofaSegments)}
        {showFacingSofas &&
          renderSofa3D(tableX - 3, tableY + tableH + 6, tableW + 6, 17, false, bottomSofaSegments)}

        {/* 3D Chairs combined around table */}
        {Array.from({ length: bottomCount }, (_, i) => {
          const cx = tableX + (tableW / (bottomCount + 1)) * (i + 1);
          return renderChair3D(cx, tableY + tableH + 11.5, chairW, chairH, 180, `sb-${i}`);
        })}
        {leftCount > 0 &&
          renderChair3D(tableX - 9, tableY + tableH / 2, 11, chairH, -90, 'sl')}
        {rightCount > 0 &&
          renderChair3D(tableX + tableW + 9, tableY + tableH / 2, 11, chairH, 90, 'sr')}

        {/* 3D Extruded Table */}
        <rect
          x={tableX + 1.5}
          y={tableY + 5.5}
          width={tableW}
          height={tableH}
          rx={6}
          fill={p.shadow}
        />
        <rect
          x={tableX}
          y={tableY + 3.8}
          width={tableW}
          height={tableH}
          rx={5.5}
          fill={p.tableSide}
        />
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          rx={5.5}
          fill={`url(#${tGradId})`}
          stroke={p.tableStroke}
          strokeWidth={1.6}
        />
        <rect
          x={tableX + 3}
          y={tableY + 2.5}
          width={tableW - 6}
          height={tableH * 0.34}
          rx={3}
          fill={p.tableHighlight}
          opacity={0.45}
        />
      </svg>
    );
  }

  if (shape === 'round') {
    const cx = 50;
    const cy = 49;
    const tableR = 20.5;
    const chairDist = 33.5;
    const chairW = chairCount > 12 ? 8.5 : chairCount > 8 ? 10 : 12;
    const chairH = chairCount > 12 ? 7 : 9;

    const chairs = Array.from({ length: chairCount }, (_, i) => {
      const angle = (Math.PI * 2 * i) / chairCount - Math.PI / 2;
      return {
        x: cx + Math.cos(angle) * chairDist,
        y: cy + Math.sin(angle) * chairDist,
        deg: (angle * 180) / Math.PI + 90,
      };
    });

    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dims} shrink-0 overflow-visible`}
        aria-hidden="true"
      >
        {renderDefs()}
        {chairs.map((c, idx) => renderChair3D(c.x, c.y, chairW, chairH, c.deg, idx))}
        {/* 3D Cast Shadow */}
        <ellipse cx={cx + 1.5} cy={cy + 6.5} rx={tableR + 0.5} ry={tableR - 0.5} fill={p.shadow} />
        {/* 3D Extruded Table Rim */}
        <circle cx={cx} cy={cy + 4.2} r={tableR} fill={p.tableSide} />
        {/* Tabletop Surface */}
        <circle
          cx={cx}
          cy={cy}
          r={tableR}
          fill={`url(#${tGradId})`}
          stroke={p.tableStroke}
          strokeWidth={1.7}
        />
        {/* Specular highlight crescent */}
        <ellipse
          cx={cx - 4}
          cy={cy - 6}
          rx={tableR * 0.52}
          ry={tableR * 0.28}
          transform={`rotate(-22 ${cx - 4} ${cy - 6})`}
          fill={p.tableHighlight}
          opacity={0.5}
        />
      </svg>
    );
  }

  if (shape === 'long') {
    const tableX = 16;
    const tableY = 30;
    const tableW = 68;
    const tableH = 38;

    let leftCount = 0;
    let rightCount = 0;
    let remaining = chairCount;
    if (remaining >= 6 && remaining % 2 === 1) {
      leftCount = 1;
      remaining -= 1;
    } else if (remaining >= 8) {
      leftCount = 1;
      rightCount = 1;
      remaining -= 2;
    }
    const topCount = Math.ceil(remaining / 2);
    const bottomCount = Math.floor(remaining / 2);
    const chairW = Math.min(11.5, Math.max(5.8, (tableW - 8) / Math.max(topCount, 1) - 3));
    const chairH = 9;

    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dims} shrink-0 overflow-visible`}
        aria-hidden="true"
      >
        {renderDefs()}
        {Array.from({ length: topCount }, (_, i) => {
          const x = tableX + (tableW / (topCount + 1)) * (i + 1);
          return renderChair3D(x, tableY - 9.5, chairW, chairH, 0, `lt-${i}`);
        })}
        {Array.from({ length: bottomCount }, (_, i) => {
          const x = tableX + (tableW / (bottomCount + 1)) * (i + 1);
          return renderChair3D(x, tableY + tableH + 10.5, chairW, chairH, 180, `lb-${i}`);
        })}
        {leftCount > 0 && renderChair3D(tableX - 9, tableY + tableH / 2, 11.5, chairH, -90, 'll')}
        {rightCount > 0 && renderChair3D(tableX + tableW + 9, tableY + tableH / 2, 11.5, chairH, 90, 'lr')}

        {/* 3D Extruded Long Tabletop */}
        <rect x={tableX + 1.5} y={tableY + 6} width={tableW} height={tableH} rx={6.5} fill={p.shadow} />
        <rect x={tableX} y={tableY + 4} width={tableW} height={tableH} rx={6} fill={p.tableSide} />
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          rx={6}
          fill={`url(#${tGradId})`}
          stroke={p.tableStroke}
          strokeWidth={1.7}
        />
        <rect
          x={tableX + 3.5}
          y={tableY + 3}
          width={tableW - 7}
          height={tableH * 0.34}
          rx={3.5}
          fill={p.tableHighlight}
          opacity={0.45}
        />
      </svg>
    );
  }

  // Default: 3D Square Table with balanced chairs on 4 sides
  const sqX = 30;
  const sqY = 29;
  const sqSize = 40;
  const sides = [0, 0, 0, 0]; // top, right, bottom, left
  for (let i = 0; i < chairCount; i++) {
    sides[i % 4] += 1;
  }
  const [topS, rightS, bottomS, leftS] = sides;
  const maxSide = Math.max(topS, rightS, bottomS, leftS, 1);
  const sqChairLen = Math.min(12.5, Math.max(6, (sqSize - 4) / maxSide - 2.5));
  const sqChairThick = 9;

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${dims} shrink-0 overflow-visible`}
      aria-hidden="true"
    >
      {renderDefs()}
      {Array.from({ length: topS }, (_, i) => {
        const cx = sqX + (sqSize / (topS + 1)) * (i + 1);
        return renderChair3D(cx, sqY - 9.5, sqChairLen, sqChairThick, 0, `qt-${i}`);
      })}
      {Array.from({ length: bottomS }, (_, i) => {
        const cx = sqX + (sqSize / (bottomS + 1)) * (i + 1);
        return renderChair3D(cx, sqY + sqSize + 10.5, sqChairLen, sqChairThick, 180, `qb-${i}`);
      })}
      {Array.from({ length: leftS }, (_, i) => {
        const cy = sqY + (sqSize / (leftS + 1)) * (i + 1);
        return renderChair3D(sqX - 9.5, cy, sqChairLen, sqChairThick, -90, `ql-${i}`);
      })}
      {Array.from({ length: rightS }, (_, i) => {
        const cy = sqY + (sqSize / (rightS + 1)) * (i + 1);
        return renderChair3D(sqX + sqSize + 9.5, cy, sqChairLen, sqChairThick, 90, `qr-${i}`);
      })}

      {/* 3D Extruded Square Tabletop */}
      <rect x={sqX + 1.5} y={sqY + 6} width={sqSize} height={sqSize} rx={6.5} fill={p.shadow} />
      <rect x={sqX} y={sqY + 4} width={sqSize} height={sqSize} rx={6} fill={p.tableSide} />
      <rect
        x={sqX}
        y={sqY}
        width={sqSize}
        height={sqSize}
        rx={6}
        fill={`url(#${tGradId})`}
        stroke={p.tableStroke}
        strokeWidth={1.7}
      />
      <rect
        x={sqX + 3}
        y={sqY + 3}
        width={sqSize - 6}
        height={sqSize * 0.36}
        rx={3.5}
        fill={p.tableHighlight}
        opacity={0.45}
      />
    </svg>
  );
}
