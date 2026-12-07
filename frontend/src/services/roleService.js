import { api } from './api';

export const roleService = {
  async getRolesMatrix() {
    const { data } = await api.get('/roles');
    return data.data;
  },
};
