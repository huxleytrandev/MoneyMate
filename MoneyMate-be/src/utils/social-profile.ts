import { createHash } from 'node:crypto';
import { decodeJwt } from 'jose';
import { telegramClaimsSchema } from '../schemas/social-auth.schema.ts';
import { SOCIAL_AUTH } from '../constants/social-auth.constant.ts';
export function normalizedProviderName(name: unknown) {
  return typeof name === 'string' && name.trim()
    ? name.trim().normalize('NFC').slice(0, 100)
    : 'Người dùng MoneyMate';
}
// Called only by Generic OAuth after requireIdTokenVerification verifies signature/issuer/audience/expiry/nonce.
export function telegramVerifiedProfile(idToken: string) {
  const claims = telegramClaimsSchema.parse(decodeJwt(idToken));
  const key = createHash('sha256')
    .update(SOCIAL_AUTH.telegramIssuer + ':' + claims.sub)
    .digest('hex');
  return {
    sub: claims.sub,
    id: claims.sub,
    name: normalizedProviderName(claims.name ?? claims.preferred_username),
    email: 'telegram.' + key + '@' + SOCIAL_AUTH.telegramEmailDomain,
    emailVerified: false,
    image: claims.picture,
  };
}
