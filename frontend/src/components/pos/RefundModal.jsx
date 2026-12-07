import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { posService } from '../../services/posService';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

export function RefundModal({ isOpen, onClose, payment, currency = 'INR', onRefunded }) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const refundable = payment
    ? Math.max(0, Number(payment.amount) - Number(payment.refundedAmount || 0))
    : 0;

  useEffect(() => {
    if (!isOpen || !payment) return;
    setError('');
    setAmount(String(refundable));
    setReason('');
  }, [isOpen, payment, refundable]);

  if (!payment) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 3) {
      setError('Please enter a refund reason (at least 3 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await posService.processRefund(payment._id, {
        amount: Number(amount),
        reason: reason.trim(),
      });
      toast.success(
        `Refund ${res.refund.refundReference} processed for ${formatCurrency(
          res.refund.amount,
          currency
        )}.`,
        'Refund Completed'
      );
      onRefunded?.(res);
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Failed to process refund.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Process Refund · ${payment.paymentReference}`}
      description={`Method: ${payment.method.toUpperCase()} · Refundable Balance: ${formatCurrency(
        refundable,
        currency
      )}`}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <Input
          label="Refund Amount"
          name="refundAmount"
          type="number"
          min="0.01"
          max={refundable}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Refund Reason <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            required
            minLength={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Cancelled dish after billing or billing adjustment..."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            <RotateCcw className="h-4 w-4" />
            Confirm Refund
          </Button>
        </div>
      </form>
    </Modal>
  );
}
