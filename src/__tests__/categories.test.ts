import { customCategoriesForRestore, isValidBackupPayload, BackupPayload } from '../lib/backupPayload';
import {
  addCustomCategory,
  CATEGORY_DEFAULTS_VERSION,
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX,
  CATEGORY_PALETTE,
  CustomCategory,
  DEFAULT_CATEGORIES,
  FALLBACK_CATEGORY_COLOR,
  FALLBACK_CATEGORY_ICON,
  groupCategoryTotals,
  listCategoryNames,
  MAX_CUSTOM_CATEGORIES,
  nextCategoryColor,
  removeCustomCategory,
  renameCategoryInExpenses,
  resolveCategory,
  sanitizeCustomCategories,
  seedDefaultCategories,
  updateCustomCategory,
  validateCategoryName,
  withCategoryMeta,
} from '../lib/categories';
import { CATEGORY_META, CATEGORY_META_LIGHT } from '../lib/categoryMeta';
import { migrateCategories, useCategoriesStore } from '../store/useCategoriesStore';

const categoryKeyOf = (c: CustomCategory) => c.name.toLocaleLowerCase();

const gym: CustomCategory = { id: 'c1', name: 'Gym', icon: 'dumbbell', color: CATEGORY_PALETTE[0].dark };
const urdu: CustomCategory = { id: 'c2', name: 'کرایہ گاڑی', icon: 'car', color: CATEGORY_PALETTE[5].dark };
const customs = [gym, urdu];

const expenses = [
  { id: 'a', category: 'Food', amount: -50000 },
  { id: 'b', category: 'Gym', amount: -120000 },
  { id: 'c', category: 'Gym', amount: -30000 },
  { id: 'd', category: 'کرایہ گاڑی', amount: -7550 },
  { id: 'e', category: 'Rent', amount: -3500000 },
];

const grandTotal = (list: { amount: number }[]) => list.reduce((sum, e) => sum + Math.abs(e.amount), 0);

describe('validateCategoryName', () => {
  it('rejects empty and whitespace-only names', () => {
    expect(validateCategoryName('', [])).toMatchObject({ ok: false, error: 'empty' });
    expect(validateCategoryName('   \t\n ', [])).toMatchObject({ ok: false, error: 'empty' });
  });

  it('trims and collapses whitespace', () => {
    expect(validateCategoryName('  Pet   care ', [])).toEqual({ ok: true, name: 'Pet care' });
  });

  it('accepts exactly the maximum length and rejects one more', () => {
    expect(validateCategoryName('a'.repeat(CATEGORY_NAME_MAX), [])).toMatchObject({ ok: true });
    expect(validateCategoryName('a'.repeat(CATEGORY_NAME_MAX + 1), [])).toMatchObject({ ok: false, error: 'tooLong' });
  });

  it('measures length after trimming', () => {
    expect(validateCategoryName(`  ${'a'.repeat(CATEGORY_NAME_MAX)}  `, [])).toMatchObject({ ok: true });
  });

  it('rejects duplicates of seeded defaults case-insensitively', () => {
    for (const name of ['Food', 'food', 'FOOD', ' fOOd ', 'other', 'TRANSPORT', 'bills', 'rent']) {
      expect(validateCategoryName(name, DEFAULT_CATEGORIES)).toMatchObject({ ok: false, error: 'duplicate' });
    }
  });

  it('allows a default name again once that default was deleted', () => {
    const withoutFood = DEFAULT_CATEGORIES.filter((c) => c.name !== 'Food');
    expect(validateCategoryName('Food', withoutFood)).toEqual({ ok: true, name: 'Food' });
  });

  it('rejects duplicates of custom categories case-insensitively', () => {
    expect(validateCategoryName('gym', customs)).toMatchObject({ ok: false, error: 'duplicate' });
    expect(validateCategoryName(' GYM ', customs)).toMatchObject({ ok: false, error: 'duplicate' });
    expect(validateCategoryName('کرایہ  گاڑی', customs)).toMatchObject({ ok: false, error: 'duplicate' });
  });

  it('lets a category keep or re-case its own name while editing', () => {
    expect(validateCategoryName('Gym', customs, 'c1')).toEqual({ ok: true, name: 'Gym' });
    expect(validateCategoryName('GYM', customs, 'c1')).toEqual({ ok: true, name: 'GYM' });
    expect(validateCategoryName('Gym', customs, 'c2')).toMatchObject({ ok: false, error: 'duplicate' });
  });

  it('rejects the reserved filter name', () => {
    expect(validateCategoryName('all', [])).toMatchObject({ ok: false, error: 'reserved' });
  });

  it('accepts Urdu, accented and emoji names and counts code points', () => {
    expect(validateCategoryName('سبزی', [])).toEqual({ ok: true, name: 'سبزی' });
    expect(validateCategoryName('Café', [])).toEqual({ ok: true, name: 'Café' });
    expect(validateCategoryName('😀'.repeat(CATEGORY_NAME_MAX), [])).toMatchObject({ ok: true });
    expect(validateCategoryName('😀'.repeat(CATEGORY_NAME_MAX + 1), [])).toMatchObject({ ok: false, error: 'tooLong' });
  });

  it('treats composed and decomposed unicode as the same name', () => {
    const composed: CustomCategory = { ...gym, id: 'c9', name: 'Café' };
    expect(validateCategoryName('Café', [composed])).toMatchObject({ ok: false, error: 'duplicate' });
  });
});

describe('resolveCategory', () => {
  it('resolves seeded defaults with their original look in dark and light', () => {
    const all = [...DEFAULT_CATEGORIES, ...customs];
    for (const name of Object.keys(CATEGORY_META)) {
      expect(resolveCategory(name, all, false, 'en')).toMatchObject({
        label: name,
        icon: CATEGORY_META[name].icon,
        color: CATEGORY_META[name].color,
        chipColor: CATEGORY_META[name].color,
        kind: 'custom',
        id: `default_${name.toLowerCase()}`,
      });
      expect(resolveCategory(name, all, true).color).toBe(CATEGORY_META_LIGHT[name]);
    }
    expect(resolveCategory('Food', all, false).icon).toBe('utensils');
    expect(CATEGORY_ICONS).toContain('utensils');
  });

  it('translates untouched defaults and shows the user name once renamed', () => {
    expect(resolveCategory('Food', DEFAULT_CATEGORIES, false, 'en').label).toBe('Food');
    const renamed = updateCustomCategory(DEFAULT_CATEGORIES, 'default_food', { name: 'Khana', icon: 'coffee' });
    expect(renamed).toMatchObject({ ok: true, renamedFrom: 'Food', category: { id: 'default_food', builtin: 'Food' } });
    const list = renamed.ok ? renamed.customs : [];
    expect(resolveCategory('Khana', list, false, 'ur')).toMatchObject({ label: 'Khana', icon: 'coffee', kind: 'custom' });
    expect(listCategoryNames(list)[0]).toBe('Khana');
  });

  it('shows Roman Urdu labels for untouched defaults without changing stored names', () => {
    const labels = DEFAULT_CATEGORIES.map((c) => resolveCategory(c.name, DEFAULT_CATEGORIES, false, 'ur').label);
    expect(labels).toEqual(['Food', 'Rent', 'Bills', 'Transport', 'Other']);
    expect(DEFAULT_CATEGORIES.map((c) => c.name)).toEqual(['Food', 'Rent', 'Bills', 'Transport', 'Other']);
    const renamed = updateCustomCategory(DEFAULT_CATEGORIES, 'default_rent', { name: 'Ghar' });
    const list = renamed.ok ? renamed.customs : [];
    expect(resolveCategory('Ghar', list, false, 'ur').label).toBe('Ghar');
  });

  it('shows expenses of a deleted default under their stored name with the neutral look', () => {
    const remaining = removeCustomCategory(DEFAULT_CATEGORIES, 'default_food');
    expect(resolveCategory('Food', remaining, false)).toMatchObject({ label: 'Food', icon: FALLBACK_CATEGORY_ICON, kind: 'unknown' });
    expect(listCategoryNames(remaining)).not.toContain('Food');
    expect(listCategoryNames(remaining, 'Food')).toContain('Food');
    const totals = groupCategoryTotals(expenses);
    expect(totals.find((t) => t.name === 'Food')?.total).toBe(50000);
    expect(grandTotal(totals.map((t) => ({ amount: t.total })))).toBe(grandTotal(expenses));
  });

  it('resolves custom categories with theme-aware colours', () => {
    expect(resolveCategory('Gym', customs, false)).toMatchObject({
      label: 'Gym',
      icon: 'dumbbell',
      color: CATEGORY_PALETTE[0].dark,
      kind: 'custom',
      id: 'c1',
    });
    expect(resolveCategory('Gym', customs, true).color).toBe(CATEGORY_PALETTE[0].light);
    expect(resolveCategory('کرایہ گاڑی', customs, false)).toMatchObject({ icon: 'car', kind: 'custom' });
  });

  it('falls back to a neutral icon and colour for unknown names', () => {
    expect(resolveCategory('Deleted thing', customs, false)).toEqual({
      label: 'Deleted thing',
      icon: FALLBACK_CATEGORY_ICON,
      color: FALLBACK_CATEGORY_COLOR.dark,
      chipColor: FALLBACK_CATEGORY_COLOR.dark,
      kind: 'unknown',
    });
    expect(resolveCategory('Deleted thing', customs, true).color).toBe(FALLBACK_CATEGORY_COLOR.light);
    expect(resolveCategory('', [], false).kind).toBe('unknown');
  });

  it('does not treat object prototype keys as built-ins', () => {
    expect(resolveCategory('constructor', [], false).kind).toBe('unknown');
    expect(resolveCategory('toString', [], false).icon).toBe(FALLBACK_CATEGORY_ICON);
  });

  it('survives a custom category with a corrupt icon or colour', () => {
    const broken = { id: 'x', name: 'Broken', icon: 'nope', color: 'red' } as unknown as CustomCategory;
    const meta = resolveCategory('Broken', [broken], false);
    expect(meta.icon).toBe(FALLBACK_CATEGORY_ICON);
    expect(meta.color).toBe(FALLBACK_CATEGORY_COLOR.dark);
  });
});

describe('custom category mutations', () => {
  it('adds a trimmed category with a stable id', () => {
    const result = addCustomCategory([], { name: '  Groceries ', icon: 'cart', color: CATEGORY_PALETTE[3].dark }, () => 'id1');
    expect(result).toMatchObject({ ok: true, category: { id: 'id1', name: 'Groceries', icon: 'cart' } });
  });

  it('refuses duplicates, bad icons, bad colours and going over the limit', () => {
    expect(addCustomCategory(customs, { name: 'gym', icon: 'cart', color: CATEGORY_PALETTE[0].dark })).toMatchObject({ ok: false, error: 'duplicate' });
    expect(addCustomCategory([], { name: 'A', icon: 'trash', color: CATEGORY_PALETTE[0].dark })).toMatchObject({ ok: false, error: 'invalid' });
    expect(addCustomCategory([], { name: 'A', icon: 'cart', color: '#123456' })).toMatchObject({ ok: false, error: 'invalid' });
    const full = Array.from({ length: MAX_CUSTOM_CATEGORIES }, (_, i) => ({ ...gym, id: `f${i}`, name: `Cat ${i}` }));
    expect(addCustomCategory(full, { name: 'One more', icon: 'cart', color: CATEGORY_PALETTE[0].dark })).toMatchObject({ ok: false, error: 'limit' });
  });

  it('never hands out an id that is already taken', () => {
    const result = addCustomCategory(customs, { name: 'New', icon: 'cart', color: CATEGORY_PALETTE[0].dark }, () => 'c1');
    expect(result.ok && result.category.id).not.toBe('c1');
  });

  it('updates icon and colour without reporting a rename', () => {
    const result = updateCustomCategory(customs, 'c1', { icon: 'health', color: CATEGORY_PALETTE[4].dark });
    expect(result).toMatchObject({ ok: true, category: { id: 'c1', name: 'Gym', icon: 'health' } });
    expect(result.ok && result.renamedFrom).toBeUndefined();
  });

  it('reports the previous name on rename and keeps the id', () => {
    const result = updateCustomCategory(customs, 'c1', { name: ' Fitness ' });
    expect(result).toMatchObject({ ok: true, renamedFrom: 'Gym', category: { id: 'c1', name: 'Fitness' } });
  });

  it('refuses renaming onto another category or a built-in, and missing ids', () => {
    expect(updateCustomCategory([...DEFAULT_CATEGORIES, ...customs], 'c1', { name: 'food' })).toMatchObject({ ok: false, error: 'duplicate' });
    expect(updateCustomCategory(customs, 'c1', { name: 'کرایہ گاڑی' })).toMatchObject({ ok: false, error: 'duplicate' });
    expect(updateCustomCategory(customs, 'nope', { name: 'X' })).toMatchObject({ ok: false, error: 'missing' });
  });

  it('does not mutate the input list', () => {
    const frozen = Object.freeze([...customs]);
    addCustomCategory(frozen, { name: 'New', icon: 'cart', color: CATEGORY_PALETTE[0].dark });
    updateCustomCategory(frozen, 'c1', { name: 'Fitness' });
    removeCustomCategory(frozen, 'c1');
    expect(frozen).toEqual(customs);
  });
});

describe('deleting a custom category', () => {
  it('leaves expenses untouched and renders them with the neutral fallback', () => {
    const before = JSON.parse(JSON.stringify(expenses));
    const remaining = removeCustomCategory(customs, 'c1');
    expect(remaining.map((c) => c.id)).toEqual(['c2']);
    expect(expenses).toEqual(before);
    expect(resolveCategory('Gym', remaining, false)).toMatchObject({ label: 'Gym', kind: 'unknown', icon: FALLBACK_CATEGORY_ICON });
  });

  it('keeps the orphaned name in totals and in pickers that are given it', () => {
    const remaining = removeCustomCategory(customs, 'c1');
    const totals = groupCategoryTotals(expenses);
    expect(totals.find((t) => t.name === 'Gym')?.total).toBe(150000);
    expect(grandTotal(totals.map((t) => ({ amount: t.total })))).toBe(grandTotal(expenses));
    expect(listCategoryNames(remaining)).not.toContain('Gym');
    expect(listCategoryNames(remaining, 'Gym')).toContain('Gym');
    expect(listCategoryNames(remaining, expenses.map((e) => e.category)).filter((n) => n === 'Gym')).toHaveLength(1);
  });

  it('lets the name be reused afterwards', () => {
    const remaining = removeCustomCategory(customs, 'c1');
    expect(validateCategoryName('Gym', remaining)).toEqual({ ok: true, name: 'Gym' });
  });
});

describe('renaming a custom category', () => {
  it('moves every matching expense and nothing else', () => {
    const renamed = renameCategoryInExpenses(expenses, 'Gym', 'Fitness');
    expect(renamed.filter((e) => e.category === 'Fitness').map((e) => e.id)).toEqual(['b', 'c']);
    expect(renamed.some((e) => e.category === 'Gym')).toBe(false);
    expect(renamed.find((e) => e.id === 'a')).toBe(expenses[0]);
    expect(expenses[1].category).toBe('Gym');
  });

  it('keeps amounts, the grand total and the category total identical', () => {
    const renamed = renameCategoryInExpenses(expenses, 'Gym', 'Fitness');
    expect(renamed.map((e) => e.amount)).toEqual(expenses.map((e) => e.amount));
    expect(grandTotal(renamed)).toBe(grandTotal(expenses));
    expect(groupCategoryTotals(renamed).find((t) => t.name === 'Fitness')?.total).toBe(150000);
    expect(groupCategoryTotals(renamed)).toHaveLength(groupCategoryTotals(expenses).length);
  });

  it('is exact-match only and a no-op for the same name', () => {
    expect(renameCategoryInExpenses(expenses, 'gym', 'Fitness')).toEqual(expenses);
    expect(renameCategoryInExpenses(expenses, 'Gym', 'Gym')).toEqual(expenses);
  });
});

describe('groupCategoryTotals', () => {
  it('includes custom categories, sums absolute minor units and sorts descending', () => {
    expect(groupCategoryTotals(expenses)).toEqual([
      { name: 'Rent', total: 3500000 },
      { name: 'Gym', total: 150000 },
      { name: 'Food', total: 50000 },
      { name: 'کرایہ گاڑی', total: 7550 },
    ]);
  });

  it('gives every slice a colour through the resolver', () => {
    const slices = groupCategoryTotals(expenses).map((t) => ({ ...t, color: resolveCategory(t.name, customs, false).color }));
    expect(slices.find((s) => s.name === 'Gym')?.color).toBe(CATEGORY_PALETTE[0].dark);
    expect(slices.find((s) => s.name === 'کرایہ گاڑی')?.color).toBe(CATEGORY_PALETTE[5].dark);
    expect(slices.every((s) => /^#[0-9A-F]{6}$/i.test(s.color))).toBe(true);
  });

  it('returns an empty list for no expenses and stays integer', () => {
    expect(groupCategoryTotals([])).toEqual([]);
    expect(groupCategoryTotals(expenses).every((t) => Number.isSafeInteger(t.total))).toBe(true);
  });
});

describe('withCategoryMeta', () => {
  it('applies custom icon and colour and returns the same object when nothing changes', () => {
    const row = { category: 'Gym', color: '#000000', icon: 'zap' as const, amount: -100 };
    const applied = withCategoryMeta(row, customs);
    expect(applied).toMatchObject({ color: CATEGORY_PALETTE[0].dark, icon: 'dumbbell', amount: -100 });
    expect(withCategoryMeta(applied, customs)).toBe(applied);
  });
});

describe('sanitizeCustomCategories', () => {
  it('drops invalid and duplicate entries and repairs icon/colour', () => {
    const result = sanitizeCustomCategories([
      gym,
      { id: 'c1', name: 'Travel', icon: 'plane', color: CATEGORY_PALETTE[2].dark },
      { id: 'c3', name: 'gym', icon: 'cart', color: CATEGORY_PALETTE[2].dark },
      { id: 'c4', name: 'Food', icon: 'cart', color: CATEGORY_PALETTE[2].dark },
      { id: 'c5', name: 'Odd', icon: 'not-an-icon', color: 'javascript:alert(1)' },
      { id: 'c6', name: '   ' },
      { name: 42 },
      null,
      'text',
    ]);
    expect(result.map((c) => c.name)).toEqual(['Gym', 'Travel', 'Food', 'Odd']);
    expect(new Set(result.map((c) => c.id)).size).toBe(4);
    expect(result[3].icon).toBe(FALLBACK_CATEGORY_ICON);
    expect(CATEGORY_PALETTE.some((p) => p.dark === result[3].color)).toBe(true);
  });

  it('returns an empty list for non-arrays', () => {
    expect(sanitizeCustomCategories(undefined)).toEqual([]);
    expect(sanitizeCustomCategories({ customs: [] })).toEqual([]);
  });
});

describe('curated options', () => {
  it('offers unique icons and palette colours', () => {
    expect(new Set(CATEGORY_ICONS).size).toBe(CATEGORY_ICONS.length);
    expect(CATEGORY_ICONS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(CATEGORY_PALETTE.map((p) => p.dark)).size).toBe(CATEGORY_PALETTE.length);
    expect(CATEGORY_PALETTE.length).toBeGreaterThanOrEqual(12);
  });
});

describe('useCategoriesStore', () => {
  beforeEach(() => useCategoriesStore.setState({ customs: DEFAULT_CATEGORIES.map((c) => ({ ...c })) }));

  it('adds, updates and deletes with validation', () => {
    const store = useCategoriesStore.getState();
    const added = store.addCategory({ name: 'Gym', icon: 'dumbbell', color: CATEGORY_PALETTE[0].dark });
    expect(added.ok).toBe(true);
    expect(store.addCategory({ name: 'gym', icon: 'cart', color: CATEGORY_PALETTE[1].dark }).ok).toBe(false);
    expect(useCategoriesStore.getState().customs).toHaveLength(DEFAULT_CATEGORIES.length + 1);

    const id = added.ok ? added.category.id : '';
    expect(useCategoriesStore.getState().updateCategory(id, { name: 'Rent' }).ok).toBe(false);
    expect(useCategoriesStore.getState().updateCategory(id, { color: CATEGORY_PALETTE[4].dark }).ok).toBe(true);
    expect(useCategoriesStore.getState().customs.find((c) => c.id === id)).toMatchObject({ name: 'Gym', color: CATEGORY_PALETTE[4].dark });

    useCategoriesStore.getState().deleteCategory(id);
    expect(useCategoriesStore.getState().customs).toEqual(DEFAULT_CATEGORIES);
  });

  it('edits and deletes a default like any other category', () => {
    const store = useCategoriesStore.getState();
    expect(store.updateCategory('default_rent', { name: 'Ghar', icon: 'home', color: CATEGORY_PALETTE[6].dark }).ok).toBe(true);
    expect(useCategoriesStore.getState().customs[1]).toMatchObject({ id: 'default_rent', name: 'Ghar', icon: 'home', builtin: 'Rent' });
    useCategoriesStore.getState().deleteCategory('default_food');
    expect(useCategoriesStore.getState().customs.map((c) => c.name)).toEqual(['Ghar', 'Bills', 'Transport', 'Other']);
  });

  it('replaceAll sanitises whatever it is given', () => {
    useCategoriesStore.getState().replaceAll([gym, { name: 'Food' }, 7]);
    expect(useCategoriesStore.getState().customs.map((c) => c.name)).toEqual(['Gym', 'Food']);
  });

  it('replaceAll seeds the defaults for a legacy backup', () => {
    useCategoriesStore.getState().replaceAll([gym], false);
    expect(useCategoriesStore.getState().customs.map((c) => c.name)).toEqual(['Food', 'Rent', 'Bills', 'Transport', 'Other', 'Gym']);
  });

  it('restoreCategory puts a deleted category back at its old position', () => {
    const rent = useCategoriesStore.getState().customs[1];
    useCategoriesStore.getState().deleteCategory(rent.id);
    useCategoriesStore.getState().restoreCategory(rent, 1);
    expect(useCategoriesStore.getState().customs).toEqual(DEFAULT_CATEGORIES);
  });

  it('restoreCategory skips a name that was re-added before undo', () => {
    const rent = useCategoriesStore.getState().customs[1];
    useCategoriesStore.getState().deleteCategory(rent.id);
    expect(useCategoriesStore.getState().addCategory({ name: 'rent', icon: 'tag', color: CATEGORY_PALETTE[0].dark }).ok).toBe(true);
    const before = useCategoriesStore.getState().customs;
    useCategoriesStore.getState().restoreCategory(rent, 1);
    expect(useCategoriesStore.getState().customs).toBe(before);
    expect(useCategoriesStore.getState().customs.filter((c) => c.name.toLowerCase() === 'rent')).toHaveLength(1);
  });

  it('restoreCategory respects the category limit', () => {
    const rent = useCategoriesStore.getState().customs[1];
    useCategoriesStore.getState().deleteCategory(rent.id);
    const fillers = Array.from({ length: MAX_CUSTOM_CATEGORIES - useCategoriesStore.getState().customs.length }, (_, i) => ({
      id: `filler_${i}`,
      name: `Filler ${i}`,
      icon: 'tag' as const,
      color: CATEGORY_PALETTE[0].dark,
    }));
    useCategoriesStore.setState({ customs: [...useCategoriesStore.getState().customs, ...fillers] });
    useCategoriesStore.getState().restoreCategory(rent, 1);
    expect(useCategoriesStore.getState().customs).toHaveLength(MAX_CUSTOM_CATEGORIES);
    expect(useCategoriesStore.getState().customs.some((c) => c.id === rent.id)).toBe(false);
  });
});

describe('default category seeding', () => {
  it('starts a fresh install with the defaults in order, Food first', () => {
    expect(migrateCategories(undefined)).toEqual({ customs: DEFAULT_CATEGORIES, defaultsVersion: CATEGORY_DEFAULTS_VERSION });
    expect(DEFAULT_CATEGORIES[0]).toMatchObject({ id: 'default_food', name: 'Food', icon: 'utensils' });
  });

  it('migrates existing users once, keeping their custom categories after the defaults', () => {
    const migrated = migrateCategories({ customs: [gym, urdu] });
    expect(migrated.customs.map((c) => c.id)).toEqual([...DEFAULT_CATEGORIES.map((c) => c.id), 'c1', 'c2']);
    expect(migrated.defaultsVersion).toBe(CATEGORY_DEFAULTS_VERSION);
  });

  it('does not bring deleted defaults back once seeded', () => {
    const kept = [gym, ...DEFAULT_CATEGORIES.filter((c) => c.name !== 'Food')];
    const migrated = migrateCategories({ customs: kept, defaultsVersion: CATEGORY_DEFAULTS_VERSION });
    expect(migrated.customs.map((c) => c.name)).not.toContain('Food');
    expect(migrated.customs).toHaveLength(kept.length);
  });

  it('keeps edits to defaults across a reload', () => {
    const edited = DEFAULT_CATEGORIES.map((c) => (c.id === 'default_food' ? { ...c, name: 'Khana', icon: 'coffee' as const } : c));
    const migrated = migrateCategories(JSON.parse(JSON.stringify({ customs: edited, defaultsVersion: CATEGORY_DEFAULTS_VERSION })));
    expect(migrated.customs[0]).toEqual({ id: 'default_food', name: 'Khana', icon: 'coffee', color: CATEGORY_META.Food.color, builtin: 'Food' });
  });

  it('moves a seeded Food default off the old cup icon without re-seeding deleted defaults', () => {
    const old = DEFAULT_CATEGORIES.filter((c) => c.name !== 'Rent').map((c) => (c.id === 'default_food' ? { ...c, icon: 'coffee' as const } : c));
    const migrated = migrateCategories({ customs: old, defaultsVersion: 1 });
    expect(migrated.customs[0]).toMatchObject({ id: 'default_food', icon: 'utensils' });
    expect(migrated.customs.map((c) => c.name)).not.toContain('Rent');
    expect(migrated.defaultsVersion).toBe(CATEGORY_DEFAULTS_VERSION);
  });

  it('gives a seeded Other default its own icon instead of the Bills bolt', () => {
    const old = DEFAULT_CATEGORIES.map((c) => (c.builtin === 'Other' ? { ...c, icon: 'zap' as const } : c));
    const migrated = migrateCategories({ customs: old, defaultsVersion: 2 });
    expect(migrated.customs.find((c) => c.builtin === 'Other')?.icon).toBe('tag');
    expect(migrated.customs.find((c) => c.builtin === 'Bills')?.icon).toBe('zap');
  });

  it('seedDefaultCategories skips defaults whose name is already taken', () => {
    const own: CustomCategory = { id: 'mine', name: 'food', icon: 'cart', color: CATEGORY_PALETTE[0].dark };
    expect(seedDefaultCategories([own]).filter((c) => categoryKeyOf(c) === 'food')).toEqual([own]);
  });

  it('seedDefaultCategories never drops user categories when near the cap', () => {
    const many: CustomCategory[] = Array.from({ length: MAX_CUSTOM_CATEGORIES - 2 }, (_, i) => ({
      id: `u${i}`,
      name: `Mine ${i}`,
      icon: 'cart',
      color: CATEGORY_PALETTE[0].dark,
    }));
    const seeded = seedDefaultCategories(many);
    expect(seeded).toHaveLength(MAX_CUSTOM_CATEGORIES);
    expect(many.every((c) => seeded.some((s) => s.id === c.id))).toBe(true);
  });
});

describe('backup compatibility', () => {
  const base = {
    version: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    expenses: [],
    people: [],
    settings: { currencyCode: 'PKR', themePreference: 'dark' },
  };

  it('accepts backups without custom categories and leaves the current ones alone', () => {
    expect(isValidBackupPayload(base)).toBe(true);
    expect(customCategoriesForRestore(base as BackupPayload)).toBeNull();
  });

  it('accepts and sanitises custom categories', () => {
    const payload = { ...base, customCategories: [gym, { id: 'z', name: 'Other', icon: 'nope', color: 'x' }] };
    expect(isValidBackupPayload(payload)).toBe(true);
    expect(customCategoriesForRestore(payload as unknown as BackupPayload)).toEqual([
      gym,
      { id: 'z', name: 'Other', icon: FALLBACK_CATEGORY_ICON, color: CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1].dark },
    ]);
  });

  it('rejects a non-array customCategories field', () => {
    expect(isValidBackupPayload({ ...base, customCategories: 'nope' })).toBe(false);
  });
});

describe('nextCategoryColor', () => {
  it('skips colours already used by built-in and custom categories', () => {
    const color = nextCategoryColor([...DEFAULT_CATEGORIES, gym]);
    const used = new Set([...DEFAULT_CATEGORIES, gym].map((c) => c.color));
    expect(used.has(color)).toBe(false);
    expect(color).not.toBe(CATEGORY_META.Food.color);
    expect(color).toBe(CATEGORY_PALETTE.find((p) => !used.has(p.dark))?.dark);
  });

  it('cycles to the least used colour once every colour is taken', () => {
    const all = CATEGORY_PALETTE.map((p, i) => ({ color: p.dark, id: `a${i}` }));
    expect(nextCategoryColor(all)).toBe(CATEGORY_PALETTE[0].dark);
    expect(nextCategoryColor([...all, { color: CATEGORY_PALETTE[0].dark }])).toBe(CATEGORY_PALETTE[1].dark);
  });
});
