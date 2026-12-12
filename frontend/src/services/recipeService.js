import { api } from './api';

export const recipeService = {
  async listRecipes(params = {}) {
    const { data } = await api.get('/recipes', { params });
    return data.data;
  },

  async getRecipe(id) {
    const { data } = await api.get(`/recipes/${id}`);
    return data.data.recipe;
  },

  async createRecipe(payload) {
    const { data } = await api.post('/recipes', payload);
    return data.data.recipe;
  },

  async updateRecipe(id, payload) {
    const { data } = await api.put(`/recipes/${id}`, payload);
    return data.data.recipe;
  },

  async deleteRecipe(id) {
    const { data } = await api.delete(`/recipes/${id}`);
    return data.data;
  },
};
