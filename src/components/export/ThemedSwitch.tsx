import { Switch } from 'react-native';
import { useTheme } from '../../theme';

interface ThemedSwitchProps {
  value: boolean;
  onChange: (on: boolean) => void;
  label: string;
  testID?: string;
}

export function ThemedSwitch({ value, onChange, label, testID }: ThemedSwitchProps) {
  const colors = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: colors.brandSoft, false: colors.border }}
      thumbColor={value ? colors.brand : colors.textTertiary}
      ios_backgroundColor={colors.border}
      accessibilityLabel={label}
      testID={testID}
    />
  );
}
