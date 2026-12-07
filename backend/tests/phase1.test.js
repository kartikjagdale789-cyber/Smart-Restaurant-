import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

// Ensure isolated test database & test mode before importing app/env
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/restaurantos_phase1_test';
process.env.JWT_SECRET = 'test_secret_key_for_restaurantos_phase1_verification';

const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Restaurant } = await import('../src/models/Restaurant.js');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
}

describe('RestaurantOS Phase 1 Backend Integration Suite', () => {
  let ownerAToken;
  let ownerAId;
  let restaurantAId;

  let ownerBToken;
  let restaurantBId;

  let waiterAToken;
  let waiterAId;
  let managerAToken;

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await mongoose.connection.db.dropDatabase();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it('1. Registers a Restaurant Owner and blocks self-assigning super_admin', async () => {
    // Attempt privilege escalation
    const badReg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Malicious User',
        email: 'hacker@example.com',
        phone: '+919876543210',
        password: 'Password123!',
        role: 'super_admin',
      },
    });
    assert.equal(badReg.status, 403);
    assert.equal(badReg.data.success, false);

    // Valid owner registration
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Aarav Sharma',
        email: 'aarav@spicegarden.com',
        phone: '+919876543210',
        password: 'Password123!',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.success, true);
    assert.ok(reg.data.data.token);
    assert.equal(reg.data.data.user.role, 'restaurant_owner');
    assert.equal(reg.data.data.user.passwordHash, undefined);

    ownerAToken = reg.data.data.token;
    ownerAId = reg.data.data.user._id;
  });

  it('2 & 3. Rejects invalid password and allows valid admin login', async () => {
    const invalidLogin = await api('/auth/login', {
      method: 'POST',
      body: {
        email: 'aarav@spicegarden.com',
        password: 'WrongPassword!',
      },
    });
    assert.equal(invalidLogin.status, 401);
    assert.equal(invalidLogin.data.success, false);

    const validLogin = await api('/auth/login', {
      method: 'POST',
      body: {
        email: 'aarav@spicegarden.com',
        password: 'Password123!',
      },
    });
    assert.equal(validLogin.status, 200);
    assert.equal(validLogin.data.success, true);
    assert.ok(validLogin.data.data.token);
    assert.equal(validLogin.data.data.user.passwordHash, undefined);
    ownerAToken = validLogin.data.data.token;
  });

  it('4. Enforces protected route authentication', async () => {
    const unauth = await api('/auth/me');
    assert.equal(unauth.status, 401);

    const badToken = await api('/auth/me', { token: 'invalid.jwt.token' });
    assert.equal(badToken.status, 401);

    const authMe = await api('/auth/me', { token: ownerAToken });
    assert.equal(authMe.status, 200);
    assert.equal(authMe.data.data.user._id, ownerAId);
  });

  it('7. Creates and updates Restaurant A profile', async () => {
    const createRes = await api('/restaurants', {
      method: 'POST',
      token: ownerAToken,
      body: {
        name: 'Spice Garden Bistro',
        email: 'contact@spicegarden.com',
        phone: '+919876543211',
        address: '42 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        gstNumber: '29ABCDE1234F1Z5',
        currency: 'INR',
      },
    });
    assert.equal(createRes.status, 201);
    restaurantAId = createRes.data.data.restaurant._id;
    assert.equal(createRes.data.data.restaurant.name, 'Spice Garden Bistro');

    const myRes = await api('/restaurants/my', { token: ownerAToken });
    assert.equal(myRes.status, 200);
    assert.equal(myRes.data.data.restaurant._id, restaurantAId);

    const updateRes = await api(`/restaurants/${restaurantAId}`, {
      method: 'PUT',
      token: ownerAToken,
      body: { city: 'Mysuru', settings: { defaultTaxRate: 12 } },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.data.restaurant.city, 'Mysuru');
    assert.equal(updateRes.data.data.restaurant.settings.defaultTaxRate, 12);
  });

  it('5. Creates staff users and keeps password hashes private', async () => {
    const createWaiter = await api('/users', {
      method: 'POST',
      token: ownerAToken,
      body: {
        fullName: 'Rohan Verma',
        email: 'rohan@spicegarden.com',
        phone: '+919876543212',
        password: 'WaiterPass123!',
        role: 'waiter',
      },
    });
    assert.equal(createWaiter.status, 201);
    assert.equal(createWaiter.data.data.user.passwordHash, undefined);
    assert.equal(createWaiter.data.data.user.restaurantId, restaurantAId);
    waiterAId = createWaiter.data.data.user._id;

    const createManager = await api('/users', {
      method: 'POST',
      token: ownerAToken,
      body: {
        fullName: 'Priya Nair',
        email: 'priya@spicegarden.com',
        phone: '+919876543213',
        password: 'ManagerPass123!',
        role: 'manager',
      },
    });
    assert.equal(createManager.status, 201);

    // Owner cannot create Super Admin
    const attemptSuper = await api('/users', {
      method: 'POST',
      token: ownerAToken,
      body: {
        fullName: 'Fake Super',
        email: 'fakesuper@spicegarden.com',
        phone: '+919876543214',
        password: 'Password123!',
        role: 'super_admin',
      },
    });
    assert.equal(attemptSuper.status, 403);

    const listRes = await api('/users', { token: ownerAToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.data.summary.totalEmployees, 3);
    assert.equal(listRes.data.data.summary.activeEmployees, 3);
  });

  it('6. Enforces RBAC permissions for Waiter & Manager', async () => {
    const waiterLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'rohan@spicegarden.com', password: 'WaiterPass123!' },
    });
    assert.equal(waiterLogin.status, 200);
    waiterAToken = waiterLogin.data.data.token;

    // Waiter cannot view/create staff users or update restaurant
    const waiterGetUsers = await api('/users', { token: waiterAToken });
    assert.equal(waiterGetUsers.status, 403);

    const waiterCreateUser = await api('/users', {
      method: 'POST',
      token: waiterAToken,
      body: {
        fullName: 'Unauthorized Staff',
        email: 'unauth@spicegarden.com',
        phone: '+919876543299',
        password: 'Password123!',
        role: 'cashier',
      },
    });
    assert.equal(waiterCreateUser.status, 403);

    const waiterUpdateRestaurant = await api(`/restaurants/${restaurantAId}`, {
      method: 'PUT',
      token: waiterAToken,
      body: { name: 'Hacked Name' },
    });
    assert.equal(waiterUpdateRestaurant.status, 403);

    // Manager can create cashier, but cannot create restaurant_owner or modify owner
    const managerLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'priya@spicegarden.com', password: 'ManagerPass123!' },
    });
    managerAToken = managerLogin.data.data.token;

    const managerCreateOwner = await api('/users', {
      method: 'POST',
      token: managerAToken,
      body: {
        fullName: 'Rogue Owner',
        email: 'rogue@spicegarden.com',
        phone: '+919876543298',
        password: 'Password123!',
        role: 'restaurant_owner',
      },
    });
    assert.equal(managerCreateOwner.status, 403);

    const managerCreateCashier = await api('/users', {
      method: 'POST',
      token: managerAToken,
      body: {
        fullName: 'Karan Mehta',
        email: 'karan@spicegarden.com',
        phone: '+919876543215',
        password: 'CashierPass123!',
        role: 'cashier',
      },
    });
    assert.equal(managerCreateCashier.status, 201);

    // Deactivate waiter and verify deactivated token is immediately rejected
    const deactivateRes = await api(`/users/${waiterAId}/status`, {
      method: 'PATCH',
      token: ownerAToken,
      body: { status: 'inactive' },
    });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.data.data.user.status, 'inactive');

    const waiterAfterDeactivate = await api('/auth/me', { token: waiterAToken });
    assert.equal(waiterAfterDeactivate.status, 403);
  });

  it('8. Enforces strict multi-restaurant data isolation', async () => {
    const regB = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Meera Kapoor',
        email: 'meera@oceanbreeze.com',
        phone: '+919811112222',
        password: 'Password123!',
      },
    });
    assert.equal(regB.status, 201);
    ownerBToken = regB.data.data.token;

    const createResB = await api('/restaurants', {
      method: 'POST',
      token: ownerBToken,
      body: {
        name: 'Ocean Breeze Grill',
        email: 'hello@oceanbreeze.com',
        phone: '+919811112223',
        address: '10 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        currency: 'INR',
      },
    });
    assert.equal(createResB.status, 201);
    restaurantBId = createResB.data.data.restaurant._id;

    // Owner B cannot view or update Restaurant A
    const crossGetRest = await api(`/restaurants/${restaurantAId}`, { token: ownerBToken });
    assert.equal(crossGetRest.status, 403);

    const crossPutRest = await api(`/restaurants/${restaurantAId}`, {
      method: 'PUT',
      token: ownerBToken,
      body: { name: 'Cross Tenant Attack' },
    });
    assert.equal(crossPutRest.status, 403);

    // Owner B cannot view or modify Restaurant A's users
    const crossGetUser = await api(`/users/${waiterAId}`, { token: ownerBToken });
    assert.equal(crossGetUser.status, 403);

    const crossListUsers = await api('/users', { token: ownerBToken });
    assert.equal(crossListUsers.status, 200);
    assert.equal(crossListUsers.data.data.users.length, 1);
    assert.equal(crossListUsers.data.data.users[0].restaurantId, restaurantBId);
  });

  it('9. Invalidates token on logout', async () => {
    const logoutRes = await api('/auth/logout', {
      method: 'POST',
      token: ownerAToken,
    });
    assert.equal(logoutRes.status, 200);

    // Previous token must no longer be accepted
    const afterLogoutMe = await api('/auth/me', { token: ownerAToken });
    assert.equal(afterLogoutMe.status, 401);
  });
});
