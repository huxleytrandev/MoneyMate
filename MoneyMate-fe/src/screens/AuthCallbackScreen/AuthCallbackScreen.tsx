import { ActivityIndicator, Text, View } from 'react-native';
import { useAuthCallback } from '@/hooks/useAuthCallback';
import { Button } from '@/components/atoms/Button';
import { ScreenTemplate } from '@/components/templates/ScreenTemplate';
import { ui } from '@/theme/layout';
export default function AuthCallbackScreen() {
  const model = useAuthCallback();
  return (
    <ScreenTemplate>
      <View style={{ gap: 20 }}>
        <Text style={ui.title}>Đăng nhập MoneyMate</Text>
        {model.error ? (
          <>
            <Text accessibilityRole="alert" style={ui.error}>
              {model.error}
            </Text>
            <Button title="Quay lại" onPress={model.back} />
          </>
        ) : (
          <>
            <ActivityIndicator />
            <Text style={ui.body}>Đang hoàn tất đăng nhập…</Text>
          </>
        )}
      </View>
    </ScreenTemplate>
  );
}
