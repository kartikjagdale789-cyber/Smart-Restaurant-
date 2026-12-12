import { api } from './api';

export const supplierService = {
  async listSuppliers(params = {}) {
    const { data } = await api.get('/suppliers', { params });
    return data.data;
  },

  async getSupplier(id) {
    const { data } = await api.get(`/suppliers/${id}`);
    return data.data.supplier;
  },

  async createSupplier(payload) {
    const { data } = await api.post('/suppliers', payload);
    return data.data.supplier;
  },

  async updateSupplier(id, payload) {
    const { data } = await api.put(`/suppliers/${id}`, payload);
    return data.data.supplier;
  },

  async toggleStatus(id, isActive) {
    const { data } = await api.patch(`/suppliers/${id}/status`, { isActive });
    return data.data.supplier;
  },

  async deleteSupplier(id) {
    const { data } = await api.delete(`/suppliers/${id}`);
    return data.data;
  },

  async getSupplierPurchases(id) {
    const { data } = await api.get(`/suppliers/${id}/purchases`);
    return data.data;
  },

  async listPurchases(params = {}) {
    const { data } = await api.get('/purchases', { params });
    return data.data;
  },

  async createPurchase(payload) {
    const { data } = await api.post('/purchases', payload);
    return data.data;
  },

  async getPurchase(id) {
    const { data } = await api.get(`/purchases/${id}`);
    return data.data.purchase;
  },
};
