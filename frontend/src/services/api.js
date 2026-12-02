import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor to attach JWT token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('seehat_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor to handle global 401 Unauthorized on protected sessions
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const reqUrl = error.config?.url || '';
    const isAuthRequest = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/2fa/');

    if (error.response && error.response.status === 401 && !isAuthRequest) {
      localStorage.removeItem('seehat_token');
      localStorage.removeItem('seehat_user');
      const path = window.location.pathname;
      if (path !== '/' && !path.startsWith('/login')) {
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
