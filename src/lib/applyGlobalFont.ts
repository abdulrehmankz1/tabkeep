import { Text, TextInput } from 'react-native';
import { fontFamily } from '../theme/typography';

export function applyGlobalFont() {
  const TextAny = Text as unknown as { defaultProps?: { style?: unknown } };
  const TextInputAny = TextInput as unknown as { defaultProps?: { style?: unknown } };

  TextAny.defaultProps = TextAny.defaultProps || {};
  TextAny.defaultProps.style = [{ fontFamily: fontFamily.body }, TextAny.defaultProps.style];

  TextInputAny.defaultProps = TextInputAny.defaultProps || {};
  TextInputAny.defaultProps.style = [{ fontFamily: fontFamily.body }, TextInputAny.defaultProps.style];
}
