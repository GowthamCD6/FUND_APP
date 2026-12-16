import { makeRequest, safeJson, tokenStore } from './apiClient.js';

const DEVICE_STORAGE_KEY = 'gdk_device_id';
const IDB_NAME = 'dk_device_store';
const IDB_STORE = 'device_meta';

const readIdbDeviceId = () =>
  new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get(DEVICE_STORAGE_KEY);
          getReq.onsuccess = () => {
            db.close();
            resolve(getReq.result || null);
          };
          getReq.onerror = () => {
            db.close();
            resolve(null);
          };
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

const writeIdbDeviceId = (id) => {
  if (typeof indexedDB === 'undefined' || !id) return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(id, DEVICE_STORAGE_KEY);
        tx.oncomplete = () => db.close();
      } catch {
        // Ignore IndexedDB quota/private mode errors
      }
    };
  } catch {
    // Ignore IndexedDB errors
  }
};

const detectBrowserAndOs = () => {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

  let platform = 'Web';
  if (/android/i.test(ua)) platform = 'Android';
  else if (/iPad|iPhone|iPod/.test(ua)) platform = 'iOS';
  else if (/Windows/i.test(ua)) platform = 'Windows';
  else if (/Macintosh|Mac OS/i.test(ua)) platform = 'macOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';

  // Detect specific browser engines before generic Chrome/Safari checks
  let browser = 'Browser';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (typeof navigator !== 'undefined' && navigator.brave) browser = 'Brave';
  else if (/chrome|chromium|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';

  return { browser, platform };
};

const getWebglSignature = () => {
  try {
    if (typeof document === 'undefined') return '';
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return '';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || '';
      const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '';
      return `${vendor}|${renderer}`;
    }
    return gl.getParameter(gl.RENDERER) || '';
  } catch {
    return '';
  }
};

const getCanvasSignature = () => {
  try {
    if (typeof document === 'undefined') return '';
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillStyle = '#411E73';
    ctx.fillRect(10, 8, 80, 20);
    ctx.fillStyle = '#E5C158';
    ctx.fillText('DK-CHIT-FP', 14, 12);
    return canvas.toDataURL().slice(-64);
  } catch {
    return '';
  }
};

const hashString = async (input) => {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 20);
  }
  // FNV-1a fallback for non-secure HTTP contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 20);
};

const getOrCreateDeviceId = async (browser) => {
  let id = null;
  try {
    id = localStorage.getItem(DEVICE_STORAGE_KEY);
  } catch {
    id = null;
  }
  if (id) {
    writeIdbDeviceId(id);
    return id;
  }

  id = await readIdbDeviceId();
  if (id) {
    try {
      localStorage.setItem(DEVICE_STORAGE_KEY, id);
    } catch {
      // Ignore storage error
    }
    return id;
  }

  // Deterministic browser-hardware fingerprint (browsers cannot read OS NIC MAC addresses directly)
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const scr = typeof screen !== 'undefined' ? screen : {};
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }

  const rawSignals = [
    browser,
    nav.platform || '',
    String(nav.hardwareConcurrency || ''),
    String(nav.deviceMemory || ''),
    `${scr.width || 0}x${scr.height || 0}x${scr.colorDepth || 0}`,
    String(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
    nav.language || '',
    tz,
    getWebglSignature(),
    getCanvasSignature(),
  ].join('|');

  const digest = await hashString(rawSignals);
  const tag = browser.toLowerCase().replace(/[^a-z0-9]/g, '') || 'web';
  id = `web_${tag}_${digest}`;

  try {
    localStorage.setItem(DEVICE_STORAGE_KEY, id);
  } catch {
    // Ignore private mode restrictions
  }
  writeIdbDeviceId(id);
  return id;
};

const getDeviceDetails = async () => {
  const { browser, platform } = detectBrowserAndOs();
  const deviceId = await getOrCreateDeviceId(browser);
  const hwPlatform = typeof navigator !== 'undefined' && navigator.platform ? navigator.platform : platform;

  return {
    deviceId,
    deviceName: `${browser} (${platform} Web)`,
    devicePlatform: 'Web',
    deviceModel: `${browser} · ${hwPlatform}`,
  };
};

const login = async (phone, password) => {
  const device = await getDeviceDetails();

  const response = await makeRequest('/auth/login', {
    method: 'POST',
    skipAuthRefresh: true,
    body: JSON.stringify({ 
      phone, 
      password,
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      devicePlatform: device.devicePlatform,
      deviceModel: device.deviceModel
    }),
  });

  const data = await safeJson(response);
  if (!response.ok || !data?.success) {
    const error = new Error(data?.message || 'Login failed');
    error.code = data?.code;
    error.data = data?.data;
    throw error;
  }

  const serverSessionId = data?.data?.sessionId || response.headers?.get('x-session-id') || '';
  if (!serverSessionId) {
    localStorage.removeItem('sessionId');
  }

  tokenStore.setTokens(data.data.accessToken, data.data.refreshToken, serverSessionId || undefined);
  localStorage.setItem('userRole', data.data.user?.role || '');
  localStorage.setItem('userName', data.data.user?.username || '');
  localStorage.setItem('userPhone', data.data.user?.phone || '');
  localStorage.setItem('userId', data.data.user?.id || '');

  return {
    ...data.data.user,
    sessionId: serverSessionId || tokenStore.getSessionId() || '',
  };
};

const logout = async () => {
  const refreshToken = tokenStore.getRefreshToken();
  const sessionId = tokenStore.getSessionId();
  try {
    if (refreshToken || sessionId) {
      await makeRequest('/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
        body: JSON.stringify({ refreshToken, sessionId }),
      });
    }
  } finally {
    tokenStore.clearTokens();
  }
};

const verifySession = async () => {
  const response = await makeRequest('/auth/verify-session');
  const data = await safeJson(response);
  if (!response.ok || !data?.success) {
    const err = new Error(data?.message || 'Session verification failed');
    err.code = data?.code;
    throw err;
  }
  return {
    ...data.data.user,
    sessionId: data.data.sessionId || tokenStore.getSessionId() || '',
  };
};

const getProfile = async () => {
  const response = await makeRequest('/auth/profile');
  const data = await safeJson(response);
  if (!response.ok || !data?.success) {
    const err = new Error(data?.message || 'Profile failed');
    err.code = data?.code;
    throw err;
  }
  return {
    ...data.data.user,
    sessionId: data.data.sessionId || tokenStore.getSessionId() || '',
  };
};

const getStoredRole = () => localStorage.getItem('userRole') || '';
const getStoredName = () => localStorage.getItem('userName') || '';
const getStoredPhone = () => localStorage.getItem('userPhone') || '';
const getStoredId = () => localStorage.getItem('userId') || '';
const getStoredSessionId = () => localStorage.getItem('sessionId') || '';

export {
  login,
  logout,
  verifySession,
  getProfile,
  getStoredRole,
  getStoredName,
  getStoredPhone,
  getStoredId,
  getStoredSessionId,
};
