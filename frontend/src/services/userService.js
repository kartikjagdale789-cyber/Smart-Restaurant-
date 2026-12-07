import { api } from './api';

export const userService = {
  async listUsers(params = {}) {
    const { data } = await api.get('/users', { params });
    return data.data;
  },

  async getUserById(id) {
    const { data } = await api.get(`/users/${id}`);
    return data.data.user;
  },

  async createUser(payload) {
    const { data } = await api.post('/users', payload);
    return data.data.user;
  },

  async updateUser(id, payload) {
    const { data } = await api.put(`/users/${id}`, payload);
    return data.data.user;
  },

  async updateUserStatus(id, status) {
    const { data } = await api.patch(`/users/${id}/status`, { status });
    return data.data.user;
  },
};
