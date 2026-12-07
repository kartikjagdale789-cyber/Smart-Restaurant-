import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Minus, Plus, Utensils } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { SPICE_LEVEL_OPTIONS } from '../../utils/menuConstants';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

export function DishDetailModal({
  isOpen,
  onClose,
  item,
  currency = 'INR',
  initialSelection = null,
  onConfirm,
}) {
  const [portionName, setPortionName] = useState('');
  const [spiceLevel, setSpiceLevel] = useState('');
  const [selectedByGroup, setSelectedByGroup] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!isOpen || !item) return;
    setValidationError('');

    if (initialSelection) {
      setPortionName(initialSelection.portionName || '');
      setSpiceLevel(initialSelection.spiceLevel || item.spiceLevel || 'Mild');
      const map = {};
      for (const grp of initialSelection.customizations || []) {
        map[grp.groupName] = [...(grp.selectedLabels || [])];
      }
      setSelectedByGroup(map);
      setQuantity(initialSelection.quantity || 1);
      setSpecialInstructions(initialSelection.specialInstructions || '');
      return;
    }

    const defaultPortion =
      item.portionSizes?.find((p) => p.isDefault) || item.portionSizes?.[0];
    setPortionName(defaultPortion ? defaultPortion.name : '');
    setSpiceLevel(item.spiceLevel || 'Mild');

    const initialGroups = {};
    for (const group of item.customizationGroups || []) {
      if (group.required && group.options?.length > 0) {
        const count = Math.max(1, group.minSelections || 1);
        initialGroups[group.name] = group.options.slice(0, count).map((o) => o.label);
      } else {
        initialGroups[group.name] = [];
      }
    }
    setSelectedByGroup(initialGroups);
    setQuantity(1);
    setSpecialInstructions('');
  }, [isOpen, item, initialSelection]);

  if (!item) return null;

  const hasPortions = item.portionSizes && item.portionSizes.length > 0;
  const activePortion = hasPortions
    ? item.portionSizes.find((p) => p.name === portionName) || item.portionSizes[0]
    : null;

  const baseUnitPrice = activePortion
    ? activePortion.price
    : item.discountedPrice !== null && item.discountedPrice !== undefined
    ? item.discountedPrice
    : item.price;

  let extrasPrice = 0;
  for (const group of item.customizationGroups || []) {
    const selectedLabels = selectedByGroup[group.name] || [];
    for (const label of selectedLabels) {
      const opt = group.options?.find((o) => o.label === label);
      if (opt) extrasPrice += opt.additionalPrice || 0;
    }
  }

  const estimatedTotal = (baseUnitPrice + extrasPrice) * quantity;

  const toggleGroupOption = (group, label) => {
    setValidationError('');
    setSelectedByGroup((prev) => {
      const current = prev[group.name] || [];
      if (group.maxSelections === 1) {
        if (current.includes(label) && !group.required) {
          return { ...prev, [group.name]: [] };
        }
        return { ...prev, [group.name]: [label] };
      }

      if (current.includes(label)) {
        return { ...prev, [group.name]: current.filter((l) => l !== label) };
      }
      if (current.length >= group.maxSelections) {
        setValidationError(`Select at most ${group.maxSelections} options for '${group.name}'.`);
        return prev;
      }
      return { ...prev, [group.name]: [...current, label] };
    });
  };

  const handleConfirm = () => {
    for (const group of item.customizationGroups || []) {
      const selected = selectedByGroup[group.name] || [];
      const minRequired = group.required ? Math.max(1, group.minSelections || 1) : 0;
      if (selected.length < minRequired) {
        setValidationError(`Please select at least ${minRequired} option(s) for '${group.name}'.`);
        return;
      }
      if (group.minSelections > 0 && selected.length > 0 && selected.length < group.minSelections) {
        setValidationError(`Please select at least ${group.minSelections} option(s) for '${group.name}'.`);
        return;
      }
    }

    const customizations = Object.entries(selectedByGroup)
      .filter(([, labels]) => labels.length > 0)
      .map(([groupName, selectedLabels]) => ({
        groupName,
        selectedLabels,
      }));

    onConfirm({
      menuItemId: item._id,
      portionName: activePortion ? activePortion.name : '',
      spiceLevel,
      customizations,
      quantity,
      specialInstructions: specialInstructions.trim(),
      // Display-only snapshot fields (re-validated on backend before checkout)
      _preview: {
        name: item.name,
        image: item.images?.[0] || '',
        foodType: item.foodType,
        unitPrice: baseUnitPrice + extrasPrice,
      },
    });
    onClose();
  };

  const spiceChoices =
    item.spiceLevels && item.spiceLevels.length > 0 ? item.spiceLevels : SPICE_LEVEL_OPTIONS;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={item.name} maxWidth="max-w-lg">
      <div className="space-y-4">
        {/* Image Header */}
        <div className="relative h-48 w-full overflow-hidden rounded-xl bg-stone-100">
          {item.images?.[0] ? (
            <img src={item.images[0]} alt={item.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-stone-400">
              <Utensils className="h-10 w-10" />
            </div>
          )}
          <div className="absolute left-3 top-3 flex gap-1.5">
            <Badge variant={item.foodType === 'non_veg' ? 'rose' : 'emerald'}>
              {item.foodType === 'non_veg'
                ? 'Non-Veg'
                : item.foodType === 'vegan'
                ? 'Vegan'
                : 'Veg'}
            </Badge>
            {item.isBestseller && <Badge variant="amber">Bestseller</Badge>}
          </div>
          <div className="absolute bottom-3 right-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {item.preparationTime} mins
          </div>
        </div>

        {/* Description & Ingredients */}
        <div>
          <p className="text-sm leading-relaxed text-slate-600">
            {item.description || item.shortDescription || 'Prepared fresh to order.'}
          </p>
          {item.ingredients?.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Ingredients:</span>{' '}
              {item.ingredients.join(', ')}
            </p>
          )}
        </div>

        {/* Allergen Disclosure Box */}
        <div
          className={`rounded-xl border p-3 text-xs ${
            item.allergens?.length > 0 || !item.allergenVerified
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {item.allergenVerified && item.allergens?.length === 0 ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            )}
            <div>
              <p className="font-semibold">Allergen Information</p>
              {item.allergens?.length > 0 ? (
                <p className="mt-0.5">
                  Contains: <strong>{item.allergens.join(', ')}</strong>
                  {!item.allergenVerified && ' (Please confirm severe allergies with staff)'}
                </p>
              ) : item.allergenVerified ? (
                <p className="mt-0.5">
                  No major listed allergens (kitchen-verified).
                </p>
              ) : (
                <p className="mt-0.5">
                  Allergen profile not verified by kitchen. Please ask your waiter if you have food allergies.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Portion Sizes */}
        {hasPortions && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-900">Select Portion Size</p>
            <div className="grid grid-cols-2 gap-2">
              {item.portionSizes.map((portion) => {
                const active = activePortion?.name === portion.name;
                return (
                  <button
                    key={portion.name}
                    type="button"
                    onClick={() => setPortionName(portion.name)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{portion.name}</span>
                    <span>{formatCurrency(portion.price, currency)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Spice Level */}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-900">Spice Preference</p>
          <div className="flex flex-wrap gap-1.5">
            {spiceChoices.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSpiceLevel(lvl)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  spiceLevel === lvl
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Customization Groups */}
        {(item.customizationGroups || []).map((group) => {
          const selected = selectedByGroup[group.name] || [];
          return (
            <div key={group.name} className="space-y-2 rounded-xl border border-slate-200 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900">{group.name}</p>
                <span className="text-xs text-slate-500">
                  {group.required ? 'Required' : 'Optional'} · Max {group.maxSelections}
                </span>
              </div>
              <div className="space-y-1.5">
                {group.options.map((opt) => {
                  const checked = selected.includes(opt.label);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => toggleGroupOption(group, opt.label)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors ${
                        checked
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-xs font-medium">
                        {opt.additionalPrice > 0
                          ? `+${formatCurrency(opt.additionalPrice, currency)}`
                          : 'Included'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Special Instructions */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Special Cooking Instructions (optional)
          </label>
          <input
            type="text"
            maxLength={300}
            value={specialInstructions}
            onChange={(e) => setSpecialInstructions(e.target.value)}
            placeholder="e.g. Less oil, no onion, extra crispy..."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {validationError && (
          <p className="text-xs font-semibold text-rose-600">{validationError}</p>
        )}

        {/* Footer Quantity + Add Button */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="p-2.5 text-slate-600 hover:text-slate-900"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[2rem] text-center text-sm font-bold text-slate-900">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
              className="p-2.5 text-slate-600 hover:text-slate-900"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <Button
            className="flex-1"
            disabled={!item.isOrderableNow}
            onClick={handleConfirm}
          >
            {item.isOrderableNow
              ? `${initialSelection ? 'Update Item' : 'Add to Cart'} · ${formatCurrency(
                  estimatedTotal,
                  currency
                )}`
              : 'Currently Unavailable'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
