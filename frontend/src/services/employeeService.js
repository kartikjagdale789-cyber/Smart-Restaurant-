import { api } from './api';

export const employeeService = {
  async listEmployees(params = {}) {
    const { data } = await api.get('/employees', { params });
    return data.data;
  },

  async getEmployee(id) {
    const { data } = await api.get(`/employees/${id}`);
    return data.data;
  },

  async createEmployee(payload) {
    const { data } = await api.post('/employees', payload);
    return data.data;
  },

  async updateEmployee(id, payload) {
    const { data } = await api.put(`/employees/${id}`, payload);
    return data.data;
  },

  async toggleStatus(id, employmentStatus) {
    const { data } = await api.patch(`/employees/${id}/status`, { employmentStatus });
    return data.data;
  },

  async updateAssignments(id, payload) {
    const { data } = await api.patch(`/employees/${id}/assignments`, payload);
    return data.data;
  },

  async listAttendance(params = {}) {
    const { data } = await api.get('/employees/attendance', { params });
    return data.data;
  },

  async checkIn(payload = {}) {
    const { data } = await api.post('/employees/attendance/check-in', payload);
    return data.data.record;
  },

  async checkOut(payload = {}) {
    const { data } = await api.post('/employees/attendance/check-out', payload);
    return data.data.record;
  },

  async listShifts(params = {}) {
    const { data } = await api.get('/employees/shifts', { params });
    return data.data;
  },

  async createShift(payload) {
    const { data } = await api.post('/employees/shifts', payload);
    return data.data.shift;
  },

  async updateShift(shiftId, payload) {
    const { data } = await api.put(`/employees/shifts/${shiftId}`, payload);
    return data.data.shift;
  },

  async deleteShift(shiftId) {
    const { data } = await api.delete(`/employees/shifts/${shiftId}`);
    return data.data;
  },

  async listActivity(params = {}) {
    const { data } = await api.get('/employees/activity', { params });
    return data.data;
  },
};
