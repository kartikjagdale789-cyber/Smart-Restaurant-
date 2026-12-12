import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  Armchair,
  BellRing,
  Check,
  ChefHat,
  Clock,
  Eye,
  Flame,
  Search,
  Send,
  Utensils,
  XCircle,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { staffOrderService } from '../../services/staffOrderService';
import {
  extractApiError,
  formatCurrency,
  formatDateTime,
} from '../../utils/formatters';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

const STATUS_BADGE = {
  pending_verification: { label: 'PENDING STAFF APPROVAL', variant: 'amber' },
  accepted: { label: 'ACCEPTED — READY TO SEND', variant: 'blue' },
  sent_to_kitchen: { label: 'SENT TO KITCHEN', variant: 'indigo' },
  preparing: { label: 'PREPARING', variant: 'purple' },
  ready: { label: 'READY TO SERVE', variant: 'emerald' },
  served: { label: 'SERVED', variant: 'slate' },
  rejected: { label: 'REJECTED', variant: 'rose' },
  cancelled: { label: 'CANCELLED', variant: 'rose' },
};

const PAGE_TITLES = {
  overview: { title: 'Staff Operations Overview', subtitle: 'Live incoming QR orders, verification queue, and service readiness.' },
  new: { title: 'New Orders (Pending Verification)', subtitle: 'Review customer requests and accept or reject before kitchen forwarding.' },
  active: { title: 'Active Orders', subtitle: 'All live orders currently in verification, kitchen prep, or waiting to serve.' },
  preparing: { title: 'Preparing Orders', subtitle: 'Orders currently queued or cooking across kitchen stations.' },
  ready: { title: 'Ready Orders', subtitle: 'All kitchen stations finished—ready for table service.' },
  served: { title: 'Served Orders', subtitle: 'Completed table deliveries awaiting final billing in Phase 4.' },
  history: { title: 'Order History', subtitle: 'Served, rejected, and cancelled orders.' },
};

export function StaffDashboardPage({ filterMode = 'overview' }) {
  const { socket } = useOutletContext() || {};
  const { user, restaurant } = useAuth();
  const toast = useToast();

  const canVerify = hasUserPermission(user, PERMISSIONS.VERIFY_ORDERS);
  const canManagePriority = hasUserPermission(user, PERMISSIONS.MANAGE_PRIORITY);
  const currency = restaurant?.currency || 'INR';

  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({
    newOrders: 0,
    pendingVerification: 0,
    preparing: 0,
    readyToServe: 0,
    activeTables: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [busyOrderId, setBusyOrderId] = useState('');

  const [detailOrder, setDetailOrder] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const apiStatusFilter = filterMode === 'overview' ? 'active' : filterMode;

  const loadOrders = useCallback(async () => {
    try {
      const data = await staffOrderService.listOrders({
        status: apiStatusFilter,
        search: search.trim() || undefined,
        limit: 50,
      });
      setOrders(data.orders || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load staff orders.'));
    } finally {
      setLoading(false);
    }
  }, [apiStatusFilter, search, toast]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      loadOrders();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  // Real-time Socket.IO synchronization + reconnect recovery
  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadOrders();
    const events = [
      'connect',
      'staff:new-order',
      'staff:order-accepted',
      'staff:order-rejected',
      'staff:order-sent-to-kitchen',
      'staff:order-preparing',
      'staff:order-ready',
      'staff:order-served',
      'staff:order-delayed',
    ];
    events.forEach((ev) => socket.on(ev, refresh));
    return () => {
      events.forEach((ev) => socket.off(ev, refresh));
    };
  }, [socket, loadOrders]);

  const sortedOrders = useMemo(() => {
    const copy = [...orders];
    if (sortBy === 'oldest') {
      copy.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } else if (sortBy === 'table') {
      copy.sort((a, b) => String(a.tableNumber).localeCompare(String(b.tableNumber)));
    } else if (sortBy === 'priority') {
      const weight = { Urgent: 3, High: 2, Normal: 1 };
      copy.sort((a, b) => (weight[b.priority] || 1) - (weight[a.priority] || 1));
    }
    return copy;
  }, [orders, sortBy]);

  const handleAccept = async (orderId) => {
    setBusyOrderId(orderId);
    try {
      const accepted = await staffOrderService.acceptOrder(orderId);
      if (accepted?._stockWarnings?.length > 0) {
        toast.info(accepted._stockWarnings[0], 'Stock Notice');
      }
      toast.success('Order accepted. Click SEND TO KITCHEN to route dishes.', 'Accepted');
      await loadOrders();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not accept order.'));
    } finally {
      setBusyOrderId('');
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error('Please provide a rejection reason (minimum 3 characters).');
      return;
    }
    setBusyOrderId(rejectTarget._id);
    try {
      await staffOrderService.rejectOrder(rejectTarget._id, rejectReason.trim());
      toast.info(`Order ${rejectTarget.orderNumber} rejected.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadOrders();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to reject order.'));
    } finally {
      setBusyOrderId('');
    }
  };

  const handleSendToKitchen = async (orderId) => {
    setBusyOrderId(orderId);
    try {
      const res = await staffOrderService.sendToKitchen(orderId);
      if (res.warnings?.length > 0) {
        toast.info(res.warnings[0], 'Station Fallback Notice');
      }
      toast.success(
        `Forwarded to ${res.tickets?.length || 0} kitchen station(s).`,
        'Sent to Kitchen'
      );
      await loadOrders();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to forward order to kitchen.'));
    } finally {
      setBusyOrderId('');
    }
  };

  const handleMarkServed = async (orderId) => {
    setBusyOrderId(orderId);
    try {
      await staffOrderService.markServed(orderId);
      toast.success('Order marked as served!', 'Served');
      await loadOrders();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to mark order served.'));
    } finally {
      setBusyOrderId('');
    }
  };

  const handlePriorityChange = async (orderId, priority) => {
    try {
      await staffOrderService.updatePriority(orderId, priority);
      toast.success(`Priority updated to ${priority}.`);
      await loadOrders();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update priority.'));
    }
  };

  const headerMeta = PAGE_TITLES[filterMode] || PAGE_TITLES.overview;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          {headerMeta.title}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{headerMeta.subtitle}</p>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="New Orders"
          value={summary.newOrders}
          subtitle="Awaiting staff check"
          icon={BellRing}
          accent="amber"
        />
        <StatCard
          title="Pending Verification"
          value={summary.pendingVerification}
          subtitle="Not yet in kitchen"
          icon={Clock}
          accent="rose"
        />
        <StatCard
          title="Preparing"
          value={summary.preparing}
          subtitle="Active across stations"
          icon={Flame}
          accent="indigo"
        />
        <StatCard
          title="Ready to Serve"
          value={summary.readyToServe}
          subtitle="Waiting for waiter"
          icon={Check}
          accent="emerald"
        />
        <StatCard
          title="Active Tables"
          value={summary.activeTables}
          subtitle="Currently occupied"
          icon={Armchair}
          accent="slate"
        />
      </div>

      {/* Search & Sort Toolbar */}
      <Card>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by order number, table number, or customer name..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <Select
              name="sortBy"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              options={[
                { value: 'newest', label: 'Sort: Newest First' },
                { value: 'oldest', label: 'Sort: Oldest First' },
                { value: 'table', label: 'Sort: Table Number' },
                { value: 'priority', label: 'Sort: Priority' },
              ]}
            />
          </div>

          {loading ? (
            <PageLoader label="Loading live orders..." />
          ) : sortedOrders.length === 0 ? (
            <EmptyState
              icon={Utensils}
              title="No orders in this queue"
              description="New customer QR orders will appear here automatically in real time."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {sortedOrders.map((order) => {
                const badge = STATUS_BADGE[order.orderStatus] || {
                  label: order.orderStatus,
                  variant: 'slate',
                };
                const busy = busyOrderId === order._id;
                const hasDelayedTicket = (order.kitchenTicketIds || []).some((t) => t.isDelayed);

                return (
                  <div
                    key={order._id}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition-shadow hover:shadow-md ${
                      hasDelayedTicket
                        ? 'border-rose-300 ring-1 ring-rose-200'
                        : order.orderStatus === 'ready'
                        ? 'border-emerald-300 ring-1 ring-emerald-200'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-3.5">
                      {/* Header Row */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-base font-bold text-slate-900">
                              {order.orderNumber}
                            </span>
                            <Badge variant="indigo">Table {order.tableNumber}</Badge>
                            {order.priority && order.priority !== 'Normal' && (
                              <Badge variant={order.priority === 'Urgent' ? 'rose' : 'amber'}>
                                {order.priority}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatDateTime(order.createdAt)}
                            {order.customerName ? ` · ${order.customerName}` : ''}
                          </p>
                        </div>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>

                      {hasDelayedTicket && (
                        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          Preparation delayed at one or more kitchen stations!
                        </div>
                      )}

                      {/* Ordered Items */}
                      <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                        {order.items.map((item) => (
                          <div
                            key={item._id}
                            className="flex items-start justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">
                                {item.quantity} × {item.name}{' '}
                                <span className="font-normal text-slate-500">
                                  ({item.portionName})
                                </span>
                              </p>
                              {(item.spiceLevel || item.customizations?.length > 0) && (
                                <p className="text-slate-500">
                                  {item.spiceLevel ? `Spice: ${item.spiceLevel}` : ''}
                                  {item.customizations?.length > 0
                                    ? ` · ${item.customizations
                                        .map(
                                          (c) =>
                                            `${c.groupName}: ${c.selectedOptions
                                              .map((o) => o.label)
                                              .join(', ')}`
                                        )
                                        .join(', ')}`
                                    : ''}
                                </p>
                              )}
                              {item.specialInstructions && (
                                <p className="italic text-amber-700">
                                  Note: {item.specialInstructions}
                                </p>
                              )}
                            </div>
                            <span className="shrink-0 font-medium text-slate-700">
                              {formatCurrency(item.lineTotal, currency)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.specialInstructions && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          <strong>Instructions:</strong> {order.specialInstructions}
                        </div>
                      )}

                      {/* Station Ticket Progress */}
                      {order.kitchenTicketIds?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {order.kitchenTicketIds.map((t) => (
                            <Badge
                              key={t._id}
                              variant={
                                t.status === 'READY'
                                  ? 'emerald'
                                  : t.isDelayed
                                  ? 'rose'
                                  : t.status === 'PREPARING'
                                  ? 'purple'
                                  : 'slate'
                              }
                            >
                              <ChefHat className="h-3 w-3" />
                              {t.stationName}: {t.status}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {order.rejectionReason && (
                        <p className="text-xs font-medium text-rose-600">
                          Rejection reason: {order.rejectionReason}
                        </p>
                      )}
                    </div>

                    {/* Footer Total & Actions */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          Total: {formatCurrency(order.totalAmount, currency)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Payment: {order.paymentStatus}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailOrder(order)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </Button>

                        {canManagePriority &&
                          ['accepted', 'sent_to_kitchen', 'preparing'].includes(
                            order.orderStatus
                          ) && (
                            <select
                              value={order.priority || 'Normal'}
                              onChange={(e) =>
                                handlePriorityChange(order._id, e.target.value)
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                            >
                              <option value="Normal">Normal</option>
                              <option value="High">High</option>
                              <option value="Urgent">Urgent</option>
                            </select>
                          )}

                        {canVerify && order.orderStatus === 'pending_verification' && (
                          <>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                setRejectTarget(order);
                                setRejectReason('');
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                            <Button
                              size="sm"
                              loading={busy}
                              onClick={() => handleAccept(order._id)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Accept Order
                            </Button>
                          </>
                        )}

                        {canVerify && order.orderStatus === 'accepted' && (
                          <Button
                            size="sm"
                            loading={busy}
                            className="bg-indigo-600 hover:bg-indigo-700"
                            onClick={() => handleSendToKitchen(order._id)}
                          >
                            <Send className="h-3.5 w-3.5" />
                            SEND TO KITCHEN
                          </Button>
                        )}

                        {canVerify && order.orderStatus === 'ready' && (
                          <Button
                            size="sm"
                            loading={busy}
                            className="bg-emerald-600 hover:bg-emerald-700"
                            onClick={() => handleMarkServed(order._id)}
                          >
                            <Utensils className="h-3.5 w-3.5" />
                            Mark Served
                          </Button>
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

      {/* Order Details Modal */}
      <Modal
        isOpen={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `Order ${detailOrder.orderNumber} (Table ${detailOrder.tableNumber})` : ''}
        maxWidth="max-w-lg"
      >
        {detailOrder && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <Badge variant={STATUS_BADGE[detailOrder.orderStatus]?.variant || 'slate'}>
                {STATUS_BADGE[detailOrder.orderStatus]?.label || detailOrder.orderStatus}
              </Badge>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 p-3">
              {detailOrder.items.map((item) => (
                <div key={item._id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex justify-between font-semibold">
                    <span>
                      {item.quantity} × {item.name} ({item.portionName})
                    </span>
                    <span>{formatCurrency(item.lineTotal, currency)}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Station: {item.kitchenStationId} · Prep: {item.prepStatus}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-1 border-t border-slate-100 pt-3 text-xs">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(detailOrder.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount</span>
                <span>-{formatCurrency(detailOrder.discount, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax ({detailOrder.taxRate}%)</span>
                <span>{formatCurrency(detailOrder.tax, currency)}</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold">
                <span>Total</span>
                <span>{formatCurrency(detailOrder.totalAmount, currency)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Order ${rejectTarget?.orderNumber || ''}`}
        description="A rejection reason is required and will be shown to the customer."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReject} className="space-y-4">
          <textarea
            rows={3}
            required
            minLength={3}
            maxLength={300}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Paneer Tikka is sold out for tonight..."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-rose-500 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={busyOrderId === rejectTarget?._id}
            >
              Confirm Reject
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
