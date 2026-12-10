import { useCallback, useEffect, useRef, useState } from 'react';
import { linkedProviders, connectProvider, accountSecurity } from '@/services/social-auth.service';
import type { SocialProvider, AccountSecurity } from '@/types/social-auth.types';
export function useSocialConnections() {
  const [linked, setLinked] = useState<string[]>([]),
    [security, setSecurity] = useState<AccountSecurity | null>(null),
    [pending, setPending] = useState<SocialProvider | null>(null),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const writing = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const [providers, status] = await Promise.all([linkedProviders(), accountSecurity()]);
      setLinked(providers);
      setSecurity(status);
      setError('');
    } catch {
      setError('Không tải được phương thức đăng nhập.');
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function connect(provider: SocialProvider) {
    if (writing.current) return;
    writing.current = true;
    setPending(provider);
    setError('');
    setMessage('');
    try {
      const connected = await connectProvider(provider);
      await refresh();
      if (connected) setMessage('Đã liên kết phương thức đăng nhập.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể liên kết.');
    } finally {
      writing.current = false;
      setPending(null);
    }
  }
  return { linked, security, pending, error, message, refresh, connect };
}
