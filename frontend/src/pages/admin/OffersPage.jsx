import { useCallback, useEffect, useState } from 'react';
import { Edit2, Percent, Plus, Tag, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { menuService } from '../../services/menuService';
import { offerService } from '../../services/offerService';
import { extractApiError, formatCurrency, formatDate } from '../../utils/formatters';

function toDateInputValue(date) {
  if (!date) return '';
  return new Date(date).toISOString().slice(0, 10);
}

export function OffersPage() {
  const { restaurant } = useAuth();
  const toast = useToast();

  const [offers, setOffers] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    offerType: 'percentage',
    discountValue: '',
    minimumOrderValue: 0,
    startDate: toDateInputValue(new Date()),
    endDate: toDateInputValue(new Date(Date.now() + 7 * 86400000)),
    applicableItems: [],
    buyQuantity: 2,
    getQuantity: 1,
    isActive: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [offerRes, menuRes] = await Promise.all([
        offerService.listOffers(),
        menuService.listMenuItems({ limit: 100 }),
      ]);
      setOffers(offerRes);
      setMenuItems(menuRes.items || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load offers.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      offerType: 'percentage',
      discountValue: '',
      minimumOrderValue: 0,
      startDate: toDateInputValue(new Date()),
      endDate: toDateInputValue(new Date(Date.now() + 7 * 86400000)),
      applicableItems: [],
      buyQuantity: 2,
      getQuantity: 1,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (offer) => {
    setEditing(offer);
    setForm({
      title: offer.title || '',
      description: offer.description || '',
      offerType: offer.offerType || 'percentage',
      discountValue: offer.discountValue ?? '',
      minimumOrderValue: offer.minimumOrderValue ?? 0,
      startDate: toDateInputValue(offer.startDate),
      endDate: toDateInputValue(offer.endDate),
      applicableItems: (offer.applicableItems || []).map((i) => i._id || i),
      buyQuantity: offer.comboConfig?.buyQuantity ?? 2,
      getQuantity: offer.comboConfig?.getQuantity ?? 1,
      isActive: Boolean(offer.isActive),
    });
    setModalOpen(true);
  };

  const toggleApplicableItem = (id) => {
    setForm((prev) => ({
      ...prev,
      applicableItems: prev.applicableItems.includes(id)
        ? prev.applicableItems.filter((item) => item !== id)
        : [...prev.applicableItems, id],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        offerType: form.offerType,
        discountValue: Number(form.discountValue || 0),
        minimumOrderValue: Number(form.minimumOrderValue || 0),
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(`${form.endDate}T23:59:59`).toISOString(),
        applicableItems: form.applicableItems,
        comboConfig:
          form.offerType === 'combo'
            ? {
                buyQuantity: Number(form.buyQuantity || 2),
                getQuantity: Number(form.getQuantity || 1),
              }
            : null,
        isActive: form.isActive,
      };

      if (editing) {
        await offerService.updateOffer(editing._id, payload);
        toast.success('Offer updated successfully.');
      } else {
        await offerService.createOffer(payload);
        toast.success('Offer created successfully.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save offer.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await offerService.deleteOffer(deleteTarget._id);
      toast.success('Offer deleted.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete offer.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Deals &amp; Offers
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure percentage discounts, fixed cart savings, and combo deals validated on checkout.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Create Offer
        </Button>
      </div>

      <Card>
        <CardBody>
          {loading ? (
            <PageLoader label="Loading deals and offers..." />
          ) : offers.length === 0 ? (
            <EmptyState
              icon={Percent}
              title="No active promotions"
              description="Create percentage discounts, flat cart discounts, or combo deals to display on the customer menu."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Create First Offer
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {offers.map((offer) => (
                <div
                  key={offer._id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                          <Tag className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {offer.title}
                          </h3>
                          <p className="text-xs font-medium text-indigo-600">
                            {offer.offerType === 'percentage'
                              ? `${offer.discountValue}% Off`
                              : offer.offerType === 'fixed'
                              ? `${formatCurrency(offer.discountValue, restaurant?.currency)} Flat Off`
                              : `Combo Deal (${formatCurrency(offer.discountValue, restaurant?.currency)} off per bundle)`}
                          </p>
                        </div>
                      </div>
                      <Badge variant={offer.isActive ? 'emerald' : 'rose'}>
                        {offer.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>

                    <p className="mt-3 text-sm text-slate-600">
                      {offer.description || 'No additional offer description.'}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Min Order: {formatCurrency(offer.minimumOrderValue, restaurant?.currency)}
                      </span>
                      <span>
                        Valid: {formatDate(offer.startDate)} – {formatDate(offer.endDate)}
                      </span>
                      <span>
                        Scope:{' '}
                        {offer.applicableItems?.length > 0
                          ? `${offer.applicableItems.length} item(s)`
                          : 'All menu items'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end gap-1.5 border-t border-slate-100 pt-3">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(offer)}>
                      <Edit2 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-rose-600 hover:bg-rose-50"
                      onClick={() => setDeleteTarget(offer)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Offer' : 'Create Offer'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Offer Title"
            name="title"
            placeholder="e.g. Weekend 15% Off"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            required
          />

          <Input
            label="Description"
            name="description"
            placeholder="e.g. Buy 2 Burgers & get instant combo savings"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Offer Type"
              name="offerType"
              value={form.offerType}
              onChange={(e) => setForm((p) => ({ ...p, offerType: e.target.value }))}
              options={[
                { value: 'percentage', label: 'Percentage (%)' },
                { value: 'fixed', label: 'Fixed Amount' },
                { value: 'combo', label: 'Combo Deal' },
              ]}
            />
            <Input
              label={form.offerType === 'percentage' ? 'Discount (%)' : 'Discount Amount'}
              name="discountValue"
              type="number"
              min="0"
              step="0.01"
              value={form.discountValue}
              onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
              required
            />
            <Input
              label="Min Order Value"
              name="minimumOrderValue"
              type="number"
              min="0"
              value={form.minimumOrderValue}
              onChange={(e) => setForm((p) => ({ ...p, minimumOrderValue: e.target.value }))}
            />
          </div>

          {form.offerType === 'combo' && (
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-3">
              <Input
                label="Min Bundle Qty (Buy)"
                name="buyQuantity"
                type="number"
                min="1"
                value={form.buyQuantity}
                onChange={(e) => setForm((p) => ({ ...p, buyQuantity: e.target.value }))}
              />
              <Input
                label="Bonus Items (Get)"
                name="getQuantity"
                type="number"
                min="1"
                value={form.getQuantity}
                onChange={(e) => setForm((p) => ({ ...p, getQuantity: e.target.value }))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start Date"
              name="startDate"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
              required
            />
            <Input
              label="Expiry Date"
              name="endDate"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
              required
            />
          </div>

          {menuItems.length > 0 && (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                Applicable Dishes (leave empty for all dishes)
              </label>
              <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 p-2.5 flex flex-wrap gap-1.5">
                {menuItems.map((item) => {
                  const selected = form.applicableItems.includes(item._id);
                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => toggleApplicableItem(item._id)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        selected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Offer is active
          </label>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Offer' : 'Create Offer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Offer"
        message={`Delete '${deleteTarget?.title}'? It will no longer apply to customer checkouts.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
