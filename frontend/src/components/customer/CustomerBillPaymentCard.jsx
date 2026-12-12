import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { customerService } from '../../services/customerService';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import { Button } from '../ui/Button';

export function CustomerBillPaymentCard({
  restaurantSlug,
  qrToken,
  order,
  billingSession = null,
  currency = 'INR',
  onPaymentCompleted,
}) {
  const toast = useToast();
  const [paymentOption, setPaymentOption] = useState('full'); // 'full' | 'split_friends'
  const [peopleCount, setPeopleCount] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [gatewayNotice, setGatewayNotice] = useState('');

  if (!order && !billingSession) {
    return null;
  }
  if (order && ['rejected', 'cancelled'].includes(order.orderStatus) && !billingSession) {
    return null;
  }

  const normalizedPayStatus = String(
    billingSession?.paymentStatus || order?.paymentStatus || ''
  ).toUpperCase();
  const isPaid =
    normalizedPayStatus === 'PAID' || billingSession?.sessionStatus === 'PAID';
  const totalBill = Number(
    billingSession ? billingSession.grandTotal : order?.totalAmount || 0
  );

  if (isPaid) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-emerald-950">
              Bill Paid in Full
            </h3>
            <p className="text-xs text-emerald-800">
              Complete payment of {formatCurrency(totalBill, currency)} has been
              received for{' '}
              {billingSession
                ? `Billing Session ${billingSession.sessionNumber}`
                : `Order ${order?.orderNumber}`}
              .
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (totalBill <= 0) {
    return null;
  }

  const safePeople = Math.max(2, Number(peopleCount) || 2);
  const perPersonAmount = Math.round((totalBill / safePeople) * 100) / 100;

  const handlePayFullBill = async () => {
    setGatewayNotice('');
    setSubmitting(true);

    try {
      const rpOrder = await customerService.createFullBillRazorpayOrder(
        restaurantSlug,
        qrToken,
        order._id
      );

      if (!window.Razorpay) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK'));
          document.body.appendChild(script);
        });
      }

      const rzp = new window.Razorpay({
        key: rpOrder.keyId,
        amount: rpOrder.amountInSubunits,
        currency: rpOrder.currency,
        name: order.restaurantId?.name || 'RestaurantOS',
        description: billingSession
          ? `Full Combined Bill · ${billingSession.sessionNumber}`
          : `Full Bill · Order ${order.orderNumber}`,
        order_id: rpOrder.gatewayOrderId,
        handler: async (response) => {
          try {
            const verified = await customerService.verifyFullBillRazorpayPayment(
              restaurantSlug,
              qrToken,
              order._id,
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }
            );
            toast.success('Full bill paid successfully!', 'Payment Confirmed');
            onPaymentCompleted?.(verified);
          } catch (verifyErr) {
            setGatewayNotice(
              extractApiError(verifyErr, 'Payment signature verification failed.')
            );
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            customerService.cancelPendingCheckout(restaurantSlug, qrToken, order._id).catch(() => {});
            setSubmitting(false);
          },
        },
      });
      rzp.open();
    } catch (err) {
      setGatewayNotice(
        extractApiError(
          err,
          'Online payment is unavailable right now. Please pay the full bill at the counter.'
        )
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-900">
          Bill Payment Options
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Pay the complete bill in one transaction, or calculate equal shares with friends first.
        </p>
      </div>

      {/* Strictly 2 Options: Pay Full Bill OR Split Bill with Friends */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setPaymentOption('full');
            setGatewayNotice('');
          }}
          className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
            paymentOption === 'full'
              ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20'
              : 'border-stone-200 bg-white hover:bg-stone-50'
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              paymentOption === 'full'
                ? 'bg-indigo-600 text-white'
                : 'bg-stone-100 text-slate-600'
            }`}
          >
            <Wallet className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">1. Pay Full Bill</p>
            <p className="text-xs text-slate-500">Single complete payment</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setPaymentOption('split_friends');
            setGatewayNotice('');
          }}
          className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
            paymentOption === 'split_friends'
              ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20'
              : 'border-stone-200 bg-white hover:bg-stone-50'
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              paymentOption === 'split_friends'
                ? 'bg-indigo-600 text-white'
                : 'bg-stone-100 text-slate-600'
            }`}
          >
            <Users className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">2. Split Bill with Friends</p>
            <p className="text-xs text-slate-500">Divide equally &amp; pay together</p>
          </div>
        </button>
      </div>

      {/* Equal Split Bill Calculator */}
      {paymentOption === 'split_friends' && (
        <div className="space-y-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              How many people are sharing the bill?
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {[2, 3, 4, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setPeopleCount(count)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    safePeople === count
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-50'
                  }`}
                >
                  {count} People
                </button>
              ))}

              <div className="ml-auto inline-flex items-center rounded-lg border border-stone-300 bg-white">
                <button
                  type="button"
                  onClick={() => setPeopleCount((c) => Math.max(2, Number(c || 2) - 1))}
                  className="p-2 text-slate-600 hover:text-slate-900"
                  aria-label="Decrease people"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="number"
                  min="2"
                  max="50"
                  value={safePeople}
                  onChange={(e) =>
                    setPeopleCount(Math.max(2, Math.min(50, Number(e.target.value) || 2)))
                  }
                  className="w-12 text-center text-xs font-bold text-slate-900 focus:outline-none"
                  aria-label="Number of people sharing the bill"
                />
                <button
                  type="button"
                  onClick={() => setPeopleCount((c) => Math.min(50, Number(c || 2) + 1))}
                  className="p-2 text-slate-600 hover:text-slate-900"
                  aria-label="Increase people"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-indigo-200/80 bg-white p-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Total Bill</span>
              <span className="font-semibold text-slate-900">
                {formatCurrency(totalBill, currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>People</span>
              <span className="font-semibold text-slate-900">{safePeople}</span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-indigo-700">
              <span>Each Person Pays</span>
              <span>{formatCurrency(perPersonAmount, currency)}</span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-600">
            One person collects{' '}
            <strong>{formatCurrency(perPersonAmount, currency)}</strong> from each friend and
            pays the complete bill to the restaurant in one transaction.
          </p>
        </div>
      )}

      {gatewayNotice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{gatewayNotice}</span>
        </div>
      )}

      {/* Strictly ONE Final Pay Full Bill Button */}
      <Button
        className="w-full"
        size="lg"
        loading={submitting}
        onClick={handlePayFullBill}
      >
        <CreditCard className="h-4 w-4" />
        Pay Full Bill · {formatCurrency(totalBill, currency)}
      </Button>
    </div>
  );
}
