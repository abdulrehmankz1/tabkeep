import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryPicker } from '../src/components/CategoryPicker';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { Icon } from '../src/components/icons';
import { ActionButton, ScreenHeader, TextField } from '../src/components/ui';
import { ZoomableImage } from '../src/components/ZoomableImage';
import { listCategoryNames } from '../src/lib/categories';
import { formatDisplayDate } from '../src/lib/dateGroup';
import { useT } from '../src/i18n';
import { resolveAmount } from '../src/lib/amountExpression';
import { haptics } from '../src/lib/haptics';
import { showSaveError } from '../src/lib/saveError';
import { getDefaultAccountId, useAccountsStore } from '../src/store/useAccountsStore';
import { useCustomCategories } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { getCurrentCurrency, useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, controlHeight, maxFontScale, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';

function normalizeAmountText(text: string): string {
  const t = text.trim();
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return t.replace(/,/g, '');
  if (/^\d+,\d{1,2}$/.test(t)) return t.replace(',', '.');
  return t;
}

export default function ReceiptReview() {
  const params = useLocalSearchParams<{
    amount: string;
    merchant: string;
    date: string;
    dateConfident: string;
    amountConfident?: string;
    category: string;
    imageUri: string;
  }>();
  useSettingsStore((s) => s.currencyCode);
  const currencySymbol = getCurrentCurrency().symbol;
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const customCategories = useCustomCategories();
  const parsedCategory = listCategoryNames(customCategories).includes(params.category) ? params.category : 'Other';

  const [amountRaw, setAmountRaw] = useState(String(Number(params.amount) / 100 || ''));
  const [merchant, setMerchant] = useState(params.merchant || '');
  const [date, setDate] = useState(() => parseReceiptDate(params.date));
  const [amountConfident, setAmountConfident] = useState(params.amountConfident !== '0' && Number(params.amount) > 0);
  const [dateConfident, setDateConfident] = useState(params.dateConfident === '1');
  const [category, setCategory] = useState(parsedCategory);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const submittingRef = useRef(false);

  const addExpense = useExpensesStore((s) => s.addExpense);
  const setExpenseAccount = useAccountsStore((s) => s.setExpenseAccount);

  function handleSelectDate(picked: Date) {
    setDate(picked);
    setDateConfident(true);
  }

  async function handleConfirm() {
    const resolved = resolveAmount(normalizeAmountText(amountRaw));
    if (submittingRef.current) return;
    if (!resolved.ok) {
      haptics.warning();
      setAmountConfident(false);
      return;
    }
    const paisas = resolved.paisas;
    submittingRef.current = true;
    try {
      const expenseId = await addExpense({
        note: merchant.trim() || category,
        amount: -Math.abs(paisas),
        category,
        occurredAt: date,
        source: 'ocr',
        receiptImage: params.imageUri,
      });
      const accountId = getDefaultAccountId();
      if (accountId) await setExpenseAccount(expenseId, accountId).catch(() => undefined);
      router.dismissTo('/(tabs)');
    } catch (error) {
      submittingRef.current = false;
      showSaveError('expense', error);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('expenses.receipt.title')} titleRole="title" backLabel={t('categories.back')} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!!params.imageUri && (
          <Pressable
            style={styles.photoPreview}
            onPress={() => setShowPhoto(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('expenses.receipt.enlarge')}
          >
            <Image source={{ uri: params.imageUri }} style={styles.photoThumb} resizeMode="contain" />
            <View style={styles.photoBadge}>
              <Icon name="image" size={16} color={colors.textPrimary} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.photoBadgeText}>{t('expenses.receipt.enlarge')}</Text>
            </View>
          </Pressable>
        )}

        <View style={[styles.amountCard, !amountConfident && styles.amountCardWarn]}>
          <Text style={[styles.label, !amountConfident && styles.labelWarn]}>
            {t('expenses.receipt.amount')}{!amountConfident ? t('expenses.receipt.verify') : ''}
          </Text>
          <View style={styles.amountRow}>
            <Text maxFontSizeMultiplier={maxFontScale.numericMedium} style={styles.amountPrefix}>{currencySymbol}</Text>
            <TextInput
              value={amountRaw}
              onChangeText={(value) => {
                setAmountRaw(value);
                setAmountConfident(true);
              }}
              keyboardType="decimal-pad"
              maxLength={15}
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              style={styles.amountInput}
              maxFontSizeMultiplier={maxFontScale.heroAmount}
              accessibilityLabel={t('expenses.receipt.amount')}
            />
          </View>
        </View>

        <TextField
          kind="text"
          label={t('expenses.receipt.merchant')}
          value={merchant}
          onChangeText={setMerchant}
          placeholder={t('expenses.receipt.merchantPlaceholder')}
        />

        <Pressable
          style={({ pressed }) => [styles.fieldCard, !dateConfident && styles.fieldCardWarn, pressed && styles.fieldCardPressed]}
          onPress={() => setShowDatePicker(true)}
          accessibilityRole="button"
          accessibilityLabel={t('expenses.dateA11y', { value: formatDisplayDate(date) })}
          accessibilityHint={t('expenses.dateHint')}
        >
          <Icon name="calendar" size={20} color={dateConfident ? colors.textSecondary : colors.warning} />
          <View style={styles.fieldBody}>
            <Text style={[styles.label, !dateConfident && styles.labelWarn]}>
              {t('expenses.receipt.date')}{!dateConfident ? t('expenses.receipt.verify') : ''}
            </Text>
            <Text style={styles.fieldValue} maxFontSizeMultiplier={maxFontScale.input}>{formatDisplayDate(date)}</Text>
          </View>
          <Icon name="chevronright" size={18} color={colors.textTertiary} />
        </Pressable>

        <DatePickerSheet
          visible={showDatePicker}
          date={date}
          onSelect={handleSelectDate}
          onClose={() => setShowDatePicker(false)}
        />

        <Text style={styles.sectionLabel} accessibilityRole="header">{t('expenses.receipt.category')}</Text>
        <View style={styles.chipRow}>
          <CategoryPicker value={category} onChange={setCategory} />
        </View>

        <ActionButton
          icon="check"
          label={t('expenses.receipt.confirm')}
          onPress={handleConfirm}
          style={styles.confirm}
        />
      </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={showPhoto} transparent animationType="fade" onRequestClose={() => setShowPhoto(false)}>
        <View style={styles.photoOverlay}>
          {!!params.imageUri && (
            <ZoomableImage uri={params.imageUri} style={styles.photoFull} showHint />
          )}
          <Pressable
            style={[styles.photoClose, { top: insets.top + spacing.sm }]}
            onPress={() => setShowPhoto(false)}
            accessibilityRole="button"
            accessibilityLabel={t('expenses.close')}
          >
            <Icon name="x" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bgPrimary,
    },
    flex: {
      flex: 1,
    },
    content: {
      paddingHorizontal: spacing.screen,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xl,
      gap: spacing.md,
    },
    amountCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: borderWidth.hairline,
      borderColor: colors.bgSurface,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.lg,
      alignItems: 'center',
    },
    label: {
      ...textStyles.label,
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    amountCardWarn: {
      borderColor: colors.warning,
    },
    labelWarn: {
      color: colors.warning,
    },
    amountRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    amountPrefix: {
      ...textStyles.numericMedium,
      color: colors.textSecondary,
    },
    amountInput: {
      ...textStyles.heroAmount,
      color: colors.textPrimary,
      minWidth: 60,
      minHeight: minTouchTarget,
      padding: 0,
    },
    fieldCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.stackGap,
      backgroundColor: colors.bgSurface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      borderRadius: radius.input,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      minHeight: 64,
    },
    fieldBody: {
      flex: 1,
    },
    fieldCardWarn: {
      borderColor: colors.warning,
    },
    fieldCardPressed: {
      opacity: 0.7,
    },
    fieldValue: {
      ...textStyles.input,
      color: colors.textPrimary,
    },
    sectionLabel: {
      ...textStyles.subtitle,
      color: colors.textPrimary,
      marginTop: spacing.xs,
    },
    chipRow: {
      marginTop: -spacing.sm,
    },
    photoPreview: {
      height: 180,
      borderRadius: radius.card,
      backgroundColor: colors.bgSurface,
      overflow: 'hidden',
    },
    photoThumb: {
      width: '100%',
      height: '100%',
    },
    photoBadge: {
      position: 'absolute',
      right: spacing.sm,
      bottom: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.stackGap,
      minHeight: 32,
    },
    photoBadgeText: {
      ...textStyles.label,
      color: colors.textPrimary,
    },
    confirm: {
      marginTop: spacing.sm,
      minHeight: 56,
    },
    photoOverlay: {
      flex: 1,
      backgroundColor: colors.bgPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoClose: {
      position: 'absolute',
      top: 50,
      right: spacing.md,
      width: controlHeight.iconButton,
      height: controlHeight.iconButton,
      borderRadius: radius.pill,
      backgroundColor: colors.bgSurface,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1,
    },
    photoFull: {
      width: '100%',
      height: '80%',
    },
  });

function parseReceiptDate(value?: string): Date {
  const now = new Date();
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return now;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), now.getHours(), now.getMinutes());
  return parsed.getTime() > now.getTime() ? now : parsed;
}
