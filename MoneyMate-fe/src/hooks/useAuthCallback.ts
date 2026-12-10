import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { completeSocialSignIn } from '@/services/social-auth.service';
import { socialAuthError, socialReturnTarget } from '@/helpers/social-auth';
export function useAuthCallback() {
  const params = useLocalSearchParams<{ error?: string; returnTo?: string }>();
  const router = useRouter();
  const { establish, session } = useAuth();
  const [error, setError] = useState(socialAuthError(params.error));
  useEffect(() => {
    if (params.error) {
      setError(socialAuthError(params.error));
      return;
    }
    setError('');
    let active = true;
    async function finish() {
      try {
        const result = await completeSocialSignIn();
        if (!active) return;
        await establish(result);
        router.replace(socialReturnTarget(params.returnTo));
      } catch {
        if (active) setError('Chưa hoàn tất đăng nhập. Hãy quay lại và thử lại.');
      }
    }
    void finish();
    return () => {
      active = false;
    };
  }, [params.error, params.returnTo, establish, router]);
  return { error, back: () => router.replace(session ? '/profile' : '/login') };
}
