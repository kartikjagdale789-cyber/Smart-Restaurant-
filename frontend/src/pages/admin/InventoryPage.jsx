import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  CheckCircle2,
  Edit2,
  Eye,
  History,
  PackageCheck,
  PackageX,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  Wallet,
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
import { supplierService } from '../../services/supplierService';
import { userService } from '../../services/userService';
import {
  extractApiError,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../utils/formatters';
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
  MOVEMENT_TYPE_META,
  STOCK_STATUS_META,
  getCompatibleUnitOptions,
} from '../../utils/inventoryConstants';

const EMPTY_INGREDIENT_FORM = {
  name: '',
  category: 'General',
  description: '',
  unit: 'kg',
  availableQuantity: '0',
  minStockLevel: '5',
  maxStockLevel: '',
  purchasePrice: '0',
  supplierId: '',
  storageLocation: '',
  expiryDate: '',
  isActive: true,
};

export function InventoryPage() {
  const { restaurant } = useAuth();
  const toast = useToast();
  const currency = restaurant?.currency || 'INR';

  const [tab, setTab] = useState('ingredients');
  const [loading, setLoading] = useState(true);
  const [ingredients, setIngredients] = useState([]);
  const [summary, setSummary] = useState({
    totalIngredients: 0,
    availableStockCount: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    totalStockValue: 0,
    recentMovementsCount: 0,
  });
  const [alerts, setAlerts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [movIngredientFilter, setMovIngredientFilter] = useState('');
  const [movTypeFilter, setMovTypeFilter] = useState('');
  const [movFrom, setMovFrom] = useState('');
  const [movTo, setMovTo] = useState('');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingIng, setEditingIng] = useState(null);
  const [formData, setFormData] = useState(EMPTY_INGREDIENT_FORM);
  const [savingForm, setSavingForm] = useState(false);

  const [opModal, setOpModal] = useState({ open: false, type: 'STOCK_IN', ingredient: null });
  const [opForm, setOpForm] = useState({
    quantity: '',
    newQuantity: '',
    unit: 'kg',
    purchasePrice: '',
    supplierId: '',
    purchaseDate: '',
    invoiceNumber: '',
    reason: '',
    notes: '',
    responsibleEmployeeId: '',
  });
  const [savingOp, setSavingOp] = useState(false);

  const [detailModal, setDetailModal] = useState({
    open: false,
    ingredient: null,
    history: [],
    loading: false,
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [invData, alertData, movData, supData, usrData] = await Promise.all([
        inventoryService.listIngredients({
          search: search.trim() || undefined,
          category: categoryFilter || undefined,
          stockStatus: statusFilter || undefined,
          limit: 100,
        }),
        inventoryService.getAlerts(),
        inventoryService.listMovements({
          ingredientId: movIngredientFilter || undefined,
          movementType: movTypeFilter || undefined,
          from: movFrom || undefined,
          to: movTo || undefined,
          limit: 60,
        }),
        supplierService.listSuppliers({ isActive: 'true' }),
        userService.listUsers({ limit: 100 }).catch(() => ({ users: [] })),
      ]);
      setIngredients(invData.ingredients || []);
      setSummary(invData.summary || {});
      setAlerts(alertData.alerts || []);
      setMovements(movData.movements || []);
      setSuppliers(supData.suppliers || []);
      setEmployees(usrData.users || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load inventory data.'));
    } finally {
      setLoading(false);
    }
  }, [
    search,
    categoryFilter,
    statusFilter,
    movIngredientFilter,
    movTypeFilter,
    movFrom,
    movTo,
    toast,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const openCreateModal = () => {
    setEditingIng(null);
    setFormData(EMPTY_INGREDIENT_FORM);
    setFormOpen(true);
  };

  const openEditModal = (ing) => {
    setEditingIng(ing);
    setFormData({
      name: ing.name || '',
      category: ing.category || 'General',
      description: ing.description || '',
      unit: ing.unit || 'kg',
      availableQuantity: String(ing.availableQuantity ?? 0),
      minStockLevel: String(ing.minStockLevel ?? 0),
      maxStockLevel: ing.maxStockLevel !== null && ing.maxStockLevel !== undefined ? String(ing.maxStockLevel) : '',
      purchasePrice: String(ing.purchasePrice ?? 0),
      supplierId: ing.supplierId?._id || ing.supplierId || '',
      storageLocation: ing.storageLocation || '',
      expiryDate: ing.expiryDate ? new Date(ing.expiryDate).toISOString().slice(0, 10) : '',
      isActive: Boolean(ing.isActive),
    });
    setFormOpen(true);
  };

  const handleSaveIngredient = async (e) => {
    e.preventDefault();
    setSavingForm(true);
    try {
      const payload = {
        ...formData,
        availableQuantity: Number(formData.availableQuantity || 0),
        minStockLevel: Number(formData.minStockLevel || 0),
        maxStockLevel: formData.maxStockLevel ? Number(formData.maxStockLevel) : null,
        purchasePrice: Number(formData.purchasePrice || 0),
        supplierId: formData.supplierId || null,
        expiryDate: formData.expiryDate || null,
      };
      if (editingIng) {
        await inventoryService.updateIngredient(editingIng._id, payload);
        toast.success(`Updated '${payload.name}'.`);
      } else {
        await inventoryService.createIngredient(payload);
        toast.success(`Added '${payload.name}' to inventory.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save ingredient.'));
    } finally {
      setSavingForm(false);
    }
  };

  const openOperationModal = (type, ingredient) => {
    setOpForm({
      quantity: '',
      newQuantity: String(ingredient.availableQuantity ?? 0),
      unit: ingredient.unit,
      purchasePrice: String(ingredient.purchasePrice ?? 0),
      supplierId: ingredient.supplierId?._id || '',
      purchaseDate: new Date().toISOString().slice(0, 10),
      invoiceNumber: '',
      reason: '',
      notes: '',
      responsibleEmployeeId: '',
    });
    setOpModal({ open: true, type, ingredient });
  };

  const handleSubmitOperation = async (e) => {
    e.preventDefault();
    const { type, ingredient } = opModal;
    if (!ingredient) return;
    setSavingOp(true);
    try {
      if (type === 'STOCK_IN') {
        await inventoryService.stockIn(ingredient._id, {
          quantity: Number(opForm.quantity),
          unit: opForm.unit,
          purchasePrice: opForm.purchasePrice ? Number(opForm.purchasePrice) : undefined,
          supplierId: opForm.supplierId || null,
          purchaseDate: opForm.purchaseDate || undefined,
          invoiceNumber: opForm.invoiceNumber,
          reason: opForm.reason || 'Stock replenishment',
          notes: opForm.notes,
        });
        toast.success(`Stock In recorded for ${ingredient.name}.`);
      } else if (type === 'STOCK_OUT') {
        await inventoryService.stockOut(ingredient._id, {
          quantity: Number(opForm.quantity),
          unit: opForm.unit,
          reason: opForm.reason,
          notes: opForm.notes,
        });
        toast.success(`Stock Out recorded for ${ingredient.name}.`);
      } else if (type === 'ADJUSTMENT') {
        await inventoryService.adjustStock(ingredient._id, {
          newQuantity: Number(opForm.newQuantity),
          reason: opForm.reason,
          notes: opForm.notes,
        });
        toast.success(`Adjusted stock for ${ingredient.name}.`);
      } else if (type === 'WASTAGE') {
        await inventoryService.recordWastage(ingredient._id, {
          quantity: Number(opForm.quantity),
          unit: opForm.unit,
          reason: opForm.reason,
          wastageDate: opForm.purchaseDate || undefined,
          responsibleEmployeeId: opForm.responsibleEmployeeId || null,
          notes: opForm.notes,
        });
        toast.success(`Wastage recorded for ${ingredient.name}.`);
      }
      setOpModal({ open: false, type: 'STOCK_IN', ingredient: null });
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Stock operation failed.'));
    } finally {
      setSavingOp(false);
    }
  };

  const openDetailModal = async (ing) => {
    setDetailModal({ open: true, ingredient: ing, history: [], loading: true });
    try {
      const data = await inventoryService.getHistory(ing._id, { limit: 25 });
      setDetailModal({
        open: true,
        ingredient: data.ingredient || ing,
        history: data.movements || [],
        loading: false,
      });
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load ingredient history.'));
      setDetailModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleToggleStatus = async (ing) => {
    try {
      await inventoryService.toggleStatus(ing._id, !ing.isActive);
      toast.success(`${ing.name} ${ing.isActive ? 'deactivated' : 'activated'}.`);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update ingredient status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await inventoryService.deleteIngredient(deleteTarget._id);
      toast.success(`Deleted ${deleteTarget.name}.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete ingredient.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading inventory management..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Inventory Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor ingredient stock levels, record stock movements, wastage, and real-time shortages.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Add Ingredient
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="Total Ingredients"
          value={summary.totalIngredients ?? 0}
          subtitle={`${summary.activeIngredients ?? 0} active`}
          icon={Boxes}
          accent="indigo"
        />
        <StatCard
          title="Available Stock"
          value={summary.availableStockCount ?? 0}
          subtitle="Healthy inventory items"
          icon={PackageCheck}
          accent="emerald"
        />
        <StatCard
          title="Low Stock Items"
          value={summary.lowStockCount ?? 0}
          subtitle="Below minimum threshold"
          icon={AlertTriangle}
          accent="amber"
        />
        <StatCard
          title="Out of Stock Items"
          value={summary.outOfStockCount ?? 0}
          subtitle="Immediate restock required"
          icon={PackageX}
          accent="rose"
        />
        <StatCard
          title="Total Stock Value"
          value={formatCurrency(summary.totalStockValue ?? 0, currency)}
          subtitle={`${movements.length} recent movement(s)`}
          icon={Wallet}
          accent="slate"
        />
      </div>

      {/* Stock Alerts Banner */}
      {alerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <h2 className="text-sm font-semibold">
                Active Stock Alerts ({alerts.length})
              </h2>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {alerts.slice(0, 8).map((item) => (
              <div
                key={item._id}
                className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs"
              >
                <Badge variant={item.stockStatus === 'OUT_OF_STOCK' ? 'rose' : 'amber'}>
                  {item.stockStatus === 'OUT_OF_STOCK' ? 'OUT' : 'LOW'}
                </Badge>
                <span className="font-semibold text-slate-800">{item.name}</span>
                <span className="text-slate-500">
                  {item.availableQuantity} / {item.minStockLevel} {item.unit}
                </span>
                <button
                  type="button"
                  onClick={() => openOperationModal('STOCK_IN', item)}
                  className="font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  + Restock
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('ingredients')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'ingredients'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Boxes className="h-4 w-4" />
          Ingredients ({ingredients.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'history'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History className="h-4 w-4" />
          Stock Movement History ({movements.length})
        </button>
      </div>

      {tab === 'ingredients' ? (
        <Card>
          <CardHeader
            title="Ingredients Inventory"
            description="Search, monitor thresholds, and perform atomic Stock In, Stock Out, Adjustments, or Wastage."
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <Input
                  placeholder="Search ingredients, categories, or storage location..."
                  icon={Search}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Categories' },
                  ...INGREDIENT_CATEGORIES.map((c) => ({ value: c, label: c })),
                ]}
              />
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Stock Statuses' },
                  { value: 'AVAILABLE', label: 'Available' },
                  { value: 'LOW_STOCK', label: 'Low Stock' },
                  { value: 'OUT_OF_STOCK', label: 'Out of Stock' },
                ]}
              />
            </div>

            {ingredients.length === 0 ? (
              <EmptyState
                icon={Boxes}
                title="No ingredients found"
                description="Add your first ingredient to begin tracking inventory, recipes, and automated deductions."
                action={<Button onClick={openCreateModal}>Add Ingredient</Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Ingredient</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Available Stock</th>
                      <th className="px-4 py-3">Unit</th>
                      <th className="px-4 py-3">Minimum Stock</th>
                      <th className="px-4 py-3">Stock Status</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Last Updated</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {ingredients.map((ing) => {
                      const statusMeta =
                        STOCK_STATUS_META[ing.stockStatus] || STOCK_STATUS_META.AVAILABLE;
                      const isLowHighlight = ing.stockStatus !== 'AVAILABLE';
                      return (
                        <tr
                          key={ing._id}
                          className={isLowHighlight ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'}
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{ing.name}</p>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                              <span>{formatCurrency(ing.purchasePrice, currency)}/{ing.unit}</span>
                              {!ing.isActive && <Badge variant="slate">Inactive</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{ing.category}</td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {ing.availableQuantity}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{ing.unit}</td>
                          <td className="px-4 py-3 text-slate-600">{ing.minStockLevel}</td>
                          <td className="px-4 py-3">
                            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {ing.supplierId?.name || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDateTime(ing.lastStockUpdateAt || ing.updatedAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openOperationModal('STOCK_IN', ing)}
                                title="Stock In"
                              >
                                <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />
                                In
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openOperationModal('STOCK_OUT', ing)}
                                title="Stock Out"
                              >
                                <ArrowDownCircle className="h-3.5 w-3.5 text-amber-600" />
                                Out
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openOperationModal('ADJUSTMENT', ing)}
                                title="Adjust Stock"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openOperationModal('WASTAGE', ing)}
                                title="Record Wastage"
                              >
                                <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openDetailModal(ing)}
                                title="Details & History"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditModal(ing)}
                                title="Edit Ingredient"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleStatus(ing)}
                                title={ing.isActive ? 'Deactivate' : 'Activate'}
                              >
                                <CheckCircle2
                                  className={`h-3.5 w-3.5 ${
                                    ing.isActive ? 'text-emerald-600' : 'text-slate-400'
                                  }`}
                                />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setDeleteTarget(ing)}
                                title="Delete Ingredient"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Stock Movement Ledger"
            description="Complete audit log of Stock In, Purchases, Stock Out, Wastage, Adjustments, and Order Deductions."
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <Select
                label="Filter Ingredient"
                value={movIngredientFilter}
                onChange={(e) => setMovIngredientFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Ingredients' },
                  ...ingredients.map((i) => ({ value: i._id, label: i.name })),
                ]}
              />
              <Select
                label="Movement Type"
                value={movTypeFilter}
                onChange={(e) => setMovTypeFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Movement Types' },
                  ...Object.entries(MOVEMENT_TYPE_META).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  })),
                ]}
              />
              <Input
                label="From Date"
                type="date"
                value={movFrom}
                onChange={(e) => setMovFrom(e.target.value)}
              />
              <Input
                label="To Date"
                type="date"
                value={movTo}
                onChange={(e) => setMovTo(e.target.value)}
              />
            </div>

            {movements.length === 0 ? (
              <EmptyState
                icon={History}
                title="No stock movements recorded"
                description="Stock movements will appear here automatically as purchases, wastage, adjustments, and confirmed orders occur."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date & Time</th>
                      <th className="px-4 py-3">Ingredient</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Change</th>
                      <th className="px-4 py-3">Old → New</th>
                      <th className="px-4 py-3">Reason / Ref</th>
                      <th className="px-4 py-3">Employee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {movements.map((mv) => {
                      const meta = MOVEMENT_TYPE_META[mv.movementType] || {
                        label: mv.movementType,
                        variant: 'slate',
                      };
                      const stockUnit = mv.ingredientId?.unit || mv.unit;
                      return (
                        <tr key={mv._id}>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDateTime(mv.movementDate || mv.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {mv.ingredientId?.name || 'Ingredient'}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                          </td>
                          <td
                            className={`px-4 py-3 font-semibold ${
                              mv.quantityChange >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {mv.quantityChange >= 0 ? `+${mv.quantityChange}` : mv.quantityChange}{' '}
                            {stockUnit}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {mv.previousQuantity} → {mv.newQuantity} {stockUnit}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {mv.reason || '—'}
                            {mv.invoiceNumber ? ` (Inv: ${mv.invoiceNumber})` : ''}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {mv.performedBy?.fullName || 'System'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Add / Edit Ingredient Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingIng ? `Edit ${editingIng.name}` : 'Add New Ingredient'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveIngredient} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Ingredient Name"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Fresh Paneer"
            />
            <Select
              label="Category"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              options={INGREDIENT_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <Select
              label="Unit"
              required
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              options={INGREDIENT_UNITS.map((u) => ({ value: u.value, label: u.label }))}
            />
            <Input
              label="Purchase Price (per unit)"
              type="number"
              step="0.01"
              min="0"
              value={formData.purchasePrice}
              onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
            />
            <Input
              label="Available Quantity"
              type="number"
              step="0.0001"
              min="0"
              required
              value={formData.availableQuantity}
              onChange={(e) => setFormData({ ...formData, availableQuantity: e.target.value })}
            />
            <Input
              label="Minimum Stock Level"
              type="number"
              step="0.0001"
              min="0"
              required
              value={formData.minStockLevel}
              onChange={(e) => setFormData({ ...formData, minStockLevel: e.target.value })}
            />
            <Input
              label="Maximum Stock Level (Optional)"
              type="number"
              step="0.0001"
              min="0"
              value={formData.maxStockLevel}
              onChange={(e) => setFormData({ ...formData, maxStockLevel: e.target.value })}
            />
            <Select
              label="Default Supplier"
              value={formData.supplierId}
              onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
              options={[
                { value: '', label: 'Select Supplier (Optional)' },
                ...suppliers.map((s) => ({ value: s._id, label: s.name })),
              ]}
            />
            <Input
              label="Storage Location"
              value={formData.storageLocation}
              onChange={(e) => setFormData({ ...formData, storageLocation: e.target.value })}
              placeholder="e.g., Cold Storage Rack A2"
            />
            <Input
              label="Expiry Date (Optional)"
              type="date"
              value={formData.expiryDate}
              onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
            />
          </div>
          <Input
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Notes about grade, packaging, or handling..."
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingForm}>
              {editingIng ? 'Update Ingredient' : 'Create Ingredient'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Stock Operation Modal (Stock In / Out / Adjustment / Wastage) */}
      <Modal
        isOpen={opModal.open}
        onClose={() => setOpModal({ open: false, type: 'STOCK_IN', ingredient: null })}
        title={
          opModal.ingredient
            ? `${opModal.type.replace('_', ' ')} — ${opModal.ingredient.name}`
            : 'Stock Operation'
        }
        description={
          opModal.ingredient
            ? `Current Available Stock: ${opModal.ingredient.availableQuantity} ${opModal.ingredient.unit}`
            : ''
        }
      >
        <form onSubmit={handleSubmitOperation} className="space-y-4">
          {opModal.type === 'ADJUSTMENT' ? (
            <Input
              label={`New Corrected Stock (${opModal.ingredient?.unit})`}
              type="number"
              step="0.0001"
              min="0"
              required
              value={opForm.newQuantity}
              onChange={(e) => setOpForm({ ...opForm, newQuantity: e.target.value })}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Quantity"
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={opForm.quantity}
                onChange={(e) => setOpForm({ ...opForm, quantity: e.target.value })}
              />
              <Select
                label="Unit"
                value={opForm.unit}
                onChange={(e) => setOpForm({ ...opForm, unit: e.target.value })}
                options={getCompatibleUnitOptions(opModal.ingredient?.unit)}
              />
            </div>
          )}

          {opModal.type === 'STOCK_IN' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Purchase Price"
                type="number"
                step="0.01"
                min="0"
                value={opForm.purchasePrice}
                onChange={(e) => setOpForm({ ...opForm, purchasePrice: e.target.value })}
              />
              <Select
                label="Supplier"
                value={opForm.supplierId}
                onChange={(e) => setOpForm({ ...opForm, supplierId: e.target.value })}
                options={[
                  { value: '', label: 'Select Supplier' },
                  ...suppliers.map((s) => ({ value: s._id, label: s.name })),
                ]}
              />
              <Input
                label="Purchase Date"
                type="date"
                value={opForm.purchaseDate}
                onChange={(e) => setOpForm({ ...opForm, purchaseDate: e.target.value })}
              />
              <Input
                label="Invoice / Ref #"
                value={opForm.invoiceNumber}
                onChange={(e) => setOpForm({ ...opForm, invoiceNumber: e.target.value })}
              />
            </div>
          )}

          {opModal.type === 'WASTAGE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Wastage Date"
                type="date"
                value={opForm.purchaseDate}
                onChange={(e) => setOpForm({ ...opForm, purchaseDate: e.target.value })}
              />
              <Select
                label="Responsible Employee"
                value={opForm.responsibleEmployeeId}
                onChange={(e) => setOpForm({ ...opForm, responsibleEmployeeId: e.target.value })}
                options={[
                  { value: '', label: 'Current Logged-In User' },
                  ...employees.map((emp) => ({
                    value: emp._id,
                    label: `${emp.fullName} (${emp.role})`,
                  })),
                ]}
              />
            </div>
          )}

          <Input
            label="Reason"
            required={opModal.type !== 'STOCK_IN'}
            value={opForm.reason}
            onChange={(e) => setOpForm({ ...opForm, reason: e.target.value })}
            placeholder={
              opModal.type === 'ADJUSTMENT'
                ? 'e.g., Physical cycle count reconciliation'
                : opModal.type === 'WASTAGE'
                ? 'e.g., Expired batch / kitchen spoilage'
                : 'Reason or notes'
            }
          />
          <Input
            label="Notes (Optional)"
            value={opForm.notes}
            onChange={(e) => setOpForm({ ...opForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              type="button"
              onClick={() => setOpModal({ open: false, type: 'STOCK_IN', ingredient: null })}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingOp}>
              Confirm Operation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Ingredient Details + Audit History Modal */}
      <Modal
        isOpen={detailModal.open}
        onClose={() =>
          setDetailModal({ open: false, ingredient: null, history: [], loading: false })
        }
        title={detailModal.ingredient?.name || 'Ingredient Details'}
        maxWidth="max-w-2xl"
      >
        {detailModal.ingredient && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="text-slate-500">Available</p>
                <p className="font-bold text-slate-900">
                  {detailModal.ingredient.availableQuantity} {detailModal.ingredient.unit}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Min / Max Level</p>
                <p className="font-semibold text-slate-800">
                  {detailModal.ingredient.minStockLevel} /{' '}
                  {detailModal.ingredient.maxStockLevel ?? '—'} {detailModal.ingredient.unit}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Storage Location</p>
                <p className="font-semibold text-slate-800">
                  {detailModal.ingredient.storageLocation || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Expiry Date</p>
                <p className="font-semibold text-slate-800">
                  {formatDate(detailModal.ingredient.expiryDate)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Supplier</p>
                <p className="font-semibold text-slate-800">
                  {detailModal.ingredient.supplierId?.name || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Purchase Price</p>
                <p className="font-semibold text-slate-800">
                  {formatCurrency(detailModal.ingredient.purchasePrice, currency)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-900">Recent Movements</h4>
              {detailModal.loading ? (
                <p className="text-xs text-slate-500">Loading history...</p>
              ) : detailModal.history.length === 0 ? (
                <p className="text-xs text-slate-500">No stock movements recorded yet.</p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {detailModal.history.map((h) => (
                    <div
                      key={h._id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">
                          {MOVEMENT_TYPE_META[h.movementType]?.label || h.movementType}
                        </span>
                        <p className="text-slate-500">
                          {h.reason || '—'} · {formatDateTime(h.movementDate || h.createdAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-bold ${
                            h.quantityChange >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {h.quantityChange >= 0 ? `+${h.quantityChange}` : h.quantityChange}{' '}
                          {detailModal.ingredient.unit}
                        </p>
                        <p className="text-slate-500">
                          {h.previousQuantity} → {h.newQuantity}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Ingredient"
        message={`Are you sure you want to permanently delete '${deleteTarget?.name}'? Ingredients linked to recipes, purchases, or stock movements cannot be deleted to preserve audit history.`}
        confirmLabel="Delete Ingredient"
        loading={deleting}
      />
    </div>
  );
}
