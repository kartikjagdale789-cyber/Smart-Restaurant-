import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/restaurantos_phase5_test';
process.env.JWT_SECRET = 'test_secret_key_for_restaurantos_phase5_verification';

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

describe('RestaurantOS Phase 5 Management Suite (Inventory, Recipes, Auto-Deduction, Suppliers, Employees, Reservations)', () => {
  let ownerToken;
  let managerToken;
  let invMgrToken;
  let waiterToken;
  let cashierToken;
  let kitchenToken;
  let restaurantBToken;

  let waiterId;
  let kitchenUserId;
  let restaurantAId;
  let restaurantSlug;
  let categoryId;
  let paneerTikkaId;
  let paneerCurryId;
  let unconfiguredDishId;
  let table1Id;
  let table2Id;
  let table1QrToken;
  let customerSessionToken;
  let stationId;

  let paneerIngId;
  let curdIngId;
  let spiceIngId;
  let oilIngId;
  let supplierId;
  let recipeTikkaId;
  let reservationId;

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    // Register Owner A + Restaurant A
    const regA = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Owner Phase5',
        email: 'owner5@spice.com',
        phone: '+919800000101',
        password: 'Password123!',
      },
    });
    ownerToken = regA.data.data.token;

    const restA = await api('/restaurants', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Spice Kitchen Five',
        email: 'hello@spice5.com',
        phone: '+919800000102',
        address: '42 MG Road',
        city: 'Bengaluru',
        state: 'KA',
        country: 'India',
        settings: { timezone: 'Asia/Kolkata', lowStockAlerts: true },
      },
    });
    restaurantAId = restA.data.data.restaurant._id;
    restaurantSlug = restA.data.data.restaurant.slug;

    // Create Role Users
    const createStaff = async (fullName, email, role) => {
      const r = await api('/users', {
        method: 'POST',
        token: ownerToken,
        body: { fullName, email, phone: '+919800000200', password: 'Password123!', role },
      });
      assert.equal(r.status, 201);
      const l = await api('/auth/login', {
        method: 'POST',
        body: { email, password: 'Password123!' },
      });
      return { token: l.data.data.token, id: r.data.data.user._id };
    };

    managerToken = (await createStaff('Manager Five', 'mgr5@spice.com', 'manager')).token;
    invMgrToken = (await createStaff('Inv Manager', 'inv5@spice.com', 'inventory_manager')).token;
    const waiter = await createStaff('Waiter Five', 'waiter5@spice.com', 'waiter');
    waiterToken = waiter.token;
    waiterId = waiter.id;
    cashierToken = (await createStaff('Cashier Five', 'cashier5@spice.com', 'cashier')).token;
    const kitch = await createStaff('Chef Five', 'chef5@spice.com', 'kitchen_staff');
    kitchenToken = kitch.token;
    kitchenUserId = kitch.id;

    // Category + Menu Items
    const cat = await api('/categories', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'Main Course', displayOrder: 1 },
    });
    categoryId = cat.data.data.category._id;

    const addDish = async (name, price) => {
      const r = await api('/menu', {
        method: 'POST',
        token: ownerToken,
        body: {
          name,
          categoryId,
          price,
          foodType: 'veg',
          kitchenStationId: 'Indian Kitchen',
        },
      });
      return r.data.data.item._id;
    };
    paneerTikkaId = await addDish('Paneer Tikka', 320);
    paneerCurryId = await addDish('Paneer Curry', 280);
    unconfiguredDishId = await addDish('Mystery Special', 150);

    // Tables + QR + Station
    const t1 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-51', seatingCapacity: 4 },
    });
    table1Id = t1.data.data.table._id;
    const t2 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: 'T-52', seatingCapacity: 6 },
    });
    table2Id = t2.data.data.table._id;

    const qrRes = await api(`/tables/${table1Id}/qr`, { token: ownerToken });
    table1QrToken = qrRes.data.data.qrUrl.split('/table/')[1];
    const scanRes = await api(`/customer/menu/${restaurantSlug}/${table1QrToken}`);
    customerSessionToken = scanRes.data.data.session.sessionToken;

    const stRes = await api('/kitchen/stations', { token: ownerToken });
    stationId = stRes.data.data.stations[0]._id;

    // Restaurant B for multi-tenant isolation
    const regB = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Owner B',
        email: 'ownerb5@other.com',
        phone: '+919900000101',
        password: 'Password123!',
      },
    });
    restaurantBToken = regB.data.data.token;
    await api('/restaurants', {
      method: 'POST',
      token: restaurantBToken,
      body: {
        name: 'Other Place B',
        email: 'hi@otherb5.com',
        phone: '+919900000102',
        address: '10 Park Lane',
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

  it('INVENTORY & SUPPLIER TESTS: CRUD, Stock In/Out/Adjust/Wastage, Alerts, History, Purchases & Idempotency', async () => {
    // 1. Add Supplier
    const supRes = await api('/suppliers', {
      method: 'POST',
      token: invMgrToken,
      body: {
        name: 'Fresh Dairy Co',
        contactPerson: 'Ramesh Verma',
        phone: '+919876543210',
        gstin: '29ABCDE1234F1Z5',
      },
    });
    assert.equal(supRes.status, 201);
    supplierId = supRes.data.data.supplier._id;

    // Edit supplier
    const supEdit = await api(`/suppliers/${supplierId}`, {
      method: 'PUT',
      token: invMgrToken,
      body: { notes: 'Daily morning delivery' },
    });
    assert.equal(supEdit.status, 200);
    assert.equal(supEdit.data.data.supplier.notes, 'Daily morning delivery');

    // 2. Add Ingredients
    const addIng = async (body) => {
      const r = await api('/inventory', { method: 'POST', token: invMgrToken, body });
      assert.equal(r.status, 201);
      return r.data.data.ingredient;
    };

    const paneer = await addIng({
      name: 'Paneer',
      category: 'Dairy',
      unit: 'kg',
      availableQuantity: 10,
      minStockLevel: 2,
      purchasePrice: 360,
      supplierId,
    });
    paneerIngId = paneer._id;
    assert.equal(paneer.stockStatus, 'AVAILABLE');

    curdIngId = (
      await addIng({
        name: 'Curd',
        category: 'Dairy',
        unit: 'kg',
        availableQuantity: 5,
        minStockLevel: 1,
        purchasePrice: 80,
      })
    )._id;
    spiceIngId = (
      await addIng({
        name: 'Spices',
        category: 'Spices & Condiments',
        unit: 'gram',
        availableQuantity: 500,
        minStockLevel: 200,
        purchasePrice: 1,
      })
    )._id;
    oilIngId = (
      await addIng({
        name: 'Cooking Oil',
        category: 'Oils & Fats',
        unit: 'litre',
        availableQuantity: 2,
        minStockLevel: 0.5,
        purchasePrice: 150,
      })
    )._id;

    // Edit ingredient
    const editIng = await api(`/inventory/${paneerIngId}`, {
      method: 'PUT',
      token: invMgrToken,
      body: { storageLocation: 'Cold Room 1' },
    });
    assert.equal(editIng.status, 200);
    assert.equal(editIng.data.data.ingredient.storageLocation, 'Cold Room 1');

    // 3. Stock In, Stock Out, Adjustment, Wastage, Low-Stock & Out-of-Stock Alerts
    const sIn = await api(`/inventory/${oilIngId}/stock-in`, {
      method: 'POST',
      token: invMgrToken,
      body: { quantity: 1, unit: 'litre', invoiceNumber: 'SI-101', reason: 'Top-up' },
    });
    assert.equal(sIn.status, 201);
    assert.equal(sIn.data.data.ingredient.availableQuantity, 3);

    // Block negative stock out
    const negOut = await api(`/inventory/${oilIngId}/stock-out`, {
      method: 'POST',
      token: invMgrToken,
      body: { quantity: 10, reason: 'Excess removal' },
    });
    assert.equal(negOut.status, 409);

    // Valid stock out pushing Cooking Oil to 0.4 litre -> LOW_STOCK alert
    const sOut = await api(`/inventory/${oilIngId}/stock-out`, {
      method: 'POST',
      token: invMgrToken,
      body: { quantity: 2.6, reason: 'Kitchen prep batch' },
    });
    assert.equal(sOut.status, 201);
    assert.equal(sOut.data.data.ingredient.stockStatus, 'LOW_STOCK');

    // Wastage pushing Cooking Oil to 0 -> OUT_OF_STOCK alert
    const waste = await api(`/inventory/${oilIngId}/wastage`, {
      method: 'POST',
      token: invMgrToken,
      body: { quantity: 400, unit: 'ml', reason: 'Spilled container' },
    });
    assert.equal(waste.status, 201);
    assert.equal(waste.data.data.ingredient.availableQuantity, 0);
    assert.equal(waste.data.data.ingredient.stockStatus, 'OUT_OF_STOCK');

    const alertsRes = await api('/inventory/alerts', { token: invMgrToken });
    assert.equal(alertsRes.status, 200);
    assert.ok(alertsRes.data.data.outOfStockItems.some((i) => i._id === oilIngId));

    // Stock adjustment restoring Cooking Oil to 2 litre
    const adj = await api(`/inventory/${oilIngId}/adjustment`, {
      method: 'POST',
      token: invMgrToken,
      body: { newQuantity: 2, reason: 'Physical stock audit' },
    });
    assert.equal(adj.status, 201);
    assert.equal(adj.data.data.movement.previousQuantity, 0);
    assert.equal(adj.data.data.movement.newQuantity, 2);
    assert.equal(adj.data.data.ingredient.stockStatus, 'AVAILABLE');

    // Stock History check
    const histRes = await api(`/inventory/${oilIngId}/history`, { token: invMgrToken });
    assert.equal(histRes.status, 200);
    assert.ok(histRes.data.data.movements.length >= 4);

    // 4. Record Purchase & Verify Idempotency + Stock Increment + Duplicate Invoice Block
    const purRes = await api('/purchases', {
      method: 'POST',
      token: invMgrToken,
      body: {
        supplierId,
        invoiceNumber: 'INV-DAIRY-001',
        idempotencyKey: 'pur-idem-001',
        items: [{ ingredientId: paneerIngId, quantity: 2, unit: 'kg', unitPrice: 370 }],
      },
    });
    assert.equal(purRes.status, 201);
    assert.equal(purRes.data.data.purchase.totalAmount, 740);

    // Repeat with same idempotencyKey -> returns 200 without adding stock again
    const purDupIdem = await api('/purchases', {
      method: 'POST',
      token: invMgrToken,
      body: {
        supplierId,
        invoiceNumber: 'INV-DAIRY-001',
        idempotencyKey: 'pur-idem-001',
        items: [{ ingredientId: paneerIngId, quantity: 2, unit: 'kg', unitPrice: 370 }],
      },
    });
    assert.equal(purDupIdem.status, 200);
    assert.equal(purDupIdem.data.data.idempotentReplay, true);

    // Verify Paneer is 12 kg (10 + 2, not 14)
    const paneerCheck = await api(`/inventory/${paneerIngId}`, { token: invMgrToken });
    assert.equal(paneerCheck.data.data.ingredient.availableQuantity, 12);

    // Same invoice number with different idempotencyKey -> 409 blocked
    const dupInvoice = await api('/purchases', {
      method: 'POST',
      token: invMgrToken,
      body: {
        supplierId,
        invoiceNumber: 'INV-DAIRY-001',
        idempotencyKey: 'pur-idem-002',
        items: [{ ingredientId: paneerIngId, quantity: 1, unit: 'kg', unitPrice: 370 }],
      },
    });
    assert.equal(dupInvoice.status, 409);

    // Supplier purchase history check
    const supHist = await api(`/suppliers/${supplierId}/purchases`, { token: invMgrToken });
    assert.equal(supHist.status, 200);
    assert.equal(supHist.data.data.purchases.length, 1);

    // Restore Paneer back to exact 10 kg for clean recipe math checks
    await api(`/inventory/${paneerIngId}/adjustment`, {
      method: 'POST',
      token: invMgrToken,
      body: { newQuantity: 10, reason: 'Baseline for recipe deduction tests' },
    });
  });

  it('RECIPE TESTS: Create, Link, Shared Ingredients, Validation & Duplicate Prevention', async () => {
    // Reject invalid ingredient ID
    const badIng = await api('/recipes', {
      method: 'POST',
      token: invMgrToken,
      body: {
        recipeName: 'Invalid Recipe',
        menuItemId: paneerTikkaId,
        ingredients: [{ ingredientId: new mongoose.Types.ObjectId().toString(), quantity: 100, unit: 'gram' }],
      },
    });
    assert.equal(badIng.status, 400);

    // Reject incompatible measurement unit (ml for kg Paneer)
    const badUnit = await api('/recipes', {
      method: 'POST',
      token: invMgrToken,
      body: {
        recipeName: 'Bad Unit Recipe',
        menuItemId: paneerTikkaId,
        ingredients: [{ ingredientId: paneerIngId, quantity: 200, unit: 'ml' }],
      },
    });
    assert.equal(badUnit.status, 400);

    // Reject negative quantity
    const negQty = await api('/recipes', {
      method: 'POST',
      token: invMgrToken,
      body: {
        recipeName: 'Neg Qty',
        menuItemId: paneerTikkaId,
        ingredients: [{ ingredientId: paneerIngId, quantity: -50, unit: 'gram' }],
      },
    });
    assert.equal(negQty.status, 400);

    // Create valid Paneer Tikka recipe (Paneer 200g, Curd 100g, Spices 20g, Oil 10ml)
    const rec1 = await api('/recipes', {
      method: 'POST',
      token: invMgrToken,
      body: {
        recipeName: 'Paneer Tikka Standard',
        menuItemId: paneerTikkaId,
        estimatedPrepTime: 18,
        ingredients: [
          { ingredientId: paneerIngId, quantity: 200, unit: 'gram' },
          { ingredientId: curdIngId, quantity: 100, unit: 'gram' },
          { ingredientId: spiceIngId, quantity: 20, unit: 'gram' },
          { ingredientId: oilIngId, quantity: 10, unit: 'ml' },
        ],
      },
    });
    assert.equal(rec1.status, 201);
    recipeTikkaId = rec1.data.data.recipe._id;
    assert.ok(rec1.data.data.recipe.estimatedIngredientCost > 0);

    // Reject duplicate recipe for the same menu item
    const dupRec = await api('/recipes', {
      method: 'POST',
      token: invMgrToken,
      body: {
        recipeName: 'Duplicate Tikka',
        menuItemId: paneerTikkaId,
        ingredients: [{ ingredientId: paneerIngId, quantity: 100, unit: 'gram' }],
      },
    });
    assert.equal(dupRec.status, 409);

    // Update recipe cleanly
    const updRec = await api(`/recipes/${recipeTikkaId}`, {
      method: 'PUT',
      token: invMgrToken,
      body: { description: 'Smoky tandoori marinated paneer' },
    });
    assert.equal(updRec.status, 200);

    // Create Paneer Curry sharing Paneer & Spices
    const rec2 = await api('/recipes', {
      method: 'POST',
      token: ownerToken,
      body: {
        recipeName: 'Paneer Curry Gravy',
        menuItemId: paneerCurryId,
        ingredients: [
          { ingredientId: paneerIngId, quantity: 150, unit: 'gram' },
          { ingredientId: spiceIngId, quantity: 10, unit: 'gram' },
        ],
      },
    });
    assert.equal(rec2.status, 201);

    // Kitchen staff can read recipes (200) but cannot create/edit (403)
    const kList = await api('/recipes', { token: kitchenToken });
    assert.equal(kList.status, 200);
    const kCreate = await api('/recipes', {
      method: 'POST',
      token: kitchenToken,
      body: {
        recipeName: 'Unauthorized',
        menuItemId: unconfiguredDishId,
        ingredients: [{ ingredientId: paneerIngId, quantity: 50, unit: 'gram' }],
      },
    });
    assert.equal(kCreate.status, 403);
  });

  it('AUTOMATIC STOCK DEDUCTION TESTS: Exact Math, Shared Dishes, Idempotency, Insufficient Stock, Missing Recipe & Cancellation Reversal', async () => {
    const placeQrOrder = async (items, key) => {
      const res = await api('/customer/orders', {
        method: 'POST',
        tableSession: customerSessionToken,
        body: {
          restaurantSlug,
          qrToken: table1QrToken,
          items,
          idempotencyKey: key,
        },
      });
      assert.equal(res.status, 201);
      return res.data.data.order;
    };

    // 1. Order 2 Paneer Tikka (400g Paneer = 0.4kg) + 1 Paneer Curry (150g Paneer = 0.15kg) = 0.55kg Paneer deducted
    const ord1 = await placeQrOrder(
      [
        { menuItemId: paneerTikkaId, quantity: 2 },
        { menuItemId: paneerCurryId, quantity: 1 },
      ],
      'auto-deduct-1'
    );
    // Placing QR order alone must NOT deduct stock yet (10 kg intact)
    let pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 10);

    // Confirm order via staff acceptOrder
    const acc1 = await api(`/staff/orders/${ord1._id}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(acc1.status, 200);
    assert.equal(acc1.data.data.stockConsumption.status, 'CONSUMED');

    // Paneer = 10 - 0.55 = 9.45 kg; Curd = 5 - 0.2 = 4.8 kg; Spices = 500 - 50 = 450g; Oil = 2 - 0.02 = 1.98 L
    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 9.45);
    const cStock = await api(`/inventory/${curdIngId}`, { token: ownerToken });
    assert.equal(cStock.data.data.ingredient.availableQuantity, 4.8);
    const sStock = await api(`/inventory/${spiceIngId}`, { token: ownerToken });
    assert.equal(sStock.data.data.ingredient.availableQuantity, 450);

    // Forward to kitchen & transition KDS -> must NEVER double-deduct
    const sendRes = await api(`/staff/orders/${ord1._id}/send-to-kitchen`, {
      method: 'POST',
      token: waiterToken,
    });
    assert.equal(sendRes.status, 200);
    const repAccept = await api(`/staff/orders/${ord1._id}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(repAccept.status, 200);
    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 9.45);

    // 2. Missing recipe warning test
    const ordMissing = await placeQrOrder(
      [{ menuItemId: unconfiguredDishId, quantity: 1 }],
      'auto-deduct-missing'
    );
    const accMissing = await api(`/staff/orders/${ordMissing._id}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(accMissing.status, 200);
    assert.ok(accMissing.data.data.stockWarnings.length >= 1);

    // 3. Cancellation reversal test: place & confirm 1 Paneer Tikka (0.2kg -> 9.25kg), then cancel -> restored to 9.45kg!
    const ordCancel = await placeQrOrder(
      [{ menuItemId: paneerTikkaId, quantity: 1 }],
      'auto-deduct-cancel'
    );
    const accCancel = await api(`/staff/orders/${ordCancel._id}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(accCancel.status, 200);
    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 9.25);

    const cancelRes = await api(`/staff/orders/${ordCancel._id}/cancel`, {
      method: 'PATCH',
      token: managerToken,
      body: { reason: 'Customer left before prep' },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.data.stockReversal.status, 'REVERSED');

    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 9.45);

    // Duplicate cancel must NOT double-reverse stock
    const cancelAgain = await api(`/staff/orders/${ordCancel._id}/cancel`, {
      method: 'PATCH',
      token: managerToken,
      body: { reason: 'Repeat cancel' },
    });
    assert.equal(cancelAgain.status, 200);
    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 9.45);

    // 4. Insufficient stock handling & low-stock alert trigger
    // Adjust Paneer down to 2.1 kg (min 2 kg). Deducting 1 Paneer Tikka (0.2kg) -> 1.9 kg -> LOW_STOCK!
    await api(`/inventory/${paneerIngId}/adjustment`, {
      method: 'POST',
      token: invMgrToken,
      body: { newQuantity: 2.1, reason: 'Low-stock threshold test' },
    });
    const ordLow = await placeQrOrder(
      [{ menuItemId: paneerTikkaId, quantity: 1 }],
      'auto-deduct-low'
    );
    const accLow = await api(`/staff/orders/${ordLow._id}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(accLow.status, 200);
    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 1.9);
    assert.equal(pStock.data.data.ingredient.stockStatus, 'LOW_STOCK');

    // Now try confirming 10 Paneer Tikka (needs 2 kg > 1.9 kg available) -> 409 blocked & order preserved as pending_verification!
    const ordTooBig = await placeQrOrder(
      [{ menuItemId: paneerTikkaId, quantity: 10 }],
      'auto-deduct-shortage'
    );
    const accTooBig = await api(`/staff/orders/${ordTooBig._id}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(accTooBig.status, 409);

    const ordRefetch = await api(`/staff/orders/${ordTooBig._id}`, { token: waiterToken });
    assert.equal(ordRefetch.data.data.order.orderStatus, 'pending_verification');
    pStock = await api(`/inventory/${paneerIngId}`, { token: ownerToken });
    assert.equal(pStock.data.data.ingredient.availableQuantity, 1.9);
  });

  it('EMPLOYEE MANAGEMENT TESTS: Add Employee, Attendance, Shifts & Table/Station Assignments', async () => {
    // 1. Add Employee + Auth Account
    const empRes = await api('/employees', {
      method: 'POST',
      token: managerToken,
      body: {
        fullName: 'Priya Sharma',
        email: 'priya5@spice.com',
        phone: '+919800000999',
        password: 'Password123!',
        role: 'waiter',
        department: 'Front of House',
        designation: 'Captain Waiter',
      },
    });
    assert.equal(empRes.status, 201);
    const priyaId = empRes.data.data.employee._id;

    // 2. Attendance Check-In -> Block Duplicate -> Check-Out -> Block Double Check-Out
    const ci1 = await api('/employees/attendance/check-in', {
      method: 'POST',
      token: managerToken,
      body: { employeeUserId: priyaId, notes: 'Morning arrival' },
    });
    assert.equal(ci1.status, 201);

    const ciDup = await api('/employees/attendance/check-in', {
      method: 'POST',
      token: managerToken,
      body: { employeeUserId: priyaId },
    });
    assert.equal(ciDup.status, 409);

    const co1 = await api('/employees/attendance/check-out', {
      method: 'POST',
      token: managerToken,
      body: { employeeUserId: priyaId },
    });
    assert.equal(co1.status, 200);
    assert.equal(co1.data.data.record.status, 'checked_out');

    const coNoActive = await api('/employees/attendance/check-out', {
      method: 'POST',
      token: managerToken,
      body: { employeeUserId: priyaId },
    });
    assert.equal(coNoActive.status, 400);

    // 3. Create Shift & Prevent Conflicting Overlap
    const shift1 = await api('/employees/shifts', {
      method: 'POST',
      token: managerToken,
      body: {
        employeeUserId: priyaId,
        title: 'Dinner Service',
        dateKey: '2026-12-10',
        startTime: '17:00',
        endTime: '23:00',
      },
    });
    assert.equal(shift1.status, 201);

    const shiftOverlap = await api('/employees/shifts', {
      method: 'POST',
      token: managerToken,
      body: {
        employeeUserId: priyaId,
        title: 'Overlapping Shift',
        dateKey: '2026-12-10',
        startTime: '20:00',
        endTime: '23:30',
      },
    });
    assert.equal(shiftOverlap.status, 409);

    // 4. Assign Waiter to Table & Kitchen Staff to Kitchen Station
    const assignWaiter = await api(`/employees/${waiterId}/assignments`, {
      method: 'PATCH',
      token: managerToken,
      body: { assignedTableIds: [table1Id, table2Id] },
    });
    assert.equal(assignWaiter.status, 200);
    assert.equal(assignWaiter.data.data.employee.assignedTables.length, 2);

    const assignChef = await api(`/employees/${kitchenUserId}/assignments`, {
      method: 'PATCH',
      token: managerToken,
      body: { assignedStationIds: [stationId] },
    });
    assert.equal(assignChef.status, 200);
    assert.equal(assignChef.data.data.employee.assignedStations.length, 1);
  });

  it('RESERVATION TESTS: Create, Confirm, Capacity Check, Overlap Prevention, Table Status Sync & Multi-Tenant Isolation', async () => {
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    // Exceeds seatingCapacity (Table 51 capacity = 4, request 6 guests) -> 400
    const overCap = await api('/reservations', {
      method: 'POST',
      token: waiterToken,
      body: {
        customerName: 'Big Party',
        customerPhone: '+919811111111',
        guestCount: 6,
        dateKey: todayIso,
        timeSlot: '19:00',
        durationMinutes: 90,
        tableId: table1Id,
      },
    });
    assert.equal(overCap.status, 400);

    // Create & Confirm reservation on Table 52 (capacity 6)
    const rCreate = await api('/reservations', {
      method: 'POST',
      token: waiterToken,
      body: {
        customerName: 'Ananya Sen',
        customerPhone: '+919822222222',
        guestCount: 4,
        dateKey: todayIso,
        timeSlot: '19:30',
        durationMinutes: 90,
        tableId: table2Id,
        status: 'PENDING',
      },
    });
    assert.equal(rCreate.status, 201);
    reservationId = rCreate.data.data.reservation._id;

    // Prevent overlapping reservation on Table 52 at 20:00 (inside 19:30–21:00)
    const overlap = await api('/reservations', {
      method: 'POST',
      token: waiterToken,
      body: {
        customerName: 'Overlap Guest',
        customerPhone: '+919833333333',
        guestCount: 2,
        dateKey: todayIso,
        timeSlot: '20:00',
        durationMinutes: 60,
        tableId: table2Id,
      },
    });
    assert.equal(overlap.status, 409);

    // Edit & Confirm reservation -> Table 52 status becomes 'reserved'
    const editRes = await api(`/reservations/${reservationId}`, {
      method: 'PUT',
      token: waiterToken,
      body: { specialRequests: 'Corner table near window' },
    });
    assert.equal(editRes.status, 200);

    const confRes = await api(`/reservations/${reservationId}/status`, {
      method: 'PATCH',
      token: waiterToken,
      body: { status: 'CONFIRMED' },
    });
    assert.equal(confRes.status, 200);

    const tblsAfterConf = await api('/tables', { token: waiterToken });
    const t52Conf = tblsAfterConf.data.data.tables.find((t) => t._id === table2Id);
    assert.equal(t52Conf.status, 'reserved');

    // Cancel reservation -> Table 52 safely reverts to 'available'
    const cancelRes = await api(`/reservations/${reservationId}/status`, {
      method: 'PATCH',
      token: waiterToken,
      body: { status: 'CANCELLED' },
    });
    assert.equal(cancelRes.status, 200);

    const tblsAfterCancel = await api('/tables', { token: waiterToken });
    const t52Avail = tblsAfterCancel.data.data.tables.find((t) => t._id === table2Id);
    assert.equal(t52Avail.status, 'available');

    // Cross-restaurant isolation checks
    const crossInv = await api(`/inventory/${paneerIngId}`, { token: restaurantBToken });
    assert.equal(crossInv.status, 403);
    const crossRec = await api(`/recipes/${recipeTikkaId}`, { token: restaurantBToken });
    assert.equal(crossRec.status, 403);
    const crossSup = await api(`/suppliers/${supplierId}`, { token: restaurantBToken });
    assert.equal(crossSup.status, 403);
    const crossRes = await api(`/reservations/${reservationId}`, { token: restaurantBToken });
    assert.equal(crossRes.status, 403);
  });

  it('SECURITY & CONCURRENCY TESTS: RBAC Rejections, Unauthenticated Access & Parallel Stock Deductions', async () => {
    // 1. Unauthenticated access -> 401
    const unauth = await api('/inventory');
    assert.equal(unauth.status, 401);

    // 2. Cashier & Waiter cannot access inventory or adjust stock -> 403
    for (const restrictedToken of [cashierToken, waiterToken]) {
      const r1 = await api('/inventory', { token: restrictedToken });
      assert.equal(r1.status, 403);
      const r2 = await api(`/inventory/${paneerIngId}/adjustment`, {
        method: 'POST',
        token: restrictedToken,
        body: { newQuantity: 99, reason: 'Unauthorized attempt' },
      });
      assert.equal(r2.status, 403);
      const r3 = await api('/employees', { token: restrictedToken });
      assert.equal(r3.status, 403);
    }

    // 3. Inventory Manager cannot manage employees (403) or reservations (403)
    const invEmp = await api('/employees', { token: invMgrToken });
    assert.equal(invEmp.status, 403);
    const invRes = await api('/reservations', { token: invMgrToken });
    assert.equal(invRes.status, 403);

    // 4. Concurrent Stock Out race test: set Oil to 2 litre, fire 5 simultaneous 0.8L stock-out calls.
    // Exactly 2 can succeed (leaving 0.4L); 3 MUST fail cleanly with 409 — NEVER negative stock!
    await api(`/inventory/${oilIngId}/adjustment`, {
      method: 'POST',
      token: invMgrToken,
      body: { newQuantity: 2, reason: 'Concurrency race baseline' },
    });

    const raceResults = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        api(`/inventory/${oilIngId}/stock-out`, {
          method: 'POST',
          token: invMgrToken,
          body: { quantity: 0.8, reason: `Concurrent batch ${i}` },
        })
      )
    );

    const successes = raceResults.filter((r) => r.status === 201);
    const conflicts = raceResults.filter((r) => r.status === 409);
    assert.equal(successes.length, 2);
    assert.equal(conflicts.length, 3);

    const oilAfter = await api(`/inventory/${oilIngId}`, { token: invMgrToken });
    assert.equal(oilAfter.data.data.ingredient.availableQuantity, 0.4);
  });
});
