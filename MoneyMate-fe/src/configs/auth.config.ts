import { AUTH_LINKS } from '@/constants/auth.constant';
import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import { expoClient } from '@better-auth/expo/client';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from './api.config';
export const authClient = createAuthClient({
  baseURL: API_URL + '/auth',
  fetchOptions: { timeout: 20000 },
  plugins: [
    expoClient({
      scheme: AUTH_LINKS.scheme,
      storagePrefix: 'moneymate-auth',
      cookiePrefix: 'moneymate',
      storage: SecureStore,
    }),
    inferAdditionalFields({ user: { timezone: { type: 'string', required: false } } }),
  ],
});
