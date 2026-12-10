export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
}
export interface SocialAuthSettings {
  google?: OAuthCredentials;
  telegram?: OAuthCredentials;
}
