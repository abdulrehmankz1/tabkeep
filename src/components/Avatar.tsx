import { Image, Text, View } from 'react-native';
import { initialsFromName } from '../lib/avatarColor';
import { fontFamily, textStyles, TypeRole, useTheme } from '../theme';
import { Icon } from './icons';

interface AvatarProps {
  name: string;
  photo: string | null;
  size?: number;
}

export function avatarRole(size: number): TypeRole {
  if (size >= 64) return 'screenTitle';
  if (size >= 52) return 'sheetTitle';
  if (size >= 40) return 'subtitle';
  return 'label';
}

export function Avatar({ name, photo, size = 64 }: AvatarProps) {
  const colors = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (photo) {
    return (
      <Image
        source={{ uri: photo }}
        style={[box, { backgroundColor: colors.bgSurfaceAlt }]}
        accessibilityIgnoresInvertColors
      />
    );
  }
  const initials = initialsFromName(name.trim());
  return (
    <View
      style={[
        box,
        {
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.bgSurfaceAlt,
        },
      ]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {initials ? (
        <Text
          style={[
            textStyles[avatarRole(size)],
            { fontFamily: fontFamily.bodyBold, color: colors.textPrimary },
          ]}
          allowFontScaling={false}
        >
          {initials}
        </Text>
      ) : (
        <Icon name="user" size={Math.round(size * 0.46)} color={colors.textTertiary} />
      )}
    </View>
  );
}
