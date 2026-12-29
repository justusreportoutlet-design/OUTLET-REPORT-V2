import { resolveSofaComposition, type TableShape } from '../utils/tableCapacity';

interface TableShapeIconProps {
  shape: TableShape;
  capacity: number;
  sofaSeats?: number;
  chairSeats?: number;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'default' | 'selected' | 'blocked' | 'locked' | 'vip';
}

const MAX_VISUAL_CHAIRS = 20;

export function TableShapeIcon({
  shape,
  capacity,
  sofaSeats,
  chairSeats,
  size = 'md',
  tone = 'default',
}: TableShapeIconProps) {
  const chairCount = Math.max(0, Math.min(MAX_VISUAL_CHAIRS, Math.round(capacity)));
  const palette =
    tone === 'selected'
      ? {
          tableFill: '#FFFFFF',
          tableStroke: '#E0E7FF',
          chairFill: '#C7D2FE',
          chairStroke: '#FFFFFF',
          sofaFill: '#818CF8',
          sofaBack: '#E0E7FF',
          sofaStroke: '#FFFFFF',
        }
      : tone === 'locked'
        ? {
            tableFill: '#FDE68A',
            tableStroke: '#D97706',
            chairFill: '#FCD34D',
            chairStroke: '#B45309',
            sofaFill: '#F59E0B',
            sofaBack: '#B45309',
            sofaStroke: '#92400E',
          }
        : tone === 'blocked'
          ? {
              tableFill: '#FECACA',
              tableStroke: '#DC2626',
              chairFill: '#FCA5A5',
              chairStroke: '#B91C1C',
              sofaFill: '#F87171',
              sofaBack: '#B91C1C',
              sofaStroke: '#991B1B',
            }
          : tone === 'vip'
            ? {
                tableFill: '#FEF3C7',
                tableStroke: '#B45309',
                chairFill: '#FDE68A',
                chairStroke: '#92400E',
                sofaFill: '#D97706',
                sofaBack: '#92400E',
                sofaStroke: '#78350F',
              }
            : {
                tableFill: '#EEF2FF',
                tableStroke: '#1E2A8A',
                chairFill: '#C7D2FE',
                chairStroke: '#1E2A8A',
                sofaFill: '#4F46E5',
                sofaBack: '#1E2A8A',
                sofaStroke: '#1E2A8A',
              };

  const dims =
    size === 'sm'
      ? 'h-8 w-8'
      : size === 'lg'
        ? 'h-14 w-20'
        : 'h-11 w-14';

  if (shape === 'sofa') {
    const comp = resolveSofaComposition(capacity, sofaSeats, chairSeats);
    const visualSofa = Math.max(0, Math.min(12, comp.sofa));
    const visualChairs = Math.max(0, Math.min(16, comp.chairs));

    const tableX = 18;
    const tableY = 34;
    const tableW = 64;
    const tableH = 32;

    const renderSofaBench = (
      x: number,
      y: number,
      w: number,
      h: number,
      backOnTop: boolean,
      segments: number,
    ) => {
      const segCount = Math.max(1, Math.min(6, segments));
      const dividers = Array.from({ length: segCount - 1 }, (_, i) => {
        return x + (w / segCount) * (i + 1);
      });
      const backH = 5.5;
      return (
        <g>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx={4}
            fill={palette.sofaFill}
            stroke={palette.sofaStroke}
            strokeWidth={2}
          />
          <rect
            x={x + 1}
            y={backOnTop ? y + 1 : y + h - backH - 1}
            width={w - 2}
            height={backH}
            rx={2.5}
            fill={palette.sofaBack}
          />
          {dividers.map((dx, i) => (
            <line
              key={i}
              x1={dx}
              y1={backOnTop ? y + backH + 1 : y + 2}
              x2={dx}
              y2={backOnTop ? y + h - 2 : y + h - backH - 1}
              stroke={palette.sofaStroke}
              strokeWidth={1.6}
              strokeOpacity={0.7}
            />
          ))}
        </g>
      );
    };

    const showFacingSofas = visualSofa >= 3 && visualChairs === 0;
    const showTopSofa = visualSofa > 0;
    const topSofaSegments = showFacingSofas ? Math.ceil(visualSofa / 2) : visualSofa;
    const bottomSofaSegments = showFacingSofas ? Math.floor(visualSofa / 2) : 0;

    // Distribute combined chairs on bottom (and ends if many)
    let leftCount = 0;
    let rightCount = 0;
    let bottomCount = visualChairs;
    if (bottomCount >= 5) {
      leftCount = 1;
      rightCount = 1;
      bottomCount -= 2;
    }
    const chairW = Math.min(12, Math.max(5.5, (tableW - 6) / Math.max(bottomCount, 1) - 3));
    const chairH = 9;
    const bottomChairs = Array.from({ length: bottomCount }, (_, i) => ({
      x: tableX + (tableW / (bottomCount + 1)) * (i + 1) - chairW / 2,
      y: tableY + tableH + 5,
      w: chairW,
      h: chairH,
    }));
    const endChairs: Array<{ x: number; y: number; w: number; h: number }> = [];
    if (leftCount) {
      endChairs.push({
        x: tableX - chairH - 4,
        y: tableY + tableH / 2 - 5.5,
        w: chairH,
        h: 11,
      });
    }
    if (rightCount) {
      endChairs.push({
        x: tableX + tableW + 4,
        y: tableY + tableH / 2 - 5.5,
        w: chairH,
        h: 11,
      });
    }

    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dims} shrink-0`}
        aria-hidden="true"
      >
        {showTopSofa && renderSofaBench(tableX - 2, 13, tableW + 4, 16, true, topSofaSegments)}
        {showFacingSofas &&
          renderSofaBench(tableX - 2, tableY + tableH + 5, tableW + 4, 16, false, bottomSofaSegments)}
        {[...bottomChairs, ...endChairs].map((c, idx) => (
          <rect
            key={idx}
            x={c.x}
            y={c.y}
            width={c.w}
            height={c.h}
            rx={2.5}
            fill={palette.chairFill}
            stroke={palette.chairStroke}
            strokeWidth={2}
          />
        ))}
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          rx={5}
          fill={palette.tableFill}
          stroke={palette.tableStroke}
          strokeWidth={3}
        />
      </svg>
    );
  }

  if (shape === 'round') {
    const cx = 50;
    const cy = 50;
    const tableR = 20;
    const chairDist = 33;
    const chairR = chairCount > 12 ? 4.2 : chairCount > 8 ? 5 : 6;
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
        className={`${dims} shrink-0`}
        aria-hidden="true"
      >
        {chairs.map((c, idx) => (
          <g key={idx} transform={`translate(${c.x}, ${c.y}) rotate(${c.deg})`}>
            <rect
              x={-chairR}
              y={-chairR * 0.72}
              width={chairR * 2}
              height={chairR * 1.44}
              rx={chairR * 0.45}
              fill={palette.chairFill}
              stroke={palette.chairStroke}
              strokeWidth={2}
            />
          </g>
        ))}
        <circle
          cx={cx}
          cy={cy}
          r={tableR}
          fill={palette.tableFill}
          stroke={palette.tableStroke}
          strokeWidth={3}
        />
      </svg>
    );
  }

  if (shape === 'long') {
    // Long rectangular table with chairs balanced top/bottom (and ends if >= 6 & odd/large)
    const tableX = 16;
    const tableY = 30;
    const tableW = 68;
    const tableH = 40;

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

    const chairW = Math.min(11, Math.max(5.5, (tableW - 8) / Math.max(topCount, 1) - 3));
    const chairH = 8.5;

    const makeHorizontalRow = (count: number, y: number) => {
      if (count <= 0) return [];
      const gap = tableW / (count + 1);
      return Array.from({ length: count }, (_, i) => ({
        x: tableX + gap * (i + 1) - chairW / 2,
        y,
        w: chairW,
        h: chairH,
      }));
    };

    const topChairs = makeHorizontalRow(topCount, tableY - chairH - 4);
    const bottomChairs = makeHorizontalRow(bottomCount, tableY + tableH + 4);
    const endChairs: Array<{ x: number; y: number; w: number; h: number }> = [];
    if (leftCount) {
      endChairs.push({
        x: tableX - chairH - 4,
        y: tableY + tableH / 2 - 5.5,
        w: chairH,
        h: 11,
      });
    }
    if (rightCount) {
      endChairs.push({
        x: tableX + tableW + 4,
        y: tableY + tableH / 2 - 5.5,
        w: chairH,
        h: 11,
      });
    }

    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dims} shrink-0`}
        aria-hidden="true"
      >
        {[...topChairs, ...bottomChairs, ...endChairs].map((c, idx) => (
          <rect
            key={idx}
            x={c.x}
            y={c.y}
            width={c.w}
            height={c.h}
            rx={2.5}
            fill={palette.chairFill}
            stroke={palette.chairStroke}
            strokeWidth={2}
          />
        ))}
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          rx={6}
          fill={palette.tableFill}
          stroke={palette.tableStroke}
          strokeWidth={3}
        />
      </svg>
    );
  }

  // Default: square table ('square') with chairs balanced across 4 sides
  const sqX = 30;
  const sqY = 30;
  const sqSize = 40;
  const sides = [0, 0, 0, 0]; // top, right, bottom, left
  for (let i = 0; i < chairCount; i++) {
    sides[i % 4] += 1;
  }
  const [topS, rightS, bottomS, leftS] = sides;
  const sqChairThick = 8.5;
  const maxSide = Math.max(topS, rightS, bottomS, leftS, 1);
  const sqChairLen = Math.min(12, Math.max(5.5, (sqSize - 4) / maxSide - 2.5));

  const placeHoriz = (count: number, y: number) =>
    Array.from({ length: count }, (_, i) => ({
      x: sqX + (sqSize / (count + 1)) * (i + 1) - sqChairLen / 2,
      y,
      w: sqChairLen,
      h: sqChairThick,
    }));

  const placeVert = (count: number, x: number) =>
    Array.from({ length: count }, (_, i) => ({
      x,
      y: sqY + (sqSize / (count + 1)) * (i + 1) - sqChairLen / 2,
      w: sqChairThick,
      h: sqChairLen,
    }));

  const sqChairs = [
    ...placeHoriz(topS, sqY - sqChairThick - 4),
    ...placeHoriz(bottomS, sqY + sqSize + 4),
    ...placeVert(leftS, sqX - sqChairThick - 4),
    ...placeVert(rightS, sqX + sqSize + 4),
  ];

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${dims} shrink-0`}
      aria-hidden="true"
    >
      {sqChairs.map((c, idx) => (
        <rect
          key={idx}
          x={c.x}
          y={c.y}
          width={c.w}
          height={c.h}
          rx={2.5}
          fill={palette.chairFill}
          stroke={palette.chairStroke}
          strokeWidth={2}
        />
      ))}
      <rect
        x={sqX}
        y={sqY}
        width={sqSize}
        height={sqSize}
        rx={6}
        fill={palette.tableFill}
        stroke={palette.tableStroke}
        strokeWidth={3}
      />
    </svg>
  );
}
