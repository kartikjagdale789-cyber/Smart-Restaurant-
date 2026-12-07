import { api } from './api';

export const categoryService = {
  async listCategories(params = {}) {
    const { data } = await api.get('/categories', { params });
    return data.data.categories;
  },

  async createCategory(payload) {
    const { data } = await api.post('/categories', payload);
    return data.data.category;
  },

  async updateCategory(id, payload) {
    const { data } = await api.put(`/categories/${id}`, payload);
    return data.data.category;
  },

  async deleteCategory(id) {
    const { data } = await api.delete(`/categories/${id}`);
    return data.data;
  },
};
