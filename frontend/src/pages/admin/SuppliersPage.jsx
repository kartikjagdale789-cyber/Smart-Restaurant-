import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  History,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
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
import { extractApiError, formatCurrency, formatDate } from '../../utils/formatters';
import { getCompatibleUnitOptions } from '../../utils/inventoryConstants';

const EMPTY_SUPPLIER = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  gstin: '',
  notes: '',
  suppliedIngredientIds: [],
};

export function SuppliersPage() {
  const { restaurant } = useAuth();
  const toast = useToast();
  const currency = restaurant?.currency || 'INR';

  const [tab, setTab] = useState('suppliers');
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState([]);
  const [summary, setSummary] = useState({
    totalSuppliers: 0,
    activeSuppliers: 0,
    inactiveSuppliers: 0,
    totalPurchases: 0,
  });
  const [purchases, setPurchases] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [search, setSearch] = useState('');

  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSup, setEditingSup] = useState(null);
  const [supForm, setSupForm] = useState(EMPTY_SUPPLIER);
  const [savingSup, setSavingSup] = useState(false);

  const [purModalOpen, setPurModalOpen] = useState(false);
  const [purForm, setPurForm] = useState({
    supplierId: '',
    purchaseDate: new Date().toISOString().slice(0, 10),
    invoiceNumber: '',
    notes: '',
    idempotencyKey: '',
    items: [{ ingredientId: '', quantity: '', unit: 'kg', unitPrice: '' }],
  });
  const [savingPur, setSavingPur] = useState(false);

  const [historyModal, setHistoryModal] = useState({
    open: false,
    supplier: null,
    purchases: [],
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [supData, purData, invData] = await Promise.all([
        supplierService.listSuppliers({ search: search.trim() || undefined }),
        supplierService.listPurchases({ limit: 50 }),
        inventoryService.listIngredients({ limit: 200 }),
      ]);
      setSuppliers(supData.suppliers || []);
      setSummary(supData.summary || {});
      setPurchases(purData.purchases || []);
      setIngredients(invData.ingredients || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load supplier data.'));
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    const timer = setTimeout(() => loadData(), 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const ingredientMap = useMemo(
    () => new Map(ingredients.map((i) => [i._id, i])),
    [ingredients]
  );

  const purchaseTotal = useMemo(
    () =>
      purForm.items.reduce(
        (sum, r) => sum + Number(r.quantity || 0) * Number(r.unitPrice || 0),
        0
      ),
    [purForm.items]
  );

  const openCreateSupplier = () => {
    setEditingSup(null);
    setSupForm(EMPTY_SUPPLIER);
    setSupModalOpen(true);
  };

  const openEditSupplier = (sup) => {
    setEditingSup(sup);
    setSupForm({
      name: sup.name || '',
      contactPerson: sup.contactPerson || '',
      phone: sup.phone || '',
      email: sup.email || '',
      address: sup.address || '',
      gstin: sup.gstin || '',
      notes: sup.notes || '',
      suppliedIngredientIds: (sup.suppliedIngredientIds || []).map((i) => i._id || i),
    });
    setSupModalOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSavingSup(true);
    try {
      if (editingSup) {
        await supplierService.updateSupplier(editingSup._id, supForm);
        toast.success(`Updated '${supForm.name}'.`);
      } else {
        await supplierService.createSupplier(supForm);
        toast.success(`Added supplier '${supForm.name}'.`);
      }
      setSupModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save supplier.'));
    } finally {
      setSavingSup(false);
    }
  };

  const openRecordPurchase = (preSupplierId = '') => {
    const activeSup = suppliers.find((s) => s.isActive);
    const defaultIng = ingredients[0];
    setPurForm({
      supplierId: preSupplierId || activeSup?._id || '',
      purchaseDate: new Date().toISOString().slice(0, 10),
      invoiceNumber: '',
      notes: '',
      idempotencyKey:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `pur-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      items: [
        {
          ingredientId: defaultIng?._id || '',
          quantity: '',
          unit: defaultIng?.unit || 'kg',
          unitPrice: defaultIng ? String(defaultIng.purchasePrice || 0) : '',
        },
      ],
    });
    setPurModalOpen(true);
  };

  const handlePurItemChange = (idx, field, value) => {
    setPurForm((prev) => {
      const next = [...prev.items];
      const updated = { ...next[idx], [field]: value };
      if (field === 'ingredientId') {
        const ing = ingredientMap.get(value);
        if (ing) {
          updated.unit = ing.unit;
          updated.unitPrice = String(ing.purchasePrice || 0);
        }
      }
      next[idx] = updated;
      return { ...prev, items: next };
    });
  };

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    setSavingPur(true);
    try {
      await supplierService.createPurchase({
        ...purForm,
        items: purForm.items.map((r) => ({
          ingredientId: r.ingredientId,
          quantity: Number(r.quantity),
          unit: r.unit,
          unitPrice: Number(r.unitPrice || 0),
        })),
      });
      toast.success('Purchase recorded and inventory stock updated.');
      setPurModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to record purchase.'));
    } finally {
      setSavingPur(false);
    }
  };

  const openSupplierHistory = async (sup) => {
    try {
      const data = await supplierService.getSupplierPurchases(sup._id);
      setHistoryModal({ open: true, supplier: sup, purchases: data.purchases || [] });
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load supplier purchases.'));
    }
  };

  const handleToggleSupplier = async (sup) => {
    try {
      await supplierService.toggleStatus(sup._id, !sup.isActive);
      toast.success(`${sup.name} ${sup.isActive ? 'deactivated' : 'activated'}.`);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update supplier status.'));
    }
  };

  const handleDeleteSupplier = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await supplierService.deleteSupplier(deleteTarget._id);
      toast.success(`Deleted supplier '${deleteTarget.name}'.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete supplier.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading suppliers & purchase records..." />;

  const recentSpend = purchases.slice(0, 10).reduce((s, p) => s + Number(p.totalAmount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Supplier &amp; Purchase Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage vendor relationships and record idempotent ingredient purchases synced directly to stock.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openRecordPurchase('')}>
            <ShoppingCart className="h-4 w-4" />
            Record Purchase
          </Button>
          <Button onClick={openCreateSupplier}>
            <Plus className="h-4 w-4" />
            Add Supplier
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Suppliers"
          value={summary.totalSuppliers ?? 0}
          subtitle="Registered vendors"
          icon={Truck}
          accent="indigo"
        />
        <StatCard
          title="Active Suppliers"
          value={summary.activeSuppliers ?? 0}
          subtitle={`${summary.inactiveSuppliers ?? 0} inactive`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Purchase Records"
          value={summary.totalPurchases ?? 0}
          subtitle="All logged stock invoices"
          icon={Receipt}
          accent="slate"
        />
        <StatCard
          title="Recent Purchase Spend"
          value={formatCurrency(recentSpend, currency)}
          subtitle={`Across latest ${Math.min(10, purchases.length)} order(s)`}
          icon={ShoppingCart}
          accent="amber"
        />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('suppliers')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'suppliers'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Truck className="h-4 w-4" />
          Suppliers ({suppliers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('purchases')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'purchases'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Receipt className="h-4 w-4" />
          Purchase Records ({purchases.length})
        </button>
      </div>

      {tab === 'suppliers' ? (
        <Card>
          <CardHeader
            title="Vendor Directory"
            description="Activate, edit, link supplied ingredients, or inspect purchase history per vendor."
            action={
              <div className="w-64">
                <Input
                  placeholder="Search suppliers..."
                  icon={Search}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            }
          />
          <CardBody>
            {suppliers.length === 0 ? (
              <EmptyState
                icon={Truck}
                title="No suppliers found"
                description="Add your ingredient vendors to link stock items and record purchase invoices."
                action={<Button onClick={openCreateSupplier}>Add First Supplier</Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">GSTIN</th>
                      <th className="px-4 py-3">Supplied Ingredients</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {suppliers.map((sup) => (
                      <tr key={sup._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{sup.name}</p>
                          {sup.address && (
                            <p className="text-xs text-slate-500">{sup.address}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">{sup.contactPerson || '—'}</p>
                          <p>{sup.phone}</p>
                          {sup.email && <p>{sup.email}</p>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {sup.gstin || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(sup.suppliedIngredientIds || []).slice(0, 4).map((ing) => (
                              <Badge key={ing._id || ing} variant="slate">
                                {ing.name || 'Item'}
                              </Badge>
                            ))}
                            {(sup.suppliedIngredientIds || []).length === 0 && (
                              <span className="text-xs text-slate-400">None linked</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={sup.isActive ? 'emerald' : 'rose'}>
                            {sup.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {sup.isActive && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openRecordPurchase(sup._id)}
                              >
                                <ShoppingCart className="h-3.5 w-3.5" />
                                Buy
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openSupplierHistory(sup)}
                              title="Purchase History"
                            >
                              <History className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditSupplier(sup)}
                              title="Edit Supplier"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleToggleSupplier(sup)}
                              title={sup.isActive ? 'Deactivate' : 'Activate'}
                            >
                              <CheckCircle2
                                className={`h-3.5 w-3.5 ${
                                  sup.isActive ? 'text-emerald-600' : 'text-slate-400'
                                }`}
                              />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(sup)}
                              title="Delete Supplier"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Purchase History"
            description="Every purchase automatically adds stock and creates linked Stock In movements."
          />
          <CardBody>
            {purchases.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No purchases recorded yet"
                description="Record your first supplier invoice to update ingredient stock automatically."
                action={<Button onClick={() => openRecordPurchase('')}>Record Purchase</Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Purchase #</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Invoice #</th>
                      <th className="px-4 py-3">Items</th>
                      <th className="px-4 py-3">Total Amount</th>
                      <th className="px-4 py-3">Created By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {purchases.map((p) => (
                      <tr key={p._id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">
                          {p.purchaseNumber}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatDate(p.purchaseDate)}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {p.supplierId?.name || 'Supplier'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {p.invoiceNumber || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {(p.items || [])
                            .map((i) => `${i.ingredientName} (${i.quantity} ${i.unit})`)
                            .join(', ')}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {formatCurrency(p.totalAmount, currency)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {p.createdBy?.fullName || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Supplier Add/Edit Modal */}
      <Modal
        isOpen={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSup ? `Edit Supplier: ${editingSup.name}` : 'Add Supplier'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Supplier Name"
              required
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
            />
            <Input
              label="Contact Person"
              value={supForm.contactPerson}
              onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
            />
            <Input
              label="Phone Number"
              required
              value={supForm.phone}
              onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              value={supForm.email}
              onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
            />
            <Input
              label="GSTIN (Optional)"
              value={supForm.gstin}
              onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })}
            />
            <Input
              label="Address"
              value={supForm.address}
              onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
            />
          </div>

          {ingredients.length > 0 && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Linked Ingredients
              </label>
              <div className="grid max-h-36 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                {ingredients.map((ing) => {
                  const checked = supForm.suppliedIngredientIds.includes(ing._id);
                  return (
                    <label key={ing._id} className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextIds = e.target.checked
                            ? [...supForm.suppliedIngredientIds, ing._id]
                            : supForm.suppliedIngredientIds.filter((id) => id !== ing._id);
                          setSupForm({ ...supForm, suppliedIngredientIds: nextIds });
                        }}
                      />
                      <span>{ing.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <Input
            label="Notes"
            value={supForm.notes}
            onChange={(e) => setSupForm({ ...supForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setSupModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingSup}>
              {editingSup ? 'Save Changes' : 'Add Supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Purchase Modal */}
      <Modal
        isOpen={purModalOpen}
        onClose={() => setPurModalOpen(false)}
        title="Record Supplier Purchase"
        description="Idempotent purchase order — updates inventory quantities and stock-in history automatically."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSavePurchase} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Supplier"
              required
              value={purForm.supplierId}
              onChange={(e) => setPurForm({ ...purForm, supplierId: e.target.value })}
              options={[
                { value: '', label: 'Select Active Supplier' },
                ...suppliers.filter((s) => s.isActive).map((s) => ({ value: s._id, label: s.name })),
              ]}
            />
            <Input
              label="Purchase Date"
              type="date"
              required
              value={purForm.purchaseDate}
              onChange={(e) => setPurForm({ ...purForm, purchaseDate: e.target.value })}
            />
            <Input
              label="Invoice / Ref #"
              value={purForm.invoiceNumber}
              onChange={(e) => setPurForm({ ...purForm, invoiceNumber: e.target.value })}
              placeholder="e.g., INV-9941"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">Purchased Ingredients</h4>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setPurForm((p) => ({
                    ...p,
                    items: [...p.items, { ingredientId: '', quantity: '', unit: 'kg', unitPrice: '' }],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Row
              </Button>
            </div>
            {purForm.items.map((row, idx) => {
              const ing = ingredientMap.get(row.ingredientId);
              return (
                <div key={idx} className="grid grid-cols-12 items-end gap-2">
                  <div className="col-span-5">
                    <Select
                      label={idx === 0 ? 'Ingredient' : undefined}
                      required
                      value={row.ingredientId}
                      onChange={(e) => handlePurItemChange(idx, 'ingredientId', e.target.value)}
                      options={[
                        { value: '', label: 'Select Ingredient' },
                        ...ingredients.map((i) => ({ value: i._id, label: `${i.name} (${i.unit})` })),
                      ]}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      label={idx === 0 ? 'Qty' : undefined}
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      required
                      value={row.quantity}
                      onChange={(e) => handlePurItemChange(idx, 'quantity', e.target.value)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Select
                      label={idx === 0 ? 'Unit' : undefined}
                      value={row.unit}
                      onChange={(e) => handlePurItemChange(idx, 'unit', e.target.value)}
                      options={getCompatibleUnitOptions(ing?.unit || 'kg')}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      label={idx === 0 ? 'Unit Price' : undefined}
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={row.unitPrice}
                      onChange={(e) => handlePurItemChange(idx, 'unitPrice', e.target.value)}
                    />
                  </div>
                  <div className="col-span-1 pb-1">
                    {purForm.items.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setPurForm((p) => ({
                            ...p,
                            items: p.items.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="pt-2 text-right text-sm font-bold text-slate-900">
              Purchase Total: {formatCurrency(purchaseTotal, currency)}
            </div>
          </div>

          <Input
            label="Notes"
            value={purForm.notes}
            onChange={(e) => setPurForm({ ...purForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setPurModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingPur}>
              Save Purchase &amp; Update Stock
            </Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Purchase History Modal */}
      <Modal
        isOpen={historyModal.open}
        onClose={() => setHistoryModal({ open: false, supplier: null, purchases: [] })}
        title={`Purchase History — ${historyModal.supplier?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {historyModal.purchases.length === 0 ? (
          <p className="text-sm text-slate-500">No purchases recorded from this supplier yet.</p>
        ) : (
          <div className="space-y-2.5">
            {historyModal.purchases.map((p) => (
              <div
                key={p._id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-mono font-semibold text-indigo-700">{p.purchaseNumber}</p>
                  <p className="text-slate-500">
                    {formatDate(p.purchaseDate)} · Inv: {p.invoiceNumber || '—'}
                  </p>
                  <p className="mt-1 text-slate-700">
                    {(p.items || [])
                      .map((i) => `${i.ingredientName} (${i.quantity} ${i.unit})`)
                      .join(', ')}
                  </p>
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {formatCurrency(p.totalAmount, currency)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteSupplier}
        title="Delete Supplier"
        message={`Delete '${deleteTarget?.name}'? Suppliers with past purchases or linked ingredients cannot be deleted to preserve audit records.`}
        confirmLabel="Delete Supplier"
        loading={deleting}
      />
    </div>
  );
}
