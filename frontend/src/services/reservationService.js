import { api } from './api';

export const reservationService = {
  async getAvailability(params = {}) {
    const { data } = await api.get('/reservations/availability', { params });
    return data.data;
  },

  async listReservations(params = {}) {
    const { data } = await api.get('/reservations', { params });
    return data.data;
  },

  async getReservation(id) {
    const { data } = await api.get(`/reservations/${id}`);
    return data.data.reservation;
  },

  async createReservation(payload) {
    const { data } = await api.post('/reservations', payload);
    return data.data.reservation;
  },

  async updateReservation(id, payload) {
    const { data } = await api.put(`/reservations/${id}`, payload);
    return data.data.reservation;
  },

  async updateStatus(id, status) {
    const { data } = await api.patch(`/reservations/${id}/status`, { status });
    return data.data.reservation;
  },

  async deleteReservation(id) {
    const { data } = await api.delete(`/reservations/${id}`);
    return data.data;
  },
};
