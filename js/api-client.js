/* Modular Local Fetch API Client for BelajarKuy */

const TOKEN_STORAGE_KEY = 'bkuy_auth_token';

export function getStoredToken() {
  try {
    return (
      window.localStorage.getItem(TOKEN_STORAGE_KEY) ||
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function setStoredToken(token, rememberMe = true) {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    if (!token) return;
    if (rememberMe) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage quota blocks
  }
}

export function clearStoredToken() {
  setStoredToken('', true);
}

async function request(method, path, body = undefined, isUpload = false) {
  const headers = {};
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const options = {
    method,
    headers,
    credentials: 'include',
  };

  if (body !== undefined) {
    if (isUpload && body instanceof FormData) {
      options.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }

  const response = await fetch(path, options);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : { raw: await response.text().catch(() => '') };

  if (!response.ok) {
    const looksLikeStatic404 = !contentType.includes('application/json') && (response.status === 404 || response.status === 405);
    const errMsg = looksLikeStatic404
      ? 'Endpoint API lokal belum aktif (hanya halaman statis yang berjalan). Jalankan "npm install && npm start" di Node.js lalu buka http://localhost:3000.'
      : (data?.error || data?.message || `Permintaan gagal (${response.status}).`);
    const err = new Error(errMsg);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: (path) => request('DELETE', path),
  upload: (path, formData) => request('POST', path, formData, true),
};
