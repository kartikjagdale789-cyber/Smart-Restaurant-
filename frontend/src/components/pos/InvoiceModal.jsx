import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { posService } from '../../services/posService';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { downloadInvoicePdf, printInvoiceHtml } from '../../utils/invoicePdf';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { PageLoader } from '../ui/Spinner';

const PAY_BADGE = {
  UNPAID: 'rose',
  PARTIALLY_PAID: 'amber',
  PAID: 'emerald',
  REFUNDED: 'purple',
  PARTIALLY_REFUNDED: 'indigo',
};

export function InvoiceModal({ isOpen, onClose, invoiceId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !invoiceId) return;
    let active = true;
    setLoading(true);
    posService
      .getInvoiceById(invoiceId)
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, invoiceId]);

  const invoice = data?.invoice;
  const payments = data?.payments || [];
  const refunds = data?.refunds || [];
  const rest = invoice?.restaurantSnapshot || {};
  const currency = rest.currency || 'INR';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={invoice ? `Invoice ${invoice.invoiceNumber}` : 'Invoice Preview'}
      maxWidth="max-w-2xl"
    >
      {loading || !invoice ? (
        <PageLoader label="Loading invoice snapshot..." />
      ) : (
        <div className="space-y-5 text-sm">
          {/* Restaurant Header Snapshot */}
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-slate-50 p-4">
            <div className="flex items-center gap-3">
              {rest.logo && (
                <img
                  src={rest.logo}
                  alt={rest.name}
                  className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                />
              )}
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {rest.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {rest.address}, {rest.city}, {rest.state}
                </p>
                {rest.gstNumber && (
                  <p className="text-xs font-medium text-slate-700">GSTIN: {rest.gstNumber}</p>
                )}
              </div>
            </div>

            <div className="text-right">
              <Badge variant={PAY_BADGE[invoice.paymentStatus] || 'slate'}>
                {invoice.paymentStatus}
              </Badge>
              <p className="mt-1 text-xs text-slate-500">
                Order: <strong>{invoice.orderNumber}</strong> · Table{' '}
                <strong>{invoice.tableNumber}</strong>
              </p>
              <p className="text-xs text-slate-500">
                {formatDateTime(invoice.billedAt || invoice.createdAt)}
              </p>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="px-4 py-2.5">Item</th>
                  <th className="px-3 py-2.5 text-center">Qty</th>
                  <th className="px-3 py-2.5 text-right">Rate</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">
                        {item.name} ({item.portionName})
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-center">{item.quantity}</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatCurrency(item.unitPrice, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {formatCurrency(item.lineTotal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Breakdown */}
          <div className="ml-auto max-w-xs space-y-1.5 text-xs sm:text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(invoice.subtotal, currency)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Discount {invoice.discountReason ? `(${invoice.discountReason})` : ''}</span>
                <span>-{formatCurrency(invoice.discount, currency)}</span>
              </div>
            )}
            {invoice.taxEnabled && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>CGST ({invoice.cgstRate}%)</span>
                  <span>{formatCurrency(invoice.cgstAmount, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>SGST ({invoice.sgstRate}%)</span>
                  <span>{formatCurrency(invoice.sgstAmount, currency)}</span>
                </div>
              </>
            )}
            {invoice.serviceChargeAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Service Charge ({invoice.serviceChargeRate}%)</span>
                <span>{formatCurrency(invoice.serviceChargeAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span>{formatCurrency(invoice.grandTotal, currency)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Amount Paid</span>
              <span>{formatCurrency(invoice.amountPaid, currency)}</span>
            </div>
            <div className="flex justify-between text-amber-700 font-semibold">
              <span>Remaining Balance</span>
              <span>{formatCurrency(invoice.remainingBalance, currency)}</span>
            </div>
            {invoice.refundedAmount > 0 && (
              <div className="flex justify-between text-purple-700 font-medium">
                <span>Refunded</span>
                <span>{formatCurrency(invoice.refundedAmount, currency)}</span>
              </div>
            )}
          </div>

          {/* Payment & Refund Receipts */}
          {payments.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Payment Receipts
              </p>
              {payments.map((p) => (
                <div
                  key={p._id}
                  className="flex flex-wrap items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <span>
                    <strong>{p.paymentReference}</strong> · {p.method.toUpperCase()}
                    {p.upiReference ? ` (Ref: ${p.upiReference})` : ''}
                  </span>
                  <span>
                    {formatCurrency(p.amount, currency)} · <strong>{p.status}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}

          {refunds.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-purple-600">
                Refund Audit Trail
              </p>
              {refunds.map((r) => (
                <div
                  key={r._id}
                  className="flex flex-wrap items-center justify-between rounded-lg bg-purple-50 px-3 py-2 text-xs text-purple-900"
                >
                  <span>
                    <strong>{r.refundReference}</strong> · {r.reason}
                  </span>
                  <span>
                    -{formatCurrency(r.amount, currency)} ({r.refundType})
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Button
              variant="secondary"
              onClick={() => printInvoiceHtml(invoice, payments)}
            >
              <Printer className="h-4 w-4" />
              Print Invoice
            </Button>
            <Button onClick={() => downloadInvoicePdf(invoice, payments)}>
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
