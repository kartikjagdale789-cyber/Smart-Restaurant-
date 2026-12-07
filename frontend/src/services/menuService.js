import { api } from './api';

export const menuService = {
  async listMenuItems(params = {}) {
    const { data } = await api.get('/menu', { params });
    return data.data;
  },

  async getMenuItemById(id) {
    const { data } = await api.get(`/menu/${id}`);
    return data.data.item;
  },

  async createMenuItem(payload) {
    const { data } = await api.post('/menu', payload);
    return data.data.item;
  },

  async updateMenuItem(id, payload) {
    const { data } = await api.put(`/menu/${id}`, payload);
    return data.data.item;
  },

  async updateAvailability(id, payload) {
    const { data } = await api.patch(`/menu/${id}/availability`, payload);
    return data.data.item;
  },

  async deleteMenuItem(id) {
    const { data } = await api.delete(`/menu/${id}`);
    return data.data;
  },
};
