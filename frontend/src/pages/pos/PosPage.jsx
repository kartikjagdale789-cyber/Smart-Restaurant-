import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  CheckCircle2,
  CreditCard,
  FileText,
  Minus,
  Percent,
  Plus,
  Receipt,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  UserPlus,
  Utensils,
} from 'lucide-react';
import { DishDetailModal } from '../../components/customer/DishDetailModal';
import { InvoiceModal } from '../../components/pos/InvoiceModal';
import { PaymentModal } from '../../components/pos/PaymentModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getStoredToken } from '../../services/api';
import { posService } from '../../services/posService';
import { createStaffSocket } from '../../services/socketClient';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

function mapOrderItemsToDraft(items = []) {
  return items.map((item, idx) => ({
    draftId: `${item.menuItemId}-${idx}-${Date.now()}`,
    menuItemId: item.menuItemId,
    name: item.name,
    portionName: item.portionName || '',
    spiceLevel: item.spiceLevel || '',
    specialInstructions: item.specialInstructions || '',
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    customizations: (item.customizations || []).map((c) => ({
      groupName: c.groupName,
      selectedLabels: (c.selectedOptions || []).map((o) => o.label),
    })),
  }));
}

export function PosPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canApplyDiscount = hasUserPermission(user, PERMISSIONS.APPLY_DISCOUNT);

  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selectedTableId, setSelectedTableId] = useState(''); // '' = Walk-In
  const [activeBillingSession, setActiveBillingSession] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [addingNewRound, setAddingNewRound] = useState(false);
  const [draftItems, setDraftItems] = useState([]);
  const [itemsDirty, setItemsDirty] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [sendToKitchenOnCreate, setSendToKitchenOnCreate] = useState(true);

  const [activeCategoryId, setActiveCategoryId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customizingDish, setCustomizingDish] = useState(null);

  const [discountType, setDiscountType] = useState('fixed');
  const [discountValue, setDiscountValue] = useState('');
  const [discountReason, setDiscountReason] = useState('');

  const [busy, setBusy] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState('');

  const loadWorkspace = useCallback(
    async (preserveSelection = true) => {
      try {
        const data = await posService.getWorkspace();
        setWorkspace(data);

        if (preserveSelection && activeBillingSession) {
          const updatedSess = (data.billingSessions || []).find(
            (s) => s._id === activeBillingSession._id
          );
          if (updatedSess) {
            setActiveBillingSession(updatedSess);
            const latestOrd = updatedSess.orders?.[updatedSess.orders.length - 1] || null;
            setActiveOrder(latestOrd);
            if (!addingNewRound && latestOrd && (updatedSess.orders || []).length === 1) {
              setDraftItems(mapOrderItemsToDraft(latestOrd.items));
              setItemsDirty(false);
            }
            return;
          }
          setActiveBillingSession(null);
          setActiveOrder(null);
          setAddingNewRound(false);
          setDraftItems([]);
          setItemsDirty(false);
          return;
        }

        if (preserveSelection && activeOrder) {
          const updatedMatch = (data.openOrders || []).find(
            (o) => o._id === activeOrder._id
          );
          if (updatedMatch) {
            setActiveOrder(updatedMatch);
            setDraftItems(mapOrderItemsToDraft(updatedMatch.items));
            setItemsDirty(false);
          } else {
            setActiveOrder(null);
            setDraftItems([]);
            setItemsDirty(false);
          }
        }
      } catch (err) {
        toast.error(extractApiError(err, 'Failed to load POS workspace.'));
      } finally {
        setLoading(false);
      }
    },
    [activeBillingSession, activeOrder, addingNewRound, toast]
  );

  useEffect(() => {
    loadWorkspace(false);
  }, []);

  // Real-time Socket.IO updates so cashier combined bills update immediately on new QR/POS rounds or payment
  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const socket = createStaffSocket(token);
    const refresh = () => loadWorkspace(true);
    const events = [
      'billing:session-updated',
      'staff:new-order',
      'staff:order-accepted',
      'staff:order-rejected',
      'staff:order-sent-to-kitchen',
      'staff:order-preparing',
      'staff:order-ready',
      'staff:order-served',
      'staff:order-paid',
    ];
    for (const ev of events) {
      socket.on(ev, refresh);
    }
    return () => {
      for (const ev of events) {
        socket.off(ev, refresh);
      }
      socket.disconnect();
    };
  }, [loadWorkspace]);

  const selectTable = (table) => {
    setSelectedTableId(table._id);
    setAddingNewRound(false);
    if (table.activeBillingSession) {
      const sess = table.activeBillingSession;
      setActiveBillingSession(sess);
      const latestOrd = sess.orders?.[sess.orders.length - 1] || table.activeOrder || null;
      setActiveOrder(latestOrd);
      setDraftItems(latestOrd && (sess.orders || []).length === 1 ? mapOrderItemsToDraft(latestOrd.items) : []);
      setCustomerName(latestOrd?.customerName || '');
      setSpecialInstructions(latestOrd?.specialInstructions || '');
      setItemsDirty(false);
    } else if (table.activeOrder) {
      setActiveBillingSession(null);
      setActiveOrder(table.activeOrder);
      setDraftItems(mapOrderItemsToDraft(table.activeOrder.items));
      setCustomerName(table.activeOrder.customerName || '');
      setSpecialInstructions(table.activeOrder.specialInstructions || '');
      setItemsDirty(false);
    } else {
      setActiveBillingSession(null);
      setActiveOrder(null);
      setDraftItems([]);
      setCustomerName('');
      setSpecialInstructions('');
      setItemsDirty(false);
    }
  };

  const selectWalkInNew = () => {
    setSelectedTableId('');
    setActiveBillingSession(null);
    setActiveOrder(null);
    setAddingNewRound(false);
    setDraftItems([]);
    setCustomerName('');
    setSpecialInstructions('');
    setItemsDirty(false);
  };

  const selectExistingOrder = (order) => {
    setSelectedTableId(order.tableId || '');
    const matchingSession = (workspace?.billingSessions || []).find((s) =>
      (s.orderIds || []).some((id) => id === order._id)
    );
    setActiveBillingSession(matchingSession || null);
    setActiveOrder(order);
    setAddingNewRound(false);
    setDraftItems(mapOrderItemsToDraft(order.items));
    setCustomerName(order.customerName || '');
    setSpecialInstructions(order.specialInstructions || '');
    setItemsDirty(false);
  };

  const filteredMenuItems = useMemo(() => {
    const items = workspace?.menuItems || [];
    return items.filter((item) => {
      if (activeCategoryId !== 'all' && item.categoryId?._id !== activeCategoryId) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return `${item.name} ${item.shortDescription || ''}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [workspace, activeCategoryId, searchQuery]);

  const handleQuickAddDish = (dish) => {
    if (activeOrder && (activeOrder.paidAmount > 0 || activeOrder.invoiceId?.amountPaid > 0)) {
      toast.error('Cannot modify items after a payment has been recorded.');
      return;
    }

    const hasRequiredCustomizations = (dish.customizationGroups || []).some((g) => g.required);
    if (hasRequiredCustomizations) {
      setCustomizingDish({ ...dish, isOrderableNow: true });
      return;
    }

    const defaultPortion =
      dish.portionSizes?.find((p) => p.isDefault) || dish.portionSizes?.[0];
    const basePrice = defaultPortion
      ? defaultPortion.price
      : dish.discountedPrice ?? dish.price;

    setDraftItems((prev) => {
      const existingIdx = prev.findIndex(
        (d) =>
          d.menuItemId === dish._id &&
          d.portionName === (defaultPortion ? defaultPortion.name : '') &&
          (!d.customizations || d.customizations.length === 0)
      );
      if (existingIdx >= 0) {
        return prev.map((d, idx) =>
          idx === existingIdx ? { ...d, quantity: d.quantity + 1 } : d
        );
      }
      return [
        ...prev,
        {
          draftId: `${dish._id}-${Date.now()}`,
          menuItemId: dish._id,
          name: dish.name,
          portionName: defaultPortion ? defaultPortion.name : '',
          spiceLevel: dish.spiceLevel || 'Mild',
          specialInstructions: '',
          quantity: 1,
          unitPrice: basePrice,
          customizations: [],
        },
      ];
    });
    setItemsDirty(true);
  };

  const handleAddCustomizedDish = (entry) => {
    setDraftItems((prev) => [
      ...prev,
      {
        draftId: `${entry.menuItemId}-${Date.now()}`,
        menuItemId: entry.menuItemId,
        name: entry._preview?.name || 'Dish',
        portionName: entry.portionName,
        spiceLevel: entry.spiceLevel,
        specialInstructions: entry.specialInstructions,
        quantity: entry.quantity,
        unitPrice: entry._preview?.unitPrice || 0,
        customizations: entry.customizations,
      },
    ]);
    setItemsDirty(true);
  };

  const updateDraftQty = (draftId, nextQty) => {
    if (nextQty <= 0) {
      setDraftItems((prev) => prev.filter((i) => i.draftId !== draftId));
    } else {
      setDraftItems((prev) =>
        prev.map((i) => (i.draftId === draftId ? { ...i, quantity: nextQty } : i))
      );
    }
    setItemsDirty(true);
  };

  const toOrderItemPayload = (items) =>
    items.map((d) => ({
      menuItemId: d.menuItemId,
      portionName: d.portionName,
      spiceLevel: d.spiceLevel,
      specialInstructions: d.specialInstructions,
      quantity: d.quantity,
      customizations: d.customizations || [],
    }));

  const handleCreatePosOrder = async () => {
    if (draftItems.length === 0) return;
    setBusy(true);
    try {
      const created = await posService.createOrder({
        tableId: selectedTableId || null,
        customerName: customerName.trim(),
        specialInstructions: specialInstructions.trim(),
        sendToKitchen: sendToKitchenOnCreate,
        items: toOrderItemPayload(draftItems),
      });
      toast.success(`POS Order ${created.orderNumber} added to bill.`);
      setAddingNewRound(false);
      setItemsDirty(false);
      const freshData = await posService.getWorkspace();
      setWorkspace(freshData);
      const matchedSession = (freshData.billingSessions || []).find((s) =>
        (s.orderIds || []).some((id) => id === created._id)
      );
      setActiveBillingSession(matchedSession || null);
      setActiveOrder(created);
      setDraftItems(
        matchedSession && (matchedSession.orders || []).length === 1
          ? mapOrderItemsToDraft(created.items)
          : []
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to create POS order.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOrderItems = async () => {
    if (!activeOrder || draftItems.length === 0) return;
    setBusy(true);
    try {
      const updated = await posService.updateOrderItems(activeOrder._id, {
        items: toOrderItemPayload(draftItems),
        specialInstructions: specialInstructions.trim(),
      });
      setActiveOrder(updated);
      setDraftItems(mapOrderItemsToDraft(updated.items));
      setItemsDirty(false);
      toast.success('Order items & totals recalculated.');
      await loadWorkspace(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to update order items.'));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDiscount = async (e) => {
    e.preventDefault();
    if (!activeBillingSession && !activeOrder) return;
    setBusy(true);
    try {
      if (activeBillingSession) {
        const updatedSess = await posService.applySessionDiscount(
          activeBillingSession._id,
          {
            discountType,
            discountValue: Number(discountValue || 0),
            reason: discountReason.trim(),
          }
        );
        setActiveBillingSession((prev) => ({ ...(prev || {}), ...updatedSess }));
      } else {
        const updated = await posService.applyDiscount(activeOrder._id, {
          discountType,
          discountValue: Number(discountValue || 0),
          reason: discountReason.trim(),
        });
        setActiveOrder(updated);
      }
      toast.success('Discount applied and combined GST recalculated.');
      await loadWorkspace(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to apply discount.'));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBillAndPay = async (openPayment = false) => {
    if (!activeBillingSession && !activeOrder) return;
    if (itemsDirty) {
      toast.error('Please save your item changes before generating the bill.');
      return;
    }
    setBusy(true);
    try {
      const invoice = activeBillingSession
        ? await posService.generateSessionInvoice(activeBillingSession._id)
        : await posService.generateInvoice(activeOrder._id);
      toast.success(`Combined Invoice ${invoice.invoiceNumber} ready.`);
      await loadWorkspace(true);
      if (openPayment) {
        setPaymentInvoice(invoice);
      } else {
        setPreviewInvoiceId(invoice._id);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to generate invoice.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Loading POS terminal..." />;

  const currency = workspace?.restaurant?.currency || 'INR';
  const sessionOrdersList = activeBillingSession?.orders || (activeOrder ? [activeOrder] : []);
  const isMultiRoundBill = sessionOrdersList.length > 1;
  const activeInvoice = activeBillingSession?.invoiceId?._id
    ? activeBillingSession.invoiceId
    : activeOrder?.invoiceId?._id
    ? activeOrder.invoiceId
    : null;
  const isOrderLocked = Boolean(
    (activeBillingSession && activeBillingSession.paidAmount > 0) ||
      (activeOrder && activeOrder.paidAmount > 0) ||
      activeInvoice?.amountPaid > 0
  );
  const draftEstimatedSubtotal = draftItems.reduce(
    (s, i) => s + Number(i.unitPrice || 0) * Number(i.quantity || 1),
    0
  );

  return (
    <div className="space-y-5">
      {/* Top Bar: Tables & Walk-In */}
      <Card>
        <CardBody className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-lg font-bold text-slate-900">
              Tables &amp; Active Bills
            </h1>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={!selectedTableId && !activeOrder ? 'primary' : 'secondary'} onClick={selectWalkInNew}>
                <UserPlus className="h-3.5 w-3.5" />
                New Walk-In Order
              </Button>
            </div>
          </div>

          {/* Floor Table Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(workspace?.tables || []).map((table) => {
              const isSelected = selectedTableId === table._id;
              const hasPendingBill =
                table.activeOrder &&
                ['UNPAID', 'PARTIALLY_PAID', 'unpaid', 'partial'].includes(
                  table.billingStatus
                );

              return (
                <button
                  key={table._id}
                  type="button"
                  onClick={() => selectTable(table)}
                  className={`min-w-[130px] shrink-0 rounded-xl border p-2.5 text-left transition-all ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                      : hasPendingBill
                      ? 'border-amber-300 bg-amber-50/60 hover:bg-amber-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-900">
                      <Armchair className="h-3.5 w-3.5 text-indigo-600" />
                      {table.tableNumber}
                    </span>
                    <Badge
                      variant={
                        hasPendingBill
                          ? 'amber'
                          : table.status === 'available'
                          ? 'emerald'
                          : 'slate'
                      }
                    >
                      {hasPendingBill ? 'Bill Due' : table.status}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {table.activeBillingSession
                      ? `${table.activeBillingSession.orders?.length || 1} order(s) · ${formatCurrency(
                          table.activeBillingSession.grandTotal,
                          currency
                        )}`
                      : table.activeOrder
                      ? `${table.activeOrder.orderNumber} · ${formatCurrency(
                          table.activeOrder.totalAmount,
                          currency
                        )}`
                      : `${table.seatingCapacity} Seats · ${table.section}`}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Open Walk-In Orders */}
          {(workspace?.walkInOrders || []).length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-xs font-semibold text-slate-500">Open Walk-Ins:</span>
              {workspace.walkInOrders.map((ord) => (
                <button
                  key={ord._id}
                  type="button"
                  onClick={() => selectExistingOrder(ord)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    activeOrder?._id === ord._id
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {ord.orderNumber} ({ord.customerName || 'Guest'}) ·{' '}
                  {formatCurrency(ord.totalAmount, currency)}
                </button>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Main Split POS Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Menu Catalog */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardBody className="space-y-4 p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search menu items to add to bill..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveCategoryId('all')}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    activeCategoryId === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Dishes
                </button>
                {(workspace?.categories || []).map((cat) => (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => setActiveCategoryId(cat._id)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      activeCategoryId === cat._id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="grid max-h-[540px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredMenuItems.map((dish) => {
                  const basePrice =
                    dish.portionSizes?.length > 0
                      ? (dish.portionSizes.find((p) => p.isDefault) || dish.portionSizes[0])
                          .price
                      : dish.discountedPrice ?? dish.price;

                  return (
                    <div
                      key={dish._id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-300 hover:shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickAddDish(dish)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {dish.name}
                        </p>
                        <p className="text-xs font-bold text-indigo-600">
                          {formatCurrency(basePrice, currency)}
                        </p>
                      </button>
                      <div className="flex items-center gap-1">
                        {(dish.portionSizes?.length > 0 ||
                          dish.customizationGroups?.length > 0) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setCustomizingDish({ ...dish, isOrderableNow: true })
                            }
                            title="Select portion / customizations"
                          >
                            Options
                          </Button>
                        )}
                        <Button size="sm" onClick={() => handleQuickAddDish(dish)}>
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Right: Active Bill & Payment Controls */}
        <div className="lg:col-span-5">
          <Card className="sticky top-20">
            <CardHeader
              title={
                activeBillingSession
                  ? `${activeBillingSession.tableNumber} – Active Bill`
                  : activeOrder
                  ? `${activeOrder.orderNumber} · ${activeOrder.tableNumber}`
                  : selectedTableId
                  ? `New Order · Table ${
                      workspace?.tables?.find((t) => t._id === selectedTableId)
                        ?.tableNumber || ''
                    }`
                  : 'New Walk-In Bill'
              }
              description={
                activeInvoice
                  ? `Combined Invoice ${activeInvoice.invoiceNumber} (${activeInvoice.paymentStatus})${
                      activeBillingSession ? ` · ${activeBillingSession.sessionNumber}` : ''
                    }`
                  : activeBillingSession
                  ? `Session #${activeBillingSession.sessionNumber} · ${sessionOrdersList.length} Order Round(s)`
                  : activeOrder
                  ? `Order Status: ${activeOrder.orderStatus}`
                  : 'Add dishes from the left panel'
              }
              action={
                (activeBillingSession || activeOrder) && (
                  <Badge
                    variant={
                      (activeInvoice?.paymentStatus ||
                        activeBillingSession?.paymentStatus ||
                        activeOrder?.paymentStatus) === 'PAID'
                        ? 'emerald'
                        : 'amber'
                    }
                  >
                    {activeInvoice?.paymentStatus ||
                      activeBillingSession?.paymentStatus ||
                      activeOrder?.paymentStatus}
                  </Badge>
                )
              }
            />
            <CardBody className="space-y-4">
              {(!activeOrder || addingNewRound) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest name (optional)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={sendToKitchenOnCreate}
                      onChange={(e) => setSendToKitchenOnCreate(e.target.checked)}
                    />
                    Send to Kitchen
                  </label>
                </div>
              )}

              {/* Multi-Round Combined Order View OR Single Editable Bill View */}
              {!addingNewRound && sessionOrdersList.length > 0 && (isMultiRoundBill || activeBillingSession) ? (
                <div className="space-y-3">
                  <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {sessionOrdersList.map((ord, rIdx) => (
                      <div
                        key={ord._id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-1.5">
                          <span className="text-xs font-bold text-slate-900">
                            {ord.orderNumber}{' '}
                            <span className="font-normal text-slate-500">
                              (Round {ord.roundNumber || rIdx + 1})
                            </span>
                          </span>
                          <Badge variant="indigo">{ord.orderStatus}</Badge>
                        </div>
                        <div className="space-y-1.5">
                          {(ord.items || []).map((item, idx) => (
                            <div
                              key={`${item._id || idx}`}
                              className="flex items-start justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-slate-800">
                                  {item.name} × {item.quantity}
                                  {item.portionName ? ` (${item.portionName})` : ''}
                                </p>
                                {item.customizations?.length > 0 && (
                                  <p className="text-[11px] text-slate-500">
                                    {item.customizations
                                      .map(
                                        (c) =>
                                          `${c.groupName}: ${(c.selectedOptions || [])
                                            .map((o) => o.label)
                                            .join(', ')}`
                                      )
                                      .join(' · ')}
                                  </p>
                                )}
                                {item.specialInstructions && (
                                  <p className="text-[11px] italic text-amber-700">
                                    Note: {item.specialInstructions}
                                  </p>
                                )}
                              </div>
                              <span className="font-bold text-slate-900">
                                {formatCurrency(item.lineTotal, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {!isOrderLocked && (
                    <div className="flex flex-wrap gap-2">
                      {!isMultiRoundBill && (
                        <span className="text-[11px] text-slate-500">
                          Need to add another round to this table?
                        </span>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setAddingNewRound(true);
                          setDraftItems([]);
                          setItemsDirty(false);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add More Dishes to Table
                      </Button>
                    </div>
                  )}
                </div>
              ) : draftItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 py-10 text-center">
                  <ShoppingCart className="mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-xs font-medium text-slate-500">
                    Select dishes to build this bill.
                  </p>
                </div>
              ) : (
                <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto pr-1">
                  {draftItems.map((item) => (
                    <div key={item.draftId} className="flex items-start justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900">
                          {item.name}
                          {item.portionName ? ` (${item.portionName})` : ''}
                        </p>
                        {item.customizations?.length > 0 && (
                          <p className="text-[11px] text-slate-500">
                            {item.customizations
                              .map((c) => `${c.groupName}: ${c.selectedLabels.join(', ')}`)
                              .join(' · ')}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="text-[11px] italic text-amber-700">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatCurrency(item.unitPrice, currency)} each
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isOrderLocked && (
                          <div className="inline-flex items-center rounded-lg border border-slate-200">
                            <button
                              type="button"
                              onClick={() => updateDraftQty(item.draftId, item.quantity - 1)}
                              className="p-1 text-slate-600 hover:text-slate-900"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[1.5rem] text-center text-xs font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateDraftQty(item.draftId, item.quantity + 1)}
                              className="p-1 text-slate-600 hover:text-slate-900"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                        <span className="min-w-[3.5rem] text-right text-xs font-bold text-slate-900">
                          {formatCurrency(item.unitPrice * item.quantity, currency)}
                        </span>
                        {!isOrderLocked && (
                          <button
                            type="button"
                            onClick={() => updateDraftQty(item.draftId, 0)}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Discount Section (Owner/Manager) */}
              {(activeBillingSession || activeOrder) && !addingNewRound && !isOrderLocked && canApplyDiscount && (
                <form
                  onSubmit={handleApplyDiscount}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Percent className="h-3.5 w-3.5 text-indigo-600" />
                    Apply Discount (Manager / Owner)
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <select
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value)}
                      className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="fixed">Flat ({currency})</option>
                      <option value="percentage">Percent (%)</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Value"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Reason"
                      value={discountReason}
                      onChange={(e) => setDiscountReason(e.target.value)}
                      className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                    <Button type="submit" size="sm" className="col-span-2" disabled={busy}>
                      Apply
                    </Button>
                  </div>
                </form>
              )}

              {/* Server Combined Totals */}
              <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs sm:text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Combined Subtotal</span>
                  <span>
                    {formatCurrency(
                      !addingNewRound && activeBillingSession
                        ? activeBillingSession.subtotal
                        : activeOrder && !itemsDirty && !addingNewRound
                        ? activeOrder.subtotal
                        : draftEstimatedSubtotal,
                      currency
                    )}
                  </span>
                </div>
                {!addingNewRound && (activeBillingSession || (activeOrder && !itemsDirty)) && (
                  <>
                    {(activeBillingSession ? activeBillingSession.discount : activeOrder.discount) > 0 && (
                      <div className="flex justify-between text-emerald-600">
                        <span>Discount</span>
                        <span>
                          -
                          {formatCurrency(
                            activeBillingSession
                              ? activeBillingSession.discount
                              : activeOrder.discount,
                            currency
                          )}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>
                        Tax / GST ({activeBillingSession ? activeBillingSession.taxRate : activeOrder.taxRate}
                        %)
                      </span>
                      <span>
                        {formatCurrency(
                          activeBillingSession ? activeBillingSession.taxAmount : activeOrder.tax,
                          currency
                        )}
                      </span>
                    </div>
                    {(activeBillingSession
                      ? activeBillingSession.serviceChargeAmount
                      : activeOrder.serviceCharge) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Service Charge</span>
                        <span>
                          {formatCurrency(
                            activeBillingSession
                              ? activeBillingSession.serviceChargeAmount
                              : activeOrder.serviceCharge,
                            currency
                          )}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                      <span>Final Combined Total</span>
                      <span>
                        {formatCurrency(
                          activeInvoice?.grandTotal ??
                            activeBillingSession?.grandTotal ??
                            activeOrder?.totalAmount,
                          currency
                        )}
                      </span>
                    </div>
                    {(activeInvoice || activeBillingSession) && (
                      <div className="flex justify-between text-xs font-semibold text-amber-700">
                        <span>Remaining Balance</span>
                        <span>
                          {formatCurrency(
                            activeInvoice?.remainingBalance ??
                              activeBillingSession?.remainingBalance ??
                              0,
                            currency
                          )}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2">
                {!activeOrder || addingNewRound ? (
                  <div className="space-y-2">
                    <Button
                      className="w-full"
                      disabled={draftItems.length === 0}
                      loading={busy}
                      onClick={handleCreatePosOrder}
                    >
                      {sendToKitchenOnCreate ? (
                        <>
                          <Send className="h-4 w-4" />
                          {addingNewRound
                            ? 'Add Order Round & Send to Kitchen'
                            : 'Create Order & Send to Kitchen'}
                        </>
                      ) : (
                        <>
                          <Utensils className="h-4 w-4" />
                          {addingNewRound ? 'Add Order Round to Bill' : 'Create POS Order'}
                        </>
                      )}
                    </Button>
                    {addingNewRound && (
                      <Button
                        variant="secondary"
                        className="w-full"
                        onClick={() => {
                          setAddingNewRound(false);
                          setDraftItems([]);
                          setItemsDirty(false);
                        }}
                      >
                        Cancel &amp; Return to Combined Bill
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    {itemsDirty && (
                      <Button
                        className="w-full"
                        loading={busy}
                        onClick={handleSaveOrderItems}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Save Item Changes &amp; Recalculate
                      </Button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        disabled={itemsDirty}
                        loading={busy}
                        onClick={() => handleGenerateBillAndPay(false)}
                      >
                        <FileText className="h-4 w-4" />
                        {activeInvoice ? 'View Invoice' : 'Generate Bill'}
                      </Button>
                      <Button
                        disabled={
                          itemsDirty ||
                          (activeInvoice?.paymentStatus || activeBillingSession?.paymentStatus) ===
                            'PAID'
                        }
                        loading={busy}
                        onClick={() =>
                          activeInvoice
                            ? setPaymentInvoice(activeInvoice)
                            : handleGenerateBillAndPay(true)
                        }
                      >
                        <CreditCard className="h-4 w-4" />
                        Collect Full Payment
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <DishDetailModal
        isOpen={Boolean(customizingDish)}
        onClose={() => setCustomizingDish(null)}
        item={customizingDish}
        currency={currency}
        onConfirm={handleAddCustomizedDish}
      />

      <PaymentModal
        isOpen={Boolean(paymentInvoice)}
        onClose={() => setPaymentInvoice(null)}
        invoice={paymentInvoice}
        onPaymentSuccess={() => loadWorkspace(true)}
      />

      <InvoiceModal
        isOpen={Boolean(previewInvoiceId)}
        onClose={() => setPreviewInvoiceId('')}
        invoiceId={previewInvoiceId}
      />
    </div>
  );
}
