import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChefHat,
  Clock,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { inventoryService } from '../../services/inventoryService';
import { menuService } from '../../services/menuService';
import { recipeService } from '../../services/recipeService';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import {
  convertFrontendQty,
  getCompatibleUnitOptions,
} from '../../utils/inventoryConstants';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

export function RecipesPage() {
  const { user, restaurant } = useAuth();
  const toast = useToast();
  const currency = restaurant?.currency || 'INR';
  const canManage = hasUserPermission(user, PERMISSIONS.MANAGE_RECIPES);

  const [loading, setLoading] = useState(true);
  const [recipes, setRecipes] = useState([]);
  const [unconfiguredDishes, setUnconfiguredDishes] = useState([]);
  const [summary, setSummary] = useState({
    totalRecipes: 0,
    configuredMenuCount: 0,
    missingRecipeDishesCount: 0,
  });
  const [menuItems, setMenuItems] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    recipeName: '',
    menuItemId: '',
    description: '',
    estimatedPrepTime: '15',
    preparationInstructions: '',
    ingredients: [{ ingredientId: '', quantity: '', unit: 'gram' }],
  });

  const [viewRecipe, setViewRecipe] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [recData, menuData, invData] = await Promise.all([
        recipeService.listRecipes({ search: search.trim() || undefined }),
        canManage ? menuService.listMenuItems({ limit: 200 }).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
        canManage ? inventoryService.listIngredients({ limit: 200 }).catch(() => ({ ingredients: [] })) : Promise.resolve({ ingredients: [] }),
      ]);
      setRecipes(recData.recipes || []);
      setUnconfiguredDishes(recData.unconfiguredMenuItems || []);
      setSummary(recData.summary || {});
      setMenuItems(menuData.items || []);
      setIngredients(invData.ingredients || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load recipes.'));
    } finally {
      setLoading(false);
    }
  }, [search, canManage, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const ingredientMap = useMemo(
    () => new Map(ingredients.map((i) => [i._id, i])),
    [ingredients]
  );

  const liveEstimatedCost = useMemo(() => {
    return form.ingredients.reduce((sum, row) => {
      const ing = ingredientMap.get(row.ingredientId);
      if (!ing || !row.quantity) return sum;
      const inStockUnit = convertFrontendQty(row.quantity, row.unit, ing.unit);
      return sum + inStockUnit * Number(ing.purchasePrice || 0);
    }, 0);
  }, [form.ingredients, ingredientMap]);

  const openCreateModal = (preselectedMenuItem = null) => {
    setEditingRecipe(null);
    const defaultIng = ingredients[0];
    setForm({
      recipeName: preselectedMenuItem ? `${preselectedMenuItem.name} Recipe` : '',
      menuItemId: preselectedMenuItem?._id || unconfiguredDishes[0]?._id || '',
      description: '',
      estimatedPrepTime: '15',
      preparationInstructions: '',
      ingredients: [
        {
          ingredientId: defaultIng?._id || '',
          quantity: '',
          unit: defaultIng?.unit || 'gram',
        },
      ],
    });
    setModalOpen(true);
  };

  const openEditModal = (recipe) => {
    setEditingRecipe(recipe);
    setForm({
      recipeName: recipe.recipeName || '',
      menuItemId: recipe.menuItemId?._id || recipe.menuItemId || '',
      description: recipe.description || '',
      estimatedPrepTime: String(recipe.estimatedPrepTime || 15),
      preparationInstructions: recipe.preparationInstructions || '',
      ingredients: (recipe.ingredients || []).map((row) => ({
        ingredientId: row.ingredientId?._id || row.ingredientId || '',
        quantity: String(row.quantity || ''),
        unit: row.unit || 'gram',
      })),
    });
    setModalOpen(true);
  };

  const handleIngredientRowChange = (index, field, value) => {
    setForm((prev) => {
      const next = [...prev.ingredients];
      const updated = { ...next[index], [field]: value };
      if (field === 'ingredientId') {
        const ing = ingredientMap.get(value);
        if (ing) {
          const compat = getCompatibleUnitOptions(ing.unit);
          if (!compat.some((u) => u.value === updated.unit)) {
            updated.unit = ing.unit;
          }
        }
      }
      next[index] = updated;
      return { ...prev, ingredients: next };
    });
  };

  const addIngredientRow = () => {
    const defaultIng = ingredients[0];
    setForm((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        { ingredientId: defaultIng?._id || '', quantity: '', unit: defaultIng?.unit || 'gram' },
      ],
    }));
  };

  const removeIngredientRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        recipeName: form.recipeName,
        menuItemId: form.menuItemId,
        description: form.description,
        estimatedPrepTime: Number(form.estimatedPrepTime || 15),
        preparationInstructions: form.preparationInstructions,
        ingredients: form.ingredients.map((row) => ({
          ingredientId: row.ingredientId,
          quantity: Number(row.quantity),
          unit: row.unit,
        })),
      };
      if (editingRecipe) {
        await recipeService.updateRecipe(editingRecipe._id, payload);
        toast.success(`Updated recipe '${payload.recipeName}'.`);
      } else {
        await recipeService.createRecipe(payload);
        toast.success(`Created recipe '${payload.recipeName}'.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save recipe.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await recipeService.deleteRecipe(deleteTarget._id);
      toast.success(`Deleted recipe '${deleteTarget.recipeName}'.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete recipe.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading dish recipes..." />;

  const selectableMenuItems = editingRecipe
    ? menuItems
    : unconfiguredDishes.length > 0
    ? unconfiguredDishes
    : menuItems;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Recipe Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Link dishes to exact ingredient formulas for live cost calculation and automatic stock deduction.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => openCreateModal(null)}>
            <Plus className="h-4 w-4" />
            Create Recipe
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Configured Recipes"
          value={summary.totalRecipes ?? 0}
          subtitle="Active dish-to-ingredient links"
          icon={BookOpen}
          accent="indigo"
        />
        <StatCard
          title="Menu Items Linked"
          value={summary.configuredMenuCount ?? 0}
          subtitle="Auto-deducted on confirmation"
          icon={ChefHat}
          accent="emerald"
        />
        <StatCard
          title="Dishes Missing Recipes"
          value={summary.missingRecipeDishesCount ?? 0}
          subtitle="Will trigger management warning"
          icon={AlertCircle}
          accent="amber"
        />
      </div>

      {canManage && unconfiguredDishes.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <p className="text-xs font-semibold text-amber-900">
            Menu items without a configured recipe ({unconfiguredDishes.length}):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {unconfiguredDishes.slice(0, 8).map((dish) => (
              <button
                key={dish._id}
                type="button"
                onClick={() => openCreateModal(dish)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
              >
                <UtensilsCrossed className="h-3 w-3 text-amber-600" />
                {dish.name}
                <span className="font-semibold text-indigo-600">+ Add Recipe</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Card>
        <CardHeader
          title="Configured Dish Recipes"
          description="Each menu dish can have one active recipe used during order confirmation."
          action={
            <div className="w-64">
              <Input
                placeholder="Search recipes..."
                icon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          }
        />
        <CardBody>
          {recipes.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No recipes configured yet"
              description="Connect your menu items with inventory ingredients to automate stock deduction and recipe costing."
              action={
                canManage && (
                  <Button onClick={() => openCreateModal(null)}>Create First Recipe</Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {recipes.map((recipe) => {
                const sellingPrice = Number(recipe.menuItemId?.price || 0);
                const estCost = Number(recipe.estimatedIngredientCost || 0);
                return (
                  <div
                    key={recipe._id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {recipe.recipeName}
                          </h3>
                          <p className="text-xs text-slate-500">
                            Dish:{' '}
                            <span className="font-semibold text-slate-700">
                              {recipe.menuItemId?.name || 'Menu Item'}
                            </span>{' '}
                            · Menu Price: {formatCurrency(sellingPrice, currency)}
                          </p>
                        </div>
                        <Badge variant="indigo">
                          <Clock className="mr-1 h-3 w-3" />
                          {recipe.estimatedPrepTime} min
                        </Badge>
                      </div>

                      {recipe.description && (
                        <p className="text-xs text-slate-600">{recipe.description}</p>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {(recipe.ingredients || []).map((row, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            {row.ingredientId?.name || 'Ingredient'}: {row.quantity} {row.unit}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div className="text-xs">
                        <span className="text-slate-500">Est. Ingredient Cost: </span>
                        <span className="font-bold text-emerald-700">
                          {formatCurrency(estCost, currency)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setViewRecipe(recipe)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                        {canManage && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openEditModal(recipe)}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(recipe)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Create / Edit Recipe Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRecipe ? `Edit Recipe: ${editingRecipe.recipeName}` : 'Create Dish Recipe'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Linked Menu Item"
              required
              disabled={Boolean(editingRecipe)}
              value={form.menuItemId}
              onChange={(e) => setForm({ ...form, menuItemId: e.target.value })}
              options={[
                { value: '', label: 'Select Menu Item' },
                ...selectableMenuItems.map((m) => ({
                  value: m._id,
                  label: `${m.name} (${formatCurrency(m.price, currency)})`,
                })),
              ]}
            />
            <Input
              label="Recipe Name"
              required
              value={form.recipeName}
              onChange={(e) => setForm({ ...form, recipeName: e.target.value })}
              placeholder="e.g., Paneer Tikka Standard Portion"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Estimated Prep Time (mins)"
              type="number"
              min="1"
              required
              value={form.estimatedPrepTime}
              onChange={(e) => setForm({ ...form, estimatedPrepTime: e.target.value })}
            />
            <Input
              label="Short Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Portion specification or culinary summary"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">Recipe Ingredients</h4>
              <Button type="button" size="sm" variant="secondary" onClick={addIngredientRow}>
                <Plus className="h-3.5 w-3.5" />
                Add Ingredient
              </Button>
            </div>

            {form.ingredients.map((row, idx) => {
              const selectedIng = ingredientMap.get(row.ingredientId);
              const unitOptions = selectedIng
                ? getCompatibleUnitOptions(selectedIng.unit)
                : getCompatibleUnitOptions('gram');
              return (
                <div key={idx} className="grid grid-cols-12 items-end gap-2">
                  <div className="col-span-5">
                    <Select
                      label={idx === 0 ? 'Ingredient' : undefined}
                      required
                      value={row.ingredientId}
                      onChange={(e) =>
                        handleIngredientRowChange(idx, 'ingredientId', e.target.value)
                      }
                      options={[
                        { value: '', label: 'Select Ingredient' },
                        ...ingredients.map((i) => ({
                          value: i._id,
                          label: `${i.name} (${i.availableQuantity} ${i.unit})`,
                        })),
                      ]}
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      label={idx === 0 ? 'Qty' : undefined}
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      required
                      value={row.quantity}
                      onChange={(e) => handleIngredientRowChange(idx, 'quantity', e.target.value)}
                      placeholder="200"
                    />
                  </div>
                  <div className="col-span-3">
                    <Select
                      label={idx === 0 ? 'Unit' : undefined}
                      value={row.unit}
                      onChange={(e) => handleIngredientRowChange(idx, 'unit', e.target.value)}
                      options={unitOptions}
                    />
                  </div>
                  <div className="col-span-1 pb-1">
                    {form.ingredients.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => removeIngredientRow(idx)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="pt-2 text-right text-xs font-semibold text-emerald-700">
              Estimated Ingredient Cost: {formatCurrency(liveEstimatedCost, currency)}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Preparation Instructions
            </label>
            <textarea
              rows={3}
              value={form.preparationInstructions}
              onChange={(e) => setForm({ ...form, preparationInstructions: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              placeholder="Marinate paneer cubes with curd and spices..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingRecipe ? 'Save Recipe' : 'Create Recipe'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Recipe Details Modal */}
      <Modal
        isOpen={Boolean(viewRecipe)}
        onClose={() => setViewRecipe(null)}
        title={viewRecipe?.recipeName || 'Recipe Details'}
        maxWidth="max-w-lg"
      >
        {viewRecipe && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">
                Menu Item: {viewRecipe.menuItemId?.name || '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Estimated Prep Time: {viewRecipe.estimatedPrepTime} mins · Ingredient Cost:{' '}
                <span className="font-semibold text-emerald-700">
                  {formatCurrency(viewRecipe.estimatedIngredientCost, currency)}
                </span>
              </p>
            </div>
            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Ingredients Breakdown</h4>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {(viewRecipe.ingredients || []).map((row, i) => (
                  <div key={i} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-slate-800">
                      {row.ingredientId?.name || 'Ingredient'}
                    </span>
                    <span className="text-slate-600">
                      {row.quantity} {row.unit} (
                      {formatCurrency(row.estimatedLineCost || 0, currency)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {viewRecipe.preparationInstructions && (
              <div>
                <h4 className="mb-1 font-semibold text-slate-900">Preparation Steps</h4>
                <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                  {viewRecipe.preparationInstructions}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Recipe"
        message={`Remove recipe '${deleteTarget?.recipeName}'? Future orders for this dish will no longer auto-deduct stock until a new recipe is added.`}
        confirmLabel="Delete Recipe"
        loading={deleting}
      />
    </div>
  );
}
