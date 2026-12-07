import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Download, FileText, Search } from 'lucide-react';
import { InvoiceModal } from '../../components/pos/InvoiceModal';
import { PaymentModal } from '../../components/pos/PaymentModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { posService } from '../../services/posService';
import { extractApiError, formatCurrency, formatDateTime } from '../../utils/formatters';
import { downloadInvoicePdf } from '../../utils/invoicePdf';

const PAY_BADGE = {
  UNPAID: 'rose',
  PARTIALLY_PAID: 'amber',
  PAID: 'emerald',
  REFUNDED: 'purple',
  PARTIALLY_REFUNDED: 'indigo',
};

export function InvoicesPage() {
  const toast = useToast();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [previewInvoiceId, setPreviewInvoiceId] = useState('');
  const [paymentInvoice, setPaymentInvoice] = useState(null);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await posService.listInvoices({
        search: search.trim() || undefined,
        paymentStatus: statusFilter || undefined,
        limit: 50,
      });
      setInvoices(res.invoices || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load invoices.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadInvoices();
    }, 200);
    return () => clearTimeout(t);
  }, [loadInvoices]);

  const handleQuickPdf = async (inv) => {
    try {
      const details = await posService.getInvoiceById(inv._id);
      downloadInvoicePdf(details.invoice, details.payments);
    } catch (err) {
      toast.error(extractApiError(err, 'Could not download PDF.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Invoices &amp; Billing
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View immutable GST invoices, download PDFs, print receipts, or settle partial balances.
        </p>
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, order #, table #, or guest..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm"
              />
            </div>
            <Select
              name="statusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Payment Statuses' },
                { value: 'UNPAID', label: 'Unpaid' },
                { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
                { value: 'PAID', label: 'Paid' },
                { value: 'PARTIALLY_REFUNDED', label: 'Partially Refunded' },
                { value: 'REFUNDED', label: 'Refunded' },
              ]}
            />
          </div>

          {loading ? (
            <PageLoader label="Loading invoices..." />
          ) : invoices.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No invoices found"
              description="Generate a bill from the POS Terminal to create an invoice."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Invoice &amp; Order</th>
                    <th className="px-4 py-3">Table / Guest</th>
                    <th className="px-4 py-3">Grand Total</th>
                    <th className="px-4 py-3">Paid / Balance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => {
                    const currency = inv.restaurantSnapshot?.currency || 'INR';
                    return (
                      <tr key={inv._id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-slate-900">{inv.invoiceNumber}</p>
                          <p className="text-xs text-slate-500">{inv.orderNumber}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-800">{inv.tableNumber}</p>
                          {inv.customerName && (
                            <p className="text-xs text-slate-500">{inv.customerName}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-slate-900">
                          {formatCurrency(inv.grandTotal, currency)}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="text-emerald-700 font-medium">
                            Paid: {formatCurrency(inv.amountPaid, currency)}
                          </p>
                          <p className="text-amber-700">
                            Bal: {formatCurrency(inv.remainingBalance, currency)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={PAY_BADGE[inv.paymentStatus] || 'slate'}>
                            {inv.paymentStatus}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatDateTime(inv.billedAt || inv.createdAt)}
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreviewInvoiceId(inv._id)}
                            >
                              <FileText className="h-3.5 w-3.5" />
                              View
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleQuickPdf(inv)}
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF
                            </Button>
                            {inv.remainingBalance > 0 && (
                              <Button
                                size="sm"
                                onClick={() => setPaymentInvoice(inv)}
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                Pay
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <InvoiceModal
        isOpen={Boolean(previewInvoiceId)}
        onClose={() => setPreviewInvoiceId('')}
        invoiceId={previewInvoiceId}
      />

      <PaymentModal
        isOpen={Boolean(paymentInvoice)}
        onClose={() => setPaymentInvoice(null)}
        invoice={paymentInvoice}
        onPaymentSuccess={loadInvoices}
      />
    </div>
  );
}
