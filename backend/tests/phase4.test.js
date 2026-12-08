import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/restaurantos_phase4_test';
process.env.JWT_SECRET = 'test_secret_key_for_restaurantos_phase4_verification';

const { createApp } = await import('../src/app.js');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, tableSession = null, headers = {}, body = null } = {}) {
  const reqHeaders = { 'Content-Type': 'application/json', ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (tableSession) reqHeaders['x-table-session'] = tableSession;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
}

describe('RestaurantOS Phase 4 POS, Billing, Payments, Refunds & Reports Suite', () => {
  let ownerToken;
  let managerToken;
  let cashierToken;
  let waiterToken;
  let kitchenToken;
  let restaurantBToken;

  let restaurantAId;
  let restaurantSlug;
  let table1Id;
  let table1QrToken;
  let customerSessionToken;

  let paneerId;
  let naanId;
  let lassiId;

  let qrOrderId;
  let qrInvoiceId;
  let walkInOrderId;
  let walkInInvoiceId;
  let firstCashPaymentId;

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    // 1. Register Owner A & create Restaurant A with custom GST (CGST 2.5% + SGST 2.5%) & 5% Service Charge
    const regA = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Meera Iyer',
        email: 'meera@dakshin.com',
        phone: '+919844556677',
        password: 'Password123!',
      },
    });
    ownerToken = regA.data.data.token;

    const restA = await api('/restaurants', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Dakshin Spice',
        email: 'billing@dakshin.com',
        phone: '+919844556678',
        address: '12 Church Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        gstNumber: '29AABCU9603R1ZM',
        currency: 'INR',
        settings: {
          taxEnabled: true,
          defaultTaxRate: 5,
          cgstRate: 2.5,
          sgstRate: 2.5,
          serviceChargeEnabled: true,
          serviceChargeRate: 5,
          roundingMode: 'two_decimals',
          invoicePrefix: 'DSK',
        },
      },
    });
    restaurantAId = restA.data.data.restaurant._id;
    restaurantSlug = restA.data.data.restaurant.slug;

    // 2. Create Manager, Cashier, Waiter, Kitchen Staff
    const makeStaff = async (fullName, email, role) => {
      await api('/users', {
        method: 'POST',
        token: ownerToken,
        body: { fullName, email, phone: '+919844550000', password: 'Password123!', role },
      });
      const login = await api('/auth/login', {
        method: 'POST',
        body: { email, password: 'Password123!' },
      });
      return login.data.data.token;
    };

    managerToken = await makeStaff('Dev Manager', 'dev@dakshin.com', 'manager');
    cashierToken = await makeStaff('Neha Cashier', 'neha@dakshin.com', 'cashier');
    waiterToken = await makeStaff('Raj Waiter', 'raj@dakshin.com', 'waiter');
    kitchenToken = await makeStaff('Chef Sam', 'sam@dakshin.com', 'kitchen_staff');

    // 3. Create Category & Dishes
    const cat = await api('/categories', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'Main Course', displayOrder: 1 },
    });
    const categoryId = cat.data.data.category._id;

    const addDish = async (name, price) => {
      const r = await api('/menu', {
        method: 'POST',
        token: ownerToken,
        body: { categoryId, name, price, foodType: 'veg' },
      });
      return r.data.data.item._id;
    };
    paneerId = await addDish('Paneer Butter Masala', 300);
    naanId = await addDish('Butter Naan', 60);
    lassiId = await addDish('Sweet Lassi', 100);

    // 4. Create Table 1 + QR + Place QR Order
    const t1 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-1', seatingCapacity: 4 },
    });
    table1Id = t1.data.data.table._id;
    const qrRes = await api(`/tables/${table1Id}/qr`, { token: ownerToken });
    table1QrToken = qrRes.data.data.qrUrl.split('/table/')[1];

    const menuScan = await api(`/customer/menu/${restaurantSlug}/${table1QrToken}`);
    customerSessionToken = menuScan.data.data.session.sessionToken;

    const qrOrd = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table1QrToken,
        customerName: 'Aditi Rao',
        items: [{ menuItemId: paneerId, quantity: 1 }],
      },
    });
    qrOrderId = qrOrd.data.data.order._id;

    // 5. Register Restaurant B for tenant isolation tests
    const regB = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Owner B',
        email: 'ownerb@other.com',
        phone: '+919911223344',
        password: 'Password123!',
      },
    });
    restaurantBToken = regB.data.data.token;
    await api('/restaurants', {
      method: 'POST',
      token: restaurantBToken,
      body: {
        name: 'Other Place',
        email: 'hi@other.com',
        phone: '+919911223345',
        address: '99 High Street',
        city: 'Pune',
        state: 'MH',
        country: 'India',
      },
    });
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('1-4. POS workspace, item modification, discount permissions, and GST/service-charge Invoice generation', async () => {
    // 1. Open existing QR order in POS as Cashier
    const ws = await api('/pos/workspace', { token: cashierToken });
    assert.equal(ws.status, 200);
    assert.equal(ws.data.data.openOrders.length, 1);
    assert.equal(ws.data.data.openOrders[0]._id, qrOrderId);

    // 2. Add Butter Naan (2 x 60 = 120) to existing order -> Subtotal = 300 + 120 = 420
    const upd = await api(`/pos/orders/${qrOrderId}/items`, {
      method: 'PUT',
      token: cashierToken,
      body: {
        items: [
          { menuItemId: paneerId, quantity: 1 },
          { menuItemId: naanId, quantity: 2 },
        ],
      },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.data.order.subtotal, 420);

    // 3. Cashier CANNOT apply manual discount (403); Manager CAN apply discount
    const cashierDisc = await api(`/pos/orders/${qrOrderId}/discount`, {
      method: 'PATCH',
      token: cashierToken,
      body: { discountType: 'fixed', discountValue: 20, reason: 'Loyalty' },
    });
    assert.equal(cashierDisc.status, 403);

    const mgrDisc = await api(`/pos/orders/${qrOrderId}/discount`, {
      method: 'PATCH',
      token: managerToken,
      body: { discountType: 'fixed', discountValue: 20, reason: 'Manager Courtesy' },
    });
    assert.equal(mgrDisc.status, 200);
    // Taxable = 420 - 20 = 400; CGST 2.5% = 10, SGST 2.5% = 10 (Tax = 20); Service Charge 5% = 20 -> Grand Total = 440
    assert.equal(mgrDisc.data.data.order.discount, 20);
    assert.equal(mgrDisc.data.data.order.tax, 20);
    assert.equal(mgrDisc.data.data.order.serviceCharge, 20);
    assert.equal(mgrDisc.data.data.order.totalAmount, 440);

    // 4. Generate Invoice & confirm idempotency (no duplicate invoice)
    const invRes = await api(`/billing/orders/${qrOrderId}/invoice`, {
      method: 'POST',
      token: cashierToken,
    });
    assert.equal(invRes.status, 201);
    const inv = invRes.data.data.invoice;
    qrInvoiceId = inv._id;
    assert.ok(inv.invoiceNumber.startsWith('DSK-'));
    assert.equal(inv.cgstAmount, 10);
    assert.equal(inv.sgstAmount, 10);
    assert.equal(inv.serviceChargeAmount, 20);
    assert.equal(inv.grandTotal, 440);
    assert.equal(inv.remainingBalance, 440);
    assert.equal(inv.paymentStatus, 'UNPAID');

    const dupInvRes = await api(`/billing/orders/${qrOrderId}/invoice`, {
      method: 'POST',
      token: cashierToken,
    });
    assert.equal(dupInvRes.data.data.invoice._id, qrInvoiceId);

    // Changing menu price & restaurant tax settings later must NOT alter the generated invoice
    await api(`/menu/${paneerId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { price: 999 },
    });
    await api(`/restaurants/${restaurantAId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { settings: { cgstRate: 9, sgstRate: 9 } },
    });
    const refetchInv = await api(`/billing/invoices/${qrInvoiceId}`, { token: cashierToken });
    assert.equal(refetchInv.data.data.invoice.grandTotal, 440);
    assert.equal(refetchInv.data.data.invoice.cgstAmount, 10);

    // Restore restaurant tax rates to 2.5 + 2.5
    await api(`/restaurants/${restaurantAId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { settings: { cgstRate: 2.5, sgstRate: 2.5 } },
    });
  });

  it('5-9. Partial Cash, UPI, Split Payment, Overpayment Rejection & Idempotency', async () => {
    // 5. Partial Cash payment of 200 out of 440
    const idemCash = 'pay-cash-001';
    const cashPay = await api(`/payments/invoices/${qrInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: { method: 'cash', amount: 200, idempotencyKey: idemCash },
    });
    assert.equal(cashPay.status, 201);
    assert.equal(cashPay.data.data.invoice.paymentStatus, 'PARTIALLY_PAID');
    assert.equal(cashPay.data.data.invoice.amountPaid, 200);
    assert.equal(cashPay.data.data.invoice.remainingBalance, 240);
    firstCashPaymentId = cashPay.data.data.payments[0]._id;

    // Duplicate idempotencyKey must NOT charge twice
    const dupCash = await api(`/payments/invoices/${qrInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: { method: 'cash', amount: 200, idempotencyKey: idemCash },
    });
    assert.equal(dupCash.status, 200);
    assert.equal(dupCash.data.data.idempotentReplay, true);
    assert.equal(dupCash.data.data.invoice.amountPaid, 200);

    // Excessive payment (300 > 240 remaining) must be rejected
    const overPay = await api(`/payments/invoices/${qrInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: { method: 'upi', amount: 300 },
    });
    assert.equal(overPay.status, 400);

    // 6. UPI payment for remaining 240
    const upiPay = await api(`/payments/invoices/${qrInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: { method: 'upi', amount: 240, upiReference: 'UTR123456789' },
    });
    assert.equal(upiPay.status, 201);
    assert.equal(upiPay.data.data.invoice.paymentStatus, 'PAID');
    assert.equal(upiPay.data.data.invoice.remainingBalance, 0);

    // 7. Walk-in POS order + Split Payment (Cash + UPI)
    const walkIn = await api('/pos/orders', {
      method: 'POST',
      token: cashierToken,
      body: {
        customerName: 'Walk-in Guest',
        items: [{ menuItemId: lassiId, quantity: 2 }], // 2 x 100 = 200; + 5% tax (10) + 5% sc (10) = 220
      },
    });
    assert.equal(walkIn.status, 201);
    walkInOrderId = walkIn.data.data.order._id;
    assert.equal(walkIn.data.data.order.tableNumber, 'Walk-In');
    assert.equal(walkIn.data.data.order.totalAmount, 220);

    const walkInv = await api(`/billing/orders/${walkInOrderId}/invoice`, {
      method: 'POST',
      token: cashierToken,
    });
    walkInInvoiceId = walkInv.data.data.invoice._id;

    const splitPay = await api(`/payments/invoices/${walkInInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: {
        payments: [
          { method: 'cash', amount: 120 },
          { method: 'upi', amount: 100, upiReference: 'UPI-SPLIT-01' },
        ],
      },
    });
    assert.equal(splitPay.status, 201);
    assert.equal(splitPay.data.data.payments.length, 2);
    assert.equal(splitPay.data.data.invoice.paymentStatus, 'PAID');
    assert.equal(splitPay.data.data.invoice.remainingBalance, 0);

    // Razorpay unconfigured check (must return 503 honestly, never fake payment)
    const rpCheck = await api(`/payments/invoices/${walkInInvoiceId}/razorpay/order`, {
      method: 'POST',
      token: cashierToken,
    });
    assert.equal(rpCheck.status, 503);

    // Webhook signature rejection when secret is set dynamically
    process.env.RAZORPAY_WEBHOOK_SECRET = 'wh_secret_test';
    // (env object read at startup; test invalid signature on verify endpoint via 503 when unconfigured)
    const rpVerify = await api('/payments/razorpay/verify', {
      method: 'POST',
      token: cashierToken,
      body: {
        invoiceId: walkInInvoiceId,
        razorpay_order_id: 'order_123',
        razorpay_payment_id: 'pay_123',
        razorpay_signature: crypto.randomBytes(16).toString('hex'),
      },
    });
    assert.equal(rpVerify.status, 503);
  });

  it('10-14. Refunds, excessive refund guard, RBAC permissions, sales report & multi-tenant isolation', async () => {
    // Cashier cannot process refund (403)
    const cashierRefund = await api(`/refunds/payments/${firstCashPaymentId}`, {
      method: 'POST',
      token: cashierToken,
      body: { amount: 50, reason: 'Customer complaint' },
    });
    assert.equal(cashierRefund.status, 403);

    // Excessive refund (250 > 200 payment amount) rejected
    const overRefund = await api(`/refunds/payments/${firstCashPaymentId}`, {
      method: 'POST',
      token: managerToken,
      body: { amount: 250, reason: 'Too much' },
    });
    assert.equal(overRefund.status, 400);

    // Valid partial refund of 100 on the 200 cash payment
    const validRefund = await api(`/refunds/payments/${firstCashPaymentId}`, {
      method: 'POST',
      token: managerToken,
      body: { amount: 100, reason: 'Overcharged item adjustment' },
    });
    assert.equal(validRefund.status, 201);
    assert.equal(validRefund.data.data.refund.refundType, 'partial');
    assert.equal(validRefund.data.data.invoice.paymentStatus, 'PARTIALLY_REFUNDED');
    assert.equal(validRefund.data.data.invoice.refundedAmount, 100);

    // Kitchen Staff & Waiter have ZERO access to POS, billing, payments, refunds, or sales reports
    for (const restrictedToken of [kitchenToken, waiterToken]) {
      const rPos = await api('/pos/workspace', { token: restrictedToken });
      assert.equal(rPos.status, 403);
      const rInv = await api('/billing/invoices', { token: restrictedToken });
      assert.equal(rInv.status, 403);
      const rPay = await api('/payments', { token: restrictedToken });
      assert.equal(rPay.status, 403);
      const rRep = await api('/reports/sales', { token: restrictedToken });
      assert.equal(rRep.status, 403);
    }

    // Cashier cannot access Owner/Manager Sales Reports
    const cashierReport = await api('/reports/sales', { token: cashierToken });
    assert.equal(cashierReport.status, 403);

    // Owner gets live aggregated Sales Report: Cash 200 + 120 = 320, UPI 240 + 100 = 340, Total = 660, Refunds = 100, Net = 560
    const reportRes = await api('/reports/sales', { token: ownerToken });
    assert.equal(reportRes.status, 200);
    const kpis = reportRes.data.data.kpis;
    assert.equal(kpis.todaySales, 660);
    assert.equal(kpis.cashTotal, 320);
    assert.equal(kpis.upiTotal, 340);
    assert.equal(kpis.totalRefunds, 100);
    assert.equal(kpis.netSales, 560);
    assert.ok(reportRes.data.data.dailyBreakdown.length >= 1);
    assert.ok(reportRes.data.data.recentAuditLogs.length >= 4);

    // Restaurant B isolation: cannot read Restaurant A invoices, payments, refunds, or sales
    const crossInv = await api(`/billing/invoices/${qrInvoiceId}`, { token: restaurantBToken });
    assert.equal(crossInv.status, 403);

    const crossList = await api('/billing/invoices', { token: restaurantBToken });
    assert.equal(crossList.status, 200);
    assert.equal(crossList.data.data.invoices.length, 0);

    const crossRep = await api('/reports/sales', { token: restaurantBToken });
    assert.equal(crossRep.status, 200);
    assert.equal(crossRep.data.data.kpis.todaySales, 0);
  });

  it('13. Customer Full-Bill Checkout: session ownership, single full-bill flow & honest 503 without Razorpay keys', async () => {
    // Missing session header must be rejected
    const missingSess = await api(`/customer/orders/${qrOrderId}/pay/razorpay-order`, {
      method: 'POST',
    });
    assert.ok([401, 403].includes(missingSess.status));

    // Create a second table & session to verify cross-table session isolation (403)
    const t2 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-2', seatingCapacity: 2 },
    });
    const t2Qr = await api(`/tables/${t2.data.data.table._id}/qr`, { token: ownerToken });
    const t2QrToken = t2Qr.data.data.qrUrl.split('/table/')[1];
    const t2MenuScan = await api(`/customer/menu/${restaurantSlug}/${t2QrToken}`);
    const otherTableSession = t2MenuScan.data.data.session.sessionToken;

    // Place a fresh unpaid customer QR order on Table 1
    const freshOrdRes = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table1QrToken,
        customerName: 'Split Bill Customer',
        items: [{ menuItemId: lassiId, quantity: 4 }],
      },
    });
    assert.equal(freshOrdRes.status, 201);
    const freshOrderId = freshOrdRes.data.data.order._id;

    // Another table's session cannot initiate payment on Table 1's order
    const wrongSessRes = await api(`/customer/orders/${freshOrderId}/pay/razorpay-order`, {
      method: 'POST',
      tableSession: otherTableSession,
    });
    assert.equal(wrongSessRes.status, 403);

    // Valid session gets honest 503 when Razorpay credentials are missing (never fakes PAID)
    const payOrderRes = await api(`/customer/orders/${freshOrderId}/pay/razorpay-order`, {
      method: 'POST',
      tableSession: customerSessionToken,
    });
    assert.equal(payOrderRes.status, 503);

    // Verify order remains strictly unpaid and unmodified
    const orderCheck = await api(`/customer/orders/${freshOrderId}`, {
      tableSession: customerSessionToken,
    });
    assert.equal(orderCheck.status, 200);
    assert.equal(orderCheck.data.data.order.paymentStatus, 'unpaid');
  });
});
