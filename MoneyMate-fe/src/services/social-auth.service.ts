import { passwordSchema } from '@/schemas/auth.schema';
import { Platform } from 'react-native';
import { buildAuthCallback } from '@/helpers/auth-callback';
import Constants from 'expo-constants';
import { authClient } from '@/configs/auth.config';
import { requireAuthData } from '@/helpers/auth';
import type { SocialProvider, SocialAuthOptions, AccountSecurity } from '@/types/social-auth.types';
import { api } from './api.service';
import { currentUser } from './auth.service';
export function socialLoginNeedsBuild() {
  return Platform.OS !== 'web' && Constants.executionEnvironment === 'storeClient';
}
function callbackURL(target: 'home' | 'profile') {
  return buildAuthCallback({
    platform: Platform.OS === 'web' ? 'web' : 'native',
    target,
    webOrigin:
      Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined,
  });
}
function assertSocialRuntime() {
  if (socialLoginNeedsBuild())
    throw new Error(
      'Hãy dùng bản cài thử MoneyMate hoặc phiên bản web để đăng nhập Google/Telegram.',
    );
}
export const authOptions = () => api<SocialAuthOptions>('/auth-options');
export async function signInWithProvider(provider: SocialProvider) {
  assertSocialRuntime();
  const url = callbackURL('home');
  requireAuthData(
    await authClient.signIn.social({
      provider,
      callbackURL: url,
      newUserCallbackURL: url,
      errorCallbackURL: url,
    }),
  );
  if (Platform.OS === 'web') return null;
  try {
    return await currentUser();
  } catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 401) return null;
    throw error;
  }
}
export async function completeSocialSignIn() {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await currentUser();
    } catch (error) {
      if (!(error instanceof Error && 'status' in error && error.status === 401) || attempt === 3)
        throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Chưa nhận được phiên đăng nhập.');
}
export async function linkedProviders() {
  return requireAuthData(await authClient.listAccounts()).map((account) => account.providerId);
}
export async function connectProvider(provider: SocialProvider) {
  assertSocialRuntime();
  const url = callbackURL('profile');
  requireAuthData(
    await authClient.linkSocial({ provider, callbackURL: url, errorCallbackURL: url }),
  );
  if (Platform.OS === 'web') return false;
  return (await linkedProviders()).includes(provider);
}
export const accountSecurity = () => api<AccountSecurity>('/users/me/security');
export const setInitialPassword = (newPassword: string) =>
  api('/users/me/password', {
    method: 'POST',
    body: { newPassword: passwordSchema.parse(newPassword) },
  });
