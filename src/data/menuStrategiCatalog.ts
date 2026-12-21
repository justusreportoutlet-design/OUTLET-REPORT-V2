import { getTodayDateISO } from '../utils/analytics';
import {
  emitRealtimeSignal,
  syncLocalObjectStoreToCloud,
} from '../utils/cloudSync';
import {
  deleteMenuRowFromSupabase,
  registerMenuCatalogBase,
  upsertMenuRowsToSupabase,
} from '../utils/supabaseSync';
import { OUTLETS } from './menus';

export const MENU_STRATEGI_UPDATED_EVENT = 'menustrategi-updated';
export const NPD_CATEGORY_NAME = 'New Product Development';
export const SHARED_MENU_CATALOG_STORAGE_KEY = 'menu_strategi_shared_catalog_v1';

export type MenuStrategiRemark = '' | 'NPD' | 'ENHANCMENT';

export interface MenuStrategiItem {
  id: string;
  name: string;
  category: string;
  price: number;
  remark?: MenuStrategiRemark;
  isCustom?: boolean;
}

export interface SharedMenuCatalogPayload {
  customItems: MenuStrategiItem[];
  priceOverrides: Record<string, number>;
  remarkOverrides: Record<string, MenuStrategiRemark>;
  updatedAt: number;
}

export interface MenuStrategiSalesPayload {
  salesByDate: Record<string, Record<string, number>>;
  updatedAt: number;
}

type RawSeedItem = readonly [
  category: string,
  name: string,
  price: number,
  remark?: MenuStrategiRemark,
];

const RAW_SEED_ITEMS: readonly RawSeedItem[] = [
  // SOUP (4)
  ['SOUP', 'Chicken Cream Soup', 66000],
  ['SOUP', 'Justus Cream Soup', 68000],
  ['SOUP', 'Veneto Tomato Sauce', 68000],
  ['SOUP', 'Truffle Mushroom Soup', 89000],

  // SALAD (5)
  ['SALAD', 'Organic Garden Salad', 55000],
  ['SALAD', 'Wakame Salad', 55000],
  ['SALAD', 'Lyonnaise Salad', 79000],
  ['SALAD', 'Baby Cos Caesar Salad', 79000, 'ENHANCMENT'],
  ['SALAD', 'Thai Beef Salad', 79000],

  // LIGHTMEAL (12)
  ['LIGHTMEAL', 'French Fries', 37000],
  ['LIGHTMEAL', 'Truffle Fries', 55000],
  ['LIGHTMEAL', 'Korean Chicken Bites', 55000, 'NPD'],
  ['LIGHTMEAL', 'Fried Truffle Mushroom', 68000],
  ['LIGHTMEAL', 'Onion Ring', 68000],
  ['LIGHTMEAL', 'Sausages & Fries', 68000],
  ['LIGHTMEAL', 'Salt Pepper Fried Sea Prawn & Baby Squid', 68000],
  ['LIGHTMEAL', 'Fish & Chips', 72000],
  ['LIGHTMEAL', 'Calamari Ring', 89000],
  ['LIGHTMEAL', 'Truffle Mac & Cheese', 99000],
  ['LIGHTMEAL', 'Mix Platter', 99000],
  ['LIGHTMEAL', 'Chili Beef Nachos', 99000],

  // PASTA LOVERS (12)
  ['PASTA LOVERS', 'Spaghetti Bolognese', 79000],
  ['PASTA LOVERS', 'Spaghetti Salmon Aglio Olio', 89000],
  ['PASTA LOVERS', 'Spaghetti Prawn Aglio Olio', 89000],
  ['PASTA LOVERS', 'Beef Stroganoff Fettucine', 89000],
  ['PASTA LOVERS', 'Shrimp Pesto Fettucine', 99000],
  ['PASTA LOVERS', 'Prawn Creamy Fettucine', 99000],
  ['PASTA LOVERS', 'Pappardelle Aglio Olio Smoked Duck', 99000, 'NPD'],
  ['PASTA LOVERS', 'Spaghetti Carbonara', 99000],
  ['PASTA LOVERS', 'Rigatoni Spicy Pesto With Herbs Chicken', 115000, 'NPD'],
  ['PASTA LOVERS', 'Cannelloni Beef Ragout', 125000],
  ['PASTA LOVERS', 'Baked Rigatoni Al Ragout', 99000, 'NPD'],
  ['PASTA LOVERS', 'Papardelle Crema con Dory', 130000, 'NPD'],

  // KIDSMEAL (5)
  ['KIDSMEAL', 'Japanese Beef & Egg', 65000],
  ['KIDSMEAL', 'Honey Chicken & Rice', 79000],
  ['KIDSMEAL', 'Grilled Germany Bratwurst', 79000],
  ['KIDSMEAL', 'Cheese Patty Steak With Sunny Side Up', 79000],
  ['KIDSMEAL', 'Hamburg & Cheese Omelette Rice', 85000],

  // BURGER & SANDWICH (6)
  ['BURGER & SANDWICH', 'Grilled Chicken Burger', 85000],
  ['BURGER & SANDWICH', 'Chicken Mushroom Sandwich', 89000],
  ['BURGER & SANDWICH', 'Old Fashioned Beef Burger', 120000],
  ['BURGER & SANDWICH', 'American Burger', 120000],
  ['BURGER & SANDWICH', 'Sirloin Cheese Steak Sandwich', 130000],
  ['BURGER & SANDWICH', 'Smoked Short Plate Burger', 150000],

  // BIG CUT PRIME STEAK (3)
  ['BIG CUT PRIME STEAK', 'T-Bone Stockyard Wagyu MB5+ 500gr', 995000],
  ['BIG CUT PRIME STEAK', 'T-Bone Stockyard Wagyu MB5+ 1000gr', 1950000],
  ['BIG CUT PRIME STEAK', 'Tomahawk Stockyard Wagyu MB5+ 1500gr', 2100000],

  // PRIME STEAK SELECTION (11)
  ['PRIME STEAK SELECTION', 'Pan-Seared New York Cut 250gr', 380000],
  ['PRIME STEAK SELECTION', 'Pan-Seared Fillet Mignon 250gr', 385000],
  ['PRIME STEAK SELECTION', 'Picanha Wagyu MB7+ 200gr', 385000],
  ['PRIME STEAK SELECTION', 'Black Angus Striploin 250gr', 455000],
  ['PRIME STEAK SELECTION', 'Black Angus Rib Eye 250gr', 475000],
  ['PRIME STEAK SELECTION', 'Black Angus Tenderloin 250gr', 495000],
  ['PRIME STEAK SELECTION', 'Japanese Yakiniku Striploin Wagyu MB5+', 495000],
  ['PRIME STEAK SELECTION', 'Striploin Wagyu MB5+ 250gr', 545000],
  ['PRIME STEAK SELECTION', 'Rib Eye Wagyu MB5+ 250gr', 565000],
  ['PRIME STEAK SELECTION', 'Tenderloin Wagyu MB5+ 250gr', 585000],
  ['PRIME STEAK SELECTION', 'Dry Aged Rib Eye Wagyu MB5+ 250gr', 585000],

  // SPECIALTY STEAK (24)
  ['SPECIALTY STEAK', 'Grilled Chicken', 120000],
  ['SPECIALTY STEAK', 'Chicken Melt', 130000],
  ['SPECIALTY STEAK', 'African Chicken', 135000],
  ['SPECIALTY STEAK', 'Sirloin Entrée Steak 150gr', 139000],
  ['SPECIALTY STEAK', 'Rib Eye Entrée Steak 150gr', 139000],
  ['SPECIALTY STEAK', 'Tenderloin Entrée Steak 150gr', 139000],
  ['SPECIALTY STEAK', 'Aussie Sirloin Grain-Fed 150gr', 169000],
  ['SPECIALTY STEAK', 'Aussie Tenderloin Grain-Fed 150gr', 179000],
  ['SPECIALTY STEAK', 'Aussie Sirloin Cheese Steak', 189000],
  ['SPECIALTY STEAK', 'Surf & Turf', 195000],
  ['SPECIALTY STEAK', 'Sirloin Meltique Bifuteki 250gr', 210000],
  ['SPECIALTY STEAK', 'Rib Eye Meltique Bifuteki 250gr', 210000],
  ['SPECIALTY STEAK', 'Tenderloin Meltique Bifuteki 250gr', 210000],
  ['SPECIALTY STEAK', 'Norwegian Salmon Steak', 230000],
  ['SPECIALTY STEAK', 'Pan-Seared Salmon With Truffle Pink Sauce', 250000],
  ['SPECIALTY STEAK', 'American Mix Grill', 250000, 'ENHANCMENT'],
  ['SPECIALTY STEAK', 'Aussie Sirloin Grain-Fed 250gr', 295000],
  ['SPECIALTY STEAK', 'Aussie Lamb Rack 300gr', 295000, 'NPD'],
  ['SPECIALTY STEAK', 'Aussie Tenderloin Grain-Fed 250gr', 310000],
  ['SPECIALTY STEAK', 'Entrecote Café de Paris Striploin Steak', 310000],
  ['SPECIALTY STEAK', 'Striploin Grain-Fed Au Poivre 250gr', 310000],
  ['SPECIALTY STEAK', 'Wagyu MB5+ Korean Ribs Galbi 300gr', 360000],
  ['SPECIALTY STEAK', 'Prime Rib Eye Delmonico Steak', 360000],
  ['SPECIALTY STEAK', 'Fillet Mignon Au Poivre', 360000],

  // WESTERN DELIGHT (11)
  ['WESTERN DELIGHT', 'John Dory', 85000],
  ['WESTERN DELIGHT', 'Chicken Pizzaiola', 85000],
  ['WESTERN DELIGHT', 'Chicken Cordon Bleu', 95000],
  ['WESTERN DELIGHT', 'Cheesy Chicken Truffle Spinach', 95000],
  ['WESTERN DELIGHT', 'American Fish & Chip', 110000],
  ['WESTERN DELIGHT', 'Germany Platter', 110000],
  ['WESTERN DELIGHT', 'Florentine Butter Chicken', 110000],
  ['WESTERN DELIGHT', 'Garlic Roasted Chicken', 130000],
  ['WESTERN DELIGHT', 'Chicken Parmigiana', 130000, 'NPD'],
  ['WESTERN DELIGHT', 'Royale Beef Cordon Bleu', 150000, 'ENHANCMENT'],
  ['WESTERN DELIGHT', 'Buttered Tenderloin Schnitzel', 170000],

  // ASIAN DELIGHT (9)
  ['ASIAN DELIGHT', 'Asian Chicken BBQ', 85000],
  ['ASIAN DELIGHT', 'Chicken Katsu Curry Rice', 85000],
  ['ASIAN DELIGHT', 'Chicken Teriyaki', 88000],
  ['ASIAN DELIGHT', 'Chicken Amiyaki', 88000],
  ['ASIAN DELIGHT', 'Chicken & Hamburg Rice', 120000],
  ['ASIAN DELIGHT', 'Beef Tenderloin Teriyaki', 132000],
  ['ASIAN DELIGHT', 'Beef Sirloin Curry Rice', 132000],
  ['ASIAN DELIGHT', 'Beef Sirloin Amiyaki', 132000],
  ['ASIAN DELIGHT', 'Salmon Teriyaki', 150000],

  // FAMILY SET (4)
  ['FAMILY SET', 'Cowboy Steak 400gr', 570000],
  ['FAMILY SET', 'Family Barbecue', 580000],
  ['FAMILY SET', 'Meat Lovers Platter', 590000],
  ['FAMILY SET', 'Premium Family Set', 1650000],

  // INDONESIAN FAVORITE (14)
  ['INDONESIAN FAVORITE', 'Nasi Goreng Ayam', 69000],
  ['INDONESIAN FAVORITE', 'Nasi Goreng Sapi', 79000],
  ['INDONESIAN FAVORITE', 'Nasi Goreng Seafood', 89000],
  ['INDONESIAN FAVORITE', 'Dory & Prawn Sambal Matah', 89000],
  ['INDONESIAN FAVORITE', 'Ayam Asap Sambal Matah', 89000],
  ['INDONESIAN FAVORITE', 'Sate Tenderloin Maranggi', 130000],
  ['INDONESIAN FAVORITE', 'Bebek Crispy Balinese', 130000],
  ['INDONESIAN FAVORITE', 'Bebek Bakar 2 Rasa', 135000],
  ['INDONESIAN FAVORITE', 'Sop Iga Sapi', 175000],
  ['INDONESIAN FAVORITE', 'Iga Garang Asam', 175000],
  ['INDONESIAN FAVORITE', 'Iga Bakar Sambal Ijo', 175000],
  ['INDONESIAN FAVORITE', 'Iga Bakar Sambal Matah', 175000],
  ['INDONESIAN FAVORITE', 'Sop Buntut Bakar', 185000],
  ['INDONESIAN FAVORITE', 'Sop Buntut Kuah', 185000],

  // DESSERT (11)
  ['DESSERT', 'Ice Cream Vanila', 15000],
  ['DESSERT', 'Ice Cream Chocolate', 15000],
  ['DESSERT', 'Ice Cream Strawberry', 15000],
  ['DESSERT', 'Banana Split', 59000],
  ['DESSERT', 'Brownies Cheezie Sundae', 59000],
  ['DESSERT', 'Parfait Choco Berry', 59000, 'NPD'],
  ['DESSERT', 'Crème Brulee', 75000],
  ['DESSERT', 'Chocolate Lava', 75000],
  ['DESSERT', 'Choco Mille Crepes', 79000],
  ['DESSERT', 'Classic Tiramisu', 79000],
  ['DESSERT', 'New York Cheesecake', 79000, 'ENHANCMENT'],

  // MOCKTAIL (12)
  ['MOCKTAIL', 'Yuzu Breeze', 45000, 'NPD'],
  ['MOCKTAIL', 'Tropical Pale', 48000],
  ['MOCKTAIL', 'Creamy Tangerine', 49000],
  ['MOCKTAIL', 'La Kawista', 48000],
  ['MOCKTAIL', 'Batterosa', 48000],
  ['MOCKTAIL', 'Cassavanova', 48000],
  ['MOCKTAIL', 'Orange Passion', 49000],
  ['MOCKTAIL', 'Strawberry Mojito', 49000],
  ['MOCKTAIL', 'Lychee Mojito', 49000],
  ['MOCKTAIL', 'Sweet Lavandula', 52000],
  ['MOCKTAIL', 'Virgin Pina Colada', 52000],
  ['MOCKTAIL', 'Red Bitter Sunrise', 52000],

  // MATCHA (2)
  ['MATCHA', 'Ceremonial Matcha Latte', 55000, 'NPD'],
  ['MATCHA', 'Ceremonial Matcha Berry Latte', 55000, 'NPD'],

  // COFFEE (27)
  ['COFFEE', 'Espresso', 25000],
  ['COFFEE', 'Hot Americano', 35000],
  ['COFFEE', 'Piccolo', 41000],
  ['COFFEE', 'Hot Cappucino', 41000],
  ['COFFEE', 'Hot Café Latte', 41000],
  ['COFFEE', 'Hot Crème Brulee', 44000],
  ['COFFEE', 'Flat White', 44000],
  ['COFFEE', 'Hot Caramel Latte', 44000],
  ['COFFEE', 'Hot Hazelnut Latte', 44000],
  ['COFFEE', 'Hot Vanila Latte', 44000],
  ['COFFEE', 'Affogato', 44000],
  ['COFFEE', 'Iced Americano', 38000],
  ['COFFEE', 'Iced Cappuccino', 46000],
  ['COFFEE', 'Iced Café Latte', 46000],
  ['COFFEE', 'Iced Aren Latte', 44000],
  ['COFFEE', 'Iced Coffee Aren', 44000],
  ['COFFEE', 'Royal Creamy Aren', 50000],
  ['COFFEE', 'Berry Noir', 46000],
  ['COFFEE', 'Peach Americano', 49000],
  ['COFFEE', 'Brew Berry', 49000],
  ['COFFEE', 'Iced Caramel Latte', 49000],
  ['COFFEE', 'Iced Hazelnut Latte', 49000],
  ['COFFEE', 'Iced Vanilla Latte', 49000],
  ['COFFEE', 'Tiramisu Oat Latte', 55000, 'NPD'],
  ['COFFEE', 'Mont Blanc', 50000],
  ['COFFEE', 'Orange Coffee', 46000],
  ['COFFEE', 'Ristretto Bomb', 49000],

  // MANUAL BREW (3)
  ['MANUAL BREW', 'V60', 38000],
  ['MANUAL BREW', 'Vietnam Drip', 38000],
  ['MANUAL BREW', 'MB Iced', 38000],

  // JUICE (10)
  ['JUICE', 'Orange Juice', 49000],
  ['JUICE', 'Strawberry Orange', 57000],
  ['JUICE', 'Banana Strawberry', 57000],
  ['JUICE', 'Apple Juice', 49000],
  ['JUICE', 'Avocado Juice', 49000],
  ['JUICE', 'Strawberry Juice', 49000],
  ['JUICE', 'Lychee Juice', 57000],
  ['JUICE', 'Blueberry Juice', 57000],
  ['JUICE', 'Orange Lychee', 57000],
  ['JUICE', 'Strawberry Lychee', 57000],

  // SMOOTHIES (6)
  ['SMOOTHIES', 'Orange Smoothies', 50000],
  ['SMOOTHIES', 'Strawberry Smoothies', 50000],
  ['SMOOTHIES', 'Mix Berries Smoothies', 56000],
  ['SMOOTHIES', 'Banana Smoothies', 50000],
  ['SMOOTHIES', 'Lychee Smoothies', 56000],
  ['SMOOTHIES', 'Blueberry Smoothies', 56000],

  // FRAPPE (4)
  ['FRAPPE', 'Frappe Royal Hazelnut', 54000],
  ['FRAPPE', 'Frappe Black Forest', 54000],
  ['FRAPPE', 'Frappe Caramel Latte', 54000],
  ['FRAPPE', 'Frappe Vanilla Latte', 54000],

  // ICED BLENDED (4)
  ['ICED BLENDED', 'Mochadrozt Blend', 54000],
  ['ICED BLENDED', 'Banana Choco Caramel', 54000],
  ['ICED BLENDED', 'Avocado Oreo Blend', 54000],
  ['ICED BLENDED', 'Banana Vanilla Cookies', 54000],

  // CHOCOLATE (10)
  ['CHOCOLATE', 'Hot Choco Clasic', 43000],
  ['CHOCOLATE', 'Hot Choco Mint', 43000],
  ['CHOCOLATE', 'Hot Choco Vanilla', 43000],
  ['CHOCOLATE', 'Hot Choco Caramel', 43000],
  ['CHOCOLATE', 'Hot Choco Hazelnut', 43000],
  ['CHOCOLATE', 'Iced Choco Clasic', 55000],
  ['CHOCOLATE', 'Iced Choco Mint', 55000],
  ['CHOCOLATE', 'Iced Choco Vanilla', 55000],
  ['CHOCOLATE', 'Iced Choco Caramel', 57000],
  ['CHOCOLATE', 'Iced Coco Hazelnut', 57000],

  // MILKSHAKE (3)
  ['MILKSHAKE', 'Milk Shake Vanilla', 49000],
  ['MILKSHAKE', 'Milk Shake Strawberry', 49000],
  ['MILKSHAKE', 'Milk Shake Chocolate', 49000],

  // SARSAPARILLA (3)
  ['SARSAPARILLA', 'Peach Sarsaparilla', 49000],
  ['SARSAPARILLA', 'Lychee Sarsaparilla', 49000],
  ['SARSAPARILLA', 'Apple Sarsaparilla', 49000],

  // TEA (12)
  ['TEA', 'Hot Chamomile Tea', 38000],
  ['TEA', 'Hot Peppermint Tea', 38000],
  ['TEA', 'Hot Earl Grey Tea', 38000],
  ['TEA', 'Hot English Breakfast Tea', 38000],
  ['TEA', 'Hot Greentea', 38000],
  ['TEA', 'Hot Lemon Tea', 38000],
  ['TEA', 'Iced Tea', 38000],
  ['TEA', 'Iced Lemon Tea', 40000],
  ['TEA', 'Iced Peach Tea', 49000],
  ['TEA', 'Iced Apple Tea', 40000],
  ['TEA', 'Iced Orange Tea', 40000],
  ['TEA', 'Iced Lychee Tea', 49000],

  // ARTISAN TEA (4)
  ['ARTISAN TEA', 'Ceylon Green Tea', 45000],
  ['ARTISAN TEA', 'Ceylon Rose & Mint', 45000],
  ['ARTISAN TEA', 'Ceylon Ginger, Honey & Mint', 45000],
  ['ARTISAN TEA', 'Moroccan Mint', 45000],

  // DRINKING & MINERAL WATER (3)
  ['DRINKING & MINERAL WATER', 'Drinking Water', 29000],
  ['DRINKING & MINERAL WATER', 'Equil Natural', 40000],
  ['DRINKING & MINERAL WATER', 'Equil Sparkling', 45000],

  // SOFT DRINK (3)
  ['SOFT DRINK', 'Coca-cola', 33000],
  ['SOFT DRINK', 'Coca-cola Zero', 33000],
  ['SOFT DRINK', 'Coca-cola Float', 37000],
];

function slugifyId(cat: string, name: string, idx: number): string {
  const clean = `${cat}_${name}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `ms_${idx + 1}_${clean.slice(0, 48)}`;
}

export const DEFAULT_MENU_STRATEGI_ITEMS: MenuStrategiItem[] = RAW_SEED_ITEMS.map(
  ([category, name, price, remark], idx) => ({
    id: slugifyId(category, name, idx),
    name,
    category,
    price,
    ...(remark ? { remark } : {}),
  }),
);

export const BASE_MENU_CATEGORIES: string[] = Array.from(
  new Set(DEFAULT_MENU_STRATEGI_ITEMS.map((item) => item.category)),
);

registerMenuCatalogBase({ defaultItems: DEFAULT_MENU_STRATEGI_ITEMS });

export function getMenuReportCategory(item: MenuStrategiItem): string {
  if (item.remark === 'NPD' || item.remark === 'ENHANCMENT') {
    return NPD_CATEGORY_NAME;
  }
  return item.category;
}

export function isNpdOrEnhancement(item: MenuStrategiItem): boolean {
  return item.remark === 'NPD' || item.remark === 'ENHANCMENT';
}

function normalizeOutletScope(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return '';
  }
  return trimmed;
}

export function getMenuStrategiStorageKey(outlet?: string): string {
  const normalized = normalizeOutletScope(outlet);
  return normalized ? `menuStrategi_${normalized}` : '';
}

function normalizeRemark(val: unknown): MenuStrategiRemark {
  if (val === 'NPD' || val === 'ENHANCMENT') return val;
  return '';
}

function sanitizeRemarkOverrides(
  raw: unknown,
): Record<string, MenuStrategiRemark> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, MenuStrategiRemark> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k && (v === '' || v === 'NPD' || v === 'ENHANCMENT')) {
      result[k] = v;
    }
  }
  return result;
}

function emptyCatalog(): SharedMenuCatalogPayload {
  return {
    customItems: [],
    priceOverrides: {},
    remarkOverrides: {},
    updatedAt: 0,
  };
}

function migrateLegacyPerOutletCatalogIfNeeded(): SharedMenuCatalogPayload {
  const customMap = new Map<string, MenuStrategiItem>();
  const priceOverrides: Record<string, number> = {};
  let latestTs = 0;

  for (const outName of OUTLETS) {
    try {
      const raw = localStorage.getItem(`menuStrategi_${outName}`);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        customItems?: MenuStrategiItem[];
        priceOverrides?: Record<string, number>;
        updatedAt?: number;
      };
      const ts = typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0;
      if (Array.isArray(parsed.customItems)) {
        for (const item of parsed.customItems) {
          if (item && typeof item.id === 'string' && !customMap.has(item.id)) {
            customMap.set(item.id, { ...item, isCustom: true });
          }
        }
      }
      if (parsed.priceOverrides && typeof parsed.priceOverrides === 'object') {
        if (ts >= latestTs) {
          Object.assign(priceOverrides, parsed.priceOverrides);
        } else {
          for (const [k, v] of Object.entries(parsed.priceOverrides)) {
            if (priceOverrides[k] === undefined) priceOverrides[k] = v;
          }
        }
      }
      if (ts > latestTs) latestTs = ts;
    } catch {
      // Ignore malformed legacy entry
    }
  }

  return {
    customItems: Array.from(customMap.values()),
    priceOverrides,
    remarkOverrides: {},
    updatedAt: latestTs,
  };
}

export function loadSharedMenuCatalog(): SharedMenuCatalogPayload {
  try {
    const raw = localStorage.getItem(SHARED_MENU_CATALOG_STORAGE_KEY);
    if (!raw) {
      const migrated = migrateLegacyPerOutletCatalogIfNeeded();
      if (
        migrated.customItems.length > 0 ||
        Object.keys(migrated.priceOverrides).length > 0
      ) {
        localStorage.setItem(
          SHARED_MENU_CATALOG_STORAGE_KEY,
          JSON.stringify(migrated),
        );
      }
      return migrated;
    }
    const parsed = JSON.parse(raw) as Partial<SharedMenuCatalogPayload>;
    return {
      customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
      priceOverrides:
        parsed.priceOverrides && typeof parsed.priceOverrides === 'object'
          ? parsed.priceOverrides
          : {},
      remarkOverrides: sanitizeRemarkOverrides(parsed.remarkOverrides),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return emptyCatalog();
  }
}

function persistSharedMenuCatalog(
  catalog: SharedMenuCatalogPayload,
  _syncViaOutlet?: string,
  changedItem?: MenuStrategiItem | null,
  deletedItemId?: string,
): void {
  const payload: SharedMenuCatalogPayload = {
    customItems: catalog.customItems,
    priceOverrides: catalog.priceOverrides,
    remarkOverrides: sanitizeRemarkOverrides(catalog.remarkOverrides),
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(SHARED_MENU_CATALOG_STORAGE_KEY, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(MENU_STRATEGI_UPDATED_EVENT));
    }
    if (deletedItemId) {
      void deleteMenuRowFromSupabase(deletedItemId).then(() =>
        emitRealtimeSignal('menu'),
      );
    } else if (changedItem) {
      void upsertMenuRowsToSupabase([
        {
          id: changedItem.id,
          name: changedItem.name,
          category: changedItem.category,
          price: changedItem.price,
          remark: normalizeRemark(changedItem.remark),
          is_custom: Boolean(changedItem.isCustom),
          is_deleted: false,
        },
      ]).then(() => emitRealtimeSignal('menu'));
    } else {
      void emitRealtimeSignal('menu');
    }
  } catch {
    // Ignore storage error
  }
}

function applyItemOverrides(
  item: MenuStrategiItem,
  shared: SharedMenuCatalogPayload,
  isCustom = false,
): MenuStrategiItem {
  const priceOverride = shared.priceOverrides[item.id];
  const hasPriceOverride =
    typeof priceOverride === 'number' &&
    Number.isFinite(priceOverride) &&
    priceOverride >= 0;
  const hasRemarkOverride = Object.prototype.hasOwnProperty.call(
    shared.remarkOverrides,
    item.id,
  );
  const resolvedRemark: MenuStrategiRemark = hasRemarkOverride
    ? normalizeRemark(shared.remarkOverrides[item.id])
    : normalizeRemark(item.remark);

  const next: MenuStrategiItem = {
    ...item,
    price: hasPriceOverride ? priceOverride : item.price,
    ...(isCustom ? { isCustom: true } : {}),
  };
  if (resolvedRemark) {
    next.remark = resolvedRemark;
  } else {
    delete next.remark;
  }
  return next;
}

export function getEffectiveMenuCatalog(_outlet?: string): MenuStrategiItem[] {
  const shared = loadSharedMenuCatalog();
  const baseWithOverrides = DEFAULT_MENU_STRATEGI_ITEMS.map((item) =>
    applyItemOverrides(item, shared, false),
  );
  const customWithOverrides = shared.customItems.map((item) =>
    applyItemOverrides(item, shared, true),
  );
  return [...baseWithOverrides, ...customWithOverrides];
}

function loadOutletSalesStore(outlet?: string): MenuStrategiSalesPayload {
  const key = getMenuStrategiStorageKey(outlet);
  if (!key) return { salesByDate: {}, updatedAt: 0 };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { salesByDate: {}, updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<MenuStrategiSalesPayload>;
    return {
      salesByDate:
        parsed.salesByDate && typeof parsed.salesByDate === 'object'
          ? parsed.salesByDate
          : {},
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { salesByDate: {}, updatedAt: 0 };
  }
}

function persistOutletSalesStore(
  outlet: string,
  salesByDate: Record<string, Record<string, number>>,
): void {
  const normalized = normalizeOutletScope(outlet);
  const key = getMenuStrategiStorageKey(normalized);
  if (!key || !normalized) return;
  const payload: MenuStrategiSalesPayload = {
    salesByDate,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(MENU_STRATEGI_UPDATED_EVENT));
    }
    void syncLocalObjectStoreToCloud('menuStrategi', key, normalized);
  } catch {
    // Ignore storage error
  }
}

export function getMenuSalesForDate(
  outlet: string,
  dateISO: string = getTodayDateISO(),
): Record<string, number> {
  const store = loadOutletSalesStore(outlet);
  const daySales = store.salesByDate[dateISO];
  if (!daySales || typeof daySales !== 'object') return {};
  return { ...daySales };
}

export function saveMenuSalesForDate(
  outlet: string,
  dateISO: string,
  salesMap: Record<string, number>,
): void {
  const normalized = normalizeOutletScope(outlet);
  if (!normalized || !dateISO) return;
  const store = loadOutletSalesStore(normalized);
  const cleaned: Record<string, number> = {};
  for (const [id, qty] of Object.entries(salesMap)) {
    const num = Math.max(0, Math.round(Number(qty) || 0));
    if (num > 0) cleaned[id] = num;
  }
  const nextSalesByDate = { ...store.salesByDate };
  if (Object.keys(cleaned).length > 0) {
    nextSalesByDate[dateISO] = cleaned;
  } else {
    delete nextSalesByDate[dateISO];
  }
  persistOutletSalesStore(normalized, nextSalesByDate);
}

export function getMenuSalesAggregated(
  outlets: readonly string[],
  datePredicate: (dateISO: string) => boolean,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const outName of outlets) {
    const store = loadOutletSalesStore(outName);
    for (const [dateISO, dayMap] of Object.entries(store.salesByDate)) {
      if (!datePredicate(dateISO) || !dayMap || typeof dayMap !== 'object') continue;
      for (const [itemId, qty] of Object.entries(dayMap)) {
        const num = Math.max(0, Number(qty) || 0);
        if (num > 0) {
          result[itemId] = (result[itemId] || 0) + num;
        }
      }
    }
  }
  return result;
}

export function addCustomMenuItem(
  syncViaOutlet: string,
  params: {
    name: string;
    category: string;
    price: number;
    remark?: MenuStrategiRemark;
  },
): MenuStrategiItem | null {
  if (!params.name.trim() || !params.category.trim()) return null;
  const shared = loadSharedMenuCatalog();
  const item: MenuStrategiItem = {
    id: `ms_custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: params.name.trim(),
    category: params.category.trim().toUpperCase(),
    price: Math.max(0, Math.round(Number(params.price) || 0)),
    ...(params.remark ? { remark: params.remark } : {}),
    isCustom: true,
  };
  persistSharedMenuCatalog(
    {
      ...shared,
      customItems: [...shared.customItems, item],
    },
    syncViaOutlet,
    item,
  );
  return item;
}

function findEffectiveItemById(
  shared: SharedMenuCatalogPayload,
  itemId: string,
): MenuStrategiItem | null {
  const base = DEFAULT_MENU_STRATEGI_ITEMS.find((i) => i.id === itemId);
  if (base) return applyItemOverrides(base, shared, false);
  const custom = shared.customItems.find((i) => i.id === itemId);
  if (custom) return applyItemOverrides(custom, shared, true);
  return null;
}

export function updateMenuItemPrice(
  syncViaOutlet: string,
  itemId: string,
  newPrice: number,
): void {
  if (!itemId) return;
  const shared = loadSharedMenuCatalog();
  const cleanPrice = Math.max(0, Math.round(Number(newPrice) || 0));
  const nextShared: SharedMenuCatalogPayload = {
    ...shared,
    priceOverrides: {
      ...shared.priceOverrides,
      [itemId]: cleanPrice,
    },
  };
  persistSharedMenuCatalog(
    nextShared,
    syncViaOutlet,
    findEffectiveItemById(nextShared, itemId),
  );
}

export function updateMenuItemRemark(
  syncViaOutlet: string,
  itemId: string,
  newRemark: MenuStrategiRemark,
): void {
  if (!itemId) return;
  const shared = loadSharedMenuCatalog();
  const cleanRemark = normalizeRemark(newRemark);
  const nextShared: SharedMenuCatalogPayload = {
    ...shared,
    remarkOverrides: {
      ...shared.remarkOverrides,
      [itemId]: cleanRemark,
    },
  };
  persistSharedMenuCatalog(
    nextShared,
    syncViaOutlet,
    findEffectiveItemById(nextShared, itemId),
  );
}

export function updateMenuItemDetails(
  syncViaOutlet: string,
  itemId: string,
  updates: { price?: number; remark?: MenuStrategiRemark },
): void {
  if (!itemId) return;
  const shared = loadSharedMenuCatalog();
  const nextPriceOverrides = { ...shared.priceOverrides };
  const nextRemarkOverrides = { ...shared.remarkOverrides };
  if (typeof updates.price === 'number') {
    nextPriceOverrides[itemId] = Math.max(0, Math.round(updates.price || 0));
  }
  if (updates.remark !== undefined) {
    nextRemarkOverrides[itemId] = normalizeRemark(updates.remark);
  }
  const nextShared: SharedMenuCatalogPayload = {
    ...shared,
    priceOverrides: nextPriceOverrides,
    remarkOverrides: nextRemarkOverrides,
  };
  persistSharedMenuCatalog(
    nextShared,
    syncViaOutlet,
    findEffectiveItemById(nextShared, itemId),
  );
}

export function deleteCustomMenuItem(syncViaOutlet: string, itemId: string): void {
  if (!itemId) return;
  const shared = loadSharedMenuCatalog();
  const nextCustom = shared.customItems.filter((item) => item.id !== itemId);
  const nextOverrides = { ...shared.priceOverrides };
  const nextRemarkOverrides = { ...shared.remarkOverrides };
  delete nextOverrides[itemId];
  delete nextRemarkOverrides[itemId];
  persistSharedMenuCatalog(
    {
      ...shared,
      customItems: nextCustom,
      priceOverrides: nextOverrides,
      remarkOverrides: nextRemarkOverrides,
    },
    syncViaOutlet,
    null,
    itemId,
  );
}

export function getMenuStrategiSalesDates(outlets: readonly string[]): string[] {
  const set = new Set<string>();
  for (const outName of outlets) {
    const store = loadOutletSalesStore(outName);
    for (const dateISO of Object.keys(store.salesByDate)) {
      if (dateISO) set.add(dateISO);
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
