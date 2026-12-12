import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const customerApi = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

export function getTableSessionKey(restaurantSlug, qrToken) {
  return `restaurantos_session_${restaurantSlug}_${qrToken}`;
}

export function getStoredTableSession(restaurantSlug, qrToken) {
  return localStorage.getItem(getTableSessionKey(restaurantSlug, qrToken)) || '';
}

export function setStoredTableSession(restaurantSlug, qrToken, sessionToken) {
  if (sessionToken) {
    localStorage.setItem(getTableSessionKey(restaurantSlug, qrToken), sessionToken);
  }
}

export const customerService = {
  async getMenu(restaurantSlug, qrToken) {
    const existingSession = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.get(`/customer/menu/${restaurantSlug}/${qrToken}`, {
      headers: existingSession ? { 'x-table-session': existingSession } : {},
    });
    if (data?.data?.session?.sessionToken) {
      setStoredTableSession(restaurantSlug, qrToken, data.data.session.sessionToken);
    }
    return data.data;
  },

  async validateCart({ restaurantSlug, qrToken, items, offerId }) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.post(
      '/customer/cart/validate',
      { restaurantSlug, qrToken, items, offerId },
      { headers: sessionToken ? { 'x-table-session': sessionToken } : {} }
    );
    return data.data;
  },

  async placeOrder({
    restaurantSlug,
    qrToken,
    items,
    offerId,
    customerName,
    specialInstructions,
    idempotencyKey,
  }) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.post(
      '/customer/orders',
      {
        restaurantSlug,
        qrToken,
        items,
        offerId,
        customerName,
        specialInstructions,
        idempotencyKey,
      },
      { headers: sessionToken ? { 'x-table-session': sessionToken } : {} }
    );
    return data.data.order;
  },

  async getOrder(restaurantSlug, qrToken, orderId) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.get(`/customer/orders/${orderId}`, {
      headers: sessionToken ? { 'x-table-session': sessionToken } : {},
    });
    return data.data.order;
  },

  async getOrderWithBilling(restaurantSlug, qrToken, orderId) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.get(`/customer/orders/${orderId}`, {
      headers: sessionToken ? { 'x-table-session': sessionToken } : {},
    });
    return data.data;
  },

  async getActiveBillingSession(restaurantSlug, qrToken) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.get('/customer/billing-session', {
      headers: sessionToken ? { 'x-table-session': sessionToken } : {},
    });
    return data.data;
  },

  async listSessionOrders(restaurantSlug, qrToken) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.get('/customer/orders', {
      headers: sessionToken ? { 'x-table-session': sessionToken } : {},
    });
    return data.data.orders;
  },

  async createFullBillRazorpayOrder(restaurantSlug, qrToken, orderId) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.post(
      `/customer/orders/${orderId}/pay/razorpay-order`,
      {},
      { headers: sessionToken ? { 'x-table-session': sessionToken } : {} }
    );
    return data.data;
  },

  async cancelPendingCheckout(restaurantSlug, qrToken, orderId) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.post(
      `/customer/orders/${orderId}/pay/cancel-pending`,
      {},
      { headers: sessionToken ? { 'x-table-session': sessionToken } : {} }
    );
    return data.data;
  },

  async verifyFullBillRazorpayPayment(restaurantSlug, qrToken, orderId, payload) {
    const sessionToken = getStoredTableSession(restaurantSlug, qrToken);
    const { data } = await customerApi.post(
      `/customer/orders/${orderId}/pay/razorpay-verify`,
      payload,
      { headers: sessionToken ? { 'x-table-session': sessionToken } : {} }
    );
    return data.data;
  },
};
