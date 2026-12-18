import axios from 'axios';

const defaultBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return `${window.location.protocol}//${window.location.hostname}:8000`;
  }
  return '';
};

const api = axios.create({
  baseURL: defaultBaseUrl(),
  timeout: 30000,
});

export const getCategories = async () => (await api.get('/api/categories')).data.data;
export const getCompany = async () => (await api.get('/api/company')).data.data;
export const getProducts = async (params = {}) => (await api.get('/api/products', { params })).data.data;
export const getProduct = async (id) => (await api.get(`/api/products/${encodeURIComponent(id)}`)).data.data;
export const placeOrder = async (payload) => (await api.post('/api/orders', payload)).data;
export const getOrders = async (email) => (await api.get('/api/orders', { params: { email } })).data.data;

export const getSiteSettings = async () => (await api.get('/api/settings')).data.data;
export const getAdminRoles = async () => (await api.get('/api/admin/roles')).data.data;
export const adminLogin = async (username, passcode) =>
  (await api.post('/api/admin/login', { username, passcode })).data;
export const getAdminMe = async (token) =>
  (await api.get('/api/admin/me', { headers: { 'X-Admin-Token': token } })).data.user;
export const updateAdminSettings = async (token, settings) =>
  (await api.put('/api/admin/settings', { settings }, { headers: { 'X-Admin-Token': token } })).data.data;
export const resetAdminSettings = async (token) =>
  (await api.post('/api/admin/settings/reset', {}, { headers: { 'X-Admin-Token': token } })).data.data;
export const getAdminOrders = async (token) =>
  (await api.get('/api/admin/orders', { headers: { 'X-Admin-Token': token } })).data.data;
export const updateAdminOrder = async (token, orderId, patch) =>
  (await api.patch(`/api/admin/orders/${orderId}`, patch, { headers: { 'X-Admin-Token': token } })).data.data;

export const getAdminUsers = async (token) =>
  (await api.get('/api/admin/users', { headers: { 'X-Admin-Token': token } })).data.data;
export const createAdminUser = async (token, payload) =>
  (await api.post('/api/admin/users', payload, { headers: { 'X-Admin-Token': token } })).data.data;
export const updateAdminUser = async (token, userId, payload) =>
  (await api.patch(`/api/admin/users/${userId}`, payload, { headers: { 'X-Admin-Token': token } })).data.data;
export const deleteAdminUser = async (token, userId) =>
  (await api.delete(`/api/admin/users/${userId}`, { headers: { 'X-Admin-Token': token } })).data;

export const createPaymentSession = async (payload) => (await api.post('/api/payments/create-session', payload)).data;
export const verifyPayment = async (payload) => (await api.post('/api/payments/verify', payload)).data;

export default api;
