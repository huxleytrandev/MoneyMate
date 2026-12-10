import { useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { signInWithProvider } from '@/services/social-auth.service';
import type { SocialProvider } from '@/types/social-auth.types';
export function useSocialSignIn() {
  const { establish } = useAuth();
  const [provider, setProvider] = useState<SocialProvider | null>(null),
    [error, setError] = useState('');
  const pending = useRef(false);
  async function signIn(selected: SocialProvider) {
    if (pending.current) return;
    pending.current = true;
    setProvider(selected);
    setError('');
    try {
      const result = await signInWithProvider(selected);
      if (result) await establish(result);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể đăng nhập.');
    } finally {
      pending.current = false;
      setProvider(null);
    }
  }
  return { signIn, provider, error, busy: provider !== null };
}
