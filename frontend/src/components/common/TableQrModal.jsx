import { useEffect, useState } from 'react';
import {
  Ban,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { tableService } from '../../services/tableService';
import { extractApiError } from '../../utils/formatters';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { PageLoader } from '../ui/Spinner';

export function TableQrModal({ isOpen, onClose, table, canManageQr = false, onChanged }) {
  const toast = useToast();
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    if (!isOpen || !table) return;
    let active = true;
    async function loadQr() {
      setLoading(true);
      try {
        const res = await tableService.getTableQr(table._id);
        if (active) setQrData(res);
      } catch (err) {
        if (active) toast.error(extractApiError(err, 'Failed to load QR code.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadQr();
    return () => {
      active = false;
    };
  }, [isOpen, table, toast]);

  const handleRegenerate = async () => {
    setActing(true);
    try {
      const res = await tableService.generateTableQr(table._id);
      setQrData(res);
      toast.success('Fresh QR token generated. Previous QR is now invalid.', 'QR Regenerated');
      onChanged?.();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to regenerate QR code.'));
    } finally {
      setActing(false);
    }
  };

  const handleRevoke = async () => {
    setActing(true);
    try {
      await tableService.revokeTableQr(table._id);
      setQrData({ table, qrRevoked: true, qrUrl: null, qrDataUrl: null });
      toast.info('Table QR code revoked and active sessions closed.', 'QR Revoked');
      onChanged?.();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to revoke QR code.'));
    } finally {
      setActing(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!qrData?.qrUrl) return;
    await navigator.clipboard.writeText(qrData.qrUrl);
    toast.success('Menu QR link copied to clipboard.');
  };

  const handleDownloadPng = () => {
    if (!qrData?.qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrData.qrDataUrl;
    link.download = `${qrData.restaurant?.slug || 'table'}-${table.tableNumber}-qr.png`;
    link.click();
  };

  const handlePrintSheet = () => {
    if (!qrData?.qrDataUrl) return;
    const win = window.open('', '_blank', 'width=480,height=680');
    if (!win) return;
    const restName = qrData.restaurant?.name || 'RestaurantOS';
    const logoHtml = qrData.restaurant?.logo
      ? `<img src="${qrData.restaurant.logo}" alt="${restName}" style="height:56px;width:56px;border-radius:12px;object-fit:cover;margin-bottom:8px;" />`
      : '';
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${restName} - Table ${table.tableNumber} QR</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 95vh; margin: 0; background: #fff; }
            .card { border: 2px solid #0f172a; border-radius: 20px; padding: 32px; text-align: center; width: 320px; }
            h1 { margin: 4px 0; font-size: 22px; color: #0f172a; }
            .table { display: inline-block; margin: 12px 0; padding: 6px 18px; border-radius: 999px; background: #4f46e5; color: #fff; font-weight: 700; font-size: 16px; }
            img.qr { width: 240px; height: 240px; margin: 12px auto; display: block; }
            p { color: #475569; font-size: 13px; margin: 8px 0 0; }
          </style>
        </head>
        <body>
          <div class="card">
            ${logoHtml}
            <h1>${restName}</h1>
            <div class="table">Table ${table.tableNumber}</div>
            <img class="qr" src="${qrData.qrDataUrl}" alt="Table QR Code" />
            <p><strong>Scan to Order</strong><br/>Browse our digital menu &amp; place your order from your phone.</p>
          </div>
          <script>window.onload = () => { window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Table ${table?.tableNumber || ''} — QR Code`}
      description="Cryptographically secured table QR link for contactless ordering."
      maxWidth="max-w-md"
    >
      {loading ? (
        <PageLoader label="Loading secure QR code..." />
      ) : qrData?.qrRevoked || !qrData?.qrDataUrl ? (
        <div className="space-y-4 text-center py-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <Ban className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-base font-semibold text-slate-900">QR Code Revoked</h4>
            <p className="mt-1 text-sm text-slate-500">
              Scanning the previous QR code is blocked. Generate a new QR token to resume ordering at this table.
            </p>
          </div>
          {canManageQr && (
            <Button onClick={handleRegenerate} loading={acting}>
              <QrCode className="h-4 w-4" />
              Generate New QR Code
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
            <p className="text-sm font-bold text-slate-900">{qrData.restaurant?.name}</p>
            <Badge variant="indigo" className="mt-1.5">
              Table {table?.tableNumber} · {table?.seatingCapacity} Seats
            </Badge>
            <img
              src={qrData.qrDataUrl}
              alt={`QR code for Table ${table?.tableNumber}`}
              className="my-4 h-52 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
            />
            <p className="max-w-xs truncate text-xs text-slate-500" title={qrData.qrUrl}>
              {qrData.qrUrl}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={handleDownloadPng}>
              <Download className="h-4 w-4" />
              Download PNG
            </Button>
            <Button variant="secondary" onClick={handlePrintSheet}>
              <Printer className="h-4 w-4" />
              Print Sheet
            </Button>
            <Button variant="secondary" onClick={handleCopyUrl}>
              <Copy className="h-4 w-4" />
              Copy Link
            </Button>
            <a
              href={qrData.qrUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-4 w-4" />
              Open Menu
            </a>
          </div>

          {canManageQr && (
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" size="sm" onClick={handleRegenerate} loading={acting}>
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate Token
              </Button>
              <Button variant="danger" size="sm" onClick={handleRevoke} loading={acting}>
                <Ban className="h-3.5 w-3.5" />
                Revoke QR
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
