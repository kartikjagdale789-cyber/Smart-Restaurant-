import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  Utensils,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageLoader } from '../../components/ui/Spinner';
import { customerService } from '../../services/customerService';
import { extractApiError, formatCurrency, formatDateTime } from '../../utils/formatters';

const STATUS_STEPS = [
  { key: 'pending_verification', label: 'Pending Staff Approval' },
  { key: 'accepted', label: 'Sent to Kitchen' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready to Serve' },
];

const STATUS_LABELS = {
  pending_verification: 'Pending Staff Approval',
  accepted: 'Accepted by Staff',
  preparing: 'Preparing in Kitchen',
  ready: 'Ready to Serve',
  served: 'Served',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export function CustomerOrderTrackingPage() {
  const { restaurantSlug, qrToken, orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadOrder = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const data = await customerService.getOrder(restaurantSlug, qrToken, orderId);
        setOrder(data);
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
  const currentStepIndex = STATUS_STEPS.findIndex((s) => s.key === order.orderStatus);

  return (
    <div className="min-h-screen bg-stone-50 px-4 py-6">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <Link
            to={`/menu/${restaurantSlug}/table/${qrToken}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Menu
          </Link>
          <Button
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={() => loadOrder(true)}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Status
          </Button>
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
            <Badge variant={order.orderStatus === 'pending_verification' ? 'amber' : 'emerald'}>
              {STATUS_LABELS[order.orderStatus] || order.orderStatus}
            </Badge>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900">
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  {STATUS_LABELS[order.orderStatus] || order.orderStatus}
                </p>
                <p className="mt-0.5 leading-relaxed">
                  Your order has been received and is awaiting staff verification before kitchen
                  preparation begins. Live Socket.IO updates will connect in Phase 3.
                </p>
              </div>
            </div>
          </div>

          {/* Tracking Steps */}
          <div className="space-y-2.5 pt-1">
            {STATUS_STEPS.map((step, idx) => {
              const reached = currentStepIndex >= idx || order.orderStatus === 'served';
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
        </div>

        {/* Ordered Items Card */}
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">Ordered Items</h2>
            <Badge variant="slate">Payment: {order.paymentStatus}</Badge>
          </div>

          <div className="divide-y divide-slate-100">
            {order.items.map((item) => (
              <div key={item._id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {item.quantity}x {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.portionName}
                    {item.spiceLevel ? ` · ${item.spiceLevel}` : ''}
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

          {order.specialInstructions && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold">Order Note:</span> {order.specialInstructions}
            </div>
          )}

          <div className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal, currency)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-medium">
                <span>Discount</span>
                <span>-{formatCurrency(order.discount, currency)}</span>
              </div>
            )}
            {order.tax > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax ({order.taxRate}%)</span>
                <span>{formatCurrency(order.tax, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
              <span>Total Amount</span>
              <span>{formatCurrency(order.totalAmount, currency)}</span>
            </div>
          </div>

          <Link to={`/menu/${restaurantSlug}/table/${qrToken}`} className="block pt-2">
            <Button variant="secondary" className="w-full">
              <Utensils className="h-4 w-4" />
              Order More Dishes
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
