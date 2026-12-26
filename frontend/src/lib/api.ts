import { supabase } from './supabase';

const isExternalTunnel =
  typeof window !== 'undefined' &&
  (window.location.hostname.includes('ngrok') || window.location.hostname.includes('trycloudflare'));

export const API_BASE_URL = isExternalTunnel
  ? ''
  : (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8000';

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) detail = errBody.detail;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}
