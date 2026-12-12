import { api } from './api';

export const inventoryService = {
  async getManagementOverview(params = {}) {
    const { data } = await api.get('/inventory/management-overview', { params });
    return data.data;
  },

  async listIngredients(params = {}) {
    const { data } = await api.get('/inventory', { params });
    return data.data;
  },

  async getIngredient(id) {
    const { data } = await api.get(`/inventory/${id}`);
    return data.data.ingredient;
  },

  async createIngredient(payload) {
    const { data } = await api.post('/inventory', payload);
    return data.data.ingredient;
  },

  async updateIngredient(id, payload) {
    const { data } = await api.put(`/inventory/${id}`, payload);
    return data.data.ingredient;
  },

  async toggleStatus(id, isActive) {
    const { data } = await api.patch(`/inventory/${id}/status`, { isActive });
    return data.data.ingredient;
  },

  async deleteIngredient(id) {
    const { data } = await api.delete(`/inventory/${id}`);
    return data.data;
  },

  async getAlerts(params = {}) {
    const { data } = await api.get('/inventory/alerts', { params });
    return data.data;
  },

  async listMovements(params = {}) {
    const { data } = await api.get('/inventory/movements', { params });
    return data.data;
  },

  async getHistory(id, params = {}) {
    const { data } = await api.get(`/inventory/${id}/history`, { params });
    return data.data;
  },

  async stockIn(id, payload) {
    const { data } = await api.post(`/inventory/${id}/stock-in`, payload);
    return data.data;
  },

  async stockOut(id, payload) {
    const { data } = await api.post(`/inventory/${id}/stock-out`, payload);
    return data.data;
  },

  async adjustStock(id, payload) {
    const { data } = await api.post(`/inventory/${id}/adjustment`, payload);
    return data.data;
  },

  async recordWastage(id, payload) {
    const { data } = await api.post(`/inventory/${id}/wastage`, payload);
    return data.data;
  },
};
