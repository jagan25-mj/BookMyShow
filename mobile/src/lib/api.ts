import { API_URL } from './config';
import type {
  BookingDetail, BookingSummary, City, EventResponse, HomeData, MovieCard, PaymentStart, Quote, SearchResults, SeatState,
  ServerConfig, Showtime, User,
} from './types';

/** An error the server or the network gave. `code` is stable; `message` is for people. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
  /** True when the phone could not reach the server at all. */
  get offline() {
    return this.code === 'OFFLINE' || this.code === 'TIMEOUT';
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Set by the auth provider: the session token, and what to do when the server rejects it. */
export function setSession(t: string | null, onExpired?: () => void) {
  token = t;
  if (onExpired) onUnauthorized = onExpired;
}

type Init = { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; auth?: boolean; timeoutMs?: number; signal?: AbortSignal };

export async function request<T>(path: string, init: Init = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token && init.auth !== false) headers.Authorization = `Bearer ${token}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 20_000);
  init.signal?.addEventListener('abort', () => ctrl.abort());
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal,
    });
  } catch {
    if (init.signal?.aborted) throw new ApiError(0, 'ABORTED', 'Cancelled.');
    throw ctrl.signal.aborted
      ? new ApiError(0, 'TIMEOUT', 'The server took too long to answer. Check your connection and try again.')
      : new ApiError(0, 'OFFLINE', "You're offline. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok) {
    const code = json?.code ?? `HTTP_${res.status}`;
    if (res.status === 401 && code === 'AUTH_REQUIRED' && token) onUnauthorized?.();
    throw new ApiError(res.status, code, json?.error ?? 'Something went wrong. Please try again.');
  }
  return json as T;
}

const q = (params: Record<string, string | number | undefined | null>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return s ? `?${s}` : '';
};

export type When = 'today' | 'weekend' | 'week' | 'month';

export const api = {
  config: () => request<ServerConfig>('/api/mobile/config', { auth: false }),

  signIn: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/mobile/auth/sign-in', { method: 'POST', body: { email, password }, auth: false }),
  signUp: (name: string, email: string, password: string) =>
    request<{ token: string; user: User }>('/api/mobile/auth/sign-up', { method: 'POST', body: { name, email, password }, auth: false }),
  signOut: () => request<{ ok: true }>('/api/mobile/auth/sign-out', { method: 'POST', timeoutMs: 5000 }),
  me: () => request<{ user: User; unread: number }>('/api/mobile/me'),

  home: (p: { city?: string; category?: string; when?: When; maxPrice?: number } = {}) => request<HomeData>(`/api/mobile/home${q(p)}`, { auth: false }),
  /** The Grandstand city nearest a position. */
  nearestCity: (lat: number, lon: number) =>
    request<{ city: City; km: number }>(`/api/mobile/nearest-city${q({ lat: lat.toFixed(3), lon: lon.toFixed(3) })}`, { auth: false }),
  search: (text: string, signal?: AbortSignal) => request<SearchResults>(`/api/mobile/search${q({ q: text })}`, { auth: false, signal }),
  movie: (slug: string, city: string) =>
    request<{ movie: MovieCard; showtimes: Showtime[] }>(`/api/mobile/movies/${encodeURIComponent(slug)}${q({ city })}`, { auth: false }),
  event: (idOrSlug: string) => request<EventResponse>(`/api/mobile/events/${encodeURIComponent(idOrSlug)}`, { auth: false }),
  seatState: (eventId: string) => request<SeatState>(`/api/mobile/events/${eventId}/state`, { timeoutMs: 8000 }),

  hold: (eventId: string, seats: number[]) =>
    request<{ holdId: string; expiresAt: string }>('/api/mobile/holds', { method: 'POST', body: { eventId, seats } }),
  release: (holdId: string) => request<{ ok: true }>(`/api/mobile/holds/${holdId}`, { method: 'DELETE' }),
  quote: (holdId: string, promo?: string | null) => request<Quote>(`/api/mobile/holds/${holdId}/quote${q({ promo })}`),
  confirm: (holdId: string, promo?: string | null) =>
    request<{ ref: string }>(`/api/mobile/holds/${holdId}/confirm`, { method: 'POST', body: { promo: promo ?? null } }),
  startPayment: (holdId: string, promo?: string | null) =>
    request<PaymentStart>(`/api/mobile/holds/${holdId}/pay`, { method: 'POST', body: { promo: promo ?? null } }),
  completePayment: (orderId: string, paymentId: string, signature: string) =>
    request<{ ref: string }>('/api/mobile/payments/complete', { method: 'POST', body: { orderId, paymentId, signature }, timeoutMs: 45_000 }),

  bookings: () => request<{ bookings: BookingSummary[] }>('/api/mobile/bookings'),
  booking: (ref: string) => request<{ booking: BookingDetail }>(`/api/mobile/bookings/${encodeURIComponent(ref)}`),
  cancel: (ref: string) => request<{ ok: true }>(`/api/mobile/bookings/${encodeURIComponent(ref)}/cancel`, { method: 'POST' }),
  tickets: () => request<{ syncedAt: string; bookings: BookingDetail[] }>('/api/mobile/tickets'),
};
