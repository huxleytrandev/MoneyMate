export const SOCIAL_AUTH = {
  telegramProvider: 'telegram',
  telegramIssuer: 'https://oauth.telegram.org',
  telegramDiscovery: 'https://oauth.telegram.org/.well-known/openid-configuration',
  telegramEmailDomain: 'telegram.moneymate.invalid',
  freshSessionMs: 5 * 60 * 1000,
} as const;
