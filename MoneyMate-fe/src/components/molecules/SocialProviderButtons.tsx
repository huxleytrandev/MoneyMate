import { Text, View } from 'react-native';
import { Button } from '@/components/atoms/Button';
import { ui } from '@/theme/layout';
import type { SocialAuthOptions, SocialProvider } from '@/types/social-auth.types';
interface Props {
  options: SocialAuthOptions;
  disabled?: boolean;
  pending: SocialProvider | null;
  onSelect: (provider: SocialProvider) => void;
  googleLabel?: string;
  telegramLabel?: string;
  unavailableMessage?: string;
}
export function SocialProviderButtons({
  options,
  disabled,
  pending,
  onSelect,
  googleLabel = 'Tiếp tục với Google',
  telegramLabel = 'Tiếp tục với Telegram',
  unavailableMessage = 'Google và Telegram hiện chưa sẵn sàng.',
}: Props) {
  return (
    <View style={{ gap: 12 }}>
      <Button
        title={googleLabel}
        variant="secondary"
        disabled={disabled || !options.google || !!pending}
        loading={pending === 'google'}
        onPress={() => onSelect('google')}
      />
      <Button
        title={telegramLabel}
        variant="secondary"
        disabled={disabled || !options.telegram || !!pending}
        loading={pending === 'telegram'}
        onPress={() => onSelect('telegram')}
      />
      {!options.google && !options.telegram && !!unavailableMessage && (
        <Text style={ui.body}>{unavailableMessage}</Text>
      )}
    </View>
  );
}
