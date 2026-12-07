import { useCallback, useEffect, useState } from 'react';
import { Receipt, RotateCcw } from 'lucide-react';
import { RefundModal } from '../../components/pos/RefundModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { posService } from '../../services/posService';
import { extractApiError, formatCurrency, formatDateTime } from '../../utils/formatters';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

export function TransactionsPage() {
  const { user, restaurant } = useAuth();
  const toast = useToast();
  const canRefund = hasUserPermission(user, PERMISSIONS.PROCESS_REFUND);
  const currency = restaurant?.currency || 'INR';

  const [tab, setTab] = useState('payments'); // payments | refunds
  const [methodFilter, setMethodFilter] = useState('');
  const [payments, setPayments] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refundTarget, setRefundTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [payList, refList] = await Promise.all([
        posService.listPayments({ method: methodFilter || undefined }),
        posService.listRefunds(),
      ]);
      setPayments(payList || []);
      setRefunds(refList || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load transactions.'));
    } finally {
      setLoading(false);
    }
  }, [methodFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Payments &amp; Refunds
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Complete transaction ledger, split payment records, and authorized refund audit trail.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              tab === 'payments'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Payments ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('refunds')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              tab === 'refunds'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Refunds ({refunds.length})
          </button>
        </div>
      </div>

      <Card>
        <CardBody className="space-y-4">
          {tab === 'payments' && (
            <div className="max-w-xs">
              <Select
                name="methodFilter"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Payment Methods' },
                  { value: 'cash', label: 'Cash' },
                  { value: 'upi', label: 'UPI' },
                  { value: 'card', label: 'Card' },
                  { value: 'online', label: 'Online (Razorpay)' },
                ]}
              />
            </div>
          )}

          {loading ? (
            <PageLoader label="Loading transaction ledger..." />
          ) : tab === 'payments' ? (
            payments.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No payments recorded yet"
                description="Collect payments from the POS Terminal or Invoices page."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pr-4">Reference</th>
                      <th className="px-4 py-3">Invoice / Table</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Processed By</th>
                      <th className="py-3 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => {
                      const refundable = Number(p.amount) - Number(p.refundedAmount || 0);
                      return (
                        <tr key={p._id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 pr-4">
                            <p className="font-mono text-xs font-semibold text-slate-900">
                              {p.paymentReference}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateTime(p.paidAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <p className="font-semibold text-slate-800">
                              {p.invoiceId?.invoiceNumber || '—'}
                            </p>
                            <p className="text-slate-500">
                              {p.invoiceId?.tableNumber || '—'}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant="slate">{p.method.toUpperCase()}</Badge>
                            {p.upiReference && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Ref: {p.upiReference}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-bold text-slate-900">
                            {formatCurrency(p.amount, currency)}
                            {p.refundedAmount > 0 && (
                              <p className="text-[11px] font-normal text-purple-600">
                                Refunded: {formatCurrency(p.refundedAmount, currency)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge
                              variant={
                                p.status === 'completed'
                                  ? 'emerald'
                                  : p.status === 'refunded'
                                  ? 'purple'
                                  : 'amber'
                              }
                            >
                              {p.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {p.processedBy?.fullName || '—'}
                          </td>
                          <td className="py-3.5 pl-4 text-right">
                            {canRefund && refundable > 0.01 ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setRefundTarget(p)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Refund
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {refundable <= 0.01 ? 'Fully Refunded' : 'Authorized Only'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : refunds.length === 0 ? (
            <EmptyState
              icon={RotateCcw}
              title="No refunds processed"
              description="Approved partial and full refunds appear here with full audit details."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Refund Ref</th>
                    <th className="px-4 py-3">Invoice / Payment</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Approved By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refunds.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {r.refundReference}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateTime(r.refundedAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-semibold text-slate-800">
                          {r.invoiceId?.invoiceNumber || '—'}
                        </p>
                        <p className="text-slate-500">
                          {r.paymentId?.paymentReference || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={r.refundType === 'full' ? 'purple' : 'amber'}>
                          {r.refundType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 font-bold text-rose-600">
                        -{formatCurrency(r.amount, currency)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">{r.reason}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {r.approvedBy?.fullName || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <RefundModal
        isOpen={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        payment={refundTarget}
        currency={currency}
        onRefunded={loadData}
      />
    </div>
  );
}
