import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { releaseAdminTempLock } from '@/services/adminApi';
import { ApiError } from '@/services/apiClient';
import { formatDisplayDate } from '@/utils/slots';

/** Releases an active guest checkout slot lock and refreshes admin & public availability queries. */
export function useReleaseTempLock(
  onFeedback?: (feedback: { tone: 'success' | 'error'; text: string }) => void,
) {
  const queryClient = useQueryClient();
  const [releasingLockId, setReleasingLockId] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (lockGroupId: string) => {
      setReleasingLockId(lockGroupId);
      return releaseAdminTempLock(lockGroupId);
    },
    onSuccess: (res) => {
      const refText = res.payment_ref ? ` (${res.payment_ref})` : '';
      onFeedback?.({
        tone: 'success',
        text: `Released temporary lock${refText} for ${formatDisplayDate(res.date)}. Slot(s) are open again.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'locks'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', res.date] });
    },
    onError: (err) => {
      onFeedback?.({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to release temporary lock.',
      });
    },
    onSettled: () => {
      setReleasingLockId(null);
    },
  });

  return {
    releasingLockId,
    releaseLock: (lockGroupId: string) => mutation.mutate(lockGroupId),
  };
}
