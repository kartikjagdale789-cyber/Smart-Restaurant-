import { api } from './api';

export const posService = {
  async getWorkspace() {
    const { data } = await api.get('/pos/workspace');
    return data.data;
  },

  async listOrders(params = {}) {
    const { data } = await api.get('/pos/orders', { params });
    return data.data.orders;
  },

  async createOrder(payload) {
    const { data } = await api.post('/pos/orders', payload);
    return data.data.order;
  },

  async updateOrderItems(orderId, payload) {
    const { data } = await api.put(`/pos/orders/${orderId}/items`, payload);
    return data.data.order;
  },

  async applyDiscount(orderId, payload) {
    const { data } = await api.patch(`/pos/orders/${orderId}/discount`, payload);
    return data.data.order;
  },

  async applySessionDiscount(sessionId, payload) {
    const { data } = await api.patch(`/pos/billing-sessions/${sessionId}/discount`, payload);
    return data.data.billingSession;
  },

  async generateInvoice(orderId) {
    const { data } = await api.post(`/billing/orders/${orderId}/invoice`);
    return data.data.invoice;
  },

  async generateSessionInvoice(sessionId) {
    const { data } = await api.post(`/billing/sessions/${sessionId}/invoice`);
    return data.data.invoice;
  },

  async listInvoices(params = {}) {
    const { data } = await api.get('/billing/invoices', { params });
    return data.data;
  },

  async getInvoiceById(id) {
    const { data } = await api.get(`/billing/invoices/${id}`);
    return data.data;
  },

  async getGatewayStatus() {
    const { data } = await api.get('/payments/gateway-status');
    return data.data;
  },

  async recordPayment(invoiceId, payload) {
    const { data } = await api.post(`/payments/invoices/${invoiceId}/record`, payload);
    return data.data;
  },

  async createRazorpayOrder(invoiceId, amount = null) {
    const { data } = await api.post(`/payments/invoices/${invoiceId}/razorpay/order`, {
      amount,
    });
    return data.data;
  },

  async verifyRazorpayPayment(payload) {
    const { data } = await api.post('/payments/razorpay/verify', payload);
    return data.data;
  },

  async listPayments(params = {}) {
    const { data } = await api.get('/payments', { params });
    return data.data.payments;
  },

  async processRefund(paymentId, payload) {
    const { data } = await api.post(`/refunds/payments/${paymentId}`, payload);
    return data.data;
  },

  async listRefunds(params = {}) {
    const { data } = await api.get('/refunds', { params });
    return data.data.refunds;
  },

  async getSalesReport(params = {}) {
    const { data } = await api.get('/reports/sales', { params });
    return data.data;
  },
};
