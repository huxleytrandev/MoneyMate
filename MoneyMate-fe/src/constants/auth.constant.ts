import type { AuthFormValues } from '../types/auth.types';
export const emptyAuthValues: AuthFormValues = {
  displayName: '',
  email: '',
  password: '',
  confirmPassword: '',
};
export const socialAuthMessages: Record<string, string> = {
  session_not_fresh: 'Hãy đăng xuất và đăng nhập lại trước khi liên kết tài khoản.',
  account_already_linked_to_different_user: 'Phương thức này đã được liên kết với tài khoản khác.',
  account_not_linked:
    'Email đã có tài khoản. Hãy đăng nhập bằng cách cũ, rồi liên kết Google/Telegram trong Hồ sơ.',
  unable_to_link_account: 'Không thể liên kết. Phương thức này có thể đã thuộc tài khoản khác.',
  social_account_already_linked: 'Phương thức này đã được liên kết với tài khoản khác.',
  access_denied: 'Bạn đã hủy hoặc từ chối đăng nhập.',
  state_mismatch: 'Yêu cầu đăng nhập đã hết hạn. Hãy bắt đầu lại.',
  state_not_found: 'Yêu cầu đăng nhập đã hết hạn. Hãy bắt đầu lại.',
  email_not_found: 'Nhà cung cấp chưa trả đủ thông tin tài khoản.',
};

export const AUTH_LINKS = { scheme: 'moneymate', callbackPath: 'auth-callback' } as const;
