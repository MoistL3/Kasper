import axios from 'axios';

export const AUTH_UNAUTHORIZED_EVENT = 'kasper:unauthorized';

const getStoredToken = () => {
    try {
        return localStorage.getItem('kasper_token');
    } catch {
        // Storage can be unavailable in locked-down browser contexts.
        return null;
    }
};

const api = axios.create({
    baseURL: (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, ''),
});

api.interceptors.request.use(
    (config) => {
        const token = getStoredToken();
        if (token) {
            config.headers = config.headers ?? {};
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// A protected endpoint returning 401 means the current session is no longer valid.
// AuthContext listens for this event and clears the in-memory user as well as the token.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 && getStoredToken() && typeof window !== 'undefined') {
            window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
        }
        return Promise.reject(error);
    }
);

export default api;