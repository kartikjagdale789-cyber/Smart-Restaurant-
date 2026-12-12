import { AppError } from './AppError.js';

export const ALLOWED_UNITS = ['kg', 'gram', 'litre', 'ml', 'piece', 'packet'];

const UNIT_FAMILY = {
  kg: { family: 'weight', factorToBase: 1000 },
  gram: { family: 'weight', factorToBase: 1 },
  litre: { family: 'volume', factorToBase: 1000 },
  ml: { family: 'volume', factorToBase: 1 },
  piece: { family: 'piece', factorToBase: 1 },
  packet: { family: 'packet', factorToBase: 1 },
};

export function roundQty(value, decimals = 4) {
  const factor = 10 ** decimals;
  return Math.round((Number(value || 0) + Number.EPSILON) * factor) / factor;
}

export function normalizeUnit(unit) {
  const raw = String(unit || '')
    .trim()
    .toLowerCase();
  if (raw === 'g' || raw === 'grams') return 'gram';
  if (raw === 'kgs') return 'kg';
  if (raw === 'l' || raw === 'liter' || raw === 'liters' || raw === 'litres') return 'litre';
  if (raw === 'mls') return 'ml';
  if (raw === 'pcs' || raw === 'pc' || raw === 'pieces') return 'piece';
  if (raw === 'pkts' || raw === 'pkt' || raw === 'packets') return 'packet';
  return raw;
}

export function areUnitsCompatible(unitA, unitB) {
  const a = UNIT_FAMILY[normalizeUnit(unitA)];
  const b = UNIT_FAMILY[normalizeUnit(unitB)];
  if (!a || !b) return false;
  return a.family === b.family;
}

export function getCompatibleUnits(baseUnit) {
  const normalized = normalizeUnit(baseUnit);
  const spec = UNIT_FAMILY[normalized];
  if (!spec) return [];
  return ALLOWED_UNITS.filter((u) => UNIT_FAMILY[u].family === spec.family);
}

/**
 * Converts a numeric quantity from `fromUnit` into `toUnit`.
 * Throws an AppError if units are invalid or belong to incompatible dimensions.
 */
export function convertQuantity(quantity, fromUnit, toUnit) {
  const num = Number(quantity);
  if (Number.isNaN(num) || num < 0) {
    throw new AppError('Quantity must be a non-negative number.', 400);
  }

  const fromNorm = normalizeUnit(fromUnit);
  const toNorm = normalizeUnit(toUnit);
  const fromSpec = UNIT_FAMILY[fromNorm];
  const toSpec = UNIT_FAMILY[toNorm];

  if (!fromSpec || !toSpec) {
    throw new AppError(`Unsupported measurement unit '${fromUnit}' or '${toUnit}'.`, 400);
  }
  if (fromSpec.family !== toSpec.family) {
    throw new AppError(
      `Incompatible units: cannot convert '${fromNorm}' to '${toNorm}'.`,
      400
    );
  }

  if (fromNorm === toNorm) return roundQty(num, 4);
  const inBase = num * fromSpec.factorToBase;
  return roundQty(inBase / toSpec.factorToBase, 4);
}
