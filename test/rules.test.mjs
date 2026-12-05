import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const clientPath = new URL('../client.js', import.meta.url);
const source = readFileSync(clientPath, 'utf8');

const startMarker = '// ==== pure-time-rules:start ====';
const endMarker = '// ==== pure-time-rules:end ====';
const from = source.indexOf(startMarker);
const to = source.indexOf(endMarker);
assert.ok(from > 0 && to > from, 'pure time rule markers not found');

const block = source.slice(from, to);
const rules = new Function(
  block + '\nreturn { classify, nextStateChange, formatDuration, shanghaiParts, HOLIDAYS, HOLIDAY_NAMES };',
)();

const zhUnits = {
  durDay: '{d}天{h}小时',
  durDayOnly: '{d}天',
  durHour: '{h}小时{m}分',
  durHourOnly: '{h}小时',
  durMin: '{m}分钟',
};
const t = (key, vars) => {
  let text = zhUnits[key];
  for (const name of Object.keys(vars || {})) text = text.split('{' + name + '}').join(String(vars[name]));
  return text;
};

const at = (iso) => Date.parse(iso);
const beijing = (iso) => iso + '+08:00';

let checks = 0;
function expectState(iso, expected, label) {
  const actual = rules.classify(at(iso));
  assert.equal(actual, expected, `${label || iso}: expected ${expected}, got ${actual}`);
  checks += 1;
}

// Official rule: Mon-Fri 09:00-12:00 / 14:00-18:00 Beijing = peak.
expectState(beijing('2026-12-05T22:37:51'), 'off', 'Saturday night');
expectState(beijing('2026-12-06T10:00:00'), 'off', 'Sunday morning');
expectState(beijing('2026-12-07T08:59:59'), 'off', 'Monday before peak');
expectState(beijing('2026-12-07T09:00:00'), 'peak', 'Monday 09:00');
expectState(beijing('2026-12-07T11:59:59'), 'peak', 'Monday 11:59:59');
expectState(beijing('2026-12-07T12:00:00'), 'off', 'Monday lunch break');
expectState(beijing('2026-12-07T13:59:59'), 'off', 'Monday before afternoon peak');
expectState(beijing('2026-12-07T14:00:00'), 'peak', 'Monday 14:00');
expectState(beijing('2026-12-07T17:59:59'), 'peak', 'Monday 17:59:59');
expectState(beijing('2026-12-07T18:00:00'), 'off', 'Monday evening');
expectState(beijing('2026-12-08T00:30:00'), 'off', 'Tuesday small hours');

// Browser-zone independence: the same instant expressed in UTC.
expectState('2026-12-07T01:00:00Z', 'peak', 'Monday 09:00 Beijing as UTC');
expectState('2026-12-07T10:00:00Z', 'off', 'Monday 18:00 Beijing as UTC');

// Chinese statutory holidays are off-peak even on weekdays.
expectState(beijing('2026-10-01T10:00:00'), 'off', 'National Day Thursday');
expectState(beijing('2026-10-08T10:00:00'), 'peak', 'Thursday after National Day');
expectState(beijing('2026-02-17T10:00:00'), 'off', 'Spring Festival Tuesday');
expectState(beijing('2026-02-13T10:00:00'), 'peak', 'Friday before Spring Festival');
expectState(beijing('2026-02-24T10:00:00'), 'peak', 'Tuesday after Spring Festival');
expectState(beijing('2026-04-06T10:00:00'), 'off', 'Qingming Monday');
expectState(beijing('2026-05-04T10:00:00'), 'off', 'Labour Day Monday');
expectState(beijing('2027-06-09T10:30:00'), 'off', 'Dragon Boat Wednesday');
expectState(beijing('2027-06-10T10:30:00'), 'peak', 'Thursday after Dragon Boat');
expectState(beijing('2027-02-12T10:00:00'), 'off', 'Spring Festival 2027 Friday');
expectState(beijing('2027-02-15T10:00:00'), 'peak', 'Monday after Spring Festival 2027');

// Known limitation: no holiday data after 2027, weekday rule still applies.
expectState(beijing('2028-01-03T10:00:00'), 'peak', 'Monday 2028 without holiday data');
expectState(beijing('2028-01-01T10:00:00'), 'off', 'Saturday 2028');

// Next transition.
const change = rules.nextStateChange(at(beijing('2026-12-05T22:37:51')));
assert.equal(change.state, 'peak', 'weekend next change should be peak');
assert.equal(new Date(change.at).toISOString(), new Date(at(beijing('2026-12-07T09:00:00'))).toISOString(), 'next change should be Monday 09:00');
checks += 1;

const lunch = rules.nextStateChange(at(beijing('2026-12-07T09:00:00')));
assert.equal(lunch.state, 'off');
assert.equal(new Date(lunch.at).toISOString(), new Date(at(beijing('2026-12-07T12:00:00'))).toISOString());
checks += 1;

const tuesday = rules.nextStateChange(at(beijing('2026-12-07T18:00:00')));
assert.equal(tuesday.state, 'peak');
assert.equal(new Date(tuesday.at).toISOString(), new Date(at(beijing('2026-12-08T09:00:00'))).toISOString());
checks += 1;

const afterHoliday = rules.nextStateChange(at(beijing('2026-10-07T22:00:00')));
assert.equal(afterHoliday.state, 'peak');
assert.equal(new Date(afterHoliday.at).toISOString(), new Date(at(beijing('2026-10-08T09:00:00'))).toISOString());
checks += 1;

const newYear = rules.nextStateChange(at(beijing('2026-12-31T23:00:00')));
assert.equal(newYear.state, 'peak');
assert.equal(new Date(newYear.at).toISOString(), new Date(at(beijing('2027-01-04T09:00:00'))).toISOString(), '元旦 2027 ends Monday 09:00');
checks += 1;

// Next start of a given state.
assert.deepEqual(
  Object.keys(rules.HOLIDAY_NAMES.zh).sort(),
  [...rules.HOLIDAYS].sort(),
  'zh holiday names must cover exactly the holiday set',
);
assert.deepEqual(
  Object.keys(rules.HOLIDAY_NAMES.en).sort(),
  [...rules.HOLIDAYS].sort(),
  'en holiday names must cover exactly the holiday set',
);
assert.equal(rules.HOLIDAYS.size, 63, '2026 + 2027 statutory days off');
assert.equal(rules.HOLIDAY_NAMES.zh['2026-02-17'], '春节');
assert.equal(rules.HOLIDAY_NAMES.en['2027-10-01'], 'National Day');
checks += 5;

// Duration formatting: whole units drop the zero part.
assert.equal(rules.formatDuration(2 * 3600 * 1000 + 30 * 60 * 1000, t), '2小时30分');
assert.equal(rules.formatDuration(2 * 24 * 3600 * 1000 + 4 * 3600 * 1000, t), '2天4小时');
assert.equal(rules.formatDuration(2 * 3600 * 1000, t), '2小时');
assert.equal(rules.formatDuration(2 * 24 * 3600 * 1000, t), '2天');
assert.equal(rules.formatDuration(45 * 1000, t), '1分钟');
checks += 5;

// Data sanity: holiday set only holds ISO dates.
for (const key of rules.HOLIDAYS) {
  assert.match(key, /^\d{4}-\d{2}-\d{2}$/, 'holiday key must be a date');
}
checks += 1;

console.log(`ok — ${checks} checks passed`);
