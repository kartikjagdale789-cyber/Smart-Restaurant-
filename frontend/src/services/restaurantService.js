import { api } from './api';

export const restaurantService = {
  async getMyRestaurant() {
    const { data } = await api.get('/restaurants/my');
    return data.data.restaurant;
  },

  async listRestaurants() {
    const { data } = await api.get('/restaurants');
    return data.data.restaurants;
  },

  async getRestaurantById(id) {
    const { data } = await api.get(`/restaurants/${id}`);
    return data.data.restaurant;
  },

  async createRestaurant(payload) {
    const { data } = await api.post('/restaurants', payload);
    return data.data.restaurant;
  },

  async updateRestaurant(id, payload) {
    const { data } = await api.put(`/restaurants/${id}`, payload);
    return data.data.restaurant;
  },
};
