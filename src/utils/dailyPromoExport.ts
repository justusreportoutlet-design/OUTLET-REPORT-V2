import {
  getEffectiveMenuCatalog,
  getMenuSalesAggregated,
  isNpdOrEnhancement,
  type MenuStrategiItem,
} from '../data/menuStrategiCatalog';
import { OUTLETS } from '../data/menus';

export interface PromoLineItem {
  label: string;
  unit: 'Porsi' | 'Pcs';
  todayQty: number;
  mtdQty: number;
}

export interface DailyPromoRecordData {
  outletLabel: string;
  dateISO: string;
  dateFormattedEN: string;
  comboItems: PromoLineItem[];
  holidayItem: PromoLineItem;
  npdItems: PromoLineItem[];
}

interface MatchRule {
  label: string;
  unit: 'Porsi' | 'Pcs';
  matchers: string[];
}

const COMBO_RULES: readonly MatchRule[] = [
  {
    label: 'Star Combo - American Fish & Asian Chicken',
    unit: 'Porsi',
    matchers: ['star combo', 'american fish & asian chicken'],
  },
  {
    label: 'Great Combo - Grilled Chicken & Chicken Amiyaki',
    unit: 'Porsi',
    matchers: ['great combo', 'grilled chicken & chicken amiyaki'],
  },
  {
    label: 'Ultimate Combo - Chicken Melt & Spaghetti Bolognese',
    unit: 'Porsi',
    matchers: [
      'ultimate combo',
      'ultime combo',
      'chicken melt & spaghetti',
    ],
  },
];

const HOLIDAY_RULE: MatchRule = {
  label: 'Holiday Dining Set',
  unit: 'Porsi',
  matchers: ['holiday dining'],
};

const CANONICAL_NPD_RULES: readonly MatchRule[] = [
  {
    label: 'Baby Cos Caesar Salad',
    unit: 'Porsi',
    matchers: ['baby cos caesar salad'],
  },
  {
    label: 'Chicken Parmigiana',
    unit: 'Porsi',
    matchers: ['chicken parmigiana'],
  },
  {
    label: 'Japanese Yakiniku Striploin Wagyu MB5+',
    unit: 'Porsi',
    matchers: ['japanese yakiniku striploin', 'japanese yakiniku stiploin'],
  },
  {
    label: 'Baked Rigatoni Al Ragout',
    unit: 'Porsi',
    matchers: ['baked rigatoni al ragout'],
  },
  {
    label: 'Rigatoni Spicy Pesto With Herbs Chicken',
    unit: 'Porsi',
    matchers: ['rigatoni spicy pesto'],
  },
  {
    label: 'Royale Beef Cordon Bleu',
    unit: 'Porsi',
    matchers: ['royale beef cordon bleu', 'royale beef cordon blue'],
  },
  {
    label: 'Pappardelle Aglio Olio Smoked Duck',
    unit: 'Porsi',
    matchers: ['pappardelle aglio olio smoked duck', 'pappardelle agilo olio'],
  },
  {
    label: 'Pappardelle Crema Con Dory',
    unit: 'Porsi',
    matchers: ['papardelle crema con dory', 'pappardelle crema con dory'],
  },
  {
    label: 'Yuzu Breeze',
    unit: 'Pcs',
    matchers: ['yuzu breeze'],
  },
  {
    label: 'Ceremonial Matcha Latte',
    unit: 'Porsi',
    matchers: ['ceremonial matcha latte'],
  },
  {
    label: 'Ceremonial Matcha Berry Latte',
    unit: 'Porsi',
    matchers: ['ceremonial matcha berry latte'],
  },
  {
    label: 'Tiramisu Oat Latte',
    unit: 'Porsi',
    matchers: ['tiramisu oat latte'],
  },
];

function formatDateEN(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  const datePart = dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const dayPart = dt.toLocaleDateString('en-US', { weekday: 'long' });
  return `${datePart} / ${dayPart}`;
}

function findMatchingItems(
  catalog: readonly MenuStrategiItem[],
  matchers: readonly string[],
): MenuStrategiItem[] {
  return catalog.filter((item) => {
    const lower = item.name.toLowerCase();
    return matchers.some((m) => lower.includes(m));
  });
}

function sumSalesForItems(
  items: readonly MenuStrategiItem[],
  salesMap: Record<string, number>,
): number {
  let sum = 0;
  for (const it of items) {
    sum += Math.max(0, Math.round(Number(salesMap[it.id]) || 0));
  }
  return sum;
}

export function buildDailyPromoRecordData(
  selectedOutlet: string,
  todayISO: string,
): DailyPromoRecordData {
  const targetOutlets =
    selectedOutlet === 'ALL' ? [...OUTLETS] : [selectedOutlet.trim()];
  const monthPrefix = todayISO.slice(0, 7);

  const catalog = getEffectiveMenuCatalog();
  const todaySalesMap = getMenuSalesAggregated(
    targetOutlets,
    (d) => d === todayISO,
  );
  const mtdSalesMap = getMenuSalesAggregated(
    targetOutlets,
    (d) => d.startsWith(monthPrefix) && d <= todayISO,
  );

  const matchedIds = new Set<string>();

  const comboItems: PromoLineItem[] = COMBO_RULES.map((rule) => {
    const matches = findMatchingItems(catalog, rule.matchers);
    for (const m of matches) matchedIds.add(m.id);
    return {
      label: rule.label,
      unit: rule.unit,
      todayQty: sumSalesForItems(matches, todaySalesMap),
      mtdQty: sumSalesForItems(matches, mtdSalesMap),
    };
  });

  const holidayMatches = findMatchingItems(catalog, HOLIDAY_RULE.matchers);
  for (const m of holidayMatches) matchedIds.add(m.id);
  const holidayItem: PromoLineItem = {
    label: HOLIDAY_RULE.label,
    unit: HOLIDAY_RULE.unit,
    todayQty: sumSalesForItems(holidayMatches, todaySalesMap),
    mtdQty: sumSalesForItems(holidayMatches, mtdSalesMap),
  };

  const npdItems: PromoLineItem[] = CANONICAL_NPD_RULES.map((rule) => {
    const matches = findMatchingItems(catalog, rule.matchers);
    for (const m of matches) matchedIds.add(m.id);
    return {
      label: rule.label,
      unit: rule.unit,
      todayQty: sumSalesForItems(matches, todaySalesMap),
      mtdQty: sumSalesForItems(matches, mtdSalesMap),
    };
  });

  // Also include any additional catalog items marked NPD / ENHANCMENT
  for (const item of catalog) {
    if (matchedIds.has(item.id)) continue;
    if (!isNpdOrEnhancement(item)) continue;
    npdItems.push({
      label: item.name,
      unit: item.category.toUpperCase().includes('MOCKTAIL') ? 'Pcs' : 'Porsi',
      todayQty: Math.max(0, Math.round(Number(todaySalesMap[item.id]) || 0)),
      mtdQty: Math.max(0, Math.round(Number(mtdSalesMap[item.id]) || 0)),
    });
  }

  return {
    outletLabel:
      selectedOutlet === 'ALL'
        ? 'SEMUA OUTLET'
        : selectedOutlet.trim().toUpperCase(),
    dateISO: todayISO,
    dateFormattedEN: formatDateEN(todayISO),
    comboItems,
    holidayItem,
    npdItems,
  };
}

function fmtQtyUnit(qty: number, unit: 'Porsi' | 'Pcs'): string {
  return qty > 0 ? `${qty} ${unit}` : `- ${unit}`;
}

export function buildDailyPromoWhatsAppText(data: DailyPromoRecordData): string {
  const lines: string[] = [
    '*DAILY PROMO RECORD*',
    '',
    `*OUTLET : ${data.outletLabel}*`,
    `*DATE : ${data.dateFormattedEN}*`,
    '',
    '*BEST 3 COMBO PACKAGES*',
    ...data.comboItems.map(
      (item) => `* ${item.label} : ${fmtQtyUnit(item.todayQty, item.unit)}`,
    ),
    '',
    `*HOLIDAY DINING SET* : ${fmtQtyUnit(data.holidayItem.todayQty, data.holidayItem.unit)}`,
    '',
    '*MTD BEST 3 COMBO PACKAGES*',
    ...data.comboItems.map(
      (item) => `* ${item.label} : ${fmtQtyUnit(item.mtdQty, item.unit)}`,
    ),
    '',
    `*MTD HOLIDAY DINING SET : ${data.holidayItem.mtdQty > 0 ? `${data.holidayItem.mtdQty} ${data.holidayItem.unit}` : '-'}*`,
    '',
    '*NPD :*',
    ...data.npdItems.map(
      (item) => `* ${item.label} : ${fmtQtyUnit(item.todayQty, item.unit)}`,
    ),
    '',
    '*MTD NPD :*',
    ...data.npdItems.map(
      (item) => `* ${item.label} : ${fmtQtyUnit(item.mtdQty, item.unit)}`,
    ),
    '',
    '*THANK YOU 😊🙏🏻*',
  ];
  return lines.join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderDailyPromoCanvasDataUrl(data: DailyPromoRecordData): string {
  const width = 1080;
  const pad = 44;
  const innerW = width - pad * 2;
  const rowH = 44;
  const headerH = 176;
  const comboCardH = 62 + (data.comboItems.length + 1) * rowH + 18;
  const npdCardH = 62 + data.npdItems.length * rowH + 18;
  const footerH = 74;
  const height = headerH + 28 + comboCardH + 24 + npdCardH + 24 + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#F4F5F9';
  ctx.fillRect(0, 0, width, height);

  // Header gradient banner
  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#1E2A8A');
  grad.addColorStop(0.55, '#3B5BDB');
  grad.addColorStop(1, '#6C3BFF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  // Header text
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('DAILY PROMO & NPD PERFORMANCE', pad, 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('DAILY PROMO RECORD', pad, 102);

  ctx.fillStyle = '#E0E7FF';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `OUTLET : ${data.outletLabel}   •   DATE : ${data.dateFormattedEN}`,
    pad,
    144,
  );

  // Helper to draw a structured section table card
  const drawTableCard = (
    topY: number,
    title: string,
    accent: string,
    items: PromoLineItem[],
    extraRow?: PromoLineItem,
  ): number => {
    const totalRows = items.length + (extraRow ? 1 : 0);
    const cardH = 62 + totalRows * rowH + 18;

    drawRoundedRect(ctx, pad, topY, innerW, cardH, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Card header band
    ctx.save();
    drawRoundedRect(ctx, pad, topY, innerW, 56, 20);
    ctx.clip();
    ctx.fillStyle = '#EEF2FF';
    ctx.fillRect(pad, topY, innerW, 56);
    ctx.restore();

    ctx.fillStyle = accent;
    ctx.fillRect(pad + 22, topY + 18, 6, 22);

    ctx.fillStyle = '#1E2A8A';
    ctx.font = '900 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, pad + 40, topY + 36);

    // Column labels
    const colTodayX = width - pad - 210;
    const colMtdX = width - pad - 32;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '800 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('TODAY', colTodayX, topY + 35);
    ctx.fillText('MTD', colMtdX, topY + 35);
    ctx.textAlign = 'left';

    let rowY = topY + 62;
    const all = extraRow ? [...items, extraRow] : items;
    all.forEach((item, idx) => {
      const isExtra = Boolean(extraRow && idx === all.length - 1);
      if (isExtra) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(pad + 2, rowY, innerW - 4, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#FAFBFF';
        ctx.fillRect(pad + 2, rowY, innerW - 4, rowH);
      }

      if (idx > 0) {
        ctx.strokeStyle = '#EEF2F7';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad + 20, rowY);
        ctx.lineTo(width - pad - 20, rowY);
        ctx.stroke();
      }

      ctx.fillStyle = isExtra ? '#1E2A8A' : '#0F172A';
      ctx.font = isExtra
        ? '800 18px system-ui, -apple-system, sans-serif'
        : '600 18px system-ui, -apple-system, sans-serif';
      const labelText = isExtra ? item.label.toUpperCase() : item.label;
      const maxLabelW = colTodayX - (pad + 26) - 165;
      ctx.fillText(labelText, pad + 26, rowY + 29, maxLabelW);

      // Today badge/text
      ctx.textAlign = 'right';
      ctx.fillStyle = item.todayQty > 0 ? '#1E2A8A' : '#94A3B8';
      ctx.font = item.todayQty > 0
        ? '800 18px ui-monospace, monospace'
        : '600 17px ui-monospace, monospace';
      ctx.fillText(fmtQtyUnit(item.todayQty, item.unit), colTodayX, rowY + 29);

      // MTD badge/text
      ctx.fillStyle = item.mtdQty > 0 ? '#047857' : '#94A3B8';
      ctx.font = item.mtdQty > 0
        ? '800 18px ui-monospace, monospace'
        : '600 17px ui-monospace, monospace';
      ctx.fillText(fmtQtyUnit(item.mtdQty, item.unit), colMtdX, rowY + 29);
      ctx.textAlign = 'left';

      rowY += rowH;
    });

    return topY + cardH;
  };

  let curY = headerH + 28;
  curY = drawTableCard(
    curY,
    'BEST 3 COMBO PACKAGES & HOLIDAY DINING SET',
    '#6C3BFF',
    data.comboItems,
    data.holidayItem,
  );

  curY += 24;
  curY = drawTableCard(
    curY,
    'NEW PRODUCT DEVELOPMENT (NPD & ENHANCEMENT)',
    '#3B5BDB',
    data.npdItems,
  );

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '700 17px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `THANK YOU  •  ${data.outletLabel}  •  ${data.dateFormattedEN}`,
    width / 2,
    curY + 46,
  );

  return canvas.toDataURL('image/png');
}

export async function copyPromoImageToClipboard(dataUrl: string): Promise<boolean> {
  if (!dataUrl || typeof navigator === 'undefined' || !navigator.clipboard?.write) {
    return false;
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const item = new ClipboardItem({ 'image/png': blob });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}

export function downloadPromoImagePng(
  dataUrl: string,
  outletLabel: string,
  dateISO: string,
): void {
  if (!dataUrl) return;
  const safeOutlet = outletLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `Daily-Promo-Record-${safeOutlet}-${dateISO}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
