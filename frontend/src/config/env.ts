/**
 * Normalize VITE_API_BASE_URL so both origin-only URLs (e.g. https://api.example.com)
 * and full prefixed URLs (e.g. https://api.example.com/api/v1 or /api/v1) resolve cleanly.
 */
export function normalizeApiBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '/api/v1';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!parsed.pathname || parsed.pathname === '/') {
        return `${parsed.origin}/api/v1`;
      }
    } catch {
      // Fall back to trimmed value if URL parsing fails
    }
  }
  return trimmed;
}

/**
 * Typed frontend environment configuration.
 * API base URL is configurable via VITE_API_BASE_URL.
 */
export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'Tecton Turf',
  apiBaseUrl: normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
} as const;

