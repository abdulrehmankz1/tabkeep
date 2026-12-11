import { Tabs } from 'expo-router';
import { ComponentProps, useEffect, useRef, useState } from 'react';
import { Animated as RNAnimated, Easing as RNEasing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import {
  borderWidth,
  maxFontScale,
  navLayout,
  radius,
  shadows,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { Icon, IconName } from '../icons';
import { animateTo, guardAnimation, settleTo } from '../motion/nativeMotion';
import { fabSpring, motionBezier, motionDuration, PRESS_SCALE_ICON } from '../motion/tokens';

const AnimatedPressable = RNAnimated.createAnimatedComponent(Pressable);
const FAB_SPRING_SETTLE = 600;
const ICON_LIFT = 0.08;
const PILL_REST_SCALE = 0.6;
const NAV_EASING = RNEasing.bezier(...motionBezier);

function useNativeProgress(on: boolean, reduceMotion: boolean) {
  const [value] = useState(() => new RNAnimated.Value(on ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) {
      value.setValue(on ? 1 : 0);
      return;
    }
    const anim = RNAnimated.timing(value, {
      toValue: on ? 1 : 0,
      duration: motionDuration.base,
      easing: NAV_EASING,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [on, reduceMotion, value]);
  return value;
}

export type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export const ADD_ROUTE = 'add-placeholder';

export const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  people: 'users',
  reports: 'chart',
  account: 'user',
};

export function tabBarHeight(insetBottom: number): number {
  return navLayout.barHeight + insetBottom;
}

export function fabCenterFromBottom(insetBottom: number): number {
  return insetBottom + navLayout.barHeight + navLayout.fabLift - navLayout.fabRing / 2;
}

export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return tabBarHeight(insets.bottom) + spacing.section;
}

export function AddCoin({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const [pressed] = useState(() => new RNAnimated.Value(0));
  const [turn] = useState(() => new RNAnimated.Value(0));
  const stopPress = useRef<(() => void) | null>(null);
  const stopTurn = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      stopPress.current?.();
      stopTurn.current?.();
    },
    [],
  );
  const spins = icon === 'plus' && !reduceMotion;
  const coin = {
    opacity: pressed.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }),
    transform: [
      { scale: pressed.interpolate({ inputRange: [0, 1], outputRange: [1, PRESS_SCALE_ICON] }) },
    ],
  };
  const glyph = {
    transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }],
  };
  return (
    <View style={[styles.ring, { backgroundColor: colors.bgPrimary }]}>
      <AnimatedPressable
        onPress={() => {
          if (spins) {
            stopTurn.current?.();
            stopTurn.current = guardAnimation(
              turn,
              0,
              RNAnimated.sequence([
                RNAnimated.timing(turn, {
                  toValue: 1,
                  duration: motionDuration.slow,
                  easing: NAV_EASING,
                  useNativeDriver: true,
                }),
                RNAnimated.timing(turn, { toValue: 0, duration: 0, useNativeDriver: true }),
              ]),
              motionDuration.slow,
            );
          }
          onPress();
        }}
        onPressIn={() => {
          stopPress.current?.();
          if (reduceMotion) {
            settleTo(pressed, 1);
            return;
          }
          stopPress.current = animateTo(pressed, 1, { duration: motionDuration.press });
        }}
        onPressOut={() => {
          stopPress.current?.();
          if (reduceMotion) {
            settleTo(pressed, 0);
            return;
          }
          stopPress.current = guardAnimation(
            pressed,
            0,
            RNAnimated.spring(pressed, { toValue: 0, ...fabSpring, useNativeDriver: true }),
            FAB_SPRING_SETTLE,
          );
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={RING_INSET}
        style={[
          styles.coin,
          shadows.floating,
          { backgroundColor: colors.accent, shadowColor: colors.shadow },
          coin,
        ]}
      >
        <RNAnimated.View style={glyph}>
          <Icon name={icon} size={28} color={colors.onAccent} strokeWidth={2.2} />
        </RNAnimated.View>
      </AnimatedPressable>
    </View>
  );
}

function NavTab({
  label,
  icon,
  focused,
  onPress,
  onLongPress,
}: {
  label: string;
  icon: IconName;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const colors = useTheme();
  const reduceMotion = useReducedMotion();
  const [down, setDown] = useState(false);
  const lit = useNativeProgress(focused || down, reduceMotion);
  const lift = useNativeProgress(focused && !reduceMotion, reduceMotion);
  const tint = focused ? colors.textPrimary : colors.textTertiary;
  const pill = {
    opacity: lit,
    transform: [
      {
        scaleX: reduceMotion
          ? 1
          : lit.interpolate({ inputRange: [0, 1], outputRange: [PILL_REST_SCALE, 1] }),
      },
    ],
  };
  const glyph = {
    transform: [{ scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + ICON_LIFT] }) }],
  };
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      style={styles.tab}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
    >
      <View style={styles.pill}>
        <RNAnimated.View
          pointerEvents="none"
          style={[styles.pillFill, { backgroundColor: colors.bgSurfaceAlt }, pill]}
        />
        <RNAnimated.View style={glyph}>
          <Icon name={icon} size={22} color={tint} strokeWidth={focused ? 2 : 1.75} />
        </RNAnimated.View>
      </View>
      <Text
        style={[styles.label, { color: tint }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={maxFontScale.tabLabel}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface BottomNavProps extends TabBarProps {
  onAddPress: () => void;
  addRoute?: string;
  icons?: Record<string, IconName>;
}

export function BottomNav({
  state,
  descriptors,
  navigation,
  onAddPress,
  addRoute = ADD_ROUTE,
  icons = TAB_ICONS,
}: BottomNavProps) {
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.wrap, { height: tabBarHeight(insets.bottom) + navLayout.fabLift }]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.bar,
          {
            height: tabBarHeight(insets.bottom),
            paddingBottom: insets.bottom,
            backgroundColor: colors.bgSurface,
            borderTopColor: colors.border,
          },
        ]}
        accessibilityRole="tablist"
      >
        {state.routes.map((route, index) => {
          if (route.name === addRoute) {
            return (
              <View key={route.key} style={styles.slot} pointerEvents="box-none">
                <AddCoin icon="plus" label={t('nav.addExpense')} onPress={onAddPress} />
              </View>
            );
          }
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          function onPress() {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          }

          return (
            <NavTab
              key={route.key}
              label={label}
              icon={icons[route.name] ?? 'grid'}
              focused={focused}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

const RING_INSET = (navLayout.fabRing - navLayout.fabSize) / 2;

const styles = StyleSheet.create({
  wrap: { marginTop: -navLayout.fabLift, justifyContent: 'flex-end' },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: borderWidth.hairline,
  },
  tab: {
    flex: 1,
    height: navLayout.barHeight - borderWidth.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pill: {
    width: navLayout.pillWidth,
    height: navLayout.pillHeight,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.pill,
  },
  label: { ...textStyles.tabLabel, paddingHorizontal: 2 },
  slot: {
    width: navLayout.fabRing + spacing.md,
    height: navLayout.barHeight - borderWidth.hairline,
    alignItems: 'center',
  },
  ring: {
    width: navLayout.fabRing,
    height: navLayout.fabRing,
    borderRadius: radius.pill,
    marginTop: -navLayout.fabLift - borderWidth.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coin: {
    width: navLayout.fabSize,
    height: navLayout.fabSize,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
