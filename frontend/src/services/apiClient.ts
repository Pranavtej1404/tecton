import { env } from '@/config/env';
import type { ApiErrorPayload } from '@/types/api';

/**
 * Normalized API error thrown by apiRequest.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly payload?: unknown;

  constructor(message: string, status: number, code?: string, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
}

const ADMIN_TOKEN_STORAGE_KEY = 'tecton_admin_token';
let memoryAdminToken: string | null = null;

export function getAdminAccessToken(): string | null {
  if (memoryAdminToken) return memoryAdminToken;
  try {
    const stored = window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    memoryAdminToken = stored;
    return stored;
  } catch {
    return memoryAdminToken;
  }
}

export function setAdminAccessToken(token: string | null): void {
  memoryAdminToken = token;
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

/**
 * Shared HTTP client configured against VITE_API_BASE_URL.
 * Sends credentials and optional Bearer token for cross-origin admin sessions.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, timeoutMs = 45000, ...rest } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${env.apiBaseUrl}${normalizedPath}`;
  const isAdminPath = normalizedPath.startsWith('/admin');
  const adminToken = isAdminPath ? getAdminAccessToken() : null;

  try {
    const response = await fetch(url, {
      ...rest,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      if (response.status === 401 && isAdminPath && !normalizedPath.startsWith('/admin/auth/login')) {
        setAdminAccessToken(null);
      }
      const errorPayload = (isJson ? data : undefined) as ApiErrorPayload | undefined;
      const message = errorPayload?.detail || `Request failed with status ${response.status}`;
      throw new ApiError(message, response.status, errorPayload?.code, data);
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('Request timed out', 408, 'REQUEST_TIMEOUT');
    }
    throw new ApiError(
      error instanceof Error ? error.message : 'Network request failed',
      0,
      'NETWORK_ERROR',
    );
  } finally {
    window.clearTimeout(timer);
  }
}

