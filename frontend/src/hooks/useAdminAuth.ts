import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { adminLogin, adminLogout, fetchAdminMe } from '@/services/adminApi';
import { setAdminAccessToken } from '@/services/apiClient';

export const ADMIN_ME_QUERY_KEY = ['admin', 'me'] as const;

export function useAdminSession(enabled = true) {
  return useQuery({
    queryKey: ADMIN_ME_QUERY_KEY,
    queryFn: fetchAdminMe,
    enabled,
    retry: false,
    staleTime: 60_000,
  });
}

export function useAdminAuthActions() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const loginMutation = useMutation({
    mutationFn: adminLogin,
    onSuccess: (data) => {
      if (data.access_token) {
        setAdminAccessToken(data.access_token);
      }
      queryClient.setQueryData(ADMIN_ME_QUERY_KEY, data.admin);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: adminLogout,
    onSettled: () => {
      setAdminAccessToken(null);
      queryClient.removeQueries({ queryKey: ['admin'] });
      navigate('/admin/login', { replace: true });
    },
  });

  return { loginMutation, logoutMutation };
}
