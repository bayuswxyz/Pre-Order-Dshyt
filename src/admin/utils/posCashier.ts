import type { MenuItem } from '../../data/menu';
import {
  EXTRA_SHOT_PRICE,
  type IceLevel,
  type SugarLevel,
} from '../../utils/order';
import type { ParsedOrderItem } from '../types';

export interface PosFlavorPreset {
  iceLevel: IceLevel;
  sugarLevel: SugarLevel;
  extraShot: boolean;
}

export function formatPosOptionsSummary(
  menu: Pick<MenuItem, 'disableCustomization'>,
  preset: PosFlavorPreset
): string {
  if (menu.disableCustomization) return '';
  return [
    preset.iceLevel,
    preset.sugarLevel,
    preset.extraShot ? 'Extra Shot Espresso' : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export function addPosMenuItem(
  items: ParsedOrderItem[],
  menu: MenuItem,
  preset: PosFlavorPreset
): ParsedOrderItem[] {
  const isNoCustom = Boolean(menu.disableCustomization);
  const optionsSummary = formatPosOptionsSummary(menu, preset);
  const unitPrice =
    menu.price + (!isNoCustom && preset.extraShot ? EXTRA_SHOT_PRICE : 0);

  const existingIndex = items.findIndex(
    (entry) =>
      entry.menuId === menu.id && entry.optionsSummary === optionsSummary
  );

  if (existingIndex >= 0) {
    return items.map((entry, idx) => {
      if (idx !== existingIndex) return entry;
      const nextQty = entry.qty + 1;
      return {
        ...entry,
        qty: nextQty,
        subtotal: nextQty * entry.unitPrice,
      };
    });
  }

  return [
    ...items,
    {
      id: `${menu.id}-${Date.now()}-${items.length}`,
      menuId: menu.id,
      name: menu.name,
      cartKey: menu.cartKey,
      category: menu.category,
      qty: 1,
      unitPrice,
      subtotal: unitPrice,
      optionsSummary,
    },
  ];
}

export function stepPosItemQty(
  items: ParsedOrderItem[],
  itemId: string,
  delta: number
): ParsedOrderItem[] {
  return items
    .map((entry) => {
      if (entry.id !== itemId) return entry;
      const nextQty = entry.qty + delta;
      if (nextQty <= 0) return null;
      return {
        ...entry,
        qty: nextQty,
        subtotal: nextQty * entry.unitPrice,
      };
    })
    .filter((entry): entry is ParsedOrderItem => entry !== null);
}

export function countPosMenuQuantities(
  items: ParsedOrderItem[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.menuId] = (counts[item.menuId] || 0) + item.qty;
  }
  return counts;
}

export function countTotalPosCups(items: ParsedOrderItem[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

export function computeCashChange(
  totalAmount: number,
  cashTendered: number
): {
  totalAmount: number;
  cashTendered: number;
  change: number;
  shortfall: number;
  isSufficient: boolean;
} {
  const total = Math.max(0, Math.round(totalAmount));
  const tendered = Math.max(0, Math.round(cashTendered));
  const diff = tendered - total;

  return {
    totalAmount: total,
    cashTendered: tendered,
    change: Math.max(0, diff),
    shortfall: diff < 0 ? Math.abs(diff) : 0,
    isSufficient: tendered >= total,
  };
}

export function getQuickCashSuggestions(totalAmount: number): number[] {
  const total = Math.max(0, Math.round(totalAmount));
  if (total <= 0) return [10000, 20000, 50000, 100000];

  const candidates = [total, 20000, 50000, 100000, 150000, 200000];
  const unique: number[] = [];
  for (const amount of candidates) {
    if (amount >= total && !unique.includes(amount)) {
      unique.push(amount);
    }
    if (unique.length >= 4) break;
  }
  return unique;
}
