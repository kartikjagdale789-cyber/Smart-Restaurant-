export const INGREDIENT_UNITS = [
  { value: 'kg', label: 'Kilogram (kg)', family: 'weight' },
  { value: 'gram', label: 'Gram (g)', family: 'weight' },
  { value: 'litre', label: 'Litre (L)', family: 'volume' },
  { value: 'ml', label: 'Millilitre (ml)', family: 'volume' },
  { value: 'piece', label: 'Piece (pc)', family: 'piece' },
  { value: 'packet', label: 'Packet (pkt)', family: 'packet' },
];

export const INGREDIENT_CATEGORIES = [
  'Dairy',
  'Vegetables',
  'Spices & Condiments',
  'Grains & Flours',
  'Oils & Fats',
  'Meat & Seafood',
  'Beverages',
  'Packaging',
  'General',
];

export const STOCK_STATUS_META = {
  AVAILABLE: { label: 'AVAILABLE', variant: 'emerald' },
  LOW_STOCK: { label: 'LOW STOCK', variant: 'amber' },
  OUT_OF_STOCK: { label: 'OUT OF STOCK', variant: 'rose' },
};

export const MOVEMENT_TYPE_META = {
  STOCK_IN: { label: 'Stock In', variant: 'emerald' },
  PURCHASE_IN: { label: 'Purchase In', variant: 'indigo' },
  STOCK_OUT: { label: 'Stock Out', variant: 'amber' },
  ADJUSTMENT: { label: 'Adjustment', variant: 'blue' },
  WASTAGE: { label: 'Wastage', variant: 'rose' },
  ORDER_DEDUCTION: { label: 'Order Deduction', variant: 'purple' },
  CANCELLATION_REVERSAL: { label: 'Cancel Reversal', variant: 'emerald' },
};

export function getCompatibleUnitOptions(baseUnit) {
  const match = INGREDIENT_UNITS.find((u) => u.value === baseUnit);
  if (!match) return INGREDIENT_UNITS;
  return INGREDIENT_UNITS.filter((u) => u.family === match.family);
}

export function convertFrontendQty(qty, fromUnit, toUnit) {
  const num = Number(qty || 0);
  if (!fromUnit || !toUnit || fromUnit === toUnit) return num;
  if (fromUnit === 'gram' && toUnit === 'kg') return num / 1000;
  if (fromUnit === 'kg' && toUnit === 'gram') return num * 1000;
  if (fromUnit === 'ml' && toUnit === 'litre') return num / 1000;
  if (fromUnit === 'litre' && toUnit === 'ml') return num * 1000;
  return num;
}
