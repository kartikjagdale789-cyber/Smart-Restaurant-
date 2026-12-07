export function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Authoritative server-side bill & tax calculation using Restaurant settings.
 */
export function calculateBillTotals({ subtotal, discount = 0, settings = {} }) {
  const safeSubtotal = round2(Math.max(0, subtotal));
  const safeDiscount = round2(Math.min(safeSubtotal, Math.max(0, discount)));
  const taxableBase = round2(Math.max(0, safeSubtotal - safeDiscount));

  const taxEnabled = settings?.taxEnabled ?? true;
  let cgstRate = 0;
  let sgstRate = 0;

  if (taxEnabled) {
    const rawCgst = Number(settings?.cgstRate ?? 0);
    const rawSgst = Number(settings?.sgstRate ?? 0);
    if (rawCgst + rawSgst > 0) {
      cgstRate = rawCgst;
      sgstRate = rawSgst;
    } else {
      const fallbackRate = Number(settings?.defaultTaxRate ?? 5);
      cgstRate = round2(fallbackRate / 2);
      sgstRate = round2(fallbackRate - cgstRate);
    }
  }

  const taxRate = round2(cgstRate + sgstRate);
  const cgstAmount = round2((taxableBase * cgstRate) / 100);
  const sgstAmount = round2((taxableBase * sgstRate) / 100);
  const taxAmount = round2(cgstAmount + sgstAmount);

  const serviceChargeRate = settings?.serviceChargeEnabled
    ? Number(settings?.serviceChargeRate || 0)
    : 0;
  const serviceChargeAmount = round2((taxableBase * serviceChargeRate) / 100);

  const rawTotal = round2(taxableBase + taxAmount + serviceChargeAmount);
  const grandTotal =
    settings?.roundingMode === 'nearest_integer' ? Math.round(rawTotal) : rawTotal;
  const roundingAdjustment = round2(grandTotal - rawTotal);

  return {
    subtotal: safeSubtotal,
    discount: safeDiscount,
    taxableBase,
    taxEnabled,
    cgstRate,
    sgstRate,
    cgstAmount,
    sgstAmount,
    taxRate,
    taxAmount,
    serviceChargeRate,
    serviceChargeAmount,
    roundingAdjustment,
    grandTotal,
  };
}
