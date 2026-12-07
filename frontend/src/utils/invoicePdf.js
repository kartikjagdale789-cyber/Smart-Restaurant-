import { jsPDF } from 'jspdf';
import { formatCurrency, formatDateTime } from './formatters';

export function downloadInvoicePdf(invoice, payments = []) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const rest = invoice.restaurantSnapshot || {};
  const currency = rest.currency || 'INR';
  let y = 48;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(rest.name || 'RestaurantOS', 40, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (rest.address) {
    doc.text(`${rest.address}, ${rest.city || ''}, ${rest.state || ''}`, 40, y);
    y += 14;
  }
  if (rest.phone || rest.email) {
    doc.text(`Phone: ${rest.phone || '-'} | Email: ${rest.email || '-'}`, 40, y);
    y += 14;
  }
  if (rest.gstNumber) {
    doc.text(`GSTIN: ${rest.gstNumber}`, 40, y);
    y += 14;
  }

  y += 10;
  doc.setDrawColor(200);
  doc.line(40, y, 555, y);
  y += 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`TAX INVOICE: ${invoice.invoiceNumber}`, 40, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Status: ${invoice.paymentStatus}`, 420, y);
  y += 16;

  doc.text(`Order #: ${invoice.orderNumber} | Table: ${invoice.tableNumber}`, 40, y);
  doc.text(`Date: ${formatDateTime(invoice.billedAt || invoice.createdAt)}`, 360, y);
  y += 16;

  if (invoice.customerName) {
    doc.text(`Guest: ${invoice.customerName}`, 40, y);
    y += 16;
  }

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.text('Item', 40, y);
  doc.text('Qty', 310, y);
  doc.text('Unit Price', 370, y);
  doc.text('Total', 480, y);
  y += 8;
  doc.line(40, y, 555, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  for (const item of invoice.items || []) {
    const label = `${item.name}${item.portionName ? ` (${item.portionName})` : ''}`;
    doc.text(label.slice(0, 48), 40, y);
    doc.text(String(item.quantity), 315, y);
    doc.text(formatCurrency(item.unitPrice, currency), 370, y);
    doc.text(formatCurrency(item.lineTotal, currency), 480, y);
    y += 16;
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
  }

  y += 6;
  doc.line(40, y, 555, y);
  y += 18;

  const summaryRows = [
    ['Subtotal', formatCurrency(invoice.subtotal, currency)],
  ];
  if (invoice.discount > 0) {
    summaryRows.push(['Discount', `-${formatCurrency(invoice.discount, currency)}`]);
  }
  if (invoice.taxEnabled) {
    summaryRows.push([
      `CGST (${invoice.cgstRate}%)`,
      formatCurrency(invoice.cgstAmount, currency),
    ]);
    summaryRows.push([
      `SGST (${invoice.sgstRate}%)`,
      formatCurrency(invoice.sgstAmount, currency),
    ]);
  }
  if (invoice.serviceChargeAmount > 0) {
    summaryRows.push([
      `Service Charge (${invoice.serviceChargeRate}%)`,
      formatCurrency(invoice.serviceChargeAmount, currency),
    ]);
  }
  if (invoice.roundingAdjustment !== 0) {
    summaryRows.push([
      'Rounding',
      formatCurrency(invoice.roundingAdjustment, currency),
    ]);
  }

  for (const [label, val] of summaryRows) {
    doc.text(label, 350, y);
    doc.text(val, 480, y);
    y += 15;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Grand Total', 350, y + 4);
  doc.text(formatCurrency(invoice.grandTotal, currency), 480, y + 4);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Amount Paid', 350, y);
  doc.text(formatCurrency(invoice.amountPaid, currency), 480, y);
  y += 15;
  doc.text('Remaining Balance', 350, y);
  doc.text(formatCurrency(invoice.remainingBalance, currency), 480, y);
  y += 15;

  if (invoice.refundedAmount > 0) {
    doc.text('Refunded Amount', 350, y);
    doc.text(formatCurrency(invoice.refundedAmount, currency), 480, y);
    y += 15;
  }

  if (payments.length > 0) {
    y += 12;
    doc.setFont('helvetica', 'bold');
    doc.text('Payment Receipts', 40, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    for (const p of payments) {
      doc.text(
        `${p.paymentReference} | ${p.method.toUpperCase()} | ${formatCurrency(
          p.amount,
          currency
        )} | ${p.status} | ${formatDateTime(p.paidAt)}`,
        40,
        y
      );
      y += 14;
    }
  }

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function printInvoiceHtml(invoice, payments = []) {
  const rest = invoice.restaurantSnapshot || {};
  const currency = rest.currency || 'INR';
  const win = window.open('', '_blank', 'width=440,height=740');
  if (!win) return;

  const itemsRows = (invoice.items || [])
    .map(
      (item) => `
      <tr>
        <td>${item.name} (${item.portionName})</td>
        <td style="text-align:center;">${item.quantity}</td>
        <td style="text-align:right;">${formatCurrency(item.unitPrice, currency)}</td>
        <td style="text-align:right;">${formatCurrency(item.lineTotal, currency)}</td>
      </tr>`
    )
    .join('');

  const paymentRows = payments
    .map(
      (p) =>
        `<div style="font-size:11px;color:#475569;">${p.paymentReference} · ${p.method.toUpperCase()} · ${formatCurrency(
          p.amount,
          currency
        )} (${p.status})</div>`
    )
    .join('');

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Invoice ${invoice.invoiceNumber}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 24px; }
          .box { max-width: 380px; margin: auto; }
          h1 { font-size: 18px; margin: 0 0 4px; }
          table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
          th, td { padding: 6px 0; border-bottom: 1px dashed #cbd5e1; }
          .row { display: flex; justify-content: space-between; font-size: 12px; margin: 4px 0; }
          .total { font-weight: 700; font-size: 15px; border-top: 2px solid #0f172a; padding-top: 8px; margin-top: 8px; }
        </style>
      </head>
      <body>
        <div class="box">
          <div style="text-align:center;margin-bottom:12px;">
            ${
              rest.logo
                ? `<img src="${rest.logo}" alt="${rest.name}" style="height:44px;border-radius:8px;margin-bottom:4px;" />`
                : ''
            }
            <h1>${rest.name || 'RestaurantOS'}</h1>
            <div style="font-size:11px;color:#475569;">${rest.address || ''} ${rest.city || ''}</div>
            ${rest.gstNumber ? `<div style="font-size:11px;">GSTIN: ${rest.gstNumber}</div>` : ''}
          </div>
          <hr/>
          <div class="row"><strong>${invoice.invoiceNumber}</strong><span>${invoice.paymentStatus}</span></div>
          <div class="row"><span>Order: ${invoice.orderNumber}</span><span>Table: ${invoice.tableNumber}</span></div>
          <div class="row"><span>Date: ${formatDateTime(invoice.billedAt || invoice.createdAt)}</span></div>
          <table>
            <thead><tr><th align="left">Item</th><th>Qty</th><th align="right">Rate</th><th align="right">Amt</th></tr></thead>
            <tbody>${itemsRows}</tbody>
          </table>
          <div class="row"><span>Subtotal</span><span>${formatCurrency(invoice.subtotal, currency)}</span></div>
          ${invoice.discount > 0 ? `<div class="row"><span>Discount</span><span>-${formatCurrency(invoice.discount, currency)}</span></div>` : ''}
          ${
            invoice.taxEnabled
              ? `<div class="row"><span>CGST (${invoice.cgstRate}%)</span><span>${formatCurrency(invoice.cgstAmount, currency)}</span></div>
                 <div class="row"><span>SGST (${invoice.sgstRate}%)</span><span>${formatCurrency(invoice.sgstAmount, currency)}</span></div>`
              : ''
          }
          ${
            invoice.serviceChargeAmount > 0
              ? `<div class="row"><span>Service Charge (${invoice.serviceChargeRate}%)</span><span>${formatCurrency(invoice.serviceChargeAmount, currency)}</span></div>`
              : ''
          }
          <div class="row total"><span>Grand Total</span><span>${formatCurrency(invoice.grandTotal, currency)}</span></div>
          <div class="row"><span>Paid</span><span>${formatCurrency(invoice.amountPaid, currency)}</span></div>
          <div class="row"><span>Balance</span><span>${formatCurrency(invoice.remainingBalance, currency)}</span></div>
          ${paymentRows ? `<div style="margin-top:12px;"><strong>Receipts:</strong>${paymentRows}</div>` : ''}
          <p style="text-align:center;font-size:11px;color:#64748b;margin-top:18px;">Thank you for dining with us!</p>
        </div>
        <script>window.onload = () => window.print();</script>
      </body>
    </html>
  `);
  win.document.close();
}
