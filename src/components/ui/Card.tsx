import { Children, createContext, Fragment, isValidElement, ReactNode, useContext } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { borderWidth, radius, spacing, useTheme } from '../../theme';
import { PressableScale } from '../motion/PressableScale';
import { PRESS_SCALE_ROW } from '../motion/tokens';

interface CardState {
  inside: boolean;
  divided: boolean;
  gutter: number;
}

const CardContext = createContext<CardState>({ inside: false, divided: false, gutter: 0 });

export function useInCard(): boolean {
  return useContext(CardContext).divided;
}

export function useCardGutter(): number {
  return useContext(CardContext).gutter;
}

export function Hairline({ inset = 0, strong = false }: { inset?: number; strong?: boolean }) {
  const colors = useTheme();
  const { inside } = useContext(CardContext);
  return (
    <View
      style={{
        height: borderWidth.hairline,
        marginLeft: inset,
        backgroundColor: strong || !inside ? colors.border : colors.borderSoft,
      }}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

export interface CardProps {
  children: ReactNode;
  divided?: boolean;
  inset?: number;
  padded?: boolean;
  bordered?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function Card({
  children,
  divided = true,
  inset = 0,
  padded = false,
  bordered = false,
  onPress,
  accessibilityLabel,
  testID,
  style,
}: CardProps) {
  const colors = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  const cardStyle = [
    styles.card,
    {
      backgroundColor: colors.bgSurface,
      borderColor: bordered ? colors.border : colors.borderSoft,
    },
    padded && styles.padded,
    style,
  ];
  const content = divided
    ? items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 && <Hairline inset={inset} />}
          {child}
        </Fragment>
      ))
    : children;
  return (
    <CardContext.Provider value={{ inside: true, divided, gutter: padded ? 0 : spacing.md }}>
      {onPress ? (
        <PressableScale
          onPress={onPress}
          scaleTo={PRESS_SCALE_ROW}
          underlayColor={colors.bgPressed}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          testID={testID}
          style={[cardStyle, styles.touch]}
        >
          {content}
        </PressableScale>
      ) : (
        <View testID={testID} style={cardStyle}>
          {content}
        </View>
      )}
    </CardContext.Provider>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
    overflow: 'hidden',
  },
  padded: { padding: spacing.md },
  touch: { minHeight: 44 },
});
