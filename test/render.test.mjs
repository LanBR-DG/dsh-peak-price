import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');

const startMarker = '// ==== pure-time-rules:start ====';
const endMarker = '// ==== pure-time-rules:end ====';
const block = source.slice(source.indexOf(startMarker), source.indexOf(endMarker));
const rules = new Function(
  block + '\nreturn { classify, nextStateChange, formatDuration };',
)();

// ---- tiny hooks-capable React stand-in ----
const hooks = { states: [], refs: [], effects: [], cursor: 0 };
let dirty = false;
let tree = null;

const React = {
  Fragment: Symbol('Fragment'),
  createElement(type, props, ...children) {
    return { type, props: props ? { ...props } : {}, children };
  },
  useState(initial) {
    const index = hooks.cursor++;
    if (!(index in hooks.states)) hooks.states[index] = typeof initial === 'function' ? initial() : initial;
    const set = (value) => {
      hooks.states[index] = typeof value === 'function' ? value(hooks.states[index]) : value;
      dirty = true;
    };
    return [hooks.states[index], set];
  },
  useRef(initial) {
    const index = hooks.cursor++;
    if (!(index in hooks.refs)) hooks.refs[index] = { current: initial };
    return hooks.refs[index];
  },
  useEffect(fn, deps) {
    const index = hooks.cursor++;
    const prev = hooks.effects[index];
    const same = prev && prev.deps && deps && deps.length === prev.deps.length && deps.every((dep, i) => Object.is(dep, prev.deps[i]));
    hooks.effects[index] = { fn, deps, pending: !same, cleanup: prev ? prev.cleanup : undefined };
  },
};

function runEffects() {
  for (const effect of hooks.effects) {
    if (!effect || !effect.pending) continue;
    effect.pending = false;
    if (effect.cleanup) effect.cleanup();
    effect.cleanup = effect.fn();
  }
}

function renderOnce(Component) {
  hooks.cursor = 0;
  tree = Component();
  runEffects();
}

function flush(Component) {
  for (let i = 0; i < 5 && dirty; i += 1) {
    dirty = false;
    renderOnce(Component);
  }
}

// ---- fake host environment ----
const intervals = [];
const fakeWindow = {
  innerWidth: 1440,
  innerHeight: 900,
  addEventListener(type, fn) { this.listeners[type] = fn; },
  removeEventListener(type) { delete this.listeners[type]; },
  listeners: {},
};
const fakeDocument = {
  listeners: {},
  addEventListener(type, fn, capture) { this.listeners[type + ':' + Boolean(capture)] = fn; },
  removeEventListener(type, fn, capture) { delete this.listeners[type + ':' + Boolean(capture)]; },
};

const localeStub = {
  register() { return () => {}; },
  bind() { return (key) => key; },
  getLocale() { return { active: 'zh-CN' }; },
};

let captured = null;
const ctx = {
  effects: [],
  effect(fn, label) { this.effects.push({ fn, label }); const dispose = fn(); return dispose; },
  get(name) { return name === 'locale' ? localeStub : undefined; },
  slots: {
    inject(slot, callback) { callback(); },
    register(options, Component) { captured = { options, Component }; return () => {}; },
  },
};

let definition = null;
fakeWindow.__ModuleLoader__ = { load(def) { definition = def; } };
const sandboxRequire = (id) => {
  if (id === 'react') return React;
  throw new Error('unexpected require: ' + id);
};

new Function(
  'window', 'require', 'document', 'console', 'setInterval', 'clearInterval', 'Date',
  source,
)(fakeWindow, sandboxRequire, fakeDocument, console,
  (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
  (id) => { if (intervals[id - 1]) intervals[id - 1] = null; },
  Date);

assert.ok(definition, 'module loader did not receive a definition');
assert.equal(definition.id, '@lanbr-dg/dsh-peak-price');

const exported = definition.factory(sandboxRequire);
exported.apply(ctx);

assert.ok(captured, 'plugin did not register into a slot');
assert.equal(captured.options.name, 'conversation.session.header.utilities');
assert.equal(captured.options.id, 'dsh-peak-price');
assert.equal(captured.options.order, 5);
assert.equal(captured.options.label(), 'DeepSeek 峰谷价');
assert.equal(ctx.effects.length, 2, 'en and zh dictionaries registered through ctx.effect');

const Badge = captured.Component;
renderOnce(Badge);

function walk(node, visit) {
  if (node === null || node === undefined || node === false || node === true) return;
  if (Array.isArray(node)) { node.forEach((child) => walk(child, visit)); return; }
  visit(node);
  if (typeof node === 'object' && node.children) node.children.forEach((child) => walk(child, visit));
}

function texts(root) {
  const out = [];
  walk(root, (node) => {
    if (typeof node === 'string' || typeof node === 'number') out.push(String(node));
  });
  return out;
}

function find(root, predicate) {
  let found = null;
  walk(root, (node) => {
    if (!found && predicate(node)) found = node;
  });
  return found;
}

const now = Date.now();
const expectedState = rules.classify(now);
const expectedLabel = expectedState === 'peak' ? '高峰价' : '低谷价';
const allText = texts(tree).join('|');

assert.ok(allText.includes(expectedLabel), `chip should show ${expectedLabel}, tree text: ${allText}`);
assert.ok(allText.includes('后转'), 'chip should show the countdown to the next switch');
assert.ok(!allText.includes('判定规则'), 'popover must be closed initially');

const button = find(tree, (node) => node.type === 'button');
assert.ok(button, 'chip button missing');
assert.equal(button.props['aria-haspopup'], 'dialog');
assert.equal(button.props['aria-expanded'], false);
assert.match(button.props['aria-label'], /DeepSeek 计价时段：(低谷价|高峰价)，.+后转(高峰|低谷)。/);
assert.ok(button.props.className.includes('dshp-chip'));
assert.equal(button.props.className.includes('is-peak'), expectedState === 'peak');

// Simulate React committing the chip ref, so the popover anchor math runs.
button.props.ref.current = {
  getBoundingClientRect: () => ({ right: 1200, bottom: 40 }),
  contains: () => false,
};

// Open the popover.
button.props.onClick({ currentTarget: button });
flush(Badge);
const panel = find(tree, (node) => node.props && node.props.className === 'dshp-panel');
assert.ok(panel, 'popover did not open');
assert.equal(find(tree, (node) => node.type === 'button').props['aria-expanded'], true);
assert.equal(panel.props.tabIndex, -1, 'panel must be focusable');
assert.equal(panel.props.style.top, '46px');
assert.equal(panel.props.style.right, '240px');
assert.equal(panel.props.style.maxHeight, '838px');
const openText = texts(tree).join('|');
for (const expected of ['当前为', '下次切换', '再下一次切换', '判定规则', '价格为高峰的 5 折', '按标准价计费']) {
  if (expected === '价格为高峰的 5 折' && expectedState === 'peak') continue;
  if (expected === '按标准价计费' && expectedState !== 'peak') continue;
  assert.ok(openText.includes(expected), `popover missing "${expected}"`);
}
assert.match(openText, /下次切换.*\d+月\d+日 周[日一二三四五六] \d{2}:\d{2}/);
assert.equal(panel.props.role, 'dialog');

// Escape closes it.
const keydown = fakeDocument.listeners['keydown:false'];
assert.ok(typeof keydown === 'function', 'Escape listener registered while open');
keydown({ key: 'Escape' });
flush(Badge);
assert.equal(find(tree, (node) => node.props && node.props.className === 'dshp-panel'), null, 'Escape should close the popover');

// Reopen and close by outside click.
button.props.onClick({ currentTarget: button });
flush(Badge);
const outside = fakeDocument.listeners['mousedown:true'];
assert.ok(typeof outside === 'function', 'outside-click listener registered while open');
outside({ target: {} });
flush(Badge);
assert.equal(find(tree, (node) => node.props && node.props.className === 'dshp-panel'), null, 'outside click should close the popover');

// Timer is a 1s interval and is the only one started.
assert.equal(intervals.length, 1);
assert.equal(intervals[0].ms, 1000);

// Unmount cleanup path: the interval effect (deps []) returns a disposer.
const intervalEffect = Object.values(hooks.effects).find((effect) => effect && effect.deps && effect.deps.length === 0);
assert.ok(intervalEffect, 'interval effect recorded');
assert.equal(typeof intervalEffect.cleanup, 'function');
intervalEffect.cleanup();

console.log('ok — render smoke test passed');
console.log('state now:', expectedLabel, '| chip text:', allText.slice(0, 120));
