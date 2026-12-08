import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { ExpressionAmount } from '../src/components/ExpressionAmount';
import { Icon } from '../src/components/icons';
import { parseEditDefaults, parseEntryIdParam } from '../src/components/people/entryActions';
import { NumericKeypad } from '../src/components/NumericKeypad';
import { KeyButton } from '../src/components/people/KeyButton';
import { MarginRule } from '../src/components/people/ledger';
import { PressableScale } from '../src/components/people/PressableScale';
import { TimePickerSheet } from '../src/components/TimePickerSheet';
import { applyExpressionKey, resolveAmount } from '../src/lib/amountExpression';
import { paisasToRaw } from '../src/lib/amountInput';
import { formatDisplayDate, formatDisplayTime } from '../src/lib/dateGroup';
import { useLanguage, useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { showSaveError } from '../src/lib/saveError';
import { useDialogStore } from '../src/store/useDialogStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { safeBack } from '../src/lib/navGuard';

export default function AddTransaction() {
  const params = useLocalSearchParams<{
    personId: string;
    direction: 'gave' | 'received';
    amount?: string;
    entryId?: string;
  }>();
  const { personId, direction, amount: prefillAmount } = params;
  const entryId = parseEntryIdParam(params.entryId);
  const isEdit = !!entryId;
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useT();
  const colors = useTheme();
  const language = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const person = usePeopleStore((s) => s.people.find((p) => p.id === personId));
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
  const [editDirection, setEditDirection] = useState<'gave' | 'received'>(editDefaults?.direction ?? 'gave');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const submittingRef = useRef(false);

  const isGave = isEdit ? editDirection === 'gave' : direction === 'gave';
  const tintColor = isGave ? colors.moneyOut : colors.moneyIn;
  const tintSoft = isGave ? colors.moneyOutSoft : colors.moneyInSoft;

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
    try {
      if (isEdit && entryId) {
        await updateEntry(person.id, entryId, {
          amount: resolution.paisas,
          direction: isGave ? 'gave' : 'received',
          note: note.trim() || undefined,
          occurredAt: date.getTime(),
        });
      } else {
        await addEntry(person.id, {
          amount: resolution.paisas,
          direction: isGave ? 'gave' : 'received',
          note: note || undefined,
          occurredAt: date,
        });
      }
      haptics.success();
      safeBack();
    } catch (error) {
      submittingRef.current = false;
      showSaveError('entry', error);
    }
  }

  const missingEntry = isEdit && !!person && !editDefaults;
  useEffect(() => {
    if (!missingEntry) return;
    useDialogStore.getState().show({
      title: t('people.entry.notFound'),
      message: '',
      confirmText: t('common.ok'),
      onConfirm: () => safeBack(),
      onCancel: () => safeBack(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingEntry]);

  return (
    <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable
        style={styles.overlayBackdrop}
        onPress={() => safeBack()}
        accessibilityRole="button"
        accessibilityLabel={t('people.sheet.close')}
      />
      <View style={[styles.sheet, { maxHeight: windowHeight * 0.92 }]}>
        <View style={styles.handle} />
        <View style={styles.head}>
          <Pressable
            style={[styles.directionPill, { backgroundColor: tintSoft }]}
            disabled={!isEdit}
            onPress={() => {
              haptics.select();
              setEditDirection((d) => (d === 'gave' ? 'received' : 'gave'));
            }}
            accessibilityRole={isEdit ? 'button' : undefined}
            accessibilityLabel={
              isEdit
                ? t('people.tx.switchDirectionA11y', { what: isGave ? t('people.gave') : t('people.got') })
                : undefined
            }
            hitSlop={{ top: 6, bottom: 6 }}
          >
            <Icon name={isGave ? 'arrowup' : 'arrowdown'} size={16} color={tintColor} />
            <Text style={[styles.directionText, { color: tintColor }]} numberOfLines={1}>
              {isGave ? t('people.gave') : t('people.got')}
            </Text>
          </Pressable>
          <Text style={styles.personName} numberOfLines={1} accessibilityRole="header">
            {isEdit ? `${t('people.tx.editTitle')} · ` : ''}
            {person?.name ?? ''}
          </Text>
          <PressableScale
            style={styles.close}
            onPress={() => safeBack()}
            accessibilityLabel={t('people.sheet.close')}
          >
            <Icon name="x" size={22} color={colors.textSecondary} />
          </PressableScale>
        </View>

        <View style={[styles.content, { paddingBottom: spacing.md + insets.bottom }]}>
          <View style={styles.display}>
            <ExpressionAmount expression={expression} shakeKey={shakeKey} />
          </View>
          <MarginRule vertical={false} />

          <TextInput
            maxLength={200}
            value={note}
            onChangeText={setNote}
            placeholder={t('people.tx.note')}
            placeholderTextColor={colors.textTertiary}
            style={[styles.noteInput, noteFocused && styles.noteFocused]}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            accessibilityLabel={t('people.tx.note')}
          />

          <View style={styles.dateTimeRow}>
            <PressableScale
              style={styles.pill}
              scaleTo={0.97}
              onPress={() => {
                haptics.select();
                setShowDatePicker(true);
              }}
              accessibilityLabel={`${t('people.tx.date')}, ${formatDisplayDate(date, language)}`}
            >
              <Icon name="calendar" size={18} color={colors.textTertiary} />
              <Text style={styles.pillValue} numberOfLines={1}>
                {formatDisplayDate(date, language)}
              </Text>
            </PressableScale>
            <PressableScale
              style={styles.pill}
              scaleTo={0.97}
              onPress={() => {
                haptics.select();
                setShowTimePicker(true);
              }}
              accessibilityLabel={`${t('people.tx.time')}, ${formatDisplayTime(date)}`}
            >
              <Icon name="clock" size={18} color={colors.textTertiary} />
              <Text style={[styles.pillValue, styles.pillMono]} numberOfLines={1}>
                {formatDisplayTime(date)}
              </Text>
            </PressableScale>
          </View>

          <DatePickerSheet
            visible={showDatePicker}
            date={date}
            onSelect={setDate}
            onClose={() => setShowDatePicker(false)}
          />
          <TimePickerSheet
            visible={showTimePicker}
            date={date}
            onSelect={setDate}
            onClose={() => setShowTimePicker(false)}
          />

          <NumericKeypad onKeyPress={handleKeyPress} />

          <KeyButton
            style={styles.saveWrap}
            face={[styles.saveButton, { backgroundColor: tintColor }, !resolution.ok && styles.saveButtonDisabled]}
            edgeColor={colors.pressEdge}
            onPress={handleSave}
            accessibilityLabel={isEdit ? t('people.tx.saveChangesA11y') : t('people.tx.saveA11y')}
            accessibilityState={{ disabled: !resolution.ok }}
          >
            <Text style={styles.saveButtonText}>{isEdit ? t('people.tx.saveChanges') : t('people.tx.save')}</Text>
          </KeyButton>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayBackdrop: {
      ...StyleSheet.absoluteFill,
    },
    sheet: {
      backgroundColor: colors.paper,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderTopWidth: 1,
      borderColor: colors.rule,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.rule,
      alignSelf: 'center',
      marginTop: spacing.sm,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      minHeight: 52,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs + 2,
    },
    directionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      height: 32,
      paddingHorizontal: spacing.sm + 4,
      borderRadius: radius.full,
    },
    directionText: {
      ...textStyles.label,
      fontSize: 13,
    },
    personName: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      flex: 1,
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: spacing.md,
      gap: spacing.sm + 2,
    },
    display: {
      minHeight: 84,
      justifyContent: 'flex-end',
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm,
      marginBottom: -spacing.sm - 2,
    },
    noteInput: {
      height: 44,
      paddingHorizontal: spacing.sm + 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.rule,
      borderRadius: radius.button,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.body,
    },
    noteFocused: {
      borderColor: colors.foil,
      borderWidth: 2,
      paddingHorizontal: spacing.sm + 3,
    },
    dateTimeRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    pill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      height: 44,
      paddingHorizontal: spacing.sm + 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.rule,
      borderRadius: radius.button,
    },
    pillValue: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14.5,
      fontFamily: fontFamily.bodyMedium,
    },
    pillMono: {
      fontFamily: fontFamily.bodyMedium,
    },
    saveWrap: {
      marginTop: spacing.xs,
    },
    saveButton: {
      height: 52,
    },
    saveButtonDisabled: {
      opacity: 0.4,
    },
    saveButtonText: {
      color: colors.paper,
      fontSize: 17,
      fontFamily: fontFamily.bodySemiBold,
    },
  });
