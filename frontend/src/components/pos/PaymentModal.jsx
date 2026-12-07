import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CreditCard,
  Plus,
  Smartphone,
  Split,
  Trash2,
} from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { posService } from '../../services/posService';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

export function PaymentModal({ isOpen, onClose, invoice, onPaymentSuccess }) {
  const toast = useToast();
  const [mode, setMode] = useState('cash'); // cash | upi | card | split | online
  const [amount, setAmount] = useState('');
  const [upiReference, setUpiReference] = useState('');
  const [notes, setNotes] = useState('');
  const [splitLegs, setSplitLegs] = useState([
    { method: 'cash', amount: '', upiReference: '' },
    { method: 'upi', amount: '', upiReference: '' },
  ]);
  const [gatewayStatus, setGatewayStatus] = useState({ razorpayConfigured: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [idemKey, setIdemKey] = useState('');

  useEffect(() => {
    if (!isOpen || !invoice) return;
    setError('');
    setMode('cash');
    const rem = Number(invoice.remainingBalance || 0);
    setAmount(String(rem));
    setUpiReference('');
    setNotes('');
    const half = Math.round((rem / 2) * 100) / 100;
    setSplitLegs([
      { method: 'cash', amount: String(half), upiReference: '' },
      {
        method: 'upi',
        amount: String(Math.round((rem - half) * 100) / 100),
        upiReference: '',
      },
    ]);
    setIdemKey(`pay-${invoice._id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);

    posService
      .getGatewayStatus()
      .then((res) => setGatewayStatus(res))
      .catch(() => setGatewayStatus({ razorpayConfigured: false }));
  }, [isOpen, invoice]);

  if (!invoice) return null;
  const currency = invoice.restaurantSnapshot?.currency || 'INR';
  const remaining = Number(invoice.remainingBalance || 0);

  const handleSubmitManualOrSplit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      let payload;
      if (mode === 'split') {
        const cleanedLegs = splitLegs
          .filter((l) => Number(l.amount) > 0)
          .map((l) => ({
            method: l.method,
            amount: Number(l.amount),
            upiReference: l.upiReference?.trim() || '',
          }));
        if (cleanedLegs.length === 0) {
          setError('Enter at least one valid split payment amount.');
          setSubmitting(false);
          return;
        }
        payload = {
          payments: cleanedLegs,
          idempotencyKey: idemKey,
        };
      } else {
        const payAmt = Number(amount);
        if (!payAmt || payAmt <= 0) {
          setError('Enter a valid positive payment amount.');
          setSubmitting(false);
          return;
        }
        payload = {
          method: mode,
          amount: payAmt,
          upiReference: upiReference.trim(),
          notes: notes.trim(),
          idempotencyKey: idemKey,
        };
      }

      const result = await posService.recordPayment(invoice._id, payload);
      toast.success(
        `Payment recorded. Status: ${result.invoice.paymentStatus}`,
        'Payment Confirmed'
      );
      onPaymentSuccess(result);
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Failed to record payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpayCheckout = async () => {
    setError('');
    setSubmitting(true);
    try {
      const rpOrder = await posService.createRazorpayOrder(
        invoice._id,
        Number(amount) || remaining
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

      const options = {
        key: rpOrder.keyId,
        amount: rpOrder.amountInSubunits,
        currency: rpOrder.currency,
        name: invoice.restaurantSnapshot?.name || 'RestaurantOS',
        description: `Invoice ${invoice.invoiceNumber}`,
        order_id: rpOrder.gatewayOrderId,
        handler: async (response) => {
          try {
            const verified = await posService.verifyRazorpayPayment({
              invoiceId: invoice._id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              idempotencyKey: idemKey,
            });
            toast.success('Online payment verified and recorded!');
            onPaymentSuccess(verified);
            onClose();
          } catch (verifyErr) {
            setError(extractApiError(verifyErr, 'Payment signature verification failed.'));
          }
        },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setError(extractApiError(err, 'Unable to initiate Razorpay payment.'));
      setSubmitting(false);
    }
  };

  const splitSum = splitLegs.reduce((s, l) => s + Number(l.amount || 0), 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Collect Payment · ${invoice.invoiceNumber}`}
      description={`Order ${invoice.orderNumber} (${invoice.tableNumber})`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Balance Summary Banner */}
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-900 p-4 text-white">
          <div>
            <p className="text-[11px] text-slate-400">Grand Total</p>
            <p className="text-sm font-bold">{formatCurrency(invoice.grandTotal, currency)}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Already Paid</p>
            <p className="text-sm font-bold text-emerald-400">
              {formatCurrency(invoice.amountPaid, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Remaining</p>
            <p className="text-base font-extrabold text-amber-400">
              {formatCurrency(remaining, currency)}
            </p>
          </div>
        </div>

        {/* Method Selector Tabs */}
        <div className="grid grid-cols-5 gap-1.5">
          {[
            { id: 'cash', label: 'Cash', icon: Banknote },
            { id: 'upi', label: 'UPI', icon: Smartphone },
            { id: 'card', label: 'Card', icon: CreditCard },
            { id: 'split', label: 'Split', icon: Split },
            { id: 'online', label: 'Razorpay', icon: CreditCard },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError('');
                }}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                  mode === tab.id
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'online' ? (
          <div className="space-y-4">
            {!gatewayStatus.razorpayConfigured ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
                <p className="font-bold">Razorpay Gateway Not Configured</p>
                <p>
                  To enable verified online payments, add <code>RAZORPAY_KEY_ID</code>,{' '}
                  <code>RAZORPAY_KEY_SECRET</code>, and <code>RAZORPAY_WEBHOOK_SECRET</code> to{' '}
                  <code>backend/.env</code> and restart the backend server.
                </p>
                <p className="text-amber-800">
                  Use Cash, UPI, Card, or Split Payment in the meantime.
                </p>
              </div>
            ) : (
              <>
                <Input
                  label="Online Payment Amount (Supports Partial)"
                  name="rpAmount"
                  type="number"
                  min="1"
                  max={remaining}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <Button
                  className="w-full"
                  loading={submitting}
                  onClick={handleRazorpayCheckout}
                >
                  Pay {formatCurrency(Number(amount || remaining), currency)} via Razorpay
                </Button>
              </>
            )}
          </div>
        ) : mode === 'split' ? (
          <form onSubmit={handleSubmitManualOrSplit} className="space-y-3">
            <div className="space-y-2">
              {splitLegs.map((leg, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <select
                    value={leg.method}
                    onChange={(e) =>
                      setSplitLegs((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, method: e.target.value } : l))
                      )
                    }
                    className="col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Amount"
                    value={leg.amount}
                    onChange={(e) =>
                      setSplitLegs((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, amount: e.target.value } : l))
                      )
                    }
                    className="col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Ref / Note (opt)"
                    value={leg.upiReference}
                    onChange={(e) =>
                      setSplitLegs((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, upiReference: e.target.value } : l
                        )
                      )
                    }
                    className="col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={splitLegs.length <= 1}
                    onClick={() =>
                      setSplitLegs((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 flex justify-center text-rose-500 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setSplitLegs((prev) => [
                    ...prev,
                    { method: 'cash', amount: '', upiReference: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Payment Leg
              </button>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">Split Total</span>
              <span
                className={`font-bold ${
                  splitSum > remaining + 0.01 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {formatCurrency(splitSum, currency)} / {formatCurrency(remaining, currency)}
              </span>
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              Confirm Split Payment
            </Button>
          </form>
        ) : (
          <form onSubmit={handleSubmitManualOrSplit} className="space-y-4">
            <Input
              label="Amount Received (Enter less than remaining for Partial Payment)"
              name="amount"
              type="number"
              min="0.01"
              max={remaining}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            {mode === 'upi' && (
              <Input
                label="UPI Transaction Reference / UTR (optional)"
                name="upiReference"
                placeholder="e.g. 432198765432"
                value={upiReference}
                onChange={(e) => setUpiReference(e.target.value)}
              />
            )}

            <Input
              label="Notes (optional)"
              name="notes"
              placeholder="Any payment remarks..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <Button type="submit" loading={submitting} className="w-full">
              Record {mode.toUpperCase()} Payment ({formatCurrency(Number(amount || 0), currency)})
            </Button>
          </form>
        )}
      </div>
    </Modal>
  );
}
