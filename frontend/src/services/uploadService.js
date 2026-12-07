import { api } from './api';

export const uploadService = {
  async uploadImage(file) {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/uploads/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data.data;
  },
};
