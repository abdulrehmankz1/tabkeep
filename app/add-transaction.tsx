import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EntryAccountChip, useEntryAccountChoice } from '../src/components/accounts';
import { DateTimeChips } from '../src/components/composer/DateTimeChips';
import { NoteField } from '../src/components/composer/NoteField';
import { PersonPickerSheet } from '../src/components/composer/PersonPickerSheet';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { Icon } from '../src/components/icons';
import { PopPressable } from '../src/components/motion/PopPressable';
import { useSaveMotion } from '../src/components/motion/useSaveMotion';
import { KEY_HEIGHT, KEY_HEIGHT_COMPACT, NumericKeypad } from '../src/components/NumericKeypad';
import { Avatar } from '../src/components/Avatar';
import { GUTTER, SurfaceCard } from '../src/components/people/kit';
import { parseEditDefaults, parseEntryIdParam } from '../src/components/people/entryActions';
import { ActionButton } from '../src/components/ui/ActionButton';
import { AppText } from '../src/components/ui/AppText';
import { IconButton } from '../src/components/ui/IconButton';
import { useT } from '../src/i18n';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { safeBack } from '../src/lib/navGuard';
import { shouldShowKeypad, useBlurOnKeyboardHide } from '../src/lib/noteInput';
import { usePersonBalance } from '../src/lib/peopleBalances';
import { showSaveError } from '../src/lib/saveError';
import { useDialogStore } from '../src/store/useDialogStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { controlHeight, maxFontScale, radius, spacing, textStyles, useTheme } from '../src/theme';

const COMPACT_HEIGHT = 720;

export default function AddTransaction() {
  const params = useLocalSearchParams<{
    personId?: string;
    direction?: 'gave' | 'received';
    amount?: string;
    entryId?: string;
  }>();
  const { direction, amount: prefillAmount } = params;
  const entryId = parseEntryIdParam(params.entryId);
  const isEdit = !!entryId;
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const [personId, setPersonId] = useState<string | undefined>(() => params.personId || undefined);
  const person = usePeopleStore((s) =>
    personId ? s.people.find((p) => p.id === personId) : undefined,
  );
  const balance = usePersonBalance(person?.id);
  const addEntry = usePeopleStore((s) => s.addEntry);
  const updateEntry = usePeopleStore((s) => s.updateEntry);
  const editDefaults = useMemo(
    () => (isEdit ? parseEditDefaults(person?.entries.find((e) => e.id === entryId)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isEdit, entryId, personId],
  );

  const [expression, setExpression] = useState(() => {
    if (editDefaults) return paisasToRaw(editDefaults.amount);
    const prefill = Number(prefillAmount);
    return prefillAmount && Number.isFinite(prefill) && prefill > 0 ? paisasToRaw(prefill) : '';
  });
  const [shakeKey, setShakeKey] = useState(0);
  const resolution = useMemo(() => resolveAmount(expression), [expression]);
  const [note, setNote] = useState(editDefaults?.note ?? '');
  const [noteFocused, setNoteFocused] = useState(false);
  const [date, setDate] = useState(() => editDefaults?.date ?? new Date());
  const [entryDirection, setEntryDirection] = useState<'gave' | 'received'>(
    editDefaults?.direction ?? (direction === 'gave' ? 'gave' : 'received'),
  );
  const account = useEntryAccountChoice(entryId, date);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [baseBalance, setBaseBalance] = useState<number | null>(null);
  const submittingRef = useRef(false);
  const noteRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
    return () => sub.remove();
  }, []);
  useBlurOnKeyboardHide(noteRef);

  const compact = windowHeight < COMPACT_HEIGHT;
  const isGave = entryDirection === 'gave';
  const personLocked = isEdit || (!!params.personId && !!person);

  function handleKeyPress(key: string) {
    setExpression((prev) => applyExpressionKey(prev, key));
  }

  async function handleSave() {
    if (!person || submittingRef.current) return;
    if (!resolution.ok) {
      haptics.warning();
      setShakeKey((k) => k + 1);
      return;
    }
    if (isEdit && !editDefaults) return;
    submittingRef.current = true;
    setBaseBalance(balance?.balance ?? null);
    try {
      if (isEdit && entryId) {
        await updateEntry(person.id, entryId, {
          amount: resolution.paisas,
          direction: isGave ? 'gave' : 'received',
          note: note.trim() || undefined,
          occurredAt: date.getTime(),
          accountId: account.savedValue,
        });
      } else {
        await addEntry(person.id, {
          amount: resolution.paisas,
          direction: isGave ? 'gave' : 'received',
          note: note.trim() || undefined,
          occurredAt: date,
          accountId: account.savedValue,
        });
      }
      haptics.success();
      setSaved(true);
      saveMotion.succeed(safeBack);
    } catch (error) {
      submittingRef.current = false;
      setBaseBalance(null);
      showSaveError('entry', error);
    }
  }

  const missingEntry = isEdit && !!person && !editDefaults;
  useEffect(() => {
    if (!missingEntry) return;
    useDialogStore.getState().show({
      title: t('expenses.tx.notFound'),
      message: '',
      confirmText: t('common.ok'),
      onConfirm: () => safeBack(),
      onCancel: () => safeBack(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingEntry]);

  const canSave = resolution.ok && !!person && (!isEdit || !!editDefaults);
  const saveMotion = useSaveMotion(canSave);
  const saveLabel = isEdit
    ? t('expenses.saveChanges')
    : canSave && person
      ? t('expenses.tx.saveWith', { amount: formatAmount(resolution.paisas), name: person.name })
      : t('expenses.save');
  const projection = (() => {
    if (!person || !balance || !resolution.ok || resolution.paisas <= 0) return null;
    const original = editDefaults
      ? editDefaults.direction === 'gave'
        ? editDefaults.amount
        : -editDefaults.amount
      : 0;
    const after =
      (baseBalance ?? balance.balance) -
      original +
      (isGave ? resolution.paisas : -resolution.paisas);
    if (after === 0)
      return { after, text: t('people.hero.allSettled'), color: colors.textSecondary };
    const sentence = t(after > 0 ? 'people.hero.owesYou' : 'people.hero.youOwe', {
      name: person.name,
    });
    return {
      after,
      text: `${sentence} ${formatAmount(Math.abs(after))}`,
      color: after > 0 ? colors.moneyIn : colors.moneyOut,
    };
  })();

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bgPrimary, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <IconButton icon="x" accessibilityLabel={t('expenses.close')} onPress={() => safeBack()} />
        {isEdit && (
          <AppText
            variant="bodyMedium"
            tone="secondary"
            accessibilityRole="header"
            numberOfLines={1}
            style={styles.headerTitle}
          >
            {t('expenses.tx.editTitle')}
          </AppText>
        )}
        {account.available && (
          <EntryAccountChip
            direction={entryDirection}
            value={account.accountId}
            onChange={account.choose}
            style={styles.headerChip}
          />
        )}
      </View>

      <View style={styles.pad}>
        <View
          style={[styles.tabs, { backgroundColor: colors.bgSurfaceAlt }]}
          accessibilityRole="tablist"
        >
          {(['gave', 'received'] as const).map((d) => {
            const on = entryDirection === d;
            const label = d === 'gave' ? t('expenses.tx.gave') : t('expenses.tx.got');
            const tint = d === 'gave' ? colors.moneyOut : colors.moneyIn;
            return (
              <PopPressable
                key={d}
                popKey={on}
                onPress={() => {
                  if (on) return;
                  haptics.select();
                  setEntryDirection(d);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={
                  isEdit && !on ? t('expenses.tx.switchA11y', { what: label }) : label
                }
                style={[styles.tab, on && { backgroundColor: colors.textPrimary }]}
              >
                <Icon
                  name={d === 'gave' ? 'arrowup' : 'arrowdown'}
                  size={18}
                  color={on ? colors.bgPrimary : tint}
                />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                  style={[
                    textStyles.bodyStrong,
                    styles.tabText,
                    { color: on ? colors.bgPrimary : colors.textSecondary },
                  ]}
                  maxFontSizeMultiplier={maxFontScale.bodyStrong}
                >
                  {label}
                </Text>
              </PopPressable>
            );
          })}
        </View>

        <SurfaceCard>
          <Pressable
            onPress={
              personLocked
                ? undefined
                : () => {
                    haptics.tap();
                    setPickerOpen(true);
                  }
            }
            disabled={personLocked}
            accessibilityRole="button"
            accessibilityLabel={person ? person.name : t('expenses.picker.title')}
            accessibilityHint={personLocked ? undefined : t('expenses.picker.chooseHint')}
            style={({ pressed }) => [
              styles.person,
              pressed && { backgroundColor: colors.bgPressed },
            ]}
          >
            {person ? (
              <Avatar name={person.name} photo={null} size={40} />
            ) : (
              <View style={[styles.personIcon, { backgroundColor: colors.bgSurfaceAlt }]}>
                <Icon name="user" size={20} color={colors.textSecondary} />
              </View>
            )}
            <View style={styles.personBody}>
              <Text
                style={[textStyles.meta, { color: colors.textTertiary }]}
                maxFontSizeMultiplier={maxFontScale.meta}
              >
                {t('people.detail.person')}
              </Text>
              <Text
                style={[
                  textStyles.subtitle,
                  { color: person ? colors.textPrimary : colors.textTertiary },
                ]}
                maxFontSizeMultiplier={maxFontScale.subtitle}
              >
                {person ? person.name : t('expenses.picker.title')}
              </Text>
            </View>
            {!personLocked && <Icon name="chevrondown" size={18} color={colors.textSecondary} />}
          </Pressable>
        </SurfaceCard>
      </View>

      <View style={[styles.amount, compact && styles.amountCompact]}>
        {!compact && (
          <AppText variant="label" tone="secondary">
            {t('expenses.amountLabel')}
          </AppText>
        )}
        <ExpressionAmount expression={expression} shakeKey={shakeKey} compact={compact} />
        {!!projection && (
          <View style={styles.projection}>
            {projection.after !== 0 && (
              <Icon
                name={projection.after > 0 ? 'arrowdown' : 'arrowup'}
                size={16}
                color={projection.color}
              />
            )}
            <Text
              style={[textStyles.caption, styles.shrink, { color: projection.color }]}
              maxFontSizeMultiplier={maxFontScale.caption}
            >
              {projection.text}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.fields}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <DateTimeChips date={date} onChange={setDate} />

        <NoteField
          ref={noteRef}
          value={note}
          onChangeText={setNote}
          placeholder={t('expenses.tx.notePlaceholder')}
          accessibilityLabel={t('expenses.tx.noteA11y')}
          onFocus={() => {
            setNoteFocused(true);
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
          }}
          onBlur={() => setNoteFocused(false)}
        />
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + (compact ? spacing.sm : spacing.stackGap) },
        ]}
      >
        {shouldShowKeypad(noteFocused) && (
          <NumericKeypad
            onKeyPress={handleKeyPress}
            keyHeight={compact ? KEY_HEIGHT_COMPACT : KEY_HEIGHT}
          />
        )}
        <Animated.View style={saveMotion.style}>
          <ActionButton
            label={saveLabel}
            accessibilityLabel={saveLabel}
            icon={saved ? 'check' : undefined}
            onPress={handleSave}
            disabled={!canSave}
          />
        </Animated.View>
      </View>

      {!personLocked && (
        <PersonPickerSheet
          visible={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onPick={(id) => {
            haptics.select();
            setPersonId(id);
            setPickerOpen(false);
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: controlHeight.header,
    paddingLeft: GUTTER - 12,
    paddingRight: GUTTER,
    gap: spacing.xs,
  },
  headerTitle: { flexGrow: 1, flexShrink: 0 },
  headerChip: { paddingHorizontal: spacing.stackGap },
  pad: { paddingHorizontal: GUTTER, gap: spacing.stackGap },
  tabs: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: spacing.xs,
    minHeight: controlHeight.input,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm - 2,
    paddingHorizontal: spacing.sm,
  },
  tabText: { flexShrink: 1, textAlign: 'center' },
  person: {
    minHeight: controlHeight.rowWithMeta,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  personIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personBody: { flex: 1, minWidth: 0 },
  amount: { paddingHorizontal: GUTTER, paddingTop: spacing.md, gap: spacing.xs },
  amountCompact: { paddingTop: spacing.sm },
  projection: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm - 2 },
  shrink: { flexShrink: 1 },
  scroll: { flex: 1 },
  fields: {
    paddingHorizontal: GUTTER,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.stackGap,
  },
  footer: {
    paddingHorizontal: GUTTER,
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
});
