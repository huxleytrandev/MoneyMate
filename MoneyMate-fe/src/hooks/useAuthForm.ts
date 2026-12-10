import { useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import * as authService from '@/services/auth.service';
import {
  emptyAuthValues,
  validateAuthForm,
  visibleAuthErrors,
  submitValidatedAuth,
  type AuthFormMode,
  type AuthFormValues,
} from '@/helpers/auth-form';
export function useAuthForm(mode: AuthFormMode) {
  const { establish } = useAuth();
  const [values, setValues] = useState<AuthFormValues>({ ...emptyAuthValues });
  const [touched, setTouched] = useState<Partial<Record<keyof AuthFormValues, boolean>>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const validation = validateAuthForm(mode, values);
  const errors = visibleAuthErrors(validation.errors, touched);
  function touchField(field: keyof AuthFormValues) {
    setTouched((current) => ({ ...current, [field]: true }));
  }
  function setField(field: keyof AuthFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    touchField(field);
    setMessage('');
  }
  async function submit() {
    if (submitting.current) return;
    setTouched({ email: true, password: true, displayName: true, confirmPassword: true });
    if (!validateAuthForm(mode, values).valid) return;
    submitting.current = true;
    setBusy(true);
    setMessage('');
    try {
      await establish(await submitValidatedAuth({ mode, values, actions: authService }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể kết nối. Vui lòng thử lại.');
    } finally {
      submitting.current = false;
      setBusy(false);
      setValues((current) => ({ ...current, password: '', confirmPassword: '' }));
      setTouched((current) => ({ ...current, password: false, confirmPassword: false }));
    }
  }
  return {
    values,
    errors,
    message,
    busy,
    setField,
    touchField,
    submit,
    canSubmit: validation.valid && !busy,
  };
}
