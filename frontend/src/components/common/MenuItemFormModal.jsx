import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { kitchenService } from '../../services/kitchenService';
import { menuService } from '../../services/menuService';
import { extractApiError, extractFieldErrors } from '../../utils/formatters';
import {
  ALLERGEN_OPTIONS,
  FOOD_TYPE_OPTIONS,
  KITCHEN_STATION_OPTIONS,
  SPICE_LEVEL_OPTIONS,
} from '../../utils/menuConstants';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { ImageUploadField } from './ImageUploadField';

const EMPTY_FORM = {
  categoryId: '',
  name: '',
  shortDescription: '',
  description: '',
  imageUrl: '',
  price: '',
  discountedPrice: '',
  foodType: 'veg',
  ingredientsText: '',
  allergens: [],
  allergenVerified: false,
  spiceLevel: 'Mild',
  portionSizes: [],
  customizationGroups: [],
  preparationTime: 15,
  kitchenStationId: 'Main Kitchen',
  availabilityStatus: 'available',
  isFeatured: false,
  isBestseller: false,
};

export function MenuItemFormModal({
  isOpen,
  onClose,
  onSaved,
  categories = [],
  editingItem = null,
}) {
  const isEdit = Boolean(editingItem);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [stationOptions, setStationOptions] = useState(KITCHEN_STATION_OPTIONS);

  useEffect(() => {
    if (!isOpen) return;
    kitchenService
      .listStations({ isActive: 'true' })
      .then((res) => {
        const names = (res.stations || []).map((s) => s.name);
        if (names.length > 0) {
          setStationOptions([...new Set([...names, ...KITCHEN_STATION_OPTIONS])]);
        }
      })
      .catch(() => {
        // Fallback silently to default station constants
      });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setFormError('');

    if (editingItem) {
      setForm({
        categoryId:
          editingItem.categoryId?._id || editingItem.categoryId || categories[0]?._id || '',
        name: editingItem.name || '',
        shortDescription: editingItem.shortDescription || '',
        description: editingItem.description || '',
        imageUrl: editingItem.images?.[0] || '',
        price: editingItem.price ?? '',
        discountedPrice:
          editingItem.discountedPrice !== null && editingItem.discountedPrice !== undefined
            ? editingItem.discountedPrice
            : '',
        foodType: editingItem.foodType || 'veg',
        ingredientsText: (editingItem.ingredients || []).join(', '),
        allergens: editingItem.allergens || [],
        allergenVerified: Boolean(editingItem.allergenVerified),
        spiceLevel: editingItem.spiceLevel || 'Mild',
        portionSizes: (editingItem.portionSizes || []).map((p) => ({
          name: p.name,
          price: p.price,
          isDefault: Boolean(p.isDefault),
        })),
        customizationGroups: (editingItem.customizationGroups || []).map((g) => ({
          name: g.name,
          required: Boolean(g.required),
          minSelections: g.minSelections ?? 0,
          maxSelections: g.maxSelections ?? 1,
          options: (g.options || []).map((o) => ({
            label: o.label,
            additionalPrice: o.additionalPrice ?? 0,
          })),
        })),
        preparationTime: editingItem.preparationTime ?? 15,
        kitchenStationId: editingItem.kitchenStationId || 'Main Kitchen',
        availabilityStatus: editingItem.availability?.status || 'available',
        isFeatured: Boolean(editingItem.isFeatured),
        isBestseller: Boolean(editingItem.isBestseller),
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        categoryId: categories[0]?._id || '',
      });
    }
  }, [isOpen, editingItem, categories]);

  const toggleAllergen = (allergen) => {
    setForm((prev) => ({
      ...prev,
      allergens: prev.allergens.includes(allergen)
        ? prev.allergens.filter((a) => a !== allergen)
        : [...prev.allergens, allergen],
    }));
  };

  const addPortion = () => {
    setForm((prev) => ({
      ...prev,
      portionSizes: [
        ...prev.portionSizes,
        { name: '', price: '', isDefault: prev.portionSizes.length === 0 },
      ],
    }));
  };

  const updatePortion = (idx, field, value) => {
    setForm((prev) => ({
      ...prev,
      portionSizes: prev.portionSizes.map((p, i) => {
        if (field === 'isDefault') {
          return { ...p, isDefault: i === idx };
        }
        return i === idx ? { ...p, [field]: value } : p;
      }),
    }));
  };

  const removePortion = (idx) => {
    setForm((prev) => ({
      ...prev,
      portionSizes: prev.portionSizes.filter((_, i) => i !== idx),
    }));
  };

  const addCustomizationGroup = () => {
    setForm((prev) => ({
      ...prev,
      customizationGroups: [
        ...prev.customizationGroups,
        {
          name: '',
          required: false,
          minSelections: 0,
          maxSelections: 1,
          options: [{ label: '', additionalPrice: 0 }],
        },
      ],
    }));
  };

  const updateGroup = (gIdx, field, value) => {
    setForm((prev) => ({
      ...prev,
      customizationGroups: prev.customizationGroups.map((g, i) =>
        i === gIdx ? { ...g, [field]: value } : g
      ),
    }));
  };

  const removeGroup = (gIdx) => {
    setForm((prev) => ({
      ...prev,
      customizationGroups: prev.customizationGroups.filter((_, i) => i !== gIdx),
    }));
  };

  const addGroupOption = (gIdx) => {
    setForm((prev) => ({
      ...prev,
      customizationGroups: prev.customizationGroups.map((g, i) =>
        i === gIdx
          ? { ...g, options: [...g.options, { label: '', additionalPrice: 0 }] }
          : g
      ),
    }));
  };

  const updateGroupOption = (gIdx, oIdx, field, value) => {
    setForm((prev) => ({
      ...prev,
      customizationGroups: prev.customizationGroups.map((g, i) =>
        i === gIdx
          ? {
              ...g,
              options: g.options.map((opt, j) =>
                j === oIdx ? { ...opt, [field]: value } : opt
              ),
            }
          : g
      ),
    }));
  };

  const removeGroupOption = (gIdx, oIdx) => {
    setForm((prev) => ({
      ...prev,
      customizationGroups: prev.customizationGroups.map((g, i) =>
        i === gIdx
          ? { ...g, options: g.options.filter((_, j) => j !== oIdx) }
          : g
      ),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.categoryId) nextErrors.categoryId = 'Select a category.';
    if (!form.name.trim() || form.name.trim().length < 2) {
      nextErrors.name = 'Dish name must be at least 2 characters.';
    }
    if (form.price === '' || Number(form.price) < 0) {
      nextErrors.price = 'Enter a valid price.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError('');

    try {
      const payload = {
        categoryId: form.categoryId,
        name: form.name.trim(),
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        images: form.imageUrl.trim() ? [form.imageUrl.trim()] : [],
        price: Number(form.price),
        discountedPrice:
          form.discountedPrice !== '' && form.discountedPrice !== null
            ? Number(form.discountedPrice)
            : null,
        foodType: form.foodType,
        ingredients: form.ingredientsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        allergens: form.allergens,
        allergenVerified: form.allergenVerified,
        spiceLevel: form.spiceLevel,
        spiceLevels: SPICE_LEVEL_OPTIONS,
        portionSizes: form.portionSizes
          .filter((p) => p.name.trim())
          .map((p) => ({
            name: p.name.trim(),
            price: Number(p.price || 0),
            isDefault: Boolean(p.isDefault),
          })),
        customizationGroups: form.customizationGroups
          .filter((g) => g.name.trim())
          .map((g) => ({
            name: g.name.trim(),
            required: Boolean(g.required),
            minSelections: Number(g.minSelections || 0),
            maxSelections: Math.max(1, Number(g.maxSelections || 1)),
            options: g.options
              .filter((o) => o.label.trim())
              .map((o) => ({
                label: o.label.trim(),
                additionalPrice: Number(o.additionalPrice || 0),
              })),
          })),
        preparationTime: Number(form.preparationTime || 15),
        kitchenStationId: form.kitchenStationId,
        availability: {
          status: form.availabilityStatus,
          isAvailable: form.availabilityStatus === 'available',
        },
        isFeatured: form.isFeatured,
        isBestseller: form.isBestseller,
      };

      if (isEdit) {
        await menuService.updateMenuItem(editingItem._id, payload);
      } else {
        await menuService.createMenuItem(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setErrors(extractFieldErrors(err));
      setFormError(extractApiError(err, 'Failed to save menu item.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Food Item' : 'Add New Food Item'}
      description="Configure dish pricing, portions, allergens, kitchen station, and customizations."
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {formError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Dish Name"
            name="name"
            placeholder="e.g. Paneer Tikka"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            error={errors.name}
            required
          />
          <Select
            label="Category"
            name="categoryId"
            value={form.categoryId}
            onChange={(e) => setForm((p) => ({ ...p, categoryId: e.target.value }))}
            options={categories.map((c) => ({ value: c._id, label: c.name }))}
            error={errors.categoryId}
            required
          />
        </div>

        <ImageUploadField
          label="Food Image"
          value={form.imageUrl}
          onChange={(url) => setForm((p) => ({ ...p, imageUrl: url }))}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Base Price"
            name="price"
            type="number"
            min="0"
            step="0.01"
            placeholder="249"
            value={form.price}
            onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
            error={errors.price}
            required
          />
          <Input
            label="Discounted Price (optional)"
            name="discountedPrice"
            type="number"
            min="0"
            step="0.01"
            placeholder="199"
            value={form.discountedPrice}
            onChange={(e) => setForm((p) => ({ ...p, discountedPrice: e.target.value }))}
            error={errors.discountedPrice}
          />
          <Input
            label="Prep Time (mins)"
            name="preparationTime"
            type="number"
            min="1"
            max="240"
            value={form.preparationTime}
            onChange={(e) => setForm((p) => ({ ...p, preparationTime: e.target.value }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label="Food Type"
            name="foodType"
            value={form.foodType}
            onChange={(e) => setForm((p) => ({ ...p, foodType: e.target.value }))}
            options={FOOD_TYPE_OPTIONS}
          />
          <Select
            label="Default Spice Level"
            name="spiceLevel"
            value={form.spiceLevel}
            onChange={(e) => setForm((p) => ({ ...p, spiceLevel: e.target.value }))}
            options={SPICE_LEVEL_OPTIONS.map((s) => ({ value: s, label: s }))}
          />
          <Select
            label="Kitchen Station"
            name="kitchenStationId"
            value={form.kitchenStationId}
            onChange={(e) => setForm((p) => ({ ...p, kitchenStationId: e.target.value }))}
            options={stationOptions.map((s) => ({ value: s, label: s }))}
          />
        </div>

        <Input
          label="Short Description"
          name="shortDescription"
          placeholder="Char-grilled cottage cheese marinated in spiced yogurt"
          value={form.shortDescription}
          onChange={(e) => setForm((p) => ({ ...p, shortDescription: e.target.value }))}
        />

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Detailed Description
          </label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Full description, serving style, and pairings..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <Input
          label="Ingredients (comma-separated)"
          name="ingredientsText"
          placeholder="Paneer, Yogurt, Capsicum, Ginger, Kashmiri Chili"
          value={form.ingredientsText}
          onChange={(e) => setForm((p) => ({ ...p, ingredientsText: e.target.value }))}
        />

        {/* Allergens */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-semibold text-slate-800">Allergen Information</p>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.allergenVerified}
                onChange={(e) =>
                  setForm((p) => ({ ...p, allergenVerified: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Verified by kitchen staff
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {ALLERGEN_OPTIONS.map((allergen) => {
              const selected = form.allergens.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-amber-600 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {allergen}
                </button>
              );
            })}
          </div>
        </div>

        {/* Portion Sizes */}
        <div className="rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">Portion Sizes (optional)</p>
              <p className="text-xs text-slate-500">
                Override base price with Half / Full / Family sizes.
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={addPortion}>
              <Plus className="h-3.5 w-3.5" />
              Add Portion
            </Button>
          </div>
          {form.portionSizes.map((portion, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <input
                type="text"
                placeholder="e.g. Half"
                value={portion.name}
                onChange={(e) => updatePortion(idx, 'name', e.target.value)}
                className="col-span-5 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Price"
                value={portion.price}
                onChange={(e) => updatePortion(idx, 'price', e.target.value)}
                className="col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="col-span-2 flex items-center gap-1 text-xs text-slate-600">
                <input
                  type="radio"
                  name="defaultPortion"
                  checked={portion.isDefault}
                  onChange={() => updatePortion(idx, 'isDefault', true)}
                />
                Default
              </label>
              <button
                type="button"
                onClick={() => removePortion(idx)}
                className="col-span-1 flex justify-center text-rose-500 hover:text-rose-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Customization Groups */}
        <div className="rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">Customization Groups</p>
              <p className="text-xs text-slate-500">
                Configure Spice choices, Extra Cheese, Crusts, Add-ons, etc.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addCustomizationGroup}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Group
            </Button>
          </div>

          {form.customizationGroups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-2.5 rounded-lg bg-slate-50 p-3">
              <div className="grid grid-cols-12 items-center gap-2">
                <input
                  type="text"
                  placeholder="Group Name (e.g. Choose Extras)"
                  value={group.name}
                  onChange={(e) => updateGroup(gIdx, 'name', e.target.value)}
                  className="col-span-5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Min"
                  title="Min selections"
                  value={group.minSelections}
                  onChange={(e) => updateGroup(gIdx, 'minSelections', e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Max"
                  title="Max selections"
                  value={group.maxSelections}
                  onChange={(e) => updateGroup(gIdx, 'maxSelections', e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                />
                <label className="col-span-2 flex items-center gap-1 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={group.required}
                    onChange={(e) => updateGroup(gIdx, 'required', e.target.checked)}
                  />
                  Required
                </label>
                <button
                  type="button"
                  onClick={() => removeGroup(gIdx)}
                  className="col-span-1 flex justify-center text-rose-500 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5 pl-2">
                {group.options.map((opt, oIdx) => (
                  <div key={oIdx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Option label (e.g. Extra Cheese)"
                      value={opt.label}
                      onChange={(e) =>
                        updateGroupOption(gIdx, oIdx, 'label', e.target.value)
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="+ Price"
                      value={opt.additionalPrice}
                      onChange={(e) =>
                        updateGroupOption(gIdx, oIdx, 'additionalPrice', e.target.value)
                      }
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeGroupOption(gIdx, oIdx)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addGroupOption(gIdx)}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  + Add option
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Status & Highlights */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label="Availability Status"
            name="availabilityStatus"
            value={form.availabilityStatus}
            onChange={(e) =>
              setForm((p) => ({ ...p, availabilityStatus: e.target.value }))
            }
            options={[
              { value: 'available', label: 'Available' },
              { value: 'unavailable', label: 'Unavailable (Sold Out)' },
              { value: 'disabled', label: 'Hidden / Disabled' },
            ]}
          />
          <label className="mt-6 flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.isFeatured}
              onChange={(e) => setForm((p) => ({ ...p, isFeatured: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Featured Dish
          </label>
          <label className="mt-6 flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.isBestseller}
              onChange={(e) => setForm((p) => ({ ...p, isBestseller: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Bestseller Badge
          </label>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {isEdit ? 'Save Dish Changes' : 'Create Food Item'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
