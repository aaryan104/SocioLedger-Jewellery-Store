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

export default api;
