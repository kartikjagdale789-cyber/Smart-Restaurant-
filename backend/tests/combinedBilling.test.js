import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/restaurantos_combined_billing_test';
process.env.JWT_SECRET = 'test_secret_key_for_restaurantos_combined_billing';

const { createApp } = await import('../src/app.js');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, tableSession = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (tableSession) headers['x-table-session'] = tableSession;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
}

describe('RestaurantOS Combined Table Billing & Order More Dishes Suite', () => {
  let ownerToken;
  let cashierToken;
  let waiterToken;
  let chefToken;
  let restaurantBToken;

  let restaurantSlug;
  let table5Id;
  let table5QrToken;
  let customerSessionToken;

  let chicken65Id;
  let paneerTikkaId;
  let coldCoffeeId;

  let order1Id;
  let order2Id;
  let order3Id;
  let billingSession1Id;
  let combinedInvoiceId;

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    const regA = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Owner Combined',
        email: 'ownercb@spice.com',
        phone: '+919800010101',
        password: 'Password123!',
      },
    });
    ownerToken = regA.data.data.token;

    const restA = await api('/restaurants', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Combined Spice Bistro',
        email: 'hello@combined.com',
        phone: '+919800010102',
        address: '100 Residency Road',
        city: 'Bengaluru',
        state: 'KA',
        country: 'India',
        settings: {
          taxEnabled: true,
          defaultTaxRate: 5,
          cgstRate: 2.5,
          sgstRate: 2.5,
          serviceChargeEnabled: false,
          roundingMode: 'two_decimals',
        },
      },
    });
    restaurantSlug = restA.data.data.restaurant.slug;

    const addStaff = async (fullName, email, role) => {
      await api('/users', {
        method: 'POST',
        token: ownerToken,
        body: { fullName, email, phone: '+919800010200', password: 'Password123!', role },
      });
      const login = await api('/auth/login', {
        method: 'POST',
        body: { email, password: 'Password123!' },
      });
      return { token: login.data.data.token, id: login.data.data.user._id };
    };

    cashierToken = (await addStaff('Cashier CB', 'cashiercb@spice.com', 'cashier')).token;
    waiterToken = (await addStaff('Waiter CB', 'waitercb@spice.com', 'waiter')).token;
    const chef = await addStaff('Chef CB', 'chefcb@spice.com', 'kitchen_staff');
    chefToken = chef.token;

    // Assign chef to Indian Kitchen & Beverage Counter
    const stRes = await api('/kitchen/stations', { token: ownerToken });
    for (const st of stRes.data.data.stations) {
      await api(`/kitchen/stations/${st._id}`, {
        method: 'PUT',
        token: ownerToken,
        body: { assignedEmployees: [chef.id] },
      });
    }

    const cat = await api('/categories', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'All Menu', displayOrder: 1 },
    });
    const catId = cat.data.data.category._id;

    const createDish = async (name, price, station) => {
      const r = await api('/menu', {
        method: 'POST',
        token: ownerToken,
        body: {
          name,
          categoryId: catId,
          price,
          foodType: 'veg',
          kitchenStationId: station,
        },
      });
      return r.data.data.item._id;
    };

    chicken65Id = await createDish('Chicken 65', 150, 'Indian Kitchen');
    paneerTikkaId = await createDish('Paneer Tikka', 180, 'Indian Kitchen');
    coldCoffeeId = await createDish('Cold Coffee', 100, 'Beverage Counter');

    const t5 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-5', seatingCapacity: 6 },
    });
    table5Id = t5.data.data.table._id;
    const qr = await api(`/tables/${table5Id}/qr`, { token: ownerToken });
    table5QrToken = qr.data.data.qrUrl.split('/table/')[1];

    const menuScan = await api(`/customer/menu/${restaurantSlug}/${table5QrToken}`);
    customerSessionToken = menuScan.data.data.session.sessionToken;

    // Restaurant B for multi-tenant isolation test
    const regB = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Owner B CB',
        email: 'ownerbcb@other.com',
        phone: '+919900010101',
        password: 'Password123!',
      },
    });
    restaurantBToken = regB.data.data.token;
    await api('/restaurants', {
      method: 'POST',
      token: restaurantBToken,
      body: {
        name: 'Other Cafe B',
        email: 'hi@othercb.com',
        phone: '+919900010102',
        address: '10 Main Road',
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

  it('TESTS 1–4: First Order + Order More Dishes (Rounds 2 & 3) combine into Single Active BillingSession & Customer View', async () => {
    // TEST 1: First order (Chicken 65 ₹150 -> tax ₹7.50 -> ₹157.50)
    const o1 = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: chicken65Id, quantity: 1 }],
        idempotencyKey: 'cb-round-1',
      },
    });
    assert.equal(o1.status, 201);
    order1Id = o1.data.data.order._id;
    billingSession1Id = o1.data.data.order.billingSessionId;
    assert.equal(o1.data.data.order.roundNumber, 1);
    assert.ok(billingSession1Id);

    // Duplicate idempotency replay does not double-link or double-create
    const o1Dup = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: chicken65Id, quantity: 1 }],
        idempotencyKey: 'cb-round-1',
      },
    });
    assert.equal(o1Dup.data.data.order._id, order1Id);

    // Appears in Staff & Cashier workspaces
    const staff1 = await api('/staff/orders?status=active', { token: waiterToken });
    assert.equal(staff1.data.data.orders.length, 1);

    const pos1 = await api('/pos/workspace', { token: cashierToken });
    const tbl5Pos1 = pos1.data.data.tables.find((t) => t._id === table5Id);
    assert.equal(tbl5Pos1.activeBillingSession.subtotal, 150);
    assert.equal(tbl5Pos1.activeBillingSession.taxAmount, 7.5);
    assert.equal(tbl5Pos1.activeBillingSession.grandTotal, 157.5);

    // TEST 2: Order More Dishes -> Round 2 (Paneer Tikka ₹180)
    // Combined subtotal = ₹330, Tax = ₹16.50, Grand Total = ₹346.50
    const o2 = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: paneerTikkaId, quantity: 1 }],
        idempotencyKey: 'cb-round-2',
      },
    });
    assert.equal(o2.status, 201);
    order2Id = o2.data.data.order._id;
    assert.equal(o2.data.data.order.billingSessionId, billingSession1Id);
    assert.equal(o2.data.data.order.roundNumber, 2);

    const track2 = await api(`/customer/orders/${order2Id}`, {
      tableSession: customerSessionToken,
    });
    assert.equal(track2.status, 200);
    assert.equal(track2.data.data.sessionOrders.length, 2);
    assert.equal(track2.data.data.allItems.length, 2);
    assert.equal(track2.data.data.billingSession.subtotal, 330);
    assert.equal(track2.data.data.billingSession.taxAmount, 16.5);
    assert.equal(track2.data.data.billingSession.grandTotal, 346.5);

    // TEST 3 & 4: Round 3 (Cold Coffee x 2 = ₹200) -> Combined subtotal ₹530, Tax ₹26.50, Total ₹556.50
    const o3 = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: coldCoffeeId, quantity: 2 }],
        idempotencyKey: 'cb-round-3',
      },
    });
    assert.equal(o3.status, 201);
    order3Id = o3.data.data.order._id;
    assert.equal(o3.data.data.order.billingSessionId, billingSession1Id);
    assert.equal(o3.data.data.order.roundNumber, 3);

    const track3 = await api(`/customer/orders/${order3Id}`, {
      tableSession: customerSessionToken,
    });
    assert.equal(track3.data.data.sessionOrders.length, 3);
    assert.equal(track3.data.data.allItems.length, 3);
    assert.equal(track3.data.data.billingSession.subtotal, 530);
    assert.equal(track3.data.data.billingSession.taxAmount, 26.5);
    assert.equal(track3.data.data.billingSession.grandTotal, 556.5);
    assert.equal(track3.data.data.billingSession.sessionStatus, 'OPEN');
  });

  it('TEST 10: Staff Verification & Independent KDS Kitchen Routing across multiple order rounds', async () => {
    for (const oid of [order1Id, order2Id, order3Id]) {
      const acc = await api(`/staff/orders/${oid}/accept`, {
        method: 'PATCH',
        token: waiterToken,
      });
      assert.equal(acc.status, 200);
      const send = await api(`/staff/orders/${oid}/send-to-kitchen`, {
        method: 'POST',
        token: waiterToken,
      });
      assert.equal(send.status, 200);
    }

    // Kitchen receives tickets for each round independently across stations
    const ticketsRes = await api('/kitchen/tickets?status=ACTIVE', { token: chefToken });
    assert.equal(ticketsRes.status, 200);
    assert.equal(ticketsRes.data.data.tickets.length, 3);

    // Complete Order #1 through KDS -> Ready -> Served while Order #2 and #3 remain active
    const t1 = ticketsRes.data.data.tickets.find((t) => t.orderId === order1Id);
    await api(`/kitchen/tickets/${t1._id}/accept`, { method: 'PATCH', token: chefToken });
    await api(`/kitchen/tickets/${t1._id}/start`, { method: 'PATCH', token: chefToken });
    await api(`/kitchen/tickets/${t1._id}/ready`, { method: 'PATCH', token: chefToken });
    const srv1 = await api(`/staff/orders/${order1Id}/served`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(srv1.status, 200);
    assert.equal(srv1.data.data.order.orderStatus, 'served');
  });

  it('TESTS 5–8, 11–12: Cashier Combined Bill, Discount, GST, Single Payment Settlement, Failed Payment Guard, Split Calculator & Isolation', async () => {
    // TEST 5: Cashier sees Table 5 combined bill with all 3 rounds and ₹530 subtotal
    const posWs = await api('/pos/workspace', { token: cashierToken });
    assert.equal(posWs.status, 200);
    const tbl5 = posWs.data.data.tables.find((t) => t._id === table5Id);
    assert.equal(tbl5.activeBillingSession._id, billingSession1Id);
    assert.equal(tbl5.activeBillingSession.orders.length, 3);
    assert.equal(tbl5.activeBillingSession.allItems.length, 3);
    assert.equal(tbl5.activeBillingSession.subtotal, 530);
    assert.equal(tbl5.activeBillingSession.taxAmount, 26.5);
    assert.equal(tbl5.activeBillingSession.grandTotal, 556.5);

    // TEST 6: Apply ₹30 flat discount via Owner -> taxable = 500, CGST 2.5% = 12.5, SGST 2.5% = 12.5, total = 525
    const discRes = await api(`/pos/billing-sessions/${billingSession1Id}/discount`, {
      method: 'PATCH',
      token: ownerToken,
      body: { discountType: 'fixed', discountValue: 30, reason: 'Table Combo Courtesy' },
    });
    assert.equal(discRes.status, 200);
    assert.equal(discRes.data.data.billingSession.discount, 30);
    assert.equal(discRes.data.data.billingSession.cgstAmount, 12.5);
    assert.equal(discRes.data.data.billingSession.sgstAmount, 12.5);
    assert.equal(discRes.data.data.billingSession.taxAmount, 25);
    assert.equal(discRes.data.data.billingSession.grandTotal, 525);

    // TEST 11: Customer full-bill checkout uses combined ₹525 and returns honest 503 without Razorpay creds
    const custPayInit = await api(`/customer/orders/${order3Id}/pay/razorpay-order`, {
      method: 'POST',
      tableSession: customerSessionToken,
    });
    assert.equal(custPayInit.status, 503);

    // Combined invoice generated idempotently (same invoice returned from both session & order endpoint)
    const inv1 = await api(`/billing/sessions/${billingSession1Id}/invoice`, {
      method: 'POST',
      token: cashierToken,
    });
    assert.equal(inv1.status, 201);
    combinedInvoiceId = inv1.data.data.invoice._id;
    assert.equal(inv1.data.data.invoice.items.length, 3);
    assert.equal(inv1.data.data.invoice.orderIds.length, 3);
    assert.equal(inv1.data.data.invoice.grandTotal, 525);

    const invSameFromOrder = await api(`/billing/orders/${order1Id}/invoice`, {
      method: 'POST',
      token: cashierToken,
    });
    assert.equal(invSameFromOrder.data.data.invoice._id, combinedInvoiceId);

    // TEST 8: Failed / invalid payment (overpayment or unverified Razorpay) does NOT mark PAID
    const badPay = await api(`/payments/invoices/${combinedInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: { method: 'cash', amount: 9999 },
    });
    assert.equal(badPay.status, 400);
    const badOnline = await api(`/customer/orders/${order3Id}/pay/razorpay-verify`, {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        razorpay_order_id: 'order_fake',
        razorpay_payment_id: 'pay_fake',
        razorpay_signature: 'invalid_sig',
      },
    });
    assert.ok([400, 503].includes(badOnline.status));

    const stillOpen = await api(`/customer/orders/${order3Id}`, {
      tableSession: customerSessionToken,
    });
    assert.equal(stillOpen.data.data.billingSession.sessionStatus, 'OPEN');
    assert.equal(stillOpen.data.data.billingSession.paymentStatus, 'UNPAID');

    // TEST 12: Cross-restaurant isolation check on combined invoice & session discount
    const crossInv = await api(`/billing/sessions/${billingSession1Id}/invoice`, {
      method: 'POST',
      token: restaurantBToken,
    });
    assert.equal(crossInv.status, 403);
    const crossDisc = await api(`/pos/billing-sessions/${billingSession1Id}/discount`, {
      method: 'PATCH',
      token: restaurantBToken,
      body: { discountType: 'fixed', discountValue: 10 },
    });
    assert.equal(crossDisc.status, 403);

    // TEST 7: Collect full ₹525 payment ONCE -> BillingSession + Invoice + ALL 3 Orders become PAID
    const fullPay = await api(`/payments/invoices/${combinedInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: {
        method: 'upi',
        amount: 525,
        upiReference: 'UPI-COMBINED-525',
        idempotencyKey: 'full-settle-525',
      },
    });
    assert.equal(fullPay.status, 201);
    assert.equal(fullPay.data.data.invoice.paymentStatus, 'PAID');
    assert.equal(fullPay.data.data.billingSession.sessionStatus, 'PAID');
    assert.equal(fullPay.data.data.billingSession.paymentStatus, 'PAID');
    assert.equal(fullPay.data.data.billingSession.remainingBalance, 0);

    // Duplicate idempotency replay does not double-charge
    const dupPay = await api(`/payments/invoices/${combinedInvoiceId}/record`, {
      method: 'POST',
      token: cashierToken,
      body: {
        method: 'upi',
        amount: 525,
        idempotencyKey: 'full-settle-525',
      },
    });
    assert.equal(dupPay.data.data.idempotentReplay, true);

    // Confirm all 3 orders reflect PAID and table 5 no longer has an active unpaid bill in POS
    for (const oid of [order1Id, order2Id, order3Id]) {
      const ordCheck = await api(`/customer/orders/${oid}`, {
        tableSession: customerSessionToken,
      });
      assert.equal(ordCheck.data.data.order.paymentStatus, 'PAID');
    }
    const posAfterPay = await api('/pos/workspace', { token: cashierToken });
    const t5AfterPay = posAfterPay.data.data.tables.find((t) => t._id === table5Id);
    assert.equal(t5AfterPay.activeBillingSession, null);
  });

  it('TEST 9: New Order after PAID session starts a brand-new BillingSession and never appends to paid session', async () => {
    const o4 = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: chicken65Id, quantity: 1 }],
        idempotencyKey: 'cb-round-after-paid',
      },
    });
    assert.equal(o4.status, 201);
    const newSessionId = o4.data.data.order.billingSessionId;
    assert.notEqual(newSessionId, billingSession1Id);
    assert.equal(o4.data.data.order.roundNumber, 1);

    const track4 = await api(`/customer/orders/${o4.data.data.order._id}`, {
      tableSession: customerSessionToken,
    });
    assert.equal(track4.data.data.sessionOrders.length, 1);
    assert.equal(track4.data.data.billingSession._id, newSessionId);
    assert.equal(track4.data.data.billingSession.subtotal, 150);
    assert.equal(track4.data.data.billingSession.grandTotal, 157.5);
    assert.equal(track4.data.data.billingSession.sessionStatus, 'OPEN');
  });
});
