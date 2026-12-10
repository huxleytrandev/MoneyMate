import { useCallback, useEffect, useState } from 'react';
import { authOptions, socialLoginNeedsBuild } from '@/services/social-auth.service';
import type { SocialAuthOptions } from '@/types/social-auth.types';
export function useSocialAuthOptions() {
  const [options, setOptions] = useState<SocialAuthOptions>({ google: false, telegram: false });
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const needsBuild = socialLoginNeedsBuild();
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setOptions(await authOptions());
      setError('');
    } catch {
      setError('Chưa thể tải các phương thức đăng nhập khác.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { options, loading, error, reload, needsBuild };
}
