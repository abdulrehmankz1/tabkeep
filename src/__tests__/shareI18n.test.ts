import { dictionaries } from '../i18n';

const USED = [
  'categories.back',
  'common.gotIt',
  'expense.share',
  'expense.share.image',
  'expense.share.imageBody',
  'expense.share.pdf',
  'expense.share.pdfBody',
  'expense.share.title',
  'expenses.detail.category',
  'expenses.detail.date',
  'expenses.detail.edit',
  'expenses.detail.moveToBin',
  'expenses.detail.notFound',
  'expenses.detail.source',
  'expenses.detail.source.manual',
  'expenses.detail.source.ocr',
  'expenses.detail.time',
  'expenses.detail.title',
  'expenses.share',
  'people.detail.back',
  'people.detail.entries',
  'people.detail.entriesCount',
  'people.detail.khata',
  'people.detail.missing',
  'people.detail.moveToBinA11y',
  'people.detail.person',
  'people.detail.reminderMessage',
  'people.detail.sendReminder',
  'people.detail.sendReminderA11y',
  'people.detail.settleUp',
  'people.detail.settleUpA11y',
  'people.detail.shareAsImage',
  'people.detail.shareAsImageBody',
  'people.detail.shareAsPdf',
  'people.detail.shareAsPdfBody',
  'people.detail.shareChooseTitle',
  'people.detail.shareStatement',
  'people.detail.shareStatementA11y',
  'people.share.footer',
  'people.share.gave',
  'people.share.given',
  'people.share.got',
  'people.share.more',
  'people.share.received',
  'people.share.recent',
  'people.share.settled',
  'people.share.statement',
  'people.share.willReceive',
  'people.share.youOwe',
  'reports.history.allCategories',
  'reports.history.filterBy',
  'reports.history.noneInCategory',
  'reports.list.average',
  'reports.list.dailySpending',
  'reports.list.expense',
  'reports.list.goBack',
  'reports.list.itemA11y',
  'reports.list.longPressHint',
  'reports.list.noneFound',
  'reports.list.ofMonth',
  'reports.list.title',
  'reports.nextMonth',
  'reports.prevMonth',
  'share.empty',
  'share.entries',
  'share.failed',
  'share.failedMessage',
  'share.image',
  'share.imageBody',
  'share.pdf',
  'share.pdfBody',
  'share.statementTitle',
  'share.topCategories',
  'share.totalSpent',
  'share.unavailable',
  'share.unavailableMessage',
];

function resolves(dict: Record<string, string>, key: string): boolean {
  return dict[key] !== undefined || dict[`${key}.one`] !== undefined || dict[`${key}.other`] !== undefined;
}

describe('share feature i18n keys', () => {
  it.each(['en', 'ur'] as const)('every used key exists in %s', (lang) => {
    expect(USED.filter((k) => !resolves(dictionaries[lang], k))).toEqual([]);
  });

  it('en and ur have identical key sets', () => {
    const en = Object.keys(dictionaries.en);
    const ur = Object.keys(dictionaries.ur);
    expect(ur.filter((k) => !(k in dictionaries.en))).toEqual([]);
    expect(en.filter((k) => !(k in dictionaries.ur))).toEqual([]);
  });
});
