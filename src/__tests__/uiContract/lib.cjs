const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');

const fileCache = new Map();

const DESIGN_REFERENCE = /^(src\/previews\/|app\/design-preview\.tsx$)/;

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules' || entry.name === 'locales') continue;
      walk(full, out);
    } else if (/\.(tsx?|jsx?)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
      out.push(full);
    }
  }
}

function listFiles(dirs) {
  const out = [];
  for (const d of dirs) {
    const full = path.join(ROOT, d);
    if (fs.existsSync(full)) walk(full, out);
  }
  return out
    .map((f) => path.relative(ROOT, f).split(path.sep).join('/'))
    .filter((rel) => !DESIGN_REFERENCE.test(rel))
    .sort();
}

function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') {
        out += ' ';
        i++;
      }
    } else if (c === '/' && d === '*') {
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i++;
      }
      out += '  ';
      i += 2;
    } else if (c === '"' || c === "'" || c === '`') {
      const q = c;
      out += c;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') {
          out += src[i] + (src[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (q !== '`' && src[i] === '\n') break;
        out += src[i];
        i++;
      }
      if (i < n) {
        out += src[i];
        i++;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function load(rel) {
  if (fileCache.has(rel)) return fileCache.get(rel);
  const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\r\n').join('\n');
  const code = stripComments(raw);
  const lineStarts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') lineStarts.push(i + 1);
  const rec = { rel, raw, code, lineStarts };
  fileCache.set(rel, rec);
  return rec;
}

function lineOf(file, idx) {
  const ls = file.lineStarts;
  let lo = 0;
  let hi = ls.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ls[mid] <= idx) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function skipString(s, i) {
  const q = s[i];
  i++;
  while (i < s.length && s[i] !== q) {
    if (s[i] === '\\') i++;
    i++;
  }
  return i;
}

function matchBracket(s, open) {
  const pairs = { '{': '}', '(': ')', '[': ']' };
  const o = s[open];
  const c = pairs[o];
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(s, i);
      continue;
    }
    if (ch === o) depth++;
    else if (ch === c) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function jsxElements(file, tags) {
  const code = file.code;
  const re = new RegExp('<(' + tags.join('|') + ')(?=[\\s/>])', 'g');
  const out = [];
  let m;
  while ((m = re.exec(code))) {
    const prev = code[m.index - 1] ?? ' ';
    if (/[\w$.]/.test(prev)) continue;
    let i = m.index + m[0].length;
    let depth = 0;
    let end = -1;
    for (; i < code.length; i++) {
      const ch = code[i];
      if (ch === '"' || ch === "'" || ch === '`') {
        i = skipString(code, i);
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) {
        end = i;
        break;
      }
    }
    if (end < 0) continue;
    const props = code.slice(m.index + m[0].length, end);
    const selfClosing = props.trimEnd().endsWith('/');
    let children = '';
    if (!selfClosing) {
      const tag = m[1];
      const openRe = new RegExp('<' + tag + '(?=[\\s/>])', 'g');
      const closeStr = '</' + tag + '>';
      let pos = end + 1;
      let depthT = 1;
      while (depthT > 0) {
        const nextClose = code.indexOf(closeStr, pos);
        if (nextClose < 0) break;
        openRe.lastIndex = pos;
        let o;
        let opened = 0;
        while ((o = openRe.exec(code)) && o.index < nextClose) opened++;
        depthT += opened;
        depthT--;
        pos = nextClose + closeStr.length;
        if (depthT === 0) children = code.slice(end + 1, nextClose);
      }
    }
    out.push({ tag: m[1], index: m.index, line: lineOf(file, m.index), props, selfClosing, children });
  }
  return out;
}

function propValue(props, name) {
  const re = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*');
  const m = re.exec(props);
  if (!m) return null;
  const i = m.index + m[0].length;
  if (props[i] === '{') {
    const e = matchBracket(props, i);
    return e < 0 ? null : props.slice(i + 1, e);
  }
  if (props[i] === '"' || props[i] === "'") return props.slice(i + 1, skipString(props, i));
  return null;
}

function hasProp(props, name) {
  return new RegExp('(?:^|\\s)' + name + '(?=[\\s=/>]|$)').test(props);
}

function hasSpread(props) {
  return /\{\s*\.\.\./.test(props);
}

function blankNested(block) {
  let out = '';
  let depth = 0;
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const e = skipString(block, i);
      const seg = block.slice(i, e + 1);
      out += depth <= 1 ? seg : seg.replace(/[^\n]/g, ' ');
      i = e;
      continue;
    }
    if (ch === '{' || ch === '(' || ch === '[') {
      depth++;
      out += depth === 1 ? ch : ' ';
    } else if (ch === '}' || ch === ')' || ch === ']') {
      out += depth === 1 ? ch : ' ';
      depth--;
    } else {
      out += depth <= 1 || ch === '\n' ? ch : ' ';
    }
  }
  return out;
}

function styleBlock(code, key) {
  const re = new RegExp('(?:^|[\\s,{(])' + key + '\\s*:\\s*\\{', 'g');
  const m = re.exec(code);
  if (!m) return null;
  const open = m.index + m[0].length - 1;
  const e = matchBracket(code, open);
  return e < 0 ? null : code.slice(open + 1, e);
}

function constNumber(code, name) {
  const m = new RegExp('const\\s+' + name + '\\s*=\\s*(\\d+(?:\\.\\d+)?)\\s*[;\\n]').exec(code);
  return m ? Number(m[1]) : null;
}

function numFrom(code, raw) {
  const t = raw.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  if (/^[A-Za-z_]\w*$/.test(t)) return constNumber(code, t);
  return null;
}

function topLevelProps(code, block, names) {
  const top = blankNested('{' + block + '}');
  const res = {};
  for (const n of names) {
    const re = new RegExp('(?:^|[\\s,{])' + n + '\\s*:\\s*([^,\\n}]+)', 'g');
    let m;
    while ((m = re.exec(top))) {
      (res[n] = res[n] || []).push(m[1].trim());
    }
  }
  return res;
}

function resolveStyle(file, expr, depth = 0, seen = new Set()) {
  const out = { padUnknown: false, pad: [], minHeight: [], height: [], unresolved: false, keys: [], bg: [], flex: false, fill: false };
  const code = file.code;
  if (/absoluteFill/.test(expr)) out.fill = true;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '"' || expr[i] === "'" || expr[i] === '`') {
      i = skipString(expr, i);
      continue;
    }
    if (expr[i] === '{') {
      const e = matchBracket(expr, i);
      if (e < 0) break;
      collectProps(code, expr.slice(i + 1, e), out);
      i = e;
    }
  }
  const refRe = /\b([A-Za-z_]\w*)\.([A-Za-z_]\w*)\b/g;
  let m;
  while ((m = refRe.exec(expr))) {
    const [, obj, key] = m;
    if (!/^(styles|s|st|style|sheet)$/.test(obj)) {
      if (/^(props|rest)$/.test(obj) || (obj === 'style')) out.unresolved = true;
      continue;
    }
    visitKey(file, key, out, depth, seen);
  }
  if (/\.\.\.\s*(props|rest)\b/.test(expr)) out.unresolved = true;
  const bare = expr.replace(/\b[A-Za-z_]\w*\.[A-Za-z_]\w*/g, ' ');
  if (/(^|[\s,[(?:&|])(style|containerStyle|inputStyle)(?=[\s,\]):&|]|$)/.test(bare) && !/styles/.test(bare)) out.unresolved = true;
  return out;
}

function collectProps(code, text, out) {
  const t = topLevelProps(code, text, ['minHeight', 'height', 'backgroundColor', 'flex', 'paddingVertical', 'padding']);
  for (const v of t.minHeight || []) {
    const n = numFrom(code, v);
    if (n === null) out.unresolved = true;
    else out.minHeight.push(n);
  }
  for (const v of t.height || []) {
    const n = numFrom(code, v);
    if (n === null) {
      if (!/%/.test(v)) out.unresolved = true;
    } else out.height.push(n);
  }
  for (const v of t.backgroundColor || []) out.bg.push(v);
  for (const v of [...(t.paddingVertical || []), ...(t.padding || [])]) {
    const n = numFrom(code, v);
    if (n !== null) out.pad.push(n * 2);
    else out.padUnknown = true;
  }
  if (t.flex) out.flex = true;
}

function visitKey(file, key, out, depth, seen) {
  if (depth > 4 || seen.has(key)) return;
  seen.add(key);
  const block = styleBlock(file.code, key);
  if (block === null) {
    out.unresolved = true;
    return;
  }
  out.keys.push(key);
  if (/absoluteFill/.test(block)) out.fill = true;
  collectProps(file.code, block, out);
  const top = blankNested('{' + block + '}');
  const spreadRe = /\.\.\.\s*([A-Za-z_]\w*)(?:\.([A-Za-z_]\w*))?/g;
  let m;
  while ((m = spreadRe.exec(top))) {
    const key2 = m[2] || m[1];
    if (m[2] && !/^(styles|s|st)$/.test(m[1])) continue;
    if (!m[2] && /^(textStyles|typeRole|tabularNums)$/.test(m[1])) continue;
    visitKey(file, key2, out, depth + 1, seen);
  }
}

function rel(p) {
  return p;
}

module.exports = {
  ROOT,
  listFiles,
  load,
  lineOf,
  jsxElements,
  propValue,
  hasProp,
  hasSpread,
  resolveStyle,
  matchBracket,
  rel,
};
