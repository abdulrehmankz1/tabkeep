const E = require('./engine.cjs');
const R = require('./rules.cjs');

const all = E.collect();
const allowlist = E.loadAllowlist();

function expectNoNew(name: string, how: string) {
  const fresh = E.newViolations(name, all[name], allowlist);
  if (fresh.length) {
    throw new Error(
      `${fresh.length} new UI contract violation(s) in ${name}. ${how}\n${E.format(fresh)}\n` +
        '(Fix the code. Do not add to allowlist.json unless the product owner approves the exception.)',
    );
  }
}

describe('UI contract 1: TextInput', () => {
  it('every TextInput has minHeight >= 48, no fixed height < 48, maxLength, maxFontSizeMultiplier/typeRole, no multiline on single-line fields', () => {
    expectNoNew('c1_textInputs', 'Inputs must be at least 48 tall, bounded and font-scale capped.');
  });
});

describe('UI contract 2: font sizes', () => {
  it('no hard-coded fontSize below 12 anywhere in app/ and src/', () => {
    const v = all.c2_fontSizeBelow12;
    if (v.length) throw new Error(`fontSize must be >= 12:\n${E.format(v)}`);
  });
  it('no new hard-coded fontSize outside typography roles', () => {
    expectNoNew('c2_fontSizeHardCoded', 'Use textStyles / fontSize roles from src/theme/typography.ts.');
  });
});

describe('UI contract 3: touch targets', () => {
  it('every pressable with onPress has height >= 44 or a hitSlop closing the gap', () => {
    expectNoNew('c3_touchTargetSize', 'Give it minHeight: 44 (or more) or a hitSlop that closes the gap.');
  });
  it('icon-only buttons have an accessibilityLabel', () => {
    expectNoNew('c3_iconButtonLabel', 'Add accessibilityLabel={t(...)}.');
  });
});

describe('UI contract 4: dialogs', () => {
  it('no Alert.alert for in-app confirmations', () => {
    expectNoNew('c4_alertAlert', 'Use ConfirmDialog (useDialogStore) or OptionSheet.');
  });
  it('ConfirmDialog keeps exported shouldStackButtons and a test asserting long labels stack', () => {
    const problems = R.confirmDialogChecks();
    if (problems.length) throw new Error(problems.join('\n'));
  });
});

describe('UI contract 5: i18n', () => {
  it('en and ur locale files have identical key sets', () => {
    const v = all.c5_i18nKeyParity;
    if (v.length) throw new Error(`Locale key mismatch:\n${E.format(v)}`);
  });
  it('flags long literal JSX text in app/ (warning only, never fails)', () => {
    expect(Array.isArray(all.c5_longJsxText)).toBe(true);
  });
});

describe('UI contract 6: colours', () => {
  it('no new hex colours in app/ and src/components/', () => {
    expectNoNew('c6_hexColours', 'Use theme colours from src/theme/colors.ts.');
  });
  it('no new references to retired colour tokens', () => {
    expectNoNew('c6_retiredTokens', 'foil, foilSoft, stamp, ledgerMargin, keyEdge, keyHighlight, pressEdge are retired.');
  });
});

describe('UI contract 7: accent and text contrast', () => {
  it('money and text tokens reach 4.5:1 on bgPrimary, and onAccent on the lime accent fill, in light and dark', () => {
    const v = all.c7_accentTextContrast;
    if (v.length) throw new Error(`Low contrast tokens in src/theme/colors.ts:
${E.format(v)}`);
  });
});

describe('UI contract 8: shared buttons (report only)', () => {
  it('lists hand-rolled primary buttons without failing', () => {
    expect(Array.isArray(all.c8_handRolledPrimaryButtons)).toBe(true);
  });
});

describe('UI contract 9: Calm Ink + Lime identity (design-v3/c)', () => {
  it('no hard-coded fontFamily strings or retired editorial fonts outside typography.ts', () => {
    expectNoNew('c9_fontFamilyLiterals', 'Use textStyles / typeRole / fontFamily from src/theme/typography.ts.');
  });
  it('no direct lucide-react-native imports outside src/components/icons.tsx', () => {
    expectNoNew('c9_lucideImports', 'Use <Icon name=... /> from src/components/icons.tsx.');
  });
  it('no retired editorial hex colours', () => {
    expectNoNew('c9_editorialHex', 'Use theme colours from src/theme/colors.ts.');
  });
});

describe('allowlist hygiene', () => {
  it('reports stale allowlist entries without failing (shrink with: node src/__tests__/uiContract/seed.cjs)', () => {
    for (const name of Object.keys(allowlist)) {
      if (all[name]) expect(Array.isArray(E.staleEntries(name, all[name], allowlist))).toBe(true);
    }
  });
});
