import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import type { SocialAuthSettings } from '../types/social-auth.types.ts';
import { SOCIAL_AUTH } from '../constants/social-auth.constant.ts';
import { telegramVerifiedProfile, normalizedProviderName } from '../utils/social-profile.ts';
export function googleSocialProviders(settings: SocialAuthSettings) {
  return settings.google
    ? {
        google: {
          ...settings.google,
          mapProfileToUser: (profile: { name?: string }) => ({
            name: normalizedProviderName(profile.name),
          }),
        },
      }
    : {};
}
export function telegramLoginPlugin(settings: SocialAuthSettings) {
  return genericOAuth({
    config: settings.telegram
      ? [
          {
            providerId: SOCIAL_AUTH.telegramProvider,
            name: 'Telegram',
            ...settings.telegram,
            discoveryUrl: SOCIAL_AUTH.telegramDiscovery,
            requireIdTokenVerification: true,
            scopes: ['openid', 'profile'],
            pkce: true,
            authentication: 'basic',
            disableProviderLogout: true,
            getUserInfo: async (tokens) =>
              tokens.idToken ? telegramVerifiedProfile(tokens.idToken) : null,
          },
        ]
      : [],
  });
}
