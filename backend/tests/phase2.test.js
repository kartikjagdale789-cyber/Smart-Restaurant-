import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/restaurantos_phase2_test';
process.env.JWT_SECRET = 'test_secret_key_for_restaurantos_phase2_verification';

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

describe('RestaurantOS Phase 2 Backend Integration Suite', () => {
  let ownerToken;
  let restaurantSlug;
  let categoryId;
  let paneerTikkaId;
  let unavailableDishId;
  let offerId;
  let table1Id;
  let table2Id;
  let table1QrToken;
  let table2QrToken;
  let table1SessionToken;
  let table2SessionToken;
  let table1OrderId;

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    // Register owner & create restaurant
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Vikramaditya Rao',
        email: 'vikram@royaltandoor.com',
        phone: '+919800112233',
        password: 'Password123!',
      },
    });
    ownerToken = reg.data.data.token;

    const rest = await api('/restaurants', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Royal Tandoor Kitchen',
        email: 'hello@royaltandoor.com',
        phone: '+919800112234',
        address: '101 Residency Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        currency: 'INR',
        settings: { taxEnabled: true, defaultTaxRate: 5 },
      },
    });
    restaurantSlug = rest.data.data.restaurant.slug;
    assert.ok(restaurantSlug);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('1. Admin creates food categories and blocks duplicate names', async () => {
    const catRes = await api('/categories', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Starters',
        description: 'Tandoori & crispy appetizers',
        displayOrder: 1,
        isActive: true,
      },
    });
    assert.equal(catRes.status, 201);
    categoryId = catRes.data.data.category._id;

    const dupRes = await api('/categories', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'starters', displayOrder: 2 },
    });
    assert.equal(dupRes.status, 409);
  });

  it('2, 3, 4. Admin adds food items with portions, allergens, spice levels & customizations', async () => {
    const itemRes = await api('/menu', {
      method: 'POST',
      token: ownerToken,
      body: {
        categoryId,
        name: 'Paneer Tikka',
        shortDescription: 'Char-grilled cottage cheese cubes marinated in yogurt spices',
        description: 'Served hot with mint chutney and pickled onions.',
        price: 249,
        foodType: 'veg',
        ingredients: ['Paneer', 'Curd', 'Capsicum', 'Kashmiri Chili'],
        allergens: ['Milk / Dairy'],
        allergenVerified: true,
        spiceLevel: 'Medium',
        spiceLevels: ['Mild', 'Medium', 'Spicy'],
        portionSizes: [
          { name: 'Half', price: 149, isDefault: false },
          { name: 'Full', price: 249, isDefault: true },
        ],
        customizationGroups: [
          {
            name: 'Choose Spice Level',
            required: true,
            minSelections: 1,
            maxSelections: 1,
            options: [
              { label: 'Mild', additionalPrice: 0 },
              { label: 'Medium', additionalPrice: 0 },
              { label: 'Spicy', additionalPrice: 0 },
            ],
          },
          {
            name: 'Choose Extras',
            required: false,
            minSelections: 0,
            maxSelections: 2,
            options: [
              { label: 'Extra Cheese', additionalPrice: 30 },
              { label: 'Extra Paneer', additionalPrice: 50 },
            ],
          },
        ],
        preparationTime: 18,
        kitchenStationId: 'Indian Kitchen',
        isFeatured: true,
        isBestseller: true,
      },
    });
    assert.equal(itemRes.status, 201);
    paneerTikkaId = itemRes.data.data.item._id;

    // Add an unavailable dish for negative order testing
    const unavailRes = await api('/menu', {
      method: 'POST',
      token: ownerToken,
      body: {
        categoryId,
        name: 'Truffle Mushroom Soup',
        price: 299,
        foodType: 'veg',
        availability: { status: 'unavailable', isAvailable: false },
      },
    });
    assert.equal(unavailRes.status, 201);
    unavailableDishId = unavailRes.data.data.item._id;
  });

  it('5. Admin creates a discount offer', async () => {
    const startDate = new Date(Date.now() - 86400000).toISOString();
    const endDate = new Date(Date.now() + 7 * 86400000).toISOString();

    const offerRes = await api('/offers', {
      method: 'POST',
      token: ownerToken,
      body: {
        title: '10% Off Starters',
        description: 'Save 10% on orders above ₹200',
        offerType: 'percentage',
        discountValue: 10,
        minimumOrderValue: 200,
        startDate,
        endDate,
        isActive: true,
      },
    });
    assert.equal(offerRes.status, 201);
    offerId = offerRes.data.data.offer._id;
  });

  it('6 & 7. Admin creates tables and system generates/revokes unique QR codes', async () => {
    const t1 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-1', seatingCapacity: 4, section: 'Main Hall' },
    });
    assert.equal(t1.status, 201);
    table1Id = t1.data.data.table._id;
    // Raw hash/token must never leak in list/create responses
    assert.equal(t1.data.data.table.qrTokenHash, undefined);

    const t2 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-2', seatingCapacity: 2, section: 'Patio' },
    });
    assert.equal(t2.status, 201);
    table2Id = t2.data.data.table._id;

    const qr1 = await api(`/tables/${table1Id}/qr`, { token: ownerToken });
    assert.equal(qr1.status, 200);
    assert.ok(qr1.data.data.qrDataUrl.startsWith('data:image/png;base64,'));
    table1QrToken = qr1.data.data.qrUrl.split('/table/')[1];

    const qr2 = await api(`/tables/${table2Id}/qr`, { token: ownerToken });
    table2QrToken = qr2.data.data.qrUrl.split('/table/')[1];
    assert.notEqual(table1QrToken, table2QrToken);

    // Revoke and regenerate Table 1 QR, verify old token is rejected
    const revokeRes = await api(`/tables/${table1Id}/revoke-qr`, {
      method: 'POST',
      token: ownerToken,
    });
    assert.equal(revokeRes.status, 200);

    const oldQrScan = await api(`/customer/menu/${restaurantSlug}/${table1QrToken}`);
    assert.equal(oldQrScan.status, 403);

    const regenRes = await api(`/tables/${table1Id}/generate-qr`, {
      method: 'POST',
      token: ownerToken,
    });
    assert.equal(regenRes.status, 200);
    table1QrToken = regenRes.data.data.qrUrl.split('/table/')[1];
  });

  it('8 & 9. Customer scans QR, receives digital menu & TableSession, and validates customized cart', async () => {
    const menuRes = await api(`/customer/menu/${restaurantSlug}/${table1QrToken}`);
    assert.equal(menuRes.status, 200);
    assert.equal(menuRes.data.data.restaurant.name, 'Royal Tandoor Kitchen');
    assert.equal(menuRes.data.data.table.tableNumber, 'T-1');
    assert.ok(menuRes.data.data.session.sessionToken);
    table1SessionToken = menuRes.data.data.session.sessionToken;

    // Validate cart with Full (249) + Extra Cheese (30) * qty 2 = 558 subtotal, 10% offer = 55.80 discount
    // Taxable = 502.20, 5% tax = 25.11, Total = 527.31
    const cartRes = await api('/customer/cart/validate', {
      method: 'POST',
      tableSession: table1SessionToken,
      body: {
        restaurantSlug,
        qrToken: table1QrToken,
        offerId,
        items: [
          {
            menuItemId: paneerTikkaId,
            portionName: 'Full',
            quantity: 2,
            customizations: [
              { groupName: 'Choose Spice Level', selectedLabels: ['Spicy'] },
              { groupName: 'Choose Extras', selectedLabels: ['Extra Cheese'] },
            ],
            // Attempt client-side price tampering (ignored by validator/service)
            unitPrice: 1,
          },
        ],
      },
    });
    assert.equal(cartRes.status, 200);
    assert.equal(cartRes.data.data.subtotal, 558);
    assert.equal(cartRes.data.data.discount, 55.8);
    assert.equal(cartRes.data.data.tax, 25.11);
    assert.equal(cartRes.data.data.totalAmount, 527.31);
  });

  it('10, 11, 12, 14. Submits order as Pending Staff Approval, blocks price tampering & unavailable dishes', async () => {
    // Unavailable item must be rejected
    const unavailOrder = await api('/customer/orders', {
      method: 'POST',
      tableSession: table1SessionToken,
      body: {
        restaurantSlug,
        qrToken: table1QrToken,
        items: [{ menuItemId: unavailableDishId, quantity: 1 }],
      },
    });
    assert.equal(unavailOrder.status, 400);

    // Valid customized order + idempotency key
    const idemKey = 'checkout-idem-001';
    const orderRes = await api('/customer/orders', {
      method: 'POST',
      tableSession: table1SessionToken,
      body: {
        restaurantSlug,
        qrToken: table1QrToken,
        offerId,
        idempotencyKey: idemKey,
        specialInstructions: 'Serve starters together',
        items: [
          {
            menuItemId: paneerTikkaId,
            portionName: 'Half', // 149
            quantity: 2, // + Extra Paneer 50 => 199 * 2 = 398
            customizations: [
              { groupName: 'Choose Spice Level', selectedLabels: ['Medium'] },
              { groupName: 'Choose Extras', selectedLabels: ['Extra Paneer'] },
            ],
          },
        ],
      },
    });
    assert.equal(orderRes.status, 201);
    const order = orderRes.data.data.order;
    table1OrderId = order._id;
    assert.equal(order.orderStatus, 'pending_verification');
    assert.equal(order.paymentStatus, 'unpaid');
    assert.equal(order.subtotal, 398);
    assert.equal(order.tableNumber, 'T-1');

    // Duplicate submission with same idempotencyKey returns exact same order without creating another
    const dupOrderRes = await api('/customer/orders', {
      method: 'POST',
      tableSession: table1SessionToken,
      body: {
        restaurantSlug,
        qrToken: table1QrToken,
        offerId,
        idempotencyKey: idemKey,
        items: [{ menuItemId: paneerTikkaId, portionName: 'Half', quantity: 2 }],
      },
    });
    assert.equal(dupOrderRes.status, 201);
    assert.equal(dupOrderRes.data.data.order._id, table1OrderId);

    // Menu price change must NOT alter historical order snapshot
    await api(`/menu/${paneerTikkaId}`, {
      method: 'PUT',
      token: ownerToken,
      body: {
        portionSizes: [
          { name: 'Half', price: 999, isDefault: false },
          { name: 'Full', price: 1299, isDefault: true },
        ],
      },
    });

    const fetchedOrder = await api(`/customer/orders/${table1OrderId}`, {
      tableSession: table1SessionToken,
    });
    assert.equal(fetchedOrder.status, 200);
    assert.equal(fetchedOrder.data.data.order.subtotal, 398);
  });

  it('15 & 16. Prevents cross-table order access and blocks deleting table with active order', async () => {
    const scanT2 = await api(`/customer/menu/${restaurantSlug}/${table2QrToken}`);
    table2SessionToken = scanT2.data.data.session.sessionToken;

    // Table 2 cannot read Table 1's order
    const crossRead = await api(`/customer/orders/${table1OrderId}`, {
      tableSession: table2SessionToken,
    });
    assert.equal(crossRead.status, 403);

    // Table 2 cannot submit an order using Table 1's session token
    const crossSubmit = await api('/customer/orders', {
      method: 'POST',
      tableSession: table1SessionToken,
      body: {
        restaurantSlug,
        qrToken: table2QrToken,
        items: [{ menuItemId: paneerTikkaId, portionName: 'Full', quantity: 1 }],
      },
    });
    assert.equal(crossSubmit.status, 403);

    // Table 1 cannot be deleted while order is active
    const delTable1 = await api(`/tables/${table1Id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(delTable1.status, 400);
  });
});
