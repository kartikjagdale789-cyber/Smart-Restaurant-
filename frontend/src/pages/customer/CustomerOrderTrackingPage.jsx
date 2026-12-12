import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  Utensils,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { CustomerBillPaymentCard } from '../../components/customer/CustomerBillPaymentCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageLoader } from '../../components/ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { customerService, getStoredTableSession } from '../../services/customerService';
import { createCustomerSocket, playAlertChime } from '../../services/socketClient';
import { extractApiError, formatCurrency, formatDateTime } from '../../utils/formatters';

const STATUS_STEPS = [
  { key: 'pending_verification', label: 'Pending Staff Approval' },
  { key: 'accepted', label: 'Accepted by Staff' },
  { key: 'preparing', label: 'Preparing in Kitchen' },
  { key: 'ready', label: 'Ready to Serve' },
  { key: 'served', label: 'Served' },
];

const STATUS_LABELS = {
  pending_verification: 'Pending Staff Approval',
  accepted: 'Accepted by Staff',
  sent_to_kitchen: 'Sent to Kitchen',
  preparing: 'Preparing in Kitchen',
  ready: 'Ready to Serve',
  served: 'Served',
  rejected: 'Rejected by Staff',
  cancelled: 'Cancelled',
};

const STEP_INDEX_MAP = {
  pending_verification: 0,
  accepted: 1,
  sent_to_kitchen: 1,
  preparing: 2,
  ready: 3,
  served: 4,
};

export function CustomerOrderTrackingPage() {
  const { restaurantSlug, qrToken, orderId } = useParams();
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [billingSession, setBillingSession] = useState(null);
  const [sessionOrders, setSessionOrders] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);

  const loadOrder = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const data = await customerService.getOrderWithBilling(
          restaurantSlug,
          qrToken,
          orderId
        );
        setOrder(data.order);
        setBillingSession(data.billingSession || null);
        setSessionOrders(data.sessionOrders || (data.order ? [data.order] : []));
        setAllItems(data.allItems || data.order?.items || []);
      } catch (err) {
        setError(extractApiError(err, 'Unable to load order details.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [restaurantSlug, qrToken, orderId]
  );

  useEffect(() => {
    loadOrder(false);
  }, [loadOrder]);

  // Real-time Socket.IO tracking scoped strictly to this TableSession
  useEffect(() => {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    if (!sessionToken) return;

    const socket = createCustomerSocket(sessionToken);

    const onConnect = () => {
      setSocketConnected(true);
      loadOrder(true);
    };
    const onDisconnect = () => setSocketConnected(false);

    const handleOrderUpdate = (eventName) => (payload) => {
      if (!payload) return;
      if (eventName === 'billing:session-updated') {
        loadOrder(true);
        return;
      }
      if (payload.orderId && payload.orderId !== orderId) {
        loadOrder(true);
        return;
      }
      loadOrder(true);

      if (eventName === 'order:ready') {
        playAlertChime('urgent');
        toast.success('Your order is ready and will be served shortly!', 'Order Ready');
      } else if (eventName === 'order:accepted') {
        toast.info('Restaurant staff accepted your order.', 'Order Accepted');
      } else if (eventName === 'order:preparing') {
        toast.info('The kitchen has started preparing your food!', 'Cooking Started');
      } else if (eventName === 'order:served') {
        toast.success('Enjoy your meal!', 'Order Served');
      } else if (eventName === 'order:rejected') {
        toast.error(payload.rejectionReason || 'Your order was declined by staff.', 'Order Rejected');
      } else if (eventName === 'order:paid') {
        toast.success('Full bill payment confirmed!', 'Paid');
      }
    };

    const events = [
      'order:placed',
      'order:accepted',
      'order:rejected',
      'order:preparing',
      'order:ready',
      'order:served',
      'order:paid',
      'billing:session-updated',
    ];

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    const handlers = {};
    for (const ev of events) {
      handlers[ev] = handleOrderUpdate(ev);
      socket.on(ev, handlers[ev]);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      for (const ev of events) {
        socket.off(ev, handlers[ev]);
      }
      socket.disconnect();
    };
  }, [restaurantSlug, qrToken, orderId, loadOrder, toast]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <PageLoader label="Loading your order status..." />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-center">
        <AlertCircle className="mb-3 h-10 w-10 text-rose-500" />
        <h1 className="font-display text-xl font-bold text-slate-900">Order Unavailable</h1>
        <p className="mt-1 max-w-md text-sm text-slate-600">{error}</p>
        <Link to={`/menu/${restaurantSlug}/table/${qrToken}`} className="mt-5">
          <Button>Back to Digital Menu</Button>
        </Link>
      </div>
    );
  }

  const currency = order.restaurantId?.currency || 'INR';
  const currentStepIndex = STEP_INDEX_MAP[order.orderStatus] ?? -1;
  const isRejectedOrCancelled = ['rejected', 'cancelled'].includes(order.orderStatus);

  const statusBadgeVariant = isRejectedOrCancelled
    ? 'rose'
    : order.orderStatus === 'ready' || order.orderStatus === 'served'
    ? 'emerald'
    : order.orderStatus === 'pending_verification'
    ? 'amber'
    : 'indigo';

  return (
    <div className="min-h-screen bg-stone-50 px-4 py-6">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={`/menu/${restaurantSlug}/table/${qrToken}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Menu
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant={socketConnected ? 'emerald' : 'amber'}>
              {socketConnected ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {socketConnected ? 'Live Updates' : 'Connecting...'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={() => loadOrder(true)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Status Card */}
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                {order.restaurantId?.name || 'RestaurantOS'}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                Order {order.orderNumber}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Table {order.tableNumber} · Placed {formatDateTime(order.createdAt)}
              </p>
            </div>
            <Badge variant={statusBadgeVariant}>
              {STATUS_LABELS[order.orderStatus] || order.orderStatus}
            </Badge>
          </div>

          {isRejectedOrCancelled ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <div className="flex items-start gap-2.5">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">
                    {STATUS_LABELS[order.orderStatus] || 'Order Closed'}
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {order.rejectionReason ||
                      'This order was cancelled. Please contact your waiter for assistance.'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  order.orderStatus === 'ready' || order.orderStatus === 'served'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50/80 text-amber-900'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      {STATUS_LABELS[order.orderStatus] || order.orderStatus}
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      {order.orderStatus === 'pending_verification' &&
                        'Your order is awaiting staff verification before kitchen preparation begins.'}
                      {(order.orderStatus === 'accepted' ||
                        order.orderStatus === 'sent_to_kitchen') &&
                        'Staff verified your order and routed it to our kitchen stations.'}
                      {order.orderStatus === 'preparing' &&
                        'Our chefs are actively preparing your dishes. Status updates live automatically.'}
                      {order.orderStatus === 'ready' &&
                        'Your order is ready! A waiter will bring it to your table shortly.'}
                      {order.orderStatus === 'served' &&
                        'Your order has been served. Enjoy your meal!'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Live Tracking Steps */}
              <div className="space-y-2.5 pt-1">
                {STATUS_STEPS.map((step, idx) => {
                  const reached = currentStepIndex >= idx;
                  return (
                    <div key={step.key} className="flex items-center gap-3">
                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          reached
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-300 bg-white text-slate-400'
                        }`}
                      >
                        {reached ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                      </div>
                      <span
                        className={`text-sm ${
                          reached ? 'font-semibold text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* A. ALL ORDERED ITEMS + C. COMBINED BILL SUMMARY */}
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                All Ordered Items ({allItems.reduce((sum, i) => sum + Number(i.quantity || 0), 0)})
              </h2>
              {billingSession && (
                <p className="text-xs text-slate-500">
                  Billing Session #{billingSession.sessionNumber} · Table {order.tableNumber}
                </p>
              )}
            </div>
            <Badge
              variant={
                (billingSession?.paymentStatus || order.paymentStatus) === 'PAID'
                  ? 'emerald'
                  : 'amber'
              }
            >
              Payment: {billingSession?.paymentStatus || order.paymentStatus}
            </Badge>
          </div>

          {allItems.length === 0 ? (
            <p className="text-xs text-slate-500">No active dishes in this bill.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {allItems.map((item, idx) => (
                <div
                  key={`${item._id || item.menuItemId}-${idx}`}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {item.quantity}x {item.name}
                      </p>
                      <Badge
                        variant={
                          item.prepStatus === 'ready' || item.prepStatus === 'served'
                            ? 'emerald'
                            : item.prepStatus === 'preparing'
                            ? 'indigo'
                            : 'slate'
                        }
                      >
                        {item.prepStatus || item.orderStatus}
                      </Badge>
                      {item.orderNumber && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {item.orderNumber} · Round {item.roundNumber || 1}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.portionName}
                      {item.spiceLevel ? ` · ${item.spiceLevel}` : ''} ·{' '}
                      {formatCurrency(item.unitPrice, currency)} each
                      {item.orderedAt ? ` · ${formatDateTime(item.orderedAt)}` : ''}
                    </p>
                    {item.customizations?.length > 0 && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.customizations
                          .map(
                            (c) =>
                              `${c.groupName}: ${c.selectedOptions
                                .map((o) => o.label)
                                .join(', ')}`
                          )
                          .join(' · ')}
                      </p>
                    )}
                    {item.specialInstructions && (
                      <p className="mt-0.5 text-xs italic text-amber-700">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {formatCurrency(item.lineTotal, currency)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* B. ORDER HISTORY (Individual Order Rounds) */}
          {sessionOrders.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Order Rounds ({sessionOrders.length})
              </h3>
              <div className="space-y-2">
                {sessionOrders.map((ord, idx) => (
                  <Link
                    key={ord._id}
                    to={`/menu/${restaurantSlug}/table/${qrToken}/order/${ord._id}`}
                    className={`flex items-center justify-between rounded-xl border p-3 text-xs transition-colors ${
                      ord._id === order._id
                        ? 'border-indigo-300 bg-indigo-50/50'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {ord.orderNumber} — {idx === 0 ? 'First order' : 'Additional order'} (Round{' '}
                        {ord.roundNumber || idx + 1})
                      </p>
                      <p className="text-slate-500">
                        {ord.items?.reduce((s, i) => s + Number(i.quantity || 0), 0) || 0} item(s) ·{' '}
                        {formatDateTime(ord.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge
                        variant={
                          ['rejected', 'cancelled'].includes(ord.orderStatus)
                            ? 'rose'
                            : ord.orderStatus === 'ready' || ord.orderStatus === 'served'
                            ? 'emerald'
                            : 'indigo'
                        }
                      >
                        {STATUS_LABELS[ord.orderStatus] || ord.orderStatus}
                      </Badge>
                      <p className="mt-1 font-bold text-slate-800">
                        {formatCurrency(ord.subtotal, currency)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* C. COMBINED BILL SUMMARY */}
          <div className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>
                Combined Subtotal (
                {allItems.reduce((sum, i) => sum + Number(i.quantity || 0), 0)} items)
              </span>
              <span>
                {formatCurrency(
                  billingSession ? billingSession.subtotal : order.subtotal,
                  currency
                )}
              </span>
            </div>
            {(billingSession ? billingSession.discount : order.discount) > 0 && (
              <div className="flex justify-between font-medium text-emerald-600">
                <span>Discount</span>
                <span>
                  -
                  {formatCurrency(
                    billingSession ? billingSession.discount : order.discount,
                    currency
                  )}
                </span>
              </div>
            )}
            {(billingSession ? billingSession.taxAmount : order.tax) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>
                  GST / Tax ({billingSession ? billingSession.taxRate : order.taxRate}%)
                </span>
                <span>
                  {formatCurrency(
                    billingSession ? billingSession.taxAmount : order.tax,
                    currency
                  )}
                </span>
              </div>
            )}
            {(billingSession ? billingSession.serviceChargeAmount : order.serviceCharge) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Service Charge</span>
                <span>
                  {formatCurrency(
                    billingSession ? billingSession.serviceChargeAmount : order.serviceCharge,
                    currency
                  )}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
              <span>Final Combined Total</span>
              <span>
                {formatCurrency(
                  billingSession ? billingSession.grandTotal : order.totalAmount,
                  currency
                )}
              </span>
            </div>
          </div>

          <Link to={`/menu/${restaurantSlug}/table/${qrToken}`} className="block pt-2">
            <Button variant="secondary" className="w-full">
              <Utensils className="h-4 w-4" />
              Order More Dishes
            </Button>
          </Link>
        </div>

        {/* Customer Split Bill Calculator & Single Full-Bill Checkout */}
        <CustomerBillPaymentCard
          restaurantSlug={restaurantSlug}
          qrToken={qrToken}
          order={order}
          billingSession={billingSession}
          currency={currency}
          onPaymentCompleted={() => {
            loadOrder(true);
          }}
        />
      </div>
    </div>
  );
}
