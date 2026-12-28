import { ReactNode, useEffect, useState } from 'react';
import {
  Animated as NativeAnimated,
  BackHandler,
  Dimensions,
  Easing as NativeEasing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../i18n';
import { EnterView } from '../motion/EnterView';
import { useSystemReduceMotion } from '../motion/useSystemReduceMotion';
import {
  borderWidth,
  maxFontScale,
  motion,
  radius,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  inline?: boolean;
  dismissKeyboard?: boolean;
  bottomPadding?: number;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

const NATIVE_EASE = NativeEasing.bezier(...motion.easing);
const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 0.9;

function createDragController() {
  const offset = new NativeAnimated.Value(Dimensions.get('window').height);
  let height = 400;
  let closing = false;
  let reduceMotion = false;
  let onClose = () => {};

  const settle = (toValue: number, done?: () => void) => {
    NativeAnimated.timing(offset, {
      toValue,
      duration: reduceMotion ? 0 : toValue === 0 ? motion.fade : 180,
      easing: NATIVE_EASE,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) done?.();
    });
  };

  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !closing && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => offset.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > DISMISS_DISTANCE || g.vy > DISMISS_VELOCITY) {
        closing = true;
        settle(height, () => onClose());
      } else settle(0);
    },
    onPanResponderTerminate: () => settle(0),
  });

  return {
    handlers: responder.panHandlers,
    style: { transform: [{ translateY: offset }] },
    backdropStyle: {
      opacity: offset.interpolate({
        inputRange: [0, 320],
        outputRange: [1, 0.2],
        extrapolate: 'clamp',
      }),
    },
    onLayout: (h: number) => {
      height = h;
    },
    sync: (close: () => void, reduce: boolean) => {
      onClose = close;
      reduceMotion = reduce;
    },
    open: (reduce: boolean) => {
      NativeAnimated.timing(offset, {
        toValue: 0,
        duration: reduce ? 0 : motion.sheet,
        easing: NATIVE_EASE,
        useNativeDriver: true,
      }).start();
    },
  };
}

function useDragToDismiss(onClose: () => void) {
  const reduceMotion = useSystemReduceMotion();
  const [drag] = useState(createDragController);
  useEffect(() => {
    drag.sync(onClose, reduceMotion);
  }, [drag, onClose, reduceMotion]);
  const [reduceAtMount] = useState(reduceMotion);
  useEffect(() => {
    drag.open(reduceAtMount);
  }, [drag, reduceAtMount]);
  return drag;
}

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

function SheetBody({
  onClose,
  title,
  subtitle,
  children,
  bottomPadding,
  contentStyle,
  testID,
  dismissKeyboard,
}: Omit<BottomSheetProps, 'visible' | 'inline'>) {
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const drag = useDragToDismiss(onClose);
  const reduceMotion = useSystemReduceMotion();
  const keyboardHeight = useKeyboardHeight();
  useEffect(() => {
    if (dismissKeyboard) Keyboard.dismiss();
  }, [dismissKeyboard]);
  const keyboardOpen = keyboardHeight > 0;
  const { height: windowHeight } = useWindowDimensions();
  const frameMax = keyboardOpen
    ? windowHeight - keyboardHeight - insets.top - spacing.sm
    : undefined;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <EnterView style={StyleSheet.absoluteFill} enabled={!reduceMotion} duration={motion.fade}>
        <NativeAnimated.View style={[StyleSheet.absoluteFill, drag.backdropStyle]}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          />
        </NativeAnimated.View>
      </EnterView>
      <KeyboardAvoidingView behavior="padding" style={styles.avoid} pointerEvents="box-none">
        <NativeAnimated.View
          style={[styles.dragFrame, frameMax !== undefined && { maxHeight: frameMax }, drag.style]}
          onLayout={(e) => drag.onLayout(e.nativeEvent.layout.height)}
          pointerEvents="box-none"
        >
          <View
            testID={testID}
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: colors.bgElevated,
                borderColor: colors.borderSoft,
                paddingBottom: keyboardOpen
                  ? spacing.md
                  : (bottomPadding ?? insets.bottom + spacing.screen),
              },
              contentStyle,
            ]}
          >
            <View {...drag.handlers} style={styles.dragZone}>
              <View style={[styles.grab, { backgroundColor: colors.border }]} />
              {!!title && (
                <Text
                  style={[styles.title, { color: colors.textPrimary }]}
                  accessibilityRole="header"
                  maxFontSizeMultiplier={maxFontScale.sheetTitle}
                >
                  {title}
                </Text>
              )}
              {!!subtitle && (
                <Text
                  style={[styles.subtitle, { color: colors.textSecondary }]}
                  maxFontSizeMultiplier={maxFontScale.caption}
                >
                  {subtitle}
                </Text>
              )}
            </View>
            {children}
          </View>
        </NativeAnimated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

export function BottomSheet({ visible, inline = false, ...rest }: BottomSheetProps) {
  const { onClose } = rest;
  useEffect(() => {
    if (!visible || !inline) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, inline, onClose]);

  if (inline) return visible ? <SheetBody {...rest} /> : null;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <SheetBody {...rest} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  avoid: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.stackGap,
    borderWidth: borderWidth.hairline,
    borderBottomWidth: 0,
    gap: spacing.sm,
    flexShrink: 1,
  },
  dragFrame: { maxHeight: '90%' },
  dragZone: { gap: spacing.sm },
  grab: {
    alignSelf: 'center',
    width: 40,
    height: spacing.xs,
    borderRadius: radius.pill,
    marginBottom: spacing.sm,
  },
  title: { ...textStyles.sheetTitle },
  subtitle: { ...textStyles.caption, marginTop: -spacing.xs },
});
