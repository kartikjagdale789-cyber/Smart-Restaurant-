import { api } from './api';

export const kitchenService = {
  async listStations(params = {}) {
    const { data } = await api.get('/kitchen/stations', { params });
    return data.data;
  },

  async createStation(payload) {
    const { data } = await api.post('/kitchen/stations', payload);
    return data.data.station;
  },

  async updateStation(id, payload) {
    const { data } = await api.put(`/kitchen/stations/${id}`, payload);
    return data.data.station;
  },

  async deleteStation(id) {
    const { data } = await api.delete(`/kitchen/stations/${id}`);
    return data.data;
  },

  async listTickets(params = {}) {
    const { data } = await api.get('/kitchen/tickets', { params });
    return data.data.tickets;
  },

  async getTicketById(id) {
    const { data } = await api.get(`/kitchen/tickets/${id}`);
    return data.data.ticket;
  },

  async acceptTicket(id) {
    const { data } = await api.patch(`/kitchen/tickets/${id}/accept`);
    return data.data.ticket;
  },

  async startTicket(id) {
    const { data } = await api.patch(`/kitchen/tickets/${id}/start`);
    return data.data.ticket;
  },

  async markTicketReady(id) {
    const { data } = await api.patch(`/kitchen/tickets/${id}/ready`);
    return data.data;
  },

  async cancelTicket(id) {
    const { data } = await api.patch(`/kitchen/tickets/${id}/cancel`);
    return data.data;
  },

  async updateTicketPriority(id, priority) {
    const { data } = await api.patch(`/kitchen/tickets/${id}/priority`, { priority });
    return data.data.ticket;
  },
};
