const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');

const ALL_DIRS = ['app', 'src'];

function each(dirs, fn) {
  for (const rel of L.listFiles(dirs)) fn(L.load(rel));
}

const SENSITIVE_KB = /keyboardType\s*=\s*["{'](?:\s*['"])?(email-address|phone-pad|numeric|decimal-pad|number-pad)/;
const SENSITIVE_NAME = /\b(email|password|passcode|phone|amount|name)\b/i;

function textInputs() {
  const v = [];
  each(ALL_DIRS, (f) => {
    for (const el of L.jsxElements(f, ['TextInput'])) {
      const add = (key, msg) => v.push({ file: f.rel, line: el.line, key, msg });
      const p = el.props;
      const styleExpr = L.propValue(p, 'style');
      const spread = L.hasSpread(p);
      if (styleExpr === null) {
        if (!spread) add('no-style', 'TextInput has no style (cannot guarantee minHeight >= 48)');
      } else {
        const r = L.resolveStyle(f, styleExpr);
        const minH = r.minHeight.length ? Math.max(...r.minHeight) : null;
        const badHeight = r.height.filter((h) => h < 48);
        if (badHeight.length) add('fixed-height<48', `fixed height ${badHeight.join('/')} < 48`);
        if (minH !== null && minH < 48) add('minHeight<48', `minHeight ${minH} < 48`);
        if (minH === null && !r.unresolved && !r.height.some((h) => h >= 48)) {
          add('no-minHeight', `style (${r.keys.join(',') || 'inline'}) resolves to no minHeight`);
        }
      }
      if (!L.hasProp(p, 'maxLength') && !spread) add('no-maxLength', 'missing maxLength');
      if (!L.hasProp(p, 'maxFontSizeMultiplier') && !/typeRole\(/.test(p) && !spread) {
        add('no-maxFontSizeMultiplier', 'missing maxFontSizeMultiplier / typeRole');
      }
      const ml = L.propValue(p, 'multiline');
      const multiline = L.hasProp(p, 'multiline') && ml !== 'false' && (ml == null || ml === 'true');
      if (multiline) {
        const hint = [
          SENSITIVE_KB.test(p) ? 'keyboardType' : '',
          /secureTextEntry/.test(p) ? 'secureTextEntry' : '',
          /textContentType|autoComplete/.test(p) && /email|password|name|tel/i.test(p) ? 'textContentType' : '',
          SENSITIVE_NAME.test(L.propValue(p, 'accessibilityLabel') || '') ? 'label' : '',
          SENSITIVE_NAME.test(L.propValue(p, 'placeholder') || '') ? 'placeholder' : '',
          SENSITIVE_NAME.test(L.propValue(p, 'value') || '') ? 'value' : '',
        ].filter(Boolean);
        if (hint.length) add('multiline-on-single-line-field', `multiline set on a field that looks single-line (${hint.join(',')})`);
      }
    }
  });
  return v;
}

function fontSizes() {
  const tooSmall = [];
  const hardCoded = [];
  each(ALL_DIRS, (f) => {
    const re = /\bfontSize\s*[:=]\s*\{?\s*(\d+(?:\.\d+)?)\b/g;
    let m;
    while ((m = re.exec(f.code))) {
      const n = Number(m[1]);
      const line = L.lineOf(f, m.index);
      const item = { file: f.rel, line, key: `fontSize:${n}`, msg: `hard-coded fontSize ${n}` };
      if (n < 12) tooSmall.push({ ...item, msg: `fontSize ${n} is below the 12 minimum` });
      if (f.rel !== 'src/theme/typography.ts') hardCoded.push(item);
    }
  });
  return { tooSmall, hardCoded };
}

const PRESSABLES = ['Pressable', 'TouchableOpacity', 'TouchableHighlight', 'PressableScale'];

function hitSlopSum(expr) {
  if (expr === null) return 0;
  const t = expr.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) * 2;
  const top = /top\s*:\s*(\d+)/.exec(t);
  const bottom = /bottom\s*:\s*(\d+)/.exec(t);
  if (top || bottom) return Number(top ? top[1] : 0) + Number(bottom ? bottom[1] : 0);
  return -1;
}

function touchTargets() {
  const size = [];
  const a11y = [];
  each(ALL_DIRS, (f) => {
    for (const el of L.jsxElements(f, PRESSABLES)) {
      const p = el.props;
      if (!L.hasProp(p, 'onPress')) continue;
      if (/accessible\s*=\s*\{\s*false\s*\}/.test(p)) continue;
      const spread = L.hasSpread(p);
      const styleExpr = L.propValue(p, 'style');
      const add = (arr, key, msg) => arr.push({ file: f.rel, line: el.line, key: `${el.tag}:${key}`, msg });

      const iconOnly = /<Icon\b/.test(el.children) && !/<Text\b|<[A-Z]\w*Text\b/.test(el.children);
      if (iconOnly && !L.hasProp(p, 'accessibilityLabel') && !spread) {
        add(a11y, 'icon-only-no-accessibilityLabel', 'icon-only button without accessibilityLabel');
      }

      if (styleExpr === null) {
        if (!spread && !el.selfClosing && !/absoluteFill/.test(p)) add(size, 'no-style', 'pressable has no style; size unverifiable (needs minHeight>=44 or hitSlop)');
        continue;
      }
      const r = L.resolveStyle(f, styleExpr);
      if (r.fill) continue;
      const slope = hitSlopSum(L.propValue(p, 'hitSlop'));
      const declared = [...r.minHeight, ...r.height];
      const h = declared.length ? Math.max(...declared) : null;
      if (h !== null) {
        if (h >= 44 || (L.hasProp(p, 'hitSlop') && (slope < 0 || h + slope >= 44))) continue;
        add(size, `height:${h}`, `height ${h} < 44 and hitSlop (${slope}) does not close the gap`);
        continue;
      }
      if (r.unresolved || r.flex || r.padUnknown) continue;
      if (L.hasProp(p, 'hitSlop')) continue;
      const est = r.pad.length ? Math.max(...r.pad) + 20 : null;
      if (est !== null && est >= 44) continue;
      add(size, `no-height(${r.keys.join(',') || 'inline'})`, `no minHeight/height >= 44 and no hitSlop (styles: ${r.keys.join(',') || 'inline'})`);
    }
  });
  return { size, a11y };
}

function alerts() {
  const v = [];
  each(ALL_DIRS, (f) => {
    const re = /\bAlert\s*\.\s*alert\b/g;
    let m;
    while ((m = re.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: 'Alert.alert', msg: 'Alert.alert used; use ConfirmDialog/OptionSheet' });
  });
  return v;
}

function confirmDialogChecks() {
  const problems = [];
  const cd = L.load('src/components/ConfirmDialog.tsx');
  if (!/export\s+function\s+shouldStackButtons\s*\(/.test(cd.code)) problems.push('ConfirmDialog.tsx must export function shouldStackButtons');
  if (!/shouldStackButtons\s*\(/.test(cd.code.replace(/export\s+function\s+shouldStackButtons/, ''))) {
    problems.push('ConfirmDialog component must call shouldStackButtons to decide the layout');
  }
  const tests = fs.readdirSync(path.join(L.ROOT, 'src/__tests__')).filter((n) => /ConfirmDialog|confirmDialog/.test(n));
  let ok = false;
  for (const t of tests) {
    const src = fs.readFileSync(path.join(L.ROOT, 'src/__tests__', t), 'utf8');
    if (/shouldStackButtons/.test(src) && /long|stack/i.test(src) && /toBe\(true\)/.test(src)) ok = true;
  }
  if (!ok) problems.push('no ConfirmDialog test asserts that long labels stack (shouldStackButtons(...) toBe(true))');
  return problems;
}

function parseLocaleKeys(rel) {
  const src = fs.readFileSync(path.join(L.ROOT, rel), 'utf8');
  const keys = new Map();
  for (const m of src.matchAll(/^\s*(?:(['"])(.+?)\1|([A-Za-z_][\w.]*))\s*:/gm)) keys.set(m[2] ?? m[3], true);
  return keys;
}

function i18nKeys() {
  const dir = path.join(L.ROOT, 'src/i18n/locales');
  const v = [];
  const enFiles = fs.readdirSync(path.join(dir, 'en')).filter((n) => /\.ts$/.test(n));
  const urFiles = fs.readdirSync(path.join(dir, 'ur')).filter((n) => /\.ts$/.test(n));
  for (const n of new Set([...enFiles, ...urFiles])) {
    const e = enFiles.includes(n) ? parseLocaleKeys(`src/i18n/locales/en/${n}`) : null;
    const u = urFiles.includes(n) ? parseLocaleKeys(`src/i18n/locales/ur/${n}`) : null;
    if (!e) v.push({ file: `src/i18n/locales/ur/${n}`, line: 1, key: `en-file-missing`, msg: `ur/${n} has no en counterpart` });
    else if (!u) v.push({ file: `src/i18n/locales/en/${n}`, line: 1, key: `ur-file-missing`, msg: `en/${n} has no ur counterpart` });
    else {
      for (const k of e.keys()) if (!u.has(k)) v.push({ file: `src/i18n/locales/ur/${n}`, line: 1, key: `missing:${k}`, msg: `key '${k}' exists in en but not in ur` });
      for (const k of u.keys()) if (!e.has(k)) v.push({ file: `src/i18n/locales/en/${n}`, line: 1, key: `missing:${k}`, msg: `key '${k}' exists in ur but not in en` });
    }
  }
  return v;
}

function longJsxText() {
  const v = [];
  each(['app'], (f) => {
    for (const el of L.jsxElements(f, ['Text'])) {
      if (el.selfClosing || /[{<]/.test(el.children)) continue;
      const text = el.children.replace(/\s+/g, ' ').trim();
      const words = text.split(' ').filter((w) => /[A-Za-z؀-ۿ]/.test(w));
      if (words.length > 3) v.push({ file: f.rel, line: el.line, key: words.slice(0, 4).join(' '), msg: `hard-coded text: "${text.slice(0, 60)}"` });
    }
  });
  return v;
}

const HEX = /(['"`])(#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))\b/g;
const HEX_EXEMPT = /(pdf|share|camera|categor|theme\/colors\.ts)/i;

function hexColours() {
  const v = [];
  each(['app', 'src/components'], (f) => {
    if (HEX_EXEMPT.test(f.rel)) return;
    let m;
    HEX.lastIndex = 0;
    while ((m = HEX.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: m[2].toUpperCase(), msg: `hex colour ${m[2]}` });
  });
  return v;
}

const RETIRED_PLAIN = ['foil', 'foilSoft', 'ledgerMargin', 'keyEdge', 'keyHighlight', 'pressEdge'];

function retiredTokens() {
  const v = [];
  const plain = new RegExp('\\b(' + RETIRED_PLAIN.join('|') + ')\\b', 'g');
  const stamp = /\b(?:colors|theme|palette|darkColors|lightColors|c)\s*\.\s*(stamp)\b/g;
  const stampDef = /^\s*(stamp)\s*:/gm;
  each(ALL_DIRS, (f) => {
    let m;
    plain.lastIndex = 0;
    while ((m = plain.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: m[1], msg: `retired token '${m[1]}'` });
    if (f.rel === 'src/theme/typography.ts') return;
    stamp.lastIndex = 0;
    while ((m = stamp.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: 'stamp', msg: `retired token 'stamp'` });
    if (f.rel === 'src/theme/colors.ts') {
      stampDef.lastIndex = 0;
      while ((m = stampDef.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: 'stamp', msg: `retired token 'stamp' (definition)` });
    }
  });
  return v;
}

function luminance(hex) {
  const n = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const lin = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function paletteTokens(code, name) {
  const start = code.indexOf(`export const ${name}`);
  if (start < 0) return {};
  const body = code.slice(start, code.indexOf('};', start));
  const out = {};
  for (const m of body.matchAll(/^\s*(\w+)\s*:\s*'(#[0-9A-Fa-f]{6})'/gm)) out[m[1]] = m[2];
  return out;
}

const TEXT_ON_PAGE = ['textPrimary', 'textSecondary', 'textTertiary', 'brand', 'moneyIn', 'moneyOut'];

function accentTextContrast() {
  const v = [];
  const f = L.load('src/theme/colors.ts');
  for (const name of ['lightColors', 'darkColors']) {
    const t = paletteTokens(f.code, name);
    if (!t.bgPrimary) {
      v.push({ file: f.rel, line: 1, key: `${name}:unparsed`, msg: `cannot read ${name}.bgPrimary` });
      continue;
    }
    for (const k of TEXT_ON_PAGE) {
      if (!t[k]) continue;
      const r = contrast(t[k], t.bgPrimary);
      if (r < 4.5) v.push({ file: f.rel, line: 1, key: `${name}.${k}`, msg: `${name}.${k} ${t[k]} on bgPrimary ${t.bgPrimary} is ${r.toFixed(2)}:1 (< 4.5)` });
    }
    if (t.accent && t.onAccent) {
      const r = contrast(t.onAccent, t.accent);
      if (r < 4.5) v.push({ file: f.rel, line: 1, key: `${name}.onAccent`, msg: `${name}.onAccent on accent is ${r.toFixed(2)}:1 (< 4.5)` });
    }
  }
  return v;
}

const IDENTITY_EXEMPT = /^(src\/previews\/|app\/design-preview\.tsx$)/;

function fontFamilyLiterals() {
  const v = [];
  each(ALL_DIRS, (f) => {
    if (IDENTITY_EXEMPT.test(f.rel) || f.rel === 'src/theme/typography.ts') return;
    const re = /\bfontFamily\s*[:=]\s*\{?\s*(['"`])([^'"`]+)\1/g;
    let m;
    while ((m = re.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: m[2], msg: `hard-coded fontFamily '${m[2]}' (use textStyles/fontFamily from typography.ts)` });
    const retired = /\b(InstrumentSerif|InstrumentSans|GeistMono|Georgia)\w*|@expo-google-fonts\/(instrument-serif|instrument-sans|geist-mono)\b/g;
    while ((m = retired.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: m[1] || m[2], msg: `reference to a retired editorial font (${m[0]})` });
  });
  return v;
}

function lucideImports() {
  const v = [];
  each(ALL_DIRS, (f) => {
    if (IDENTITY_EXEMPT.test(f.rel) || f.rel === 'src/components/icons.tsx') return;
    const re = /from\s+['"]lucide-react-native['"]|require\(\s*['"]lucide-react-native['"]\s*\)/g;
    let m;
    while ((m = re.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: 'lucide', msg: 'lucide-react-native imported directly; use <Icon name=... /> from src/components/icons.tsx' });
  });
  return v;
}

const EDITORIAL_HEX = /#(A8573A|D48B6C|1A1614|141110|E8DCCB|5A524A|756C62|566A4D|7B2525)\b/gi;

function editorialHex() {
  const v = [];
  each(ALL_DIRS, (f) => {
    if (IDENTITY_EXEMPT.test(f.rel)) return;
    let m;
    EDITORIAL_HEX.lastIndex = 0;
    while ((m = EDITORIAL_HEX.exec(f.code))) v.push({ file: f.rel, line: L.lineOf(f, m.index), key: `#${m[1].toUpperCase()}`, msg: `retired editorial colour #${m[1]}` });
  });
  return v;
}

function primaryButtons() {
  const v = [];
  each(ALL_DIRS, (f) => {
    if (/src\/components\/(motion|people\/(KeyButton|PressableScale))/.test(f.rel)) return;
    for (const el of L.jsxElements(f, [...PRESSABLES, 'KeyButton'])) {
      if (!L.hasProp(el.props, 'onPress') || !/<Text\b/.test(el.children)) continue;
      const styleExpr = L.propValue(el.props, 'style') || L.propValue(el.props, 'face') || '';
      const r = L.resolveStyle(f, styleExpr);
      if (r.bg.some((b) => /\.(accent|brand)\b/.test(b))) {
        v.push({ file: f.rel, line: el.line, key: `${el.tag}:${r.keys.join(',') || 'inline'}`, msg: `hand-rolled primary button <${el.tag}> (style ${r.keys.join(',') || 'inline'})` });
      }
    }
  });
  return v;
}

function sharedButtonExists() {
  return L.listFiles(['src/components']).some((f) => /\/(Button|PrimaryButton|AppButton)\.tsx$/.test(f));
}

module.exports = {
  textInputs,
  fontSizes,
  touchTargets,
  alerts,
  confirmDialogChecks,
  i18nKeys,
  longJsxText,
  hexColours,
  retiredTokens,
  accentTextContrast,
  fontFamilyLiterals,
  lucideImports,
  editorialHex,
  primaryButtons,
  sharedButtonExists,
};
