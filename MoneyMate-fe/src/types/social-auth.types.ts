export type SocialProvider = 'google' | 'telegram';
export interface SocialAuthOptions {
  google: boolean;
  telegram: boolean;
}
export interface AccountSecurity {
  hasPassword: boolean;
  canSetPassword: boolean;
}
