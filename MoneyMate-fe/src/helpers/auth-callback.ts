import { AUTH_LINKS } from '../constants/auth.constant.ts';
interface CallbackDestination {
  platform: 'web' | 'native';
  target: 'home' | 'profile';
  webOrigin?: string;
}
export function buildAuthCallback({ platform, target, webOrigin }: CallbackDestination) {
  const url =
    platform === 'native'
      ? new URL(AUTH_LINKS.scheme + '://' + AUTH_LINKS.callbackPath)
      : new URL('/' + AUTH_LINKS.callbackPath, webOrigin);
  if (platform === 'web' && !['http:', 'https:'].includes(url.protocol))
    throw new Error('Địa chỉ web không hợp lệ.');
  url.searchParams.set('returnTo', target);
  return url.toString();
}
