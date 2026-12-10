import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSocialAuthOptions } from '@/hooks/useSocialAuthOptions';
import { useSocialConnections } from '@/hooks/useSocialConnections';
import { SocialProviderButtons } from '@/components/molecules/SocialProviderButtons';
import { InitialPasswordSheet } from './InitialPasswordSheet';
import { Button } from '@/components/atoms/Button';
import { ui } from '@/theme/layout';
export function SocialAccountCard({ disabled = false }: { disabled?: boolean }) {
  const available = useSocialAuthOptions(),
    model = useSocialConnections(),
    [passwordOpen, setPasswordOpen] = useState(false);
  return (
    <View style={ui.card}>
      <Text style={ui.heading}>Phương thức đăng nhập</Text>
      <Text style={ui.body}>
        Liên kết tại đây để tiếp tục dùng cùng dữ liệu MoneyMate khi đăng nhập Google hoặc Telegram.
      </Text>
      <SocialProviderButtons
        unavailableMessage={
          model.linked.some((provider) => provider === 'google' || provider === 'telegram')
            ? ''
            : 'Google và Telegram hiện chưa sẵn sàng.'
        }
        options={{
          google: available.options.google && !model.linked.includes('google'),
          telegram: available.options.telegram && !model.linked.includes('telegram'),
        }}
        disabled={disabled || available.loading || available.needsBuild}
        pending={model.pending}
        onSelect={(provider) => void model.connect(provider)}
        googleLabel={model.linked.includes('google') ? 'Đã liên kết Google' : 'Liên kết Google'}
        telegramLabel={
          model.linked.includes('telegram')
            ? 'Đã liên kết Telegram Login'
            : 'Liên kết Telegram Login'
        }
      />
      {available.needsBuild && (
        <Text style={ui.body}>
          Liên kết Google/Telegram dùng trên bản cài thử MoneyMate hoặc web.
        </Text>
      )}
      {model.security && !model.security.hasPassword && (
        <>
          <Text style={ui.body}>
            Tài khoản chưa có mật khẩu riêng. Thiết lập để đổi email hoặc xác nhận xóa tài khoản.
            Nếu đăng ký qua Telegram, hãy thêm email thật trước khi dùng đăng nhập email.
          </Text>
          <Button
            title="Thiết lập mật khẩu riêng"
            disabled={disabled || !!model.pending || !model.security.canSetPassword}
            onPress={() => setPasswordOpen(true)}
          />
          {!model.security.canSetPassword && (
            <Text style={ui.body}>Hãy đăng xuất và đăng nhập lại để thiết lập mật khẩu.</Text>
          )}
        </>
      )}
      {!!model.error && (
        <>
          <Text style={ui.error}>{model.error}</Text>
          <Button title="Thử tải lại" variant="text" onPress={() => void model.refresh()} />
        </>
      )}
      {!!model.message && <Text style={ui.body}>{model.message}</Text>}
      {passwordOpen && (
        <InitialPasswordSheet onClose={() => setPasswordOpen(false)} onSaved={model.refresh} />
      )}
    </View>
  );
}
