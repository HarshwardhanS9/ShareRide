import axios from 'axios';

export const STORAGE_KEY = 'shareride_user';

// In development the CRA proxy (package.json "proxy") forwards /api to the Express server,
// so no backend URL is hard-coded. For a split deployment set REACT_APP_API_URL.
export const API_ORIGIN = process.env.REACT_APP_API_URL || '';

const api = axios.create({ baseURL: `${API_ORIGIN}/api` });

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

// Attach the token to every request from this one place.
api.interceptors.request.use((config) => {
  const user = getStoredUser();
  if (user?.token) config.headers.Authorization = `Bearer ${user.token}`;
  return config;
});

// An expired/invalid token (401) or a blocked account (403 on profile) ends the session everywhere.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const hadToken = Boolean(getStoredUser()?.token);
    const blocked = status === 403 && /blocked/i.test(err.response?.data?.message || '');
    if (hadToken && (status === 401 || blocked)) {
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: err.response?.data?.message }));
    }
    return Promise.reject(err);
  }
);

/** Best error message from an axios error. */
export function errorMessage(err, fallback = 'Something went wrong') {
  if (err?.response?.status === 413) return 'Upload too large - use smaller files (PDFs under 2 MB)';
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.request && !err?.response) return 'Cannot reach the server';
  return fallback;
}

export default api;
