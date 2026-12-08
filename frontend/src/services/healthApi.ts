import { apiRequest } from '@/services/apiClient';
import type { DatabaseHealthResponse, HealthResponse } from '@/types/api';

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health');
}

export function fetchDatabaseHealth(): Promise<DatabaseHealthResponse> {
  return apiRequest<DatabaseHealthResponse>('/health/db');
}

