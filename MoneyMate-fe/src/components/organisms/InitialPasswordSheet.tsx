import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { SheetTemplate } from '@/components/templates/SheetTemplate';
import { PasswordField } from '@/components/molecules/PasswordField';
import { Button } from '@/components/atoms/Button';
import { initialPasswordSchema } from '@/schemas/auth.schema';
import { setInitialPassword } from '@/services/social-auth.service';
import { ui } from '@/theme/layout';
export function InitialPasswordSheet({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [newPassword, setPassword] = useState(''),
    [confirmPassword, setConfirm] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const writing = useRef(false);
  const validation = initialPasswordSchema.safeParse({ newPassword, confirmPassword });
  const errors = validation.success
    ? {}
    : Object.fromEntries(
        validation.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      );
  async function submit() {
    if (writing.current || !validation.success) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await setInitialPassword(validation.data.newPassword);
      await onSaved();
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không thể thiết lập mật khẩu.');
    } finally {
      writing.current = false;
      setBusy(false);
      setPassword('');
      setConfirm('');
    }
  }
  return (
    <SheetTemplate
      title="Thiết lập mật khẩu riêng"
      onClose={onClose}
      dirty={!!newPassword || !!confirmPassword}
      busy={busy}
    >
      <Text style={ui.body}>
        Dùng mật khẩu MoneyMate riêng, không phải mật khẩu Google/Telegram, để xác nhận các thay đổi
        nhạy cảm. Bạn vẫn có thể đăng nhập bằng Google/Telegram.
      </Text>
      <PasswordField
        label="Mật khẩu mới"
        value={newPassword}
        onChangeText={setPassword}
        error={newPassword ? errors.newPassword : undefined}
        editable={!busy}
      />
      <PasswordField
        label="Nhập lại mật khẩu"
        value={confirmPassword}
        onChangeText={setConfirm}
        error={confirmPassword ? errors.confirmPassword : undefined}
        editable={!busy}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={ui.error}>
          {error}
        </Text>
      )}
      <Button
        title="Thiết lập mật khẩu"
        loading={busy}
        disabled={!validation.success}
        onPress={() => void submit()}
      />
    </SheetTemplate>
  );
}
