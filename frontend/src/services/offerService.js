import { api } from './api';

export const offerService = {
  async listOffers(params = {}) {
    const { data } = await api.get('/offers', { params });
    return data.data.offers;
  },

  async createOffer(payload) {
    const { data } = await api.post('/offers', payload);
    return data.data.offer;
  },

  async updateOffer(id, payload) {
    const { data } = await api.put(`/offers/${id}`, payload);
    return data.data.offer;
  },

  async deleteOffer(id) {
    const { data } = await api.delete(`/offers/${id}`);
    return data.data;
  },
};
