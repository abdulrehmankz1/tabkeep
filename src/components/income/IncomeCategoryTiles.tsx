import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '../../i18n';
import { CATEGORY_PALETTE, FALLBACK_CATEGORY_ICON } from '../../lib/categories';
import { haptics } from '../../lib/haptics';
import {
  useIncomeCategories,
  useIncomeCategoriesStore,
  useIncomeCategoryResolver,
} from '../../store/useIncomeCategoriesStore';
import { spacing } from '../../theme';
import { CategoryTile, TileGrid } from '../composer/CategoryTiles';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { TextField } from '../ui/TextField';

const COLUMNS = 3;

export function IncomeCategoryTiles({
  value,
  onChange,
}: {
  value: string;
  onChange: (name: string) => void;
}) {
  const t = useT();
  const categories = useIncomeCategories();
  const resolve = useIncomeCategoryResolver();
  const [adding, setAdding] = useState(false);
  const names = categories.map((c) => c.name);
  if (value && !names.includes(value)) names.push(value);

  const tiles = names.map((name) => {
    const meta = resolve(name);
    return (
      <CategoryTile
        key={name}
        label={meta.label}
        icon={meta.icon}
        selected={name === value}
        style={styles.tile}
        testID={`income-category-${name}`}
        onPress={() => {
          haptics.select();
          onChange(name);
        }}
        accessibilityLabel={t('income.categoryA11y', { name: meta.label })}
      />
    );
  });
  tiles.push(
    <CategoryTile
      key="__new"
      label={t('income.category.new')}
      icon="plus"
      style={styles.tile}
      testID="income-category-new"
      onPress={() => {
        haptics.tap();
        setAdding(true);
      }}
      accessibilityLabel={t('income.category.newA11y')}
    />,
  );

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('income.categories')}>
      <TileGrid columns={COLUMNS}>{tiles}</TileGrid>
      <IncomeCategorySheet
        visible={adding}
        onClose={() => setAdding(false)}
        onAdded={(name) => {
          setAdding(false);
          onChange(name);
        }}
      />
    </View>
  );
}

export function IncomeCategorySheet({
  visible,
  onClose,
  onAdded,
}: {
  visible: boolean;
  onClose: () => void;
  onAdded: (name: string) => void;
}) {
  const t = useT();
  const customs = useIncomeCategoriesStore((s) => s.customs);
  const addCategory = useIncomeCategoriesStore((s) => s.addCategory);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();

  function close() {
    setName('');
    setError(undefined);
    onClose();
  }

  function submit() {
    const color = CATEGORY_PALETTE[customs.length % CATEGORY_PALETTE.length].dark;
    const result = addCategory({ name, icon: FALLBACK_CATEGORY_ICON, color });
    if (!result.ok) {
      haptics.warning();
      setError(result.message);
      return;
    }
    haptics.success();
    setName('');
    setError(undefined);
    onAdded(result.category.name);
  }

  return (
    <BottomSheet
      visible={visible}
      title={t('income.category.sheetTitle')}
      onClose={close}
      testID="income-category-sheet"
    >
      <View style={styles.sheet}>
        <TextField
          kind="name"
          label={t('income.category.name')}
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (error) setError(undefined);
          }}
          error={error}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={submit}
        />
        <ActionButton
          label={t('income.category.add')}
          icon="check"
          onPress={submit}
          disabled={!name.trim()}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1 },
  sheet: { gap: spacing.stackGap, paddingTop: spacing.sm },
});
