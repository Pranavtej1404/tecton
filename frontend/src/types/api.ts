export interface ApiErrorPayload {
  detail?: string;
  code?: string;
}

export interface HealthResponse {
  status: 'ok';
  service: string;
  environment: string;
  version: string;
}

export interface DatabaseHealthResponse {
  status: 'ok' | 'unavailable';
  database: string;
  detail?: string;
}

