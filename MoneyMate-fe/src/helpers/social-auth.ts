import { socialAuthMessages } from '../constants/auth.constant.ts';
export function socialAuthError(code?: unknown) {
  const normalized =
    typeof code === 'string' ? code.trim().toLowerCase().replace(/[ -]+/g, '_') : '';

  return code
    ? (socialAuthMessages[normalized] ?? 'Không thể hoàn tất đăng nhập. Vui lòng thử lại.')
    : '';
}
export function socialReturnTarget(value?: string) {
  return value === 'profile' ? '/profile' : '/home';
}
export function visibleAccountEmail(email: string) {
  return email.endsWith('@telegram.moneymate.invalid') ? '' : email;
}
