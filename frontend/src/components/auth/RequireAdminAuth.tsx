import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoadingIndicator } from '@/components/ui/StateFeedback';
import { useAdminSession } from '@/hooks/useAdminAuth';

export function RequireAdminAuth({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { isLoading, isError, data } = useAdminSession(true);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-turf-sage turf-texture flex items-center justify-center p-6">
        <LoadingIndicator label="Verifying club staff session..." />
      </div>
    );
  }

  if (isError || !data) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
