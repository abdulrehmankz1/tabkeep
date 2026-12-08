import { Tabs, usePathname } from 'expo-router';
import { ComponentProps, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, SlideInDown } from 'react-native-reanimated';
import { Icon, IconName } from '../../src/components/icons';
import { useT } from '../../src/i18n';
import { haptics } from '../../src/lib/haptics';
import { safePush } from '../../src/lib/navGuard';
import { borderWidth, fontFamily, motion, radius, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';

type SheetRoute = '/add-expense' | '/scan-receipt';

type SheetOption = {
  route: SheetRoute;
  icon: IconName;
  labelKey: string;
  descriptionKey: string;
  badge?: string;
};

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const OPTIONS: SheetOption[] = [
  {
    route: '/add-expense',
    icon: 'calculator',
    labelKey: 'nav.manual.title',
    descriptionKey: 'nav.manual.desc',
  },
  {
    route: '/scan-receipt',
    icon: 'camera',
    labelKey: 'nav.scan.title',
    descriptionKey: 'nav.scan.desc',
    badge: 'OCR',
  },
];

const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  people: 'users',
  reports: 'chart',
  account: 'user',
};

const FAB_ROUTE = 'add-placeholder';
const TAB_HEIGHT = 56;
const FAB_SIZE = 60;
const COIN_EDGE = 4;
const COIN_LIFT = 26;
const COIN_WRAP = FAB_SIZE + 10;
const SHEET_EASING = Easing.bezier(...motion.easing);

export default function TabsLayout() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isPeopleTab = pathname.startsWith('/people');
  const [expanded, setExpanded] = useState(false);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const lastFabPress = useRef(false);

  function handleFabPress() {
    if (lastFabPress.current) return;
    lastFabPress.current = true;
    setTimeout(() => {
      lastFabPress.current = false;
    }, 500);
    haptics.tap();
    if (isPeopleTab) {
      safePush('/add-person');
      return;
    }
    setExpanded((e) => !e);
  }

  function handleOption(route: SheetRoute) {
    haptics.select();
    setExpanded(false);
    safePush(route);
  }

  function renderCoin(onPress: () => void, icon: IconName, label: string) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.coinHit}
        onPress={onPress}
      >
        {({ pressed }) => (
          <>
            <View style={styles.coinEdge} />
            <View style={[styles.coin, pressed && styles.coinPressed]}>
              <View style={styles.coinRing} pointerEvents="none" />
              <Icon name={icon} size={26} color={colors.onBrand} strokeWidth={1.8} />
            </View>
          </>
        )}
      </Pressable>
    );
  }

  function renderTabBar({ state, descriptors, navigation }: TabBarProps) {
    return (
      <View style={[styles.tabBar, { height: TAB_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}>
        {state.routes.map((route, index) => {
          if (route.name === FAB_ROUTE) {
            return (
              <View key={route.key} style={styles.coinSlot}>
                <View style={[styles.coinWrap, expanded && styles.coinHidden]}>
                  {renderCoin(handleFabPress, 'plus', isPeopleTab ? t('people.add.title') : t('nav.addExpense'))}
                </View>
              </View>
            );
          }
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const tint = focused ? colors.brand : colors.textTertiary;

          function onPress() {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          }

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={styles.tab}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            >
              {({ pressed }) => (
                <>
                  <View style={[styles.tabIndicator, !focused && styles.tabIndicatorOff]} />
                  <View style={pressed && styles.tabIconPressed}>
                    <Icon name={TAB_ICONS[route.name] ?? 'grid'} size={22} color={tint} strokeWidth={1.6} />
                  </View>
                  <Text style={[styles.tabLabel, { color: tint }, focused && styles.tabLabelOn]} numberOfLines={1}>
                    {label}
                  </Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Tabs
        tabBar={renderTabBar}
        screenListeners={{
          tabPress: () => haptics.select(),
        }}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.bgPrimary },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t('nav.home') }} />
        <Tabs.Screen name="people" options={{ title: t('nav.people') }} />
        <Tabs.Screen
          name={FAB_ROUTE}
          options={{ title: '' }}
          listeners={{
            tabPress: (e) => e.preventDefault(),
          }}
        />
        <Tabs.Screen name="reports" options={{ title: t('nav.reports') }} />
        <Tabs.Screen name="account" options={{ title: t('nav.account') }} />
      </Tabs>

      {expanded && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Animated.View style={StyleSheet.absoluteFill} entering={FadeIn.duration(motion.fade)}>
            <Pressable
              style={styles.backdrop}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              onPress={() => setExpanded(false)}
            />
          </Animated.View>

          <Animated.View
            style={[styles.sheet, { paddingBottom: TAB_HEIGHT + insets.bottom + spacing.lg }]}
            entering={SlideInDown.duration(motion.sheet).easing(SHEET_EASING)}
          >
            <View style={styles.grab} />
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{t('nav.addExpense')}</Text>
            </View>

            {OPTIONS.map((opt) => (
              <Pressable
                key={opt.route}
                accessibilityRole="button"
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                onPress={() => handleOption(opt.route)}
              >
                <View style={styles.optionChip}>
                  <Icon name={opt.icon} size={20} color={colors.brand} strokeWidth={1.6} />
                </View>
                <View style={styles.optionText}>
                  <View style={styles.optionTitleRow}>
                    <Text style={styles.optionTitle}>{t(opt.labelKey)}</Text>
                    {opt.badge && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{opt.badge}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.optionDescription}>{t(opt.descriptionKey)}</Text>
                </View>
                <Icon name="chevronright" size={18} color={colors.textTertiary} strokeWidth={1.6} />
              </Pressable>
            ))}
          </Animated.View>

          <View
            style={[styles.overlayCoinWrap, { bottom: insets.bottom + TAB_HEIGHT + COIN_LIFT - COIN_WRAP / 2 - (FAB_SIZE + COIN_EDGE) / 2 }]}
            pointerEvents="box-none"
          >
            {renderCoin(() => setExpanded(false), 'x', t('common.cancel'))}
          </View>
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bgPrimary,
    },
    tabBar: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.bgSurface,
      borderTopWidth: borderWidth.hairline,
      borderTopColor: colors.border,
    },
    tab: {
      flex: 1,
      height: TAB_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    tabIndicator: {
      position: 'absolute',
      top: 0,
      width: 20,
      height: 3,
      borderBottomLeftRadius: 3,
      borderBottomRightRadius: 3,
      backgroundColor: colors.brand,
    },
    tabIndicatorOff: {
      opacity: 0,
    },
    tabIconPressed: {
      transform: [{ scale: 0.9 }],
    },
    tabLabel: {
      fontFamily: fontFamily.bodyMedium,
      fontSize: 13,
      lineHeight: 17,
    },
    tabLabelOn: {
      fontFamily: fontFamily.bodySemiBold,
    },
    coinSlot: {
      flex: 1,
      height: TAB_HEIGHT,
      alignItems: 'center',
    },
    coinWrap: {
      marginTop: -COIN_LIFT,
      width: COIN_WRAP,
      height: COIN_WRAP,
      borderRadius: radius.full,
      backgroundColor: colors.bgSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    coinHidden: {
      opacity: 0,
    },
    coinHit: {
      width: FAB_SIZE,
      height: FAB_SIZE + COIN_EDGE,
    },
    coinEdge: {
      position: 'absolute',
      top: COIN_EDGE,
      left: 0,
      width: FAB_SIZE,
      height: FAB_SIZE,
      borderRadius: radius.full,
      backgroundColor: colors.pressEdge,
      boxShadow: `0 10px 20px -8px ${colors.shadow}`,
    },
    coin: {
      width: FAB_SIZE,
      height: FAB_SIZE,
      borderRadius: radius.full,
      backgroundColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    coinPressed: {
      transform: [{ translateY: 3 }],
    },
    coinRing: {
      position: 'absolute',
      top: 5,
      left: 5,
      right: 5,
      bottom: 5,
      borderRadius: radius.full,
      borderWidth: borderWidth.strong,
      borderStyle: 'dashed',
      borderColor: colors.onBrand,
      opacity: 0.45,
    },
    overlayCoinWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlay,
    },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.bgPrimary,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
      boxShadow: `0 -12px 40px -12px ${colors.shadow}`,
    },
    grab: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: 'center',
      marginTop: spacing.sm,
    },
    sheetHead: {
      height: 48,
      justifyContent: 'center',
    },
    sheetTitle: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      minHeight: 72,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 4,
      backgroundColor: colors.bgSurface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      borderRadius: radius.lg,
    },
    optionPressed: {
      transform: [{ translateY: 1 }],
      backgroundColor: colors.bgSurfaceAlt,
    },
    optionChip: {
      width: 44,
      height: 44,
      borderRadius: radius.chip,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionText: {
      flex: 1,
      gap: 2,
    },
    optionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    optionTitle: {
      ...textStyles.listItem,
      fontFamily: fontFamily.bodySemiBold,
      color: colors.textPrimary,
    },
    badge: {
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 1,
      borderRadius: radius.xs + 2,
      borderWidth: borderWidth.strong,
      borderColor: colors.foil,
      transform: [{ rotate: '-4deg' }],
    },
    badgeText: {
      ...textStyles.stamp,
      fontSize: 13,
      lineHeight: 15,
      color: colors.foil,
    },
    optionDescription: {
      ...textStyles.caption,
      fontSize: 14,
      lineHeight: 18,
      color: colors.textSecondary,
    },
  });
