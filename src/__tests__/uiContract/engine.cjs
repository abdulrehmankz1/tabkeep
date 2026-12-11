const fs = require('fs');
const path = require('path');
const R = require('./rules.cjs');

const ALLOWLIST_PATH = path.join(__dirname, 'allowlist.json');

function collect() {
  const fonts = R.fontSizes();
  const touch = R.touchTargets();
  return {
    c1_textInputs: R.textInputs(),
    c2_fontSizeBelow12: fonts.tooSmall,
    c2_fontSizeHardCoded: fonts.hardCoded,
    c3_touchTargetSize: touch.size,
    c3_iconButtonLabel: touch.a11y,
    c4_alertAlert: R.alerts(),
    c5_i18nKeyParity: R.i18nKeys(),
    c5_longJsxText: R.longJsxText(),
    c6_hexColours: R.hexColours(),
    c6_retiredTokens: R.retiredTokens(),
    c7_accentTextContrast: R.accentTextContrast(),
    c9_fontFamilyLiterals: R.fontFamilyLiterals(),
    c9_lucideImports: R.lucideImports(),
    c9_editorialHex: R.editorialHex(),
    c8_handRolledPrimaryButtons: R.primaryButtons(),
  };
}

const REPORT_ONLY = ['c5_longJsxText', 'c8_handRolledPrimaryButtons'];
const ZERO_TOLERANCE = ['c2_fontSizeBelow12', 'c5_i18nKeyParity', 'c7_accentTextContrast'];

function toCounts(violations) {
  const counts = {};
  for (const v of violations) {
    const k = `${v.file}::${v.key}`;
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}

function loadAllowlist() {
  return JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
}

function newViolations(name, violations, allowlist) {
  const allowed = { ...((allowlist[name] || {})) };
  const out = [];
  for (const v of violations) {
    const k = `${v.file}::${v.key}`;
    if (allowed[k] > 0) allowed[k]--;
    else out.push(v);
  }
  return out;
}

function staleEntries(name, violations, allowlist) {
  const counts = toCounts(violations);
  const stale = [];
  for (const [k, n] of Object.entries(allowlist[name] || {})) {
    if ((counts[k] || 0) < n) stale.push(`${k} (allowed ${n}, found ${counts[k] || 0})`);
  }
  return stale;
}

function format(list) {
  return list.map((v) => `  ${v.file}:${v.line}  ${v.msg}`).join('\n');
}

module.exports = { collect, toCounts, loadAllowlist, newViolations, staleEntries, format, ALLOWLIST_PATH, REPORT_ONLY, ZERO_TOLERANCE };
