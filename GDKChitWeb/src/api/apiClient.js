const getApiUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  return 'https://api.fund.gowthamcd.in/api';
};

const API_URL = getApiUrl();
const SERVER_BASE = API_URL.replace(/\/api\/?$/, '');

const resolveMediaUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  // If URL contains old hardcoded IPs with :5000/uploads, redirect to current server
  if (url.includes(':5000/uploads/')) {
    const filename = url.split(':5000/uploads/')[1];
    return `${SERVER_BASE}/uploads/${filename}`;
  }
  if (url.startsWith('/uploads/')) {
    return `${SERVER_BASE}${url}`;
  }
  return url;
};


const tokenStore = {
  getAccessToken() {
    return localStorage.getItem('accessToken');
  },
  getRefreshToken() {
    return localStorage.getItem('refreshToken');
  },
  getSessionId() {
    return localStorage.getItem('sessionId');
  },
  setTokens(accessToken, refreshToken, sessionId) {
    if (accessToken) localStorage.setItem('accessToken', accessToken);
    if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
    if (sessionId) localStorage.setItem('sessionId', sessionId);
  },
  clearTokens() {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('sessionId');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userName');
    localStorage.removeItem('userPhone');
    localStorage.removeItem('userId');
    try {
      sessionStorage.removeItem('webSessionUnlocked');
    } catch {
      // Ignore storage errors
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('dk-auth-invalidated'));
    }
  },
};

const safeJson = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  const text = await response.text();
  throw new Error(`Unexpected response: ${text.substring(0, 200)}`);
};

let refreshPromise = null;

const refreshAccessToken = async () => {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = tokenStore.getRefreshToken();
    if (!refreshToken) {
      const err = new Error('No refresh token');
      err.isAuthError = true;
      throw err;
    }

    const response = await fetch(`${API_URL}/auth/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    const data = await safeJson(response);
    if (!response.ok || !data?.success) {
      const err = new Error(data?.message || 'Refresh failed');
      if (response.status === 401 || response.status === 403) {
        err.isAuthError = true;
      }
      throw err;
    }

    tokenStore.setTokens(data.data.accessToken, refreshToken, data.data.sessionId);
    if (data.data.user?.role) {
      localStorage.setItem('userRole', data.data.user.role);
    }
    return data.data.accessToken;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
};

const makeRequest = async (path, options = {}) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineErr = new Error('No internet connection. Please check your network and try again.');
    offlineErr.isNetworkError = true;
    throw offlineErr;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const withToken = (token) => {
    const reqHeaders = { ...headers };
    const sid = tokenStore.getSessionId();
    if (token) reqHeaders.Authorization = `Bearer ${token}`;
    if (sid) reqHeaders['X-Session-Id'] = sid;
    return fetch(`${API_URL}${path}`, {
      ...options,
      headers: reqHeaders,
    });
  };

  let response;
  try {
    response = await withToken(tokenStore.getAccessToken());
  } catch (networkErr) {
    const wrapped = new Error('Unable to reach server. Please check your internet connection.');
    wrapped.isNetworkError = true;
    wrapped.cause = networkErr;
    throw wrapped;
  }

  const isAuthEndpoint =
    options.skipAuthRefresh ||
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh-token');

  if (!isAuthEndpoint && response.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      response = await withToken(newToken);
    } catch (error) {
      if (error?.isAuthError) {
        tokenStore.clearTokens();
      }
      throw error;
    }
  } else if (!isAuthEndpoint && response.status === 403) {
    try {
      const cloned = response.clone();
      const body = await cloned.json().catch(() => null);
      if (body && ['SESSION_INVALID', 'SESSION_REQUIRED', 'SESSION_MISMATCH', 'SESSION_ROLE_MISMATCH', 'ACCOUNT_INACTIVE'].includes(body.code)) {
        tokenStore.clearTokens();
      }
    } catch {
      // Non-JSON 403 stays as response
    }
  }

  return response;
};

export { API_URL, SERVER_BASE, resolveMediaUrl, makeRequest, safeJson, tokenStore };