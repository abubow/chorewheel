import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

const fallbackUrl = (Constants.expoConfig?.extra as any)?.apiUrl as string | undefined;
const API_URL = fallbackUrl || 'http://localhost:4000';

const TOKEN_KEY = 'chorewheel.token';

export async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}
export async function setToken(token: string | null) {
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

type FetchOpts = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: any;
  headers?: Record<string, string>;
  authed?: boolean;
};

export class ApiError extends Error {
  status: number;
  payload: any;
  constructor(status: number, payload: any) {
    super(payload?.error || `HTTP ${status}`);
    this.status = status;
    this.payload = payload;
  }
}

export async function api<T = any>(path: string, opts: FetchOpts = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers || {}),
  };
  if (opts.authed !== false) {
    const t = await getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/**
 * Multipart upload helper. `parts` must contain at least one File / { uri, name, type }.
 * Other fields go in as plain strings.
 */
export async function apiUpload<T = any>(
  path: string,
  parts: Record<string, any>
): Promise<T> {
  const form = new FormData();
  for (const [k, v] of Object.entries(parts)) {
    if (v && typeof v === 'object' && (v as any).uri) {
      form.append(k, v as any);
    } else if (v !== undefined && v !== null) {
      form.append(k, String(v));
    }
  }
  const headers: Record<string, string> = {};
  const t = await getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: form as any,
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const API_BASE = API_URL;
