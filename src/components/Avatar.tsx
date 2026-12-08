import { Image, Text, View } from 'react-native';
import { initialsFromName } from '../lib/avatarColor';
import { fontFamily, useTheme } from '../theme';
import { Icon } from './icons';

interface AvatarProps {
  name: string;
  photo: string | null;
  size?: number;
}

export function Avatar({ name, photo, size = 64 }: AvatarProps) {
  const colors = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (photo) {
    return <Image source={{ uri: photo }} style={[box, { borderWidth: 1, borderColor: colors.rule }]} accessibilityIgnoresInvertColors />;
  }
  const initials = initialsFromName(name.trim());
  return (
    <View style={[box, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft }]}>
      {initials ? (
        <Text style={{ color: colors.brand, fontFamily: fontFamily.headingSemiBold, fontSize: size * 0.38 }} allowFontScaling={false}>
          {initials}
        </Text>
      ) : (
        <Icon name="user" size={size * 0.46} color={colors.brand} />
      )}
    </View>
  );
}
