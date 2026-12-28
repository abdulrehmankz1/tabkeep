import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AccountColourGrid,
  AccountIconGrid,
  AmountKeypadSheet,
  FormLabel,
} from '../src/components/accounts';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { Icon, type IconName } from '../src/components/icons';
import { ActionButton, AppText, Chip, ScreenHeader, TextField } from '../src/components/ui';
import { useLanguage, useT } from '../src/i18n';
import { balanceStartFor, openingBalanceFrom } from '../src/lib/accountForm';
import {
  ACCOUNT_KIND_META,
  ACCOUNT_KINDS,
  ACCOUNT_NAME_MAX_LENGTH,
  type AccountKind,
  cleanAccountName,
  themedAccountColor,
  validateAccountName,
} from '../src/lib/accountMeta';
import { paisasToRaw } from '../src/lib/amountInput';
import { formatDisplayDate } from '../src/lib/dateGroup';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { safeBack } from '../src/lib/navGuard';
import { showActionError } from '../src/lib/saveError';
import { useAccountsStore } from '../src/store/useAccountsStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import {
  borderWidth,
  controlHeight,
  radius,
  spacing,
  useResolvedTheme,
  useTheme,
} from '../src/theme';

const SUGGESTIONS: { key: string; kind: AccountKind }[] = [
  { key: 'cash', kind: 'cash' },
  { key: 'bank', kind: 'bank' },
  { key: 'jazzcash', kind: 'wallet' },
  { key: 'easypaisa', kind: 'wallet' },
  { key: 'savings', kind: 'savings' },
  { key: 'daily', kind: 'cash' },
];

export default function AddAccount() {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const insets = useSafeAreaInsets();
  useSettingsStore((s) => s.currencyCode);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : undefined;
  const accounts = useAccountsStore((s) => s.accounts);
  const editing = useMemo(
    () => (id ? accounts.find((a) => a.id === id && !a.deletedAt) : undefined),
    [accounts, id],
  );
  const isEdit = !!editing;

  const [name, setName] = useState(editing?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(editing?.kind ?? 'cash');
  const [icon, setIcon] = useState<string>(editing?.icon ?? ACCOUNT_KIND_META.cash.icon);
  const [color, setColor] = useState(editing?.color ?? ACCOUNT_KIND_META.cash.color);
  const [styled, setStyled] = useState(isEdit);
  const [opening, setOpening] = useState(editing?.openingBalance ?? 0);
  const [startDate, setStartDate] = useState(() =>
    editing ? new Date(editing.balanceStartAt) : new Date(),
  );
  const [startTouched, setStartTouched] = useState(false);
  const [amountOpen, setAmountOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);

  const nameError = validateAccountName(name, accounts, editing?.id);
  const visibleError = nameError && (attempted || nameError !== 'empty') ? nameError : null;
  const errorText = visibleError
    ? t(`accounts.form.error.${visibleError}`, { max: ACCOUNT_NAME_MAX_LENGTH })
    : undefined;
  const taken = new Set(
    accounts.filter((a) => !a.deletedAt).map((a) => a.name.toLocaleLowerCase()),
  );
  const suggestions = isEdit
    ? []
    : SUGGESTIONS.filter((s) => !taken.has(t(`accounts.suggest.${s.key}`).toLocaleLowerCase()));
  const tint = themedAccountColor(color, light);
  const startLabel = formatDisplayDate(startDate, language);
  const openingLabel = formatAmount(opening);

  function chooseKind(next: AccountKind) {
    haptics.select();
    setKind(next);
    if (!styled) {
      setIcon(ACCOUNT_KIND_META[next].icon);
      setColor(ACCOUNT_KIND_META[next].color);
    }
  }

  function pickSuggestion(key: string, next: AccountKind) {
    setName(t(`accounts.suggest.${key}`));
    chooseKind(next);
  }

  async function handleSave() {
    if (submittingRef.current) return;
    setAttempted(true);
    if (nameError) {
      haptics.warning();
      return;
    }
    submittingRef.current = true;
    setSaving(true);
    try {
      const store = useAccountsStore.getState();
      const base = {
        name: cleanAccountName(name),
        kind,
        icon,
        color,
        openingBalance: opening,
      };
      if (editing) {
        await store.updateAccount(editing.id, {
          ...base,
          ...(startTouched ? { balanceStartAt: balanceStartFor(startDate) } : {}),
        });
      } else {
        await store.addAccount({
          ...base,
          balanceStartAt: startTouched ? balanceStartFor(startDate) : Date.now(),
        });
      }
      haptics.success();
      safeBack();
    } catch (error) {
      submittingRef.current = false;
      setSaving(false);
      const tooMany = error instanceof Error && /too many/i.test(error.message);
      showActionError(t(tooMany ? 'accounts.form.tooMany' : 'accounts.form.saveError'), error);
    }
  }

  const saveLabel = isEdit ? t('accounts.form.saveChanges') : t('accounts.form.save');

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bgPrimary, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScreenHeader
        backIcon="x"
        backLabel={t('accounts.form.close')}
        titleRole="sheetTitle"
        title={isEdit ? t('accounts.form.editTitle') : t('accounts.form.newTitle')}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.fields}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          testID="account-preview"
          style={[styles.preview, { backgroundColor: colors.bgSurfaceAlt }]}
          accessible
          accessibilityLabel={t('accounts.form.previewA11y', {
            name: cleanAccountName(name) || t('accounts.form.newTitle'),
          })}
        >
          <View style={[styles.previewIcon, { backgroundColor: tint }]}>
            <Icon name={icon as IconName} size={20} color={colors.onCategory} />
          </View>
          <View style={styles.previewText}>
            <AppText variant="title" numberOfLines={1}>
              {cleanAccountName(name) || t('accounts.form.newTitle')}
            </AppText>
            <AppText variant="meta" tone="tertiary" numberOfLines={1}>
              {`${t(`accounts.kind.${kind}`)} · ${openingLabel}`}
            </AppText>
          </View>
        </View>

        <TextField
          label={t('accounts.form.name')}
          labelStyle={styles.nameLabel}
          value={name}
          onChangeText={setName}
          placeholder={t('accounts.form.namePlaceholder')}
          maxLength={ACCOUNT_NAME_MAX_LENGTH * 2}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel={t('accounts.form.nameA11y')}
          error={errorText}
        />

        {suggestions.length > 0 && (
          <>
            <FormLabel>{t('accounts.form.quickPick')}</FormLabel>
            <View style={styles.chips}>
              {suggestions.map((s) => (
                <Chip
                  key={s.key}
                  testID={`account-suggest-${s.key}`}
                  label={t(`accounts.suggest.${s.key}`)}
                  icon={ACCOUNT_KIND_META[s.kind].icon}
                  onPress={() => pickSuggestion(s.key, s.kind)}
                />
              ))}
            </View>
          </>
        )}

        <FormLabel>{t('accounts.form.kind')}</FormLabel>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {ACCOUNT_KINDS.map((k) => (
            <Chip
              key={k}
              testID={`account-kind-${k}`}
              label={t(`accounts.kind.${k}`)}
              icon={ACCOUNT_KIND_META[k].icon}
              selected={k === kind}
              onPress={() => chooseKind(k)}
            />
          ))}
        </View>

        <FormLabel>{t('accounts.form.opening')}</FormLabel>
        <Pressable
          testID="account-opening"
          onPress={() => {
            haptics.tap();
            setAmountOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('accounts.form.openingA11y', { amount: openingLabel })}
          accessibilityHint={t('accounts.form.openingHint')}
          style={({ pressed }) => [
            styles.field,
            {
              borderColor: colors.border,
              backgroundColor: pressed ? colors.bgSurfaceAlt : colors.bgSurface,
            },
          ]}
        >
          <Icon name="currency" size={18} color={colors.textSecondary} />
          <AppText variant="numeric" style={styles.fieldValue} numberOfLines={1}>
            {openingLabel}
          </AppText>
          <Icon name="edit" size={18} color={colors.textTertiary} />
        </Pressable>
        <AppText variant="caption" tone="secondary" style={styles.hint}>
          {t('accounts.form.openingHint')}
        </AppText>

        <FormLabel>{t('accounts.form.startDate')}</FormLabel>
        <Pressable
          testID="account-start"
          onPress={() => {
            haptics.tap();
            setDateOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('accounts.form.startA11y', { date: startLabel })}
          style={({ pressed }) => [
            styles.field,
            {
              borderColor: colors.border,
              backgroundColor: pressed ? colors.bgSurfaceAlt : colors.bgSurface,
            },
          ]}
        >
          <Icon name="calendar" size={18} color={colors.textSecondary} />
          <AppText variant="bodyStrong" style={styles.fieldValue} numberOfLines={1}>
            {startLabel}
          </AppText>
          <Icon name="chevrondown" size={18} color={colors.textTertiary} />
        </Pressable>
        <AppText variant="caption" tone="secondary" style={styles.hint}>
          {t('accounts.form.startHint')}
        </AppText>

        <FormLabel>{t('accounts.form.icon')}</FormLabel>
        <AccountIconGrid
          value={icon}
          onChange={(next) => {
            setStyled(true);
            setIcon(next);
          }}
        />

        <FormLabel>{t('accounts.form.colour')}</FormLabel>
        <AccountColourGrid
          value={color}
          onChange={(next) => {
            setStyled(true);
            setColor(next);
          }}
        />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.stackGap }]}>
        <ActionButton
          testID="account-save"
          label={saveLabel}
          icon="check"
          onPress={handleSave}
          loading={saving}
        />
      </View>

      <AmountKeypadSheet
        visible={amountOpen}
        title={t('accounts.form.opening')}
        hint={t('accounts.form.openingHint')}
        expression={opening > 0 ? paisasToRaw(opening) : ''}
        onClose={() => setAmountOpen(false)}
        onDone={(expression) => {
          const result = openingBalanceFrom(expression);
          if (result.ok) setOpening(result.paisas);
          setAmountOpen(false);
        }}
      />
      <DatePickerSheet
        visible={dateOpen}
        date={startDate}
        onClose={() => setDateOpen(false)}
        onSelect={(next) => {
          setStartDate(next);
          setStartTouched(true);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  fields: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  nameLabel: { marginHorizontal: spacing.xs },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    padding: spacing.md,
    borderRadius: radius.card,
    marginBottom: spacing.xs,
  },
  previewIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewText: { flex: 1, minWidth: 0, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: controlHeight.input,
    paddingHorizontal: spacing.md,
    borderRadius: radius.input,
    borderWidth: borderWidth.hairline,
  },
  fieldValue: { flex: 1, minWidth: 0 },
  hint: { marginHorizontal: spacing.xs },
  footer: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
});
