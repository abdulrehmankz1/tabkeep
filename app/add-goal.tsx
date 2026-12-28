import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { GoalAppearancePicker } from '../src/components/goals';
import { Icon, IconName } from '../src/components/icons';
import { PopPressable } from '../src/components/motion/PopPressable';
import { useSaveMotion } from '../src/components/motion/useSaveMotion';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../src/components/NumericKeypad';
import { FormField } from '../src/components/people/kit';
import { ActionButton, AppText, ScreenHeader } from '../src/components/ui';
import { GOAL_NAME_MAX_LENGTH } from '../src/db/repositories/goals';
import { useLanguage, useT } from '../src/i18n';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { formatDisplayDate } from '../src/lib/dateGroup';
import { DEFAULT_GOAL_COLOR, goalColorOrDefault, goalIconOrDefault } from '../src/lib/goalMeta';
import { haptics } from '../src/lib/haptics';
import { safeBack } from '../src/lib/navGuard';
import { useBlurOnKeyboardHide } from '../src/lib/noteInput';
import { showSaveError } from '../src/lib/saveError';
import { useDialogStore } from '../src/store/useDialogStore';
import { useGoalsStore } from '../src/store/useGoalsStore';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../src/theme';

const COMPACT_HEIGHT = 720;

export default function AddGoal() {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const compact = windowHeight < COMPACT_HEIGHT;
  const params = useLocalSearchParams<{ id?: string }>();
  const goalId = typeof params.id === 'string' && params.id ? params.id : undefined;
  const editing = useGoalsStore((s) => (goalId ? s.goals.find((g) => g.id === goalId) : undefined));
  const isEdit = !!goalId;
  const missing = isEdit && (!editing || editing.deletedAt !== undefined);

  const [name, setName] = useState(editing?.name ?? '');
  const [expression, setExpression] = useState(() =>
    editing ? paisasToRaw(editing.targetAmount) : '',
  );
  const [icon, setIcon] = useState<IconName>(() => goalIconOrDefault(editing?.icon));
  const [color, setColor] = useState(() =>
    editing ? goalColorOrDefault(editing.color) : DEFAULT_GOAL_COLOR,
  );
  const [targetDate, setTargetDate] = useState<Date | null>(() =>
    editing?.targetDate !== undefined ? new Date(editing.targetDate) : null,
  );
  const [dateOpen, setDateOpen] = useState(false);
  const [nameFocused, setNameFocused] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [nameAttempt, setNameAttempt] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const nameRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  useBlurOnKeyboardHide(nameRef);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 60);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!missing) return;
    useDialogStore.getState().show({
      title: t('goals.form.editTitle'),
      message: t('goals.form.notFound'),
      confirmText: t('common.ok'),
      onConfirm: () => safeBack(),
      onCancel: () => safeBack(),
    });
  }, [missing, t]);

  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const canSave = resolution.ok && !!name.trim();
  const saveMotion = useSaveMotion(canSave);

  async function handleSave() {
    if (submittingRef.current) return;
    if (!name.trim()) {
      setNameError(t('goals.form.nameRequired'));
      setNameAttempt((n) => n + 1);
      return;
    }
    if (!resolution.ok) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    submittingRef.current = true;
    setSaving(true);
    const input = {
      name: name.trim(),
      icon,
      color,
      targetAmount: resolution.paisas,
      targetDate,
    };
    try {
      if (isEdit && goalId) {
        await useGoalsStore.getState().updateGoal(goalId, input);
        haptics.success();
        saveMotion.succeed(safeBack);
        return;
      }
      const id = await useGoalsStore.getState().addGoal(input);
      haptics.success();
      saveMotion.succeed(() => router.replace(`/goal/${id}`));
    } catch (error) {
      submittingRef.current = false;
      setSaving(false);
      showSaveError('goal', error);
    }
  }

  const dateLabel = targetDate ? formatDisplayDate(targetDate, language) : t('goals.form.dateNone');
  const saveLabel = isEdit ? t('goals.form.saveChanges') : t('goals.form.save');

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bgPrimary, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScreenHeader
        backIcon="x"
        backLabel={t('goals.form.close')}
        titleRole="sheetTitle"
        title={isEdit ? t('goals.form.editTitle') : t('goals.form.newTitle')}
      />

      {!nameFocused && (
        <View style={styles.amount}>
          {!compact && (
            <AppText variant="meta" tone="tertiary" align="center">
              {t('goals.form.targetLabel')}
            </AppText>
          )}
          <ExpressionAmount expression={expression} shakeKey={shakeKey} compact={compact} />
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.fields}
        keyboardShouldPersistTaps="handled"
        persistentScrollbar
        testID="goal-form-scroll"
      >
        <FormField
          ref={nameRef}
          kind="name"
          label={t('goals.form.name')}
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (value.trim()) setNameError(undefined);
          }}
          maxLength={GOAL_NAME_MAX_LENGTH}
          placeholder={t('goals.form.namePlaceholder')}
          error={nameError}
          errorAttempt={nameAttempt}
          autoFocus={!isEdit}
          returnKeyType="done"
          onFocus={() => setNameFocused(true)}
          onBlur={() => setNameFocused(false)}
          testID="goal-name"
        />

        <View style={styles.block}>
          <AppText variant="label" tone="secondary">
            {t('goals.form.date')}
          </AppText>
          <View style={styles.dateRow}>
            <PopPressable
              popKey={dateLabel}
              onPress={() => {
                haptics.tap();
                Keyboard.dismiss();
                setDateOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('goals.form.dateA11y', { value: dateLabel })}
              testID="goal-date"
              style={({ pressed }) => [
                styles.dateChip,
                {
                  backgroundColor: pressed ? colors.bgSurfaceAlt : colors.bgSurface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Icon name="calendar" size={18} color={colors.textPrimary} />
              <AppText
                variant="bodyStrong"
                tone={targetDate ? 'primary' : 'secondary'}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={styles.dateText}
              >
                {dateLabel}
              </AppText>
            </PopPressable>
            {targetDate ? (
              <Pressable
                onPress={() => {
                  haptics.tap();
                  setTargetDate(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('goals.form.dateClear')}
                testID="goal-date-clear"
                style={({ pressed }) => [
                  styles.clear,
                  {
                    borderColor: colors.border,
                    backgroundColor: pressed ? colors.bgSurfaceAlt : undefined,
                  },
                ]}
              >
                <Icon name="x" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <GoalAppearancePicker
          icon={icon}
          color={color}
          onIconChange={(next) => {
            setIcon(next);
            scrollRef.current?.scrollToEnd({ animated: true });
          }}
          onColorChange={setColor}
        />
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + (compact ? spacing.sm : spacing.stackGap) },
        ]}
      >
        {!nameFocused && (
          <NumericKeypad
            onKeyPress={(key) => setExpression((prev) => applyExpressionKey(prev, key))}
            keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
          />
        )}
        <Animated.View style={saveMotion.style}>
          <ActionButton
            label={saveLabel}
            icon={canSave ? 'check' : undefined}
            onPress={handleSave}
            disabled={missing}
            loading={saving}
            testID="goal-save"
          />
        </Animated.View>
      </View>

      <DatePickerSheet
        visible={dateOpen}
        future
        title={t('goals.form.datePick')}
        date={targetDate ?? new Date()}
        onSelect={setTargetDate}
        onClose={() => setDateOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  amount: { paddingHorizontal: spacing.screen, paddingTop: spacing.xs },
  scroll: { flex: 1 },
  fields: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  block: { gap: spacing.sm },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateChip: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    flexShrink: 1,
  },
  dateText: { flexShrink: 1 },
  clear: {
    width: minTouchTarget,
    minHeight: minTouchTarget,
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    gap: spacing.stackGap,
  },
});
