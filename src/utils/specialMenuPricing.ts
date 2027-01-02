import {
  getEffectiveMenuCatalog,
  type MenuStrategiItem,
} from '../data/menuStrategiCatalog';
import type { SubmissionRecord } from '../types/report';

export const SPECIAL_MENU_TAX_SERVICE_RATE = 0.155;
export const SPECIAL_MENU_TAX_SERVICE_MULTIPLIER = 1 + SPECIAL_MENU_TAX_SERVICE_RATE;

export function isSpecialMenuWithTax(menuId?: string): boolean {
  return (
    menuId === 'cityLedger' ||
    menuId === 'customerSatisfaction' ||
    menuId === 'complimentary'
  );
}

export function calcPriceWithTaxService(basePrice: number): number {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return 0;
  return Math.max(0, Math.round(basePrice * SPECIAL_MENU_TAX_SERVICE_MULTIPLIER));
}

function parseRawNumeric(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== 'string') return 0;
  const cleaned = raw.trim().replace(/[^\d.,-]/g, '');
  if (!cleaned) return 0;
  // Indonesian thousands dot format (e.g. "66.000" or "1.250.000")
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    const num = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? num : 0;
  }
  const num = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(num) ? num : 0;
}

export function buildMenuBasePriceLookup(
  catalog?: readonly MenuStrategiItem[],
): Map<string, number> {
  const list = catalog ?? getEffectiveMenuCatalog();
  const map = new Map<string, number>();
  for (const item of list) {
    const key = (item.name ?? '').trim().toLowerCase();
    const basePrice = Math.max(0, Math.round(item.price || 0));
    if (key && basePrice > 0) {
      map.set(key, basePrice);
    }
  }
  return map;
}

/**
 * Returns the price including 15.5% Tax & Service for City Ledger, Customer Satisfaction,
 * and Complimentary records.
 *
 * - If the saved nominal still equals the exact pre-tax base price from Menu List,
 *   it automatically adds +15.5% (so older records reflect the updated pricing).
 * - If the saved nominal already includes +15.5% (or is a custom manual amount),
 *   it is returned as-is to prevent double-taxing.
 */
export function resolveSpecialMenuPrice(
  menuName: string | undefined,
  rawPrice: unknown,
  lookup?: Map<string, number>,
): number {
  const parsed = parseRawNumeric(rawPrice);
  if (parsed <= 0) return 0;
  const key = (menuName ?? '').trim().toLowerCase();
  if (!key) return parsed;
  const map = lookup ?? buildMenuBasePriceLookup();
  const basePrice = map.get(key);
  if (basePrice !== undefined && basePrice > 0 && Math.round(parsed) === basePrice) {
    return calcPriceWithTaxService(basePrice);
  }
  return parsed;
}

export function getSpecialMenuRecordNominal(
  rec: Pick<SubmissionRecord, 'menu' | 'vals'>,
  lookup?: Map<string, number>,
): number {
  const rawPrice = rec.vals?.[2];
  if (!isSpecialMenuWithTax(rec.menu)) {
    return parseRawNumeric(rawPrice);
  }
  return resolveSpecialMenuPrice(rec.vals?.[1], rawPrice, lookup);
}
