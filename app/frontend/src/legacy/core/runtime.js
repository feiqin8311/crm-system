const LOCAL_API_ORIGIN = 'http://localhost:7241';
const CURRENT_HOST = window.location.hostname;
const USE_LOCAL_API = CURRENT_HOST === 'localhost' || CURRENT_HOST === '127.0.0.1';

export const API_BASE = USE_LOCAL_API ? `${LOCAL_API_ORIGIN}/api/v1` : '/api/v1';
export const FILE_BASE = USE_LOCAL_API ? `${LOCAL_API_ORIGIN}/static` : '/static';
export const SIDEBAR_COLLAPSED_KEY = 'crm-sidebar-collapsed';

export function apiUrl(path) {
  return `${API_BASE}${path}`;
}

export function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function apiRequest(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 3 : 1;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(apiUrl(path), {
        credentials: 'include',
        headers: {
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers || {})
        },
        ...options,
        body: options.body ? JSON.stringify(options.body) : undefined
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(text || `Request failed: ${response.status}`);
      }

      if (response.status === 204) return null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return response.json();
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts) break;
      await wait(300 * attempt);
    }
  }

  throw lastError || new Error('Request failed');
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

export async function uploadProductImageFile(file) {
  const dataUrl = await readFileAsDataUrl(file);
  const base64 = dataUrl.split(',')[1] || '';
  const result = await apiRequest('/uploads/product-image', {
    method: 'POST',
    body: {
      fileName: file.name,
      contentType: file.type,
      dataBase64: base64
    }
  });
  return result?.path || '';
}
