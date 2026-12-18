import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
  timeout: 30000,
});

export const getCategories = async () => (await api.get('/api/categories')).data.data;
export const getCompany = async () => (await api.get('/api/company')).data.data;
export const getProducts = async (params = {}) => (await api.get('/api/products', { params })).data.data;
export const getProduct = async (id) => (await api.get(`/api/products/${encodeURIComponent(id)}`)).data.data;
export const placeOrder = async (payload) => (await api.post('/api/orders', payload)).data;

export default api;
