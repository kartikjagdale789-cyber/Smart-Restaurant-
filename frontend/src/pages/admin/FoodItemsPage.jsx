import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { MenuItemFormModal } from '../../components/common/MenuItemFormModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { categoryService } from '../../services/categoryService';
import { menuService } from '../../services/menuService';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import { FOOD_TYPE_OPTIONS } from '../../utils/menuConstants';

function FoodTypeIndicator({ foodType }) {
  const color =
    foodType === 'veg'
      ? 'border-emerald-600 text-emerald-600'
      : foodType === 'vegan'
      ? 'border-teal-600 text-teal-600'
      : 'border-rose-600 text-rose-600';
  const dot =
    foodType === 'veg'
      ? 'bg-emerald-600'
      : foodType === 'vegan'
      ? 'bg-teal-600'
      : 'bg-rose-600';

  return (
    <span
      className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border ${color}`}
      title={foodType}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
    </span>
  );
}

export function FoodItemsPage() {
  const { restaurant } = useAuth();
  const toast = useToast();

  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [foodType, setFoodType] = useState('');
  const [availability, setAvailability] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, menuRes] = await Promise.all([
        categoryService.listCategories(),
        menuService.listMenuItems({
          search: search.trim() || undefined,
          categoryId: categoryId || undefined,
          foodType: foodType || undefined,
          availability: availability || undefined,
          page,
          limit: 12,
        }),
      ]);
      setCategories(cats);
      setItems(menuRes.items);
      setPagination(menuRes.pagination);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load menu items.'));
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, foodType, availability, page, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await menuService.deleteMenuItem(deleteTarget._id);
      toast.success(`Deleted '${deleteTarget.name}'.`, 'Item Removed');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete item.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Food Items
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage dishes, portion pricing, allergens, spice levels, and customization groups.
          </p>
        </div>
        {categories.length > 0 ? (
          <Button
            onClick={() => {
              setEditingItem(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Food Item
          </Button>
        ) : (
          <Link to="/admin/categories">
            <Button variant="secondary">Create Category First</Button>
          </Link>
        )}
      </div>

      <Card>
        <CardBody className="space-y-5">
          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search dishes or ingredients..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <Select
              name="categoryFilter"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Categories' },
                ...categories.map((c) => ({ value: c._id, label: c.name })),
              ]}
            />

            <Select
              name="foodTypeFilter"
              value={foodType}
              onChange={(e) => {
                setFoodType(e.target.value);
                setPage(1);
              }}
              options={[{ value: '', label: 'All Diet Types' }, ...FOOD_TYPE_OPTIONS]}
            />

            <Select
              name="availabilityFilter"
              value={availability}
              onChange={(e) => {
                setAvailability(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Availability' },
                { value: 'available', label: 'Available' },
                { value: 'unavailable', label: 'Unavailable' },
                { value: 'disabled', label: 'Disabled' },
              ]}
            />
          </div>

          {loading ? (
            <PageLoader label="Loading food items..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={UtensilsCrossed}
              title="No dishes found"
              description={
                categories.length === 0
                  ? 'Create a food category first, then add dishes to build your menu.'
                  : 'Add your first dish or clear your active search filters.'
              }
              action={
                categories.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingItem(null);
                      setModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Food Item
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pr-4">Dish</th>
                      <th className="px-4 py-3">Category &amp; Station</th>
                      <th className="px-4 py-3">Price / Portions</th>
                      <th className="px-4 py-3">Allergens &amp; Spice</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="py-3 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <tr key={item._id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            {item.images?.[0] ? (
                              <img
                                src={item.images[0]}
                                alt={item.name}
                                className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                <UtensilsCrossed className="h-5 w-5" />
                              </div>
                            )}
                            <div>
                              <div className="flex items-center gap-2">
                                <FoodTypeIndicator foodType={item.foodType} />
                                <span className="font-semibold text-slate-900">{item.name}</span>
                                {item.isBestseller && <Badge variant="amber">Bestseller</Badge>}
                              </div>
                              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                                {item.shortDescription || item.description || '—'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-800">
                            {item.categoryId?.name || '—'}
                          </p>
                          <p className="text-xs text-slate-500">{item.kitchenStationId}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          {item.portionSizes?.length > 0 ? (
                            <div className="space-y-0.5 text-xs">
                              {item.portionSizes.map((p, idx) => (
                                <p key={idx} className="text-slate-700">
                                  <span className="font-medium">{p.name}:</span>{' '}
                                  {formatCurrency(p.price, restaurant?.currency)}
                                </p>
                              ))}
                            </div>
                          ) : (
                            <div>
                              <span className="font-semibold text-slate-900">
                                {formatCurrency(
                                  item.discountedPrice ?? item.price,
                                  restaurant?.currency
                                )}
                              </span>
                              {item.discountedPrice !== null &&
                                item.discountedPrice !== undefined && (
                                  <span className="ml-1.5 text-xs text-slate-400 line-through">
                                    {formatCurrency(item.price, restaurant?.currency)}
                                  </span>
                                )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-700">{item.spiceLevel}</p>
                          <p className="text-xs text-slate-500">
                            {item.allergens?.length > 0
                              ? item.allergens.join(', ')
                              : item.allergenVerified
                              ? 'Verified: None listed'
                              : 'Allergens unverified'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge
                            variant={
                              item.availability?.status === 'available'
                                ? 'emerald'
                                : item.availability?.status === 'unavailable'
                                ? 'amber'
                                : 'rose'
                            }
                          >
                            {item.availability?.status || 'available'}
                          </Badge>
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingItem(item);
                                setModalOpen(true);
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:bg-rose-50"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <span>
                    Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>

      <MenuItemFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          toast.success(editingItem ? 'Dish updated.' : 'Dish added to menu.');
          loadData();
        }}
        categories={categories}
        editingItem={editingItem}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Food Item"
        message={`Remove '${deleteTarget?.name}' from your menu? Past customer orders keep their historical snapshot.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
