import { loginSchema, registerSchema } from '../schemas/auth.schema.ts';
import type { AuthFormMode, AuthFormValues, AuthSubmission } from '../types/auth.types';
export type { AuthFormMode, AuthFormValues } from '../types/auth.types';
export { emptyAuthValues } from '../constants/auth.constant.ts';
const schemas = { login: loginSchema, register: registerSchema };
export function validateAuthForm(mode: AuthFormMode, values: AuthFormValues) {
  const result = schemas[mode].safeParse(values);
  const errors: Record<string, string> = {};
  if (!result.success)
    for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { valid: result.success, errors };
}
export function visibleAuthErrors(
  errors: Record<string, string>,
  touched: Partial<Record<keyof AuthFormValues, boolean>>,
) {
  return Object.fromEntries(
    Object.entries(errors).filter(([field]) => touched[field as keyof AuthFormValues]),
  );
}
export async function submitValidatedAuth({ mode, values, actions }: AuthSubmission) {
  if (mode === 'register') return actions.register(registerSchema.parse(values));
  return actions.login(loginSchema.parse(values));
}
