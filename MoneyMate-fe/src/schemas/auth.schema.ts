import { z } from 'zod';
import type { LoginInput, RegisterInput } from '../types/auth.types';
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email tối đa 254 ký tự.')
  .pipe(z.email('Email chưa hợp lệ.'))
  .refine(
    (value) => !value.endsWith('@telegram.moneymate.invalid'),
    'Hãy dùng email thật của bạn.',
  );
export const passwordSchema = z
  .string()
  .min(12, 'Mật khẩu cần ít nhất 12 ký tự.')
  .max(128, 'Mật khẩu tối đa 128 ký tự.');
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Nhập mật khẩu.').max(128, 'Mật khẩu tối đa 128 ký tự.'),
}) satisfies z.ZodType<LoginInput>;
export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .normalize('NFC')
      .min(1, 'Nhập tên hiển thị.')
      .max(100, 'Tên tối đa 100 ký tự.'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Nhập lại mật khẩu.'),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu xác nhận chưa khớp.',
  }) satisfies z.ZodType<RegisterInput>;

export const initialPasswordSchema = z
  .object({ newPassword: passwordSchema, confirmPassword: z.string().min(1, 'Nhập lại mật khẩu.') })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu xác nhận chưa khớp.',
  });
export const accountChangesSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100),
    email: emailSchema.optional(),
    newPassword: passwordSchema.optional(),
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại.').max(128).optional(),
  })
  .refine((value) => !(value.email || value.newPassword) || !!value.currentPassword, {
    path: ['currentPassword'],
    message: 'Nhập mật khẩu hiện tại để xác nhận.',
  });
