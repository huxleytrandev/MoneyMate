import { useSocialAuthOptions } from '@/hooks/useSocialAuthOptions';
import { useSocialSignIn } from '@/hooks/useSocialSignIn';
import { SocialProviderButtons } from '@/components/molecules/SocialProviderButtons';
import { APP_CONFIG } from '@/configs/app.config';
import { useAuthForm } from '@/hooks/useAuthForm';
import { colors } from '@/theme/colors';
import { ui } from '@/theme/layout';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../atoms/Button';
import { FormField } from '../molecules/FormField';
import { PasswordField } from '../molecules/PasswordField';
export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { values, errors, message, busy, setField, touchField, canSubmit, submit } =
    useAuthForm(mode);
  const socialOptions = useSocialAuthOptions();
  const social = useSocialSignIn();
  const blocked = busy || social.busy;
  const [forgot, setForgot] = useState(false);
  return (
    <View style={{ gap: 21 }}>
      {mode === 'register' && (
        <FormField
          label="Họ và tên"
          placeholder="Nguyễn Văn A"
          value={values.displayName}
          onChangeText={(value) => setField('displayName', value)}
          error={errors.displayName}
          onBlur={() => touchField('displayName')}
          editable={!blocked}
          autoComplete="name"
        />
      )}
      <FormField
        label="Email"
        placeholder="email@vi-du.com"
        value={values.email}
        onChangeText={(value) => setField('email', value)}
        error={errors.email}
        onBlur={() => touchField('email')}
        editable={!blocked}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
      />
      <PasswordField
        label="Mật khẩu"
        value={values.password}
        onChangeText={(value) => setField('password', value)}
        error={errors.password}
        onBlur={() => touchField('password')}
        editable={!blocked}
      />
      {mode === 'register' && (
        <PasswordField
          label="Xác nhận mật khẩu"
          value={values.confirmPassword}
          onChangeText={(value) => setField('confirmPassword', value)}
          error={errors.confirmPassword}
          onBlur={() => touchField('confirmPassword')}
          editable={!blocked}
        />
      )}
      {mode === 'register' ? (
        <Text style={[ui.body, { fontSize: 12 }]}>Dùng ít nhất 12 ký tự cho mật khẩu.</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setForgot((value) => !value)}
          style={{ alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center', marginTop: -12 }}
        >
          <Text style={{ fontSize: 12, color: colors.green, fontWeight: '600' }}>
            Quên mật khẩu?
          </Text>
        </Pressable>
      )}
      {forgot && (
        <Text accessibilityRole="alert" style={ui.body}>
          Nếu bạn vẫn đăng nhập, hãy đổi mật khẩu ở Hồ sơ tài khoản. Khôi phục qua email chưa được
          hỗ trợ.
        </Text>
      )}
      {!!message && (
        <Text accessibilityRole="alert" style={ui.error}>
          {message}
        </Text>
      )}
      <Button
        title={mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
        loading={busy}
        disabled={!canSubmit || social.busy}
        onPress={() => {
          if (!social.busy) void submit();
        }}
      />
      <Text style={[ui.body, { textAlign: 'center' }]}>Hoặc</Text>
      <SocialProviderButtons
        options={socialOptions.options}
        disabled={blocked || socialOptions.loading || socialOptions.needsBuild}
        pending={social.provider}
        onSelect={(provider) => void social.signIn(provider)}
      />
      {socialOptions.needsBuild && (
        <Text style={ui.body}>
          Đăng nhập Google/Telegram dùng trên bản cài thử MoneyMate hoặc web.
        </Text>
      )}
      {!!social.error && (
        <Text accessibilityRole="alert" style={ui.error}>
          {social.error}
        </Text>
      )}
      {!!socialOptions.error && (
        <>
          <Text style={ui.error}>{socialOptions.error}</Text>
          <Button
            title="Tải lại phương thức đăng nhập"
            variant="text"
            onPress={() => void socialOptions.reload()}
          />
        </>
      )}
      <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 17 }}>
        {APP_CONFIG.authNotice}
      </Text>
    </View>
  );
}
