import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  RotateCcw,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { posService } from '../../services/posService';
import { extractApiError, formatCurrency, formatDateTime } from '../../utils/formatters';

const PIE_COLORS = ['#10B981', '#4F46E5', '#F59E0B', '#0EA5E9'];

function toDateStr(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function SalesDashboardPage() {
  const { restaurant } = useAuth();
  const toast = useToast();
  const currency = restaurant?.currency || 'INR';

  const [fromDate, setFromDate] = useState(() =>
    toDateStr(new Date(Date.now() - 6 * 86400000))
  );
  const [toDate, setToDate] = useState(() => toDateStr(new Date()));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await posService.getSalesReport({ from: fromDate, to: toDate });
      setReport(res);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load sales report.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, toast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const applyPreset = (days) => {
    const end = new Date();
    const start = new Date(end.getTime() - (days - 1) * 86400000);
    setFromDate(toDateStr(start));
    setToDate(toDateStr(end));
  };

  const handleExportCsv = () => {
    if (!report?.dailyBreakdown?.length) return;
    const headers = ['Date', 'Total Sales', 'Cash', 'UPI', 'Online', 'Card', 'Refunds', 'Invoices'];
    const rows = report.dailyBreakdown.map((d) => [
      d.date,
      d.sales,
      d.cash,
      d.upi,
      d.online,
      d.card,
      d.refunds,
      d.invoiceCount,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sales-report-${fromDate}-to-${toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !report) {
    return <PageLoader label="Aggregating billing & sales analytics..." />;
  }

  const { kpis, paymentMethodBreakdown, dailyBreakdown, recentAuditLogs } = report;
  const nonZeroPieData = paymentMethodBreakdown.filter((m) => m.total > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Sales &amp; Billing Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live revenue breakdown across Cash, UPI, Online, Refunds, and pending bills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => applyPreset(1)}>
            Today
          </Button>
          <Button variant="secondary" size="sm" onClick={() => applyPreset(7)}>
            7 Days
          </Button>
          <Button variant="secondary" size="sm" onClick={() => applyPreset(30)}>
            30 Days
          </Button>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <Button size="sm" onClick={handleExportCsv} disabled={!dailyBreakdown.length}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Today's Total Sales"
          value={formatCurrency(kpis.todaySales, currency)}
          subtitle={`Net period: ${formatCurrency(kpis.netSales, currency)}`}
          icon={TrendingUp}
          accent="indigo"
        />
        <StatCard
          title="Cash Collected"
          value={formatCurrency(kpis.cashTotal, currency)}
          subtitle="Selected date range"
          icon={Banknote}
          accent="emerald"
        />
        <StatCard
          title="UPI Collected"
          value={formatCurrency(kpis.upiTotal, currency)}
          subtitle="Selected date range"
          icon={Smartphone}
          accent="indigo"
        />
        <StatCard
          title="Online & Card"
          value={formatCurrency(kpis.onlineTotal + kpis.cardTotal, currency)}
          subtitle={`Online: ${formatCurrency(kpis.onlineTotal, currency)} · Card: ${formatCurrency(kpis.cardTotal, currency)}`}
          icon={CreditCard}
          accent="slate"
        />
        <StatCard
          title="Pending Payments"
          value={formatCurrency(kpis.pendingPaymentsAmount, currency)}
          subtitle={`${kpis.unpaidOrdersCount} unpaid · ${kpis.partiallyPaidOrdersCount} partial`}
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Paid Orders"
          value={kpis.paidOrdersCount}
          subtitle={`${kpis.totalInvoicesCount} invoice(s) in range`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Unpaid Orders"
          value={kpis.unpaidOrdersCount}
          subtitle="Open dine-in / walk-in bills"
          icon={Clock}
          accent="rose"
        />
        <StatCard
          title="Refund Totals"
          value={formatCurrency(kpis.totalRefunds, currency)}
          subtitle="Approved refunds in range"
          icon={RotateCcw}
          accent="rose"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Daily Sales vs Refunds"
            description="Revenue collected across the selected period."
          />
          <CardBody>
            {dailyBreakdown.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">
                No payment transactions recorded in this date range.
              </p>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="sales" name="Gross Sales" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="refunds" name="Refunds" fill="#F43F5E" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Payment Method Mix"
            description="Share of collected revenue by payment method."
          />
          <CardBody>
            {nonZeroPieData.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">
                No completed payments yet.
              </p>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroPieData}
                      dataKey="total"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {nonZeroPieData.map((entry, idx) => (
                        <Cell
                          key={entry.method}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Billing Audit Log */}
      <Card>
        <CardHeader
          title="Billing &amp; Payment Audit Trail"
          description="Immutable log of POS order creations, discounts, invoices, payments, and refunds."
        />
        <CardBody className="overflow-x-auto">
          {recentAuditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No billing actions logged yet.</p>
          ) : (
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Details</th>
                  <th className="py-2.5 pl-4 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAuditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2.5 pr-4">
                      <Badge variant="slate">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {log.actorId?.fullName || 'System'} ({log.actorRole})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {JSON.stringify(log.details)}
                    </td>
                    <td className="py-2.5 pl-4 text-right text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
