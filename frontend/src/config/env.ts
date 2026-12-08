/**
 * Typed frontend environment configuration.
 * API base URL is configurable via VITE_API_BASE_URL.
 */
export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'Tecton Turf',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, ''),
} as const;

