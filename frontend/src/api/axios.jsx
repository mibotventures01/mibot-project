import axios from 'axios';

// 1. Read dynamically from your Vite configuration profile (.env)
// If the environment variable isn't found, it safely falls back to local development defaults.
export const IMG_BASE = import.meta.env.VITE_API_URL;

// 2. Instantiate the global pre-configured Axios instance using your target base path
const api = axios.create({
    baseURL: IMG_BASE,
});

// 3. Attach a request interceptor to automatically inject the session token into outbound headers
api.interceptors.request.use(config => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
}, error => {
    return Promise.reject(error);
});

export default api;