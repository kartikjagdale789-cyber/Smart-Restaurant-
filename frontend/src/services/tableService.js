import { api } from './api';

export const tableService = {
  async listTables(params = {}) {
    const { data } = await api.get('/tables', { params });
    return data.data.tables;
  },

  async createTable(payload) {
    const { data } = await api.post('/tables', payload);
    return data.data.table;
  },

  async updateTable(id, payload) {
    const { data } = await api.put(`/tables/${id}`, payload);
    return data.data.table;
  },

  async deleteTable(id) {
    const { data } = await api.delete(`/tables/${id}`);
    return data.data;
  },

  async getTableQr(id) {
    const { data } = await api.get(`/tables/${id}/qr`);
    return data.data;
  },

  async generateTableQr(id) {
    const { data } = await api.post(`/tables/${id}/generate-qr`);
    return data.data;
  },

  async revokeTableQr(id) {
    const { data } = await api.post(`/tables/${id}/revoke-qr`);
    return data.data.table;
  },
};
