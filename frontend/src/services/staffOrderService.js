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
    return data.data.order;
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
};
