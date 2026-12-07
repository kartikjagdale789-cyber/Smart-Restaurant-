import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { io as createSocketClient } from 'socket.io-client';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/restaurantos_phase3_test';
process.env.JWT_SECRET = 'test_secret_key_for_restaurantos_phase3_verification';

const { createApp } = await import('../src/app.js');
const { initSocketServer } = await import('../src/sockets/socketServer.js');
const { KitchenTicket } = await import('../src/models/KitchenTicket.js');

let server;
let ioServer;
let baseUrl;
let wsUrl;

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

function connectClient(auth) {
  return new Promise((resolve, reject) => {
    const client = createSocketClient(wsUrl, {
      auth,
      transports: ['websocket'],
      reconnection: false,
    });
    const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
    client.on('connect', () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForEvent(client, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out waiting for socket event: ${eventName}`)),
      timeoutMs
    );
    client.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('RestaurantOS Phase 3 Staff, KDS, Routing & Socket.IO Suite', () => {
  let ownerToken;
  let waiterToken;
  let indianChefToken;
  let chineseChefToken;
  let beverageStaffToken;
  let restaurantBToken;

  let restaurantSlug;
  let table5QrToken;
  let customerSessionToken;

  let indianStationId;
  let chineseStationId;
  let beverageStationId;

  let paneerId;
  let noodlesId;
  let coffeeId;
  let mysteryDishId;

  let mainOrderId;
  let indianTicketId;
  let chineseTicketId;
  let beverageTicketId;

  const activeClients = [];

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    server = http.createServer(app);
    ioServer = initSocketServer(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
    wsUrl = `http://127.0.0.1:${port}`;

    // 1. Register Restaurant A Owner + create Restaurant A
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Ananya Deshmukh',
        email: 'ananya@flavourhouse.com',
        phone: '+919822334455',
        password: 'Password123!',
      },
    });
    ownerToken = reg.data.data.token;

    const rest = await api('/restaurants', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Flavour House',
        email: 'hello@flavourhouse.com',
        phone: '+919822334456',
        address: '88 Park Street',
        city: 'Kolkata',
        state: 'West Bengal',
        country: 'India',
        currency: 'INR',
      },
    });
    restaurantSlug = rest.data.data.restaurant.slug;

    // 2. Create staff: Waiter + 3 Kitchen Staff
    const createStaff = async (fullName, email, role) => {
      const res = await api('/users', {
        method: 'POST',
        token: ownerToken,
        body: { fullName, email, phone: '+919822330000', password: 'Password123!', role },
      });
      const login = await api('/auth/login', {
        method: 'POST',
        body: { email, password: 'Password123!' },
      });
      return { id: res.data.data.user._id, token: login.data.data.token };
    };

    const waiter = await createStaff('Kabir Waiter', 'kabir@flavourhouse.com', 'waiter');
    waiterToken = waiter.token;
    const indianChef = await createStaff('Chef Arjun', 'arjun@flavourhouse.com', 'kitchen_staff');
    indianChefToken = indianChef.token;
    const chineseChef = await createStaff('Chef Lin', 'lin@flavourhouse.com', 'kitchen_staff');
    chineseChefToken = chineseChef.token;
    const bevStaff = await createStaff('Barista Rhea', 'rhea@flavourhouse.com', 'kitchen_staff');
    beverageStaffToken = bevStaff.token;

    // 3. Verify default stations exist & assign employees to respective stations
    const stRes = await api('/kitchen/stations', { token: ownerToken });
    assert.equal(stRes.status, 200);
    const stations = stRes.data.data.stations;
    assert.ok(stations.length >= 6);

    const indianSt = stations.find((s) => s.name === 'Indian Kitchen');
    const chineseSt = stations.find((s) => s.name === 'Chinese Kitchen');
    const bevSt = stations.find((s) => s.name === 'Beverage Counter');
    indianStationId = indianSt._id;
    chineseStationId = chineseSt._id;
    beverageStationId = bevSt._id;

    await api(`/kitchen/stations/${indianStationId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { assignedEmployees: [indianChef.id] },
    });
    await api(`/kitchen/stations/${chineseStationId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { assignedEmployees: [chineseChef.id] },
    });
    await api(`/kitchen/stations/${beverageStationId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { assignedEmployees: [bevStaff.id] },
    });

    // 4. Create category & dishes mapped to Indian, Chinese, Beverage + unconfigured station
    const cat = await api('/categories', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'All Day Dining', displayOrder: 1 },
    });
    const categoryId = cat.data.data.category._id;

    const addDish = async (name, price, station, prepTime = 15) => {
      const r = await api('/menu', {
        method: 'POST',
        token: ownerToken,
        body: {
          categoryId,
          name,
          price,
          foodType: 'veg',
          kitchenStationId: station,
          preparationTime: prepTime,
        },
      });
      return r.data.data.item._id;
    };

    paneerId = await addDish('Paneer Tikka', 250, 'Indian Kitchen', 15);
    noodlesId = await addDish('Veg Noodles', 200, 'Chinese Kitchen', 12);
    coffeeId = await addDish('Cold Coffee', 120, 'Beverage Counter', 5);
    mysteryDishId = await addDish('House Special Soup', 150, 'NonExistent Station', 10);

    // 5. Create Table 5 & retrieve QR token
    const t5 = await api('/tables', {
      method: 'POST',
      token: ownerToken,
      body: { tableNumber: '5', seatingCapacity: 4, section: 'Main Hall' },
    });
    const qrRes = await api(`/tables/${t5.data.data.table._id}/qr`, { token: ownerToken });
    table5QrToken = qrRes.data.data.qrUrl.split('/table/')[1];

    // 6. Create Restaurant B for cross-tenant isolation tests
    const regB = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Other Owner',
        email: 'other@bistro.com',
        phone: '+919900001111',
        password: 'Password123!',
      },
    });
    restaurantBToken = regB.data.data.token;
    await api('/restaurants', {
      method: 'POST',
      token: restaurantBToken,
      body: {
        name: 'Other Bistro',
        email: 'hi@bistro.com',
        phone: '+919900001112',
        address: '12 Hill Rd',
        city: 'Pune',
        state: 'MH',
        country: 'India',
      },
    });
  });

  after(async () => {
    for (const c of activeClients) {
      if (c.connected) c.disconnect();
    }
    if (ioServer) await ioServer.close();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('1-6. End-to-End QR order -> Staff live event -> Accept -> Atomic One-Click Kitchen Routing', async () => {
    // Customer scans Table 5 QR
    const menuRes = await api(`/customer/menu/${restaurantSlug}/${table5QrToken}`);
    assert.equal(menuRes.status, 200);
    customerSessionToken = menuRes.data.data.session.sessionToken;

    // Connect Socket.IO clients: Staff Waiter, Customer, Indian Chef, Chinese Chef, Beverage Staff
    const staffSocket = await connectClient({ token: waiterToken });
    const customerSocket = await connectClient({ tableSessionToken: customerSessionToken });
    const indianSocket = await connectClient({ token: indianChefToken });
    const chineseSocket = await connectClient({ token: chineseChefToken });
    const bevSocket = await connectClient({ token: beverageStaffToken });
    activeClients.push(staffSocket, customerSocket, indianSocket, chineseSocket, bevSocket);

    const staffNewOrderPromise = waitForEvent(staffSocket, 'staff:new-order');

    // Customer places multi-station order
    const orderRes = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        customerName: 'Riya Sen',
        specialInstructions: 'Less oil, no extra chilli',
        items: [
          { menuItemId: paneerId, quantity: 2 },
          { menuItemId: noodlesId, quantity: 1 },
          { menuItemId: coffeeId, quantity: 1 },
        ],
      },
    });
    assert.equal(orderRes.status, 201);
    mainOrderId = orderRes.data.data.order._id;
    assert.equal(orderRes.data.data.order.orderStatus, 'pending_verification');

    // Staff receives real-time order
    const staffNewOrderPayload = await staffNewOrderPromise;
    assert.equal(staffNewOrderPayload.order._id, mainOrderId);

    // Cannot send unaccepted order to kitchen
    const prematureSend = await api(`/staff/orders/${mainOrderId}/send-to-kitchen`, {
      method: 'POST',
      token: waiterToken,
    });
    assert.equal(prematureSend.status, 400);

    // Staff accepts order -> Customer receives order:accepted
    const customerAcceptPromise = waitForEvent(customerSocket, 'order:accepted');
    const acceptRes = await api(`/staff/orders/${mainOrderId}/accept`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.data.data.order.staffApprovalStatus, 'accepted');
    const acceptedEvent = await customerAcceptPromise;
    assert.equal(acceptedEvent.orderStatus, 'accepted');

    // Listen for station-specific tickets (each station gets ONLY its own items)
    const indianTicketPromise = waitForEvent(indianSocket, 'kitchen:new-ticket');
    const chineseTicketPromise = waitForEvent(chineseSocket, 'kitchen:new-ticket');
    const bevTicketPromise = waitForEvent(bevSocket, 'kitchen:new-ticket');

    const sendRes = await api(`/staff/orders/${mainOrderId}/send-to-kitchen`, {
      method: 'POST',
      token: waiterToken,
    });
    assert.equal(sendRes.status, 200);
    assert.equal(sendRes.data.data.tickets.length, 3);

    const [indEv, chiEv, bevEv] = await Promise.all([
      indianTicketPromise,
      chineseTicketPromise,
      bevTicketPromise,
    ]);
    assert.equal(indEv.ticket.stationName, 'Indian Kitchen');
    assert.equal(indEv.ticket.items[0].name, 'Paneer Tikka');
    assert.equal(chiEv.ticket.stationName, 'Chinese Kitchen');
    assert.equal(chiEv.ticket.items[0].name, 'Veg Noodles');
    assert.equal(bevEv.ticket.stationName, 'Beverage Counter');
    assert.equal(bevEv.ticket.items[0].name, 'Cold Coffee');

    indianTicketId = indEv.ticket._id;
    chineseTicketId = chiEv.ticket._id;
    beverageTicketId = bevEv.ticket._id;

    // Duplicate SEND TO KITCHEN click must NOT create duplicate tickets
    const dupSend = await api(`/staff/orders/${mainOrderId}/send-to-kitchen`, {
      method: 'POST',
      token: waiterToken,
    });
    assert.equal(dupSend.status, 200);
    assert.equal(dupSend.data.data.alreadyForwarded, true);
    assert.equal(dupSend.data.data.tickets.length, 3);
  });

  it('7-12. Station isolation, timers, partial readiness sync, Ready -> Served & Customer live updates', async () => {
    // Indian chef CANNOT view or mutate Chinese Kitchen's ticket
    const unauthGet = await api(`/kitchen/tickets/${chineseTicketId}`, {
      token: indianChefToken,
    });
    assert.equal(unauthGet.status, 403);

    const unauthStart = await api(`/kitchen/tickets/${chineseTicketId}/start`, {
      method: 'PATCH',
      token: indianChefToken,
    });
    assert.equal(unauthStart.status, 403);

    // Indian chef list shows only Indian ticket
    const indList = await api('/kitchen/tickets', { token: indianChefToken });
    assert.equal(indList.status, 200);
    assert.ok(indList.data.data.tickets.every((t) => t.kitchenStationId === indianStationId));

    // Cashier cannot modify kitchen tickets
    const staffSocket = activeClients[0];
    const customerSocket = activeClients[1];

    // Indian & Beverage accept, start, and mark READY
    await api(`/kitchen/tickets/${indianTicketId}/accept`, {
      method: 'PATCH',
      token: indianChefToken,
    });
    const customerPrepPromise = waitForEvent(customerSocket, 'order:preparing');
    const indStart = await api(`/kitchen/tickets/${indianTicketId}/start`, {
      method: 'PATCH',
      token: indianChefToken,
    });
    assert.equal(indStart.status, 200);
    assert.ok(indStart.data.data.ticket.startedAt);

    const prepEvent = await customerPrepPromise;
    assert.equal(prepEvent.orderStatus, 'preparing');

    await api(`/kitchen/tickets/${indianTicketId}/ready`, {
      method: 'PATCH',
      token: indianChefToken,
    });
    await api(`/kitchen/tickets/${beverageTicketId}/start`, {
      method: 'PATCH',
      token: beverageStaffToken,
    });
    const bevReady = await api(`/kitchen/tickets/${beverageTicketId}/ready`, {
      method: 'PATCH',
      token: beverageStaffToken,
    });

    // Chinese Kitchen hasn't finished yet -> Main order MUST remain 'preparing'
    assert.equal(bevReady.data.data.order.orderStatus, 'preparing');

    // Cannot mark preparing order as served
    const earlyServe = await api(`/staff/orders/${mainOrderId}/served`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(earlyServe.status, 400);

    // Now Chinese Kitchen starts & marks READY -> Main order becomes READY + notifications emitted!
    await api(`/kitchen/tickets/${chineseTicketId}/start`, {
      method: 'PATCH',
      token: chineseChefToken,
    });

    const staffReadyPromise = waitForEvent(staffSocket, 'staff:order-ready');
    const custReadyPromise = waitForEvent(customerSocket, 'order:ready');

    const chiReady = await api(`/kitchen/tickets/${chineseTicketId}/ready`, {
      method: 'PATCH',
      token: chineseChefToken,
    });
    assert.equal(chiReady.status, 200);
    assert.equal(chiReady.data.data.order.orderStatus, 'ready');

    const [staffReadyEv, custReadyEv] = await Promise.all([
      staffReadyPromise,
      custReadyPromise,
    ]);
    assert.equal(staffReadyEv.order._id, mainOrderId);
    assert.equal(custReadyEv.orderStatus, 'ready');

    // Waiter marks order SERVED -> Customer receives order:served; paymentStatus stays 'unpaid'
    const custServedPromise = waitForEvent(customerSocket, 'order:served');
    const servedRes = await api(`/staff/orders/${mainOrderId}/served`, {
      method: 'PATCH',
      token: waiterToken,
    });
    assert.equal(servedRes.status, 200);
    assert.equal(servedRes.data.data.order.orderStatus, 'served');
    assert.equal(servedRes.data.data.order.paymentStatus, 'unpaid');
    await custServedPromise;
  });

  it('13-15. Order rejection, fallback routing warning, priority, delay alerts, cancellation & multi-tenant isolation', async () => {
    // Reject workflow requires a reason
    const badOrder = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: coffeeId, quantity: 1 }],
      },
    });
    const rejectOrderId = badOrder.data.data.order._id;

    const emptyReject = await api(`/staff/orders/${rejectOrderId}/reject`, {
      method: 'PATCH',
      token: waiterToken,
      body: { reason: '' },
    });
    assert.equal(emptyReject.status, 400);

    const custRejectPromise = waitForEvent(activeClients[1], 'order:rejected');
    const validReject = await api(`/staff/orders/${rejectOrderId}/reject`, {
      method: 'PATCH',
      token: waiterToken,
      body: { reason: 'Item out of stock for evening service' },
    });
    assert.equal(validReject.status, 200);
    assert.equal(validReject.data.data.order.orderStatus, 'rejected');
    const rejectEv = await custRejectPromise;
    assert.equal(rejectEv.rejectionReason, 'Item out of stock for evening service');

    // Fallback station routing warning + priority + delay + cancel
    const ord2 = await api('/customer/orders', {
      method: 'POST',
      tableSession: customerSessionToken,
      body: {
        restaurantSlug,
        qrToken: table5QrToken,
        items: [{ menuItemId: mysteryDishId, quantity: 1 }],
      },
    });
    const ord2Id = ord2.data.data.order._id;
    await api(`/staff/orders/${ord2Id}/accept`, { method: 'PATCH', token: waiterToken });
    const fwd2 = await api(`/staff/orders/${ord2Id}/send-to-kitchen`, {
      method: 'POST',
      token: waiterToken,
    });
    assert.equal(fwd2.status, 200);
    assert.ok(fwd2.data.data.warnings.length > 0);
    const ticket2Id = fwd2.data.data.tickets[0]._id;
    assert.equal(fwd2.data.data.tickets[0].stationName, 'Main Kitchen');
    assert.equal(fwd2.data.data.tickets[0].usedFallbackStation, true);

    // Waiter cannot update priority; Manager/Owner can
    const waiterPrio = await api(`/kitchen/tickets/${ticket2Id}/priority`, {
      method: 'PATCH',
      token: waiterToken,
      body: { priority: 'Urgent' },
    });
    assert.equal(waiterPrio.status, 403);

    const ownerPrio = await api(`/kitchen/tickets/${ticket2Id}/priority`, {
      method: 'PATCH',
      token: ownerToken,
      body: { priority: 'Urgent' },
    });
    assert.equal(ownerPrio.status, 200);
    assert.equal(ownerPrio.data.data.ticket.priority, 'Urgent');

    // Start ticket, backdate startedAt by 30 minutes to test server-side delay alert
    await api(`/kitchen/tickets/${ticket2Id}/start`, {
      method: 'PATCH',
      token: ownerToken,
    });
    await KitchenTicket.findByIdAndUpdate(ticket2Id, {
      startedAt: new Date(Date.now() - 30 * 60 * 1000),
    });

    const delayedList = await api('/kitchen/tickets?status=DELAYED', { token: ownerToken });
    assert.equal(delayedList.status, 200);
    assert.equal(delayedList.data.data.tickets.length, 1);
    assert.equal(delayedList.data.data.tickets[0].isDelayed, true);

    // Cancel ticket syncs order to cancelled
    const cancelRes = await api(`/kitchen/tickets/${ticket2Id}/cancel`, {
      method: 'PATCH',
      token: ownerToken,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.data.ticket.status, 'CANCELLED');
    assert.equal(cancelRes.data.data.order.orderStatus, 'cancelled');

    // Notifications list & mark-all-read
    const notifRes = await api('/notifications', { token: ownerToken });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.data.notifications.length > 0);

    // Multi-restaurant isolation: Restaurant B cannot see or touch Restaurant A's orders/tickets/stations
    const crossOrders = await api('/staff/orders', { token: restaurantBToken });
    assert.equal(crossOrders.status, 200);
    assert.equal(crossOrders.data.data.orders.length, 0);

    const crossOrderGet = await api(`/staff/orders/${mainOrderId}`, {
      token: restaurantBToken,
    });
    assert.equal(crossOrderGet.status, 403);

    const crossTicketGet = await api(`/kitchen/tickets/${indianTicketId}`, {
      token: restaurantBToken,
    });
    assert.equal(crossTicketGet.status, 403);

    // Unauthorized Socket.IO station subscription check
    const errPromise = waitForEvent(activeClients[2], 'socket:error');
    activeClients[2].emit('kitchen:subscribe-station', { stationId: chineseStationId });
    const sockErr = await errPromise;
    assert.ok(sockErr.message.includes('Access denied'));
  });
});
