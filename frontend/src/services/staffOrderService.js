import { api } from './api';

export const staffOrderService = {
  async listOrders(params = {}) {
    const { data } = await api.get('/staff/orders', { params });
    return data.data;
  },

  async getOrderById(id) {
    const { data } = await api.get(`/staff/orders/${id}`);
    return data.data.order;
  },

  async acceptOrder(id) {
    const { data } = await api.patch(`/staff/orders/${id}/accept`);
    const order = data.data.order;
    if (data.data.stockWarnings?.length) {
      order._stockWarnings = data.data.stockWarnings;
    }
    return order;
  },

  async rejectOrder(id, reason) {
    const { data } = await api.patch(`/staff/orders/${id}/reject`, { reason });
    return data.data.order;
  },

  async sendToKitchen(id) {
    const { data } = await api.post(`/staff/orders/${id}/send-to-kitchen`);
    return data.data;
  },

  async markServed(id) {
    const { data } = await api.patch(`/staff/orders/${id}/served`);
    return data.data.order;
  },

  async updatePriority(id, priority) {
    const { data } = await api.patch(`/staff/orders/${id}/priority`, { priority });
    return data.data.order;
  },

  async cancelOrder(id, reason = 'Cancelled by staff') {
    const { data } = await api.patch(`/staff/orders/${id}/cancel`, { reason });
    return data.data;
  },
};
