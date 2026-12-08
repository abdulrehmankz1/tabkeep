import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryPicker } from '../src/components/CategoryPicker';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { Icon } from '../src/components/icons';
import { ZoomableImage } from '../src/components/ZoomableImage';
import { listCategoryNames } from '../src/lib/categories';
import { formatDisplayDate } from '../src/lib/dateGroup';
import { useT } from '../src/i18n';
import { resolveAmount } from '../src/lib/amountExpression';
import { showSaveError } from '../src/lib/saveError';
import { useCustomCategories } from '../src/store/useCategoriesStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { getCurrentCurrency, useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, fontFamily, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { safeBack } from '../src/lib/navGuard';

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

  function handleSelectDate(picked: Date) {
    setDate(picked);
    setDateConfident(true);
  }

  async function handleConfirm() {
    const resolved = resolveAmount(normalizeAmountText(amountRaw));
    if (submittingRef.current || !resolved.ok) return;
    const paisas = resolved.paisas;
    submittingRef.current = true;
    try {
      await addExpense({
        note: merchant.trim() || category,
        amount: -Math.abs(paisas),
        category,
        occurredAt: date,
        source: 'ocr',
        receiptImage: params.imageUri,
      });
      router.dismissTo('/(tabs)');
    } catch (error) {
      submittingRef.current = false;
      showSaveError('expense', error);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => safeBack()}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
          accessibilityRole="button"
          accessibilityLabel={t('categories.back')}
        >
          <Icon name="chevronleft" size={24} color={colors.textPrimary} strokeWidth={1.6} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {t('expenses.receipt.title')}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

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
              <Icon name="image" size={14} color={colors.textPrimary} strokeWidth={1.6} />
              <Text style={styles.photoBadgeText}>{t('expenses.receipt.enlarge')}</Text>
            </View>
          </Pressable>
        )}

        <View style={[styles.amountCard, !amountConfident && styles.amountCardWarn]}>
          <Text style={[styles.label, !amountConfident && styles.labelWarn]}>
            {t('expenses.receipt.amount')}{!amountConfident ? t('expenses.receipt.verify') : ''}
          </Text>
          <View style={styles.amountRow}>
            <Text style={styles.amountPrefix}>{currencySymbol}</Text>
            <TextInput
              value={amountRaw}
              onChangeText={(value) => {
                setAmountRaw(value);
                setAmountConfident(true);
              }}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              style={styles.amountInput}
              accessibilityLabel={t('expenses.receipt.amount')}
            />
          </View>
        </View>

        <View style={styles.fieldCard}>
          <Text style={styles.label}>{t('expenses.receipt.merchant')}</Text>
          <TextInput
            value={merchant}
            onChangeText={setMerchant}
            placeholder={t('expenses.receipt.merchantPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            style={styles.fieldInput}
            accessibilityLabel={t('expenses.receipt.merchant')}
          />
        </View>

        <Pressable
          style={({ pressed }) => [styles.fieldCard, !dateConfident && styles.fieldCardWarn, pressed && styles.fieldCardPressed]}
          onPress={() => setShowDatePicker(true)}
          accessibilityRole="button"
          accessibilityLabel={t('expenses.dateA11y', { value: formatDisplayDate(date) })}
          accessibilityHint={t('expenses.dateHint')}
        >
          <Text style={[styles.label, !dateConfident && styles.labelWarn]}>
            {t('expenses.receipt.date')}{!dateConfident ? t('expenses.receipt.verify') : ''}
          </Text>
          <Text style={styles.fieldValue}>{formatDisplayDate(date)}</Text>
        </Pressable>

        <DatePickerSheet
          visible={showDatePicker}
          date={date}
          onSelect={handleSelectDate}
          onClose={() => setShowDatePicker(false)}
        />

        <Text style={styles.sectionLabel}>{t('expenses.receipt.category')}</Text>
        <View style={styles.chipRow}>
          <CategoryPicker value={category} onChange={setCategory} />
        </View>

        <View style={{ height: spacing.sm }} />
        <Pressable
          style={({ pressed }) => [styles.confirmButton, pressed && styles.confirmButtonPressed]}
          onPress={handleConfirm}
          accessibilityRole="button"
          accessibilityLabel={t('expenses.receipt.confirm')}
        >
          <Text style={styles.confirmButtonText}>{t('expenses.receipt.confirm')}</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={showPhoto} transparent animationType="fade" onRequestClose={() => setShowPhoto(false)}>
        <View style={styles.photoOverlay}>
          {!!params.imageUri && (
            <ZoomableImage uri={params.imageUri} style={styles.photoFull} showHint />
          )}
          <Pressable
            style={styles.photoClose}
            onPress={() => setShowPhoto(false)}
            accessibilityRole="button"
            accessibilityLabel={t('expenses.close')}
          >
            <Icon name="x" size={22} color={colors.textPrimary} strokeWidth={1.6} />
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
      backgroundColor: colors.paper,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      minHeight: 52,
    },
    iconButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconButtonPressed: {
      backgroundColor: colors.raised,
    },
    headerSpacer: {
      width: minTouchTarget,
    },
    title: {
      ...textStyles.sheetTitle,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    content: {
      padding: spacing.md,
      paddingBottom: spacing.xl,
    },
    amountCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      padding: spacing.md,
      alignItems: 'center',
      marginBottom: spacing.sm + 4,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginBottom: spacing.xs + 2,
    },
    amountCardWarn: {
      borderColor: colors.foil,
      backgroundColor: colors.foilSoft,
    },
    labelWarn: {
      color: colors.foil,
    },
    amountRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.xs + 2,
    },
    amountPrefix: {
      ...textStyles.currencyPrefix,
      fontSize: 17,
      color: colors.textTertiary,
    },
    amountInput: {
      ...textStyles.heroAmount,
      fontSize: 34,
      lineHeight: 42,
      color: colors.textPrimary,
      minWidth: 60,
      padding: 0,
    },
    fieldCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.sm + 2,
      marginBottom: spacing.sm + 4,
      minHeight: 64,
      justifyContent: 'center',
    },
    fieldCardWarn: {
      borderColor: colors.foil,
      backgroundColor: colors.foilSoft,
    },
    fieldCardPressed: {
      backgroundColor: colors.raised,
    },
    fieldInput: {
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.bodyMedium,
      padding: 0,
      minHeight: 24,
    },
    fieldValue: {
      ...textStyles.numeric,
      color: colors.textPrimary,
    },
    sectionLabel: {
      ...textStyles.label,
      color: colors.textTertiary,
      marginTop: spacing.xs,
      marginBottom: spacing.xs,
    },
    chipRow: {
      marginBottom: spacing.md,
    },
    photoPreview: {
      height: 180,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.raised,
      overflow: 'hidden',
      marginBottom: spacing.sm + 4,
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
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs + 1,
    },
    photoBadgeText: {
      ...textStyles.caption,
      fontFamily: fontFamily.bodyMedium,
      color: colors.textPrimary,
    },
    confirmButton: {
      backgroundColor: colors.brand,
      borderRadius: radius.md,
      height: 52,
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
    },
    confirmButtonPressed: {
      transform: [{ translateY: 3 }],
      boxShadow: 'none',
    },
    confirmButtonText: {
      ...textStyles.button,
      fontSize: 17,
      color: colors.onBrand,
    },
    photoOverlay: {
      flex: 1,
      backgroundColor: colors.paper,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoClose: {
      position: 'absolute',
      top: 50,
      right: spacing.md,
      width: minTouchTarget,
      height: minTouchTarget,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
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
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), now.getHours(), now.getMinutes());
}
