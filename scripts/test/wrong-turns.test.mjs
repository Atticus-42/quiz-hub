// "Where SOAC 52 went wrong" (scripts/wrong-turns.mjs): the item-analysis snapshot is valid, each reviewer page
// lists at most five most-missed bank questions with counts that match the snapshot, lessons without a
// qualifying question have no section, and the section holds class totals only (no names, no links, escaped).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, MODES, loadLessons, escapeHtml } from '../build.mjs';
import { loadStudy } from '../study.mjs';
import { loadItemAnalysis, validateItemAnalysis, wrongTurns, renderWrongTurns, WRONG_TURNS_MIN_ASKED, WRONG_TURNS_MAX } from '../wrong-turns.mjs';

const raw = readFileSync(join(ROOT, 'data', 'item-analysis.json'), 'utf8');
const snapshot = JSON.parse(raw);
const { lessons } = loadLessons();
const study = loadStudy(ROOT, lessons);
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };
const plain = text => text.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot);/g, m => entities[m]);
const page = key => readFileSync(join(ROOT, 'reviewer', key, 'index.html'), 'utf8');
const sectionOf = html => (html.match(/<section class="wrong-turns"[\s\S]*?<\/ol><\/section>/) || [''])[0];
const itemsOf = section => [...section.matchAll(/<li data-qid="([^"]+)"><p class="wrong-turns-q">([\s\S]*?)<\/p><p class="wrong-turns-a"><span class="focus-label">Correct answer<\/span> ([\s\S]*?)<\/p>(?:<p class="wrong-turns-why">([\s\S]*?)<\/p>)?<p class="wrong-turns-count">Missed in <strong>(\d+)<\/strong> of <strong>(\d+)<\/strong> attempts \((\d+)%\)<\/p><\/li>/g)]
  .map(m => ({ qid: m[1], prompt: plain(m[2]), answer: plain(m[3]), explanation: m[4] === undefined ? '' : plain(m[4]), missed: Number(m[5]), asked: Number(m[6]), percent: Number(m[7]) }));
const expected = wrongTurns(lessons, snapshot);

test('the snapshot validates: shape, date, whole numbers, asked >= missed >= 0, sorted and unique', () => {
  assert.deepEqual(Object.keys(snapshot), ['snapshot', 'source', 'rows']);
  assert.match(snapshot.snapshot, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(Date.parse(snapshot.snapshot)));
  assert.ok(typeof snapshot.source === 'string' && snapshot.source.trim());
  assert.ok(snapshot.rows.length > 0);
  for (const row of snapshot.rows) {
    assert.equal(row.length, 3, JSON.stringify(row));
    const [id, asked, missed] = row;
    assert.match(id, /^[a-z0-9]+:[a-z]+:[a-z0-9]+-[a-z]-\d{2,4}$/);
    assert.ok(Number.isInteger(asked) && Number.isInteger(missed) && asked > 0 && missed >= 0 && asked >= missed, id);
  }
  const ids = snapshot.rows.map(row => row[0]);
  assert.deepEqual(ids, [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), 'sorted by item id');
  assert.equal(new Set(ids).size, ids.length, 'unique item ids');
  assert.equal(raw.split('\n').filter(line => line.startsWith('    [')).length, snapshot.rows.length, 'one row per line');
  assert.doesNotThrow(() => validateItemAnalysis(snapshot));
});

test('the validator rejects a bad date, unsorted or repeated rows, impossible counts and extra fields', () => {
  const base = { snapshot: '2026-12-11', source: 'sheet', rows: [['a:easy:a-e-01', 3, 1], ['a:easy:a-e-02', 3, 0]] };
  assert.doesNotThrow(() => validateItemAnalysis(base));
  for (const bad of [
    { ...base, snapshot: '11 Dec 2026' }, { ...base, snapshot: '2026-13-40' }, { ...base, source: '' },
    { ...base, rows: [...base.rows].reverse() }, { ...base, rows: [base.rows[0], base.rows[0]] },
    { ...base, rows: [['a:easy:a-e-01', 1, 2]] }, { ...base, rows: [['a:easy:a-e-01', 0, 0]] }, { ...base, rows: [['a:easy:a-e-01', 2.5, 1]] },
    { ...base, rows: [['a:easy:a-e-01', 3, -1]] }, { ...base, rows: [['a:easy:a-e-01', 3, 1, 'x']] }, { ...base, names: [] },
  ]) assert.throws(() => validateItemAnalysis(bad), /item-analysis/, JSON.stringify(bad).slice(0, 90));
});

test('MANET: at most five items, ranked, with bank text and counts summed across the lesson quiz and the module exam', () => {
  const key = 'manet';
  const lesson = lessons.find(item => item.key === key);
  const bank = new Map(MODES.flatMap(mode => lesson.banks[mode]).map(question => [question.qid, question]));
  // Worked out here from the files, not through wrongTurns(): the lesson's own rows plus the Module 5 exam's
  // foundation questions that repeat a MANET bank question.
  const rows = new Map(snapshot.rows.map(([id, asked, missed]) => [id, { asked, missed }]));
  const totals = new Map();
  const add = (qid, row) => { if (row) { const t = totals.get(qid) ?? { asked: 0, missed: 0 }; t.asked += row.asked; t.missed += row.missed; totals.set(qid, t); } };
  for (const mode of MODES) for (const question of lesson.banks[mode]) add(question.qid, rows.get(`${key}:${mode}:${question.qid}`));
  const coverage = json(join(ROOT, 'lessons', 'modulefive', 'coverage.json'));
  let merged = 0;
  for (const mode of MODES) for (const item of coverage[mode]) {
    if (item.kind !== 'foundation' || item.supportQids.length !== 1 || !bank.has(item.supportQids[0])) continue;
    const row = rows.get(`modulefive:${mode}:${item.qid}`);
    if (row && rows.has(`${key}:${mode}:${item.supportQids[0]}`)) merged++;
    add(item.supportQids[0], row);
  }
  assert.ok(merged > 0, 'the snapshot has a MANET question asked both in the lesson quiz and in the module exam');
  const ranked = [...totals].map(([qid, t]) => ({ qid, ...t })).filter(t => t.asked >= WRONG_TURNS_MIN_ASKED && t.missed > 0)
    .sort((a, b) => b.missed / b.asked - a.missed / a.asked || b.missed - a.missed || (a.qid < b.qid ? -1 : 1)).slice(0, WRONG_TURNS_MAX);
  assert.ok(ranked.length > 0);

  const section = sectionOf(page(key));
  const shown = itemsOf(section);
  assert.equal((section.match(/<li /g) || []).length, shown.length, 'every item parses');
  assert.ok(shown.length >= 1 && shown.length <= 5);
  assert.deepEqual(shown.map(item => item.qid), ranked.map(item => item.qid));
  for (const [index, item] of shown.entries()) {
    const question = bank.get(item.qid);
    assert.equal(item.prompt, question.prompt);
    assert.equal(item.answer, question.options[question.answer]);
    assert.equal(item.explanation, question.explanation.trim());
    assert.deepEqual([item.asked, item.missed], [ranked[index].asked, ranked[index].missed]);
    assert.equal(item.percent, Math.round(100 * item.missed / item.asked));
    assert.ok(item.asked >= 3 && item.missed >= 1 && item.missed <= item.asked);
  }
  for (let i = 1; i < shown.length; i++) assert.ok(shown[i - 1].missed / shown[i - 1].asked >= shown[i].missed / shown[i].asked, 'most missed first');
  const html = page(key);
  assert.ok(html.indexOf('class="lesson-glance"') < html.indexOf('class="wrong-turns"') && html.indexOf('class="wrong-turns"') < html.indexOf('id="exam-focus"'), 'right after At a glance');
  assert.ok(section.includes('<h2 id="wrong-turns-title">Where SOAC 52 went wrong</h2>'));
  assert.ok(section.includes('Counts from the class’s practice quizzes up to 11 December 2026. Which wrong answer was chosen was never recorded.'));
});

test('every reviewer page: the section matches the snapshot, and a lesson with no qualifying item has no section', () => {
  let without = 0;
  for (const key of study.byKey.keys()) {
    const html = page(key);
    const shown = itemsOf(sectionOf(html));
    const want = expected[key] ?? [];
    assert.ok(want.length <= WRONG_TURNS_MAX);
    assert.deepEqual(shown.map(({ percent, ...item }) => item), want.map(({ qid, prompt, answer, explanation, asked, missed }) => ({ qid, prompt, answer, explanation, missed, asked })), key);
    assert.equal((html.match(/class="wrong-turns"/g) || []).length, want.length ? 1 : 0, key);
    if (!want.length) { without++; assert.ok(!html.includes('went wrong') && !html.includes('wrong-turns'), key + ' has no empty heading'); }
  }
  assert.ok(without > 0 && Object.keys(expected).length > 0);
  assert.ok(study.byKey.has('armor') && !expected.armor && !page('armor').includes('wrong-turns'), 'Armor has no rows in the snapshot');
  for (const key of Object.keys(expected)) assert.ok(study.byKey.has(key), key + ' is a lesson with a reviewer page');
});

test('graded-exam rows, module-exam scenario questions and unknown ids are left out; nothing is guessed', () => {
  const lesson = lessons.find(item => item.key === 'manet');
  const [a, b] = lesson.banks.easy;
  const scenario = json(join(ROOT, 'lessons', 'modulefive', 'coverage.json')).easy.find(item => item.kind === 'scenario' && item.primaryLesson === 'manet');
  const rows = [['gradedc2:actual:gradedc2-a-01', 9, 9], [`manet:easy:${a.qid}`, 2, 2], [`manet:easy:${b.qid}`, 4, 0], ['manet:easy:manet-e-9999', 9, 9], [`modulefive:easy:${scenario.qid}`, 9, 9], [`sensors:easy:${a.qid}`, 9, 9]];
  assert.deepEqual(wrongTurns(lessons, { snapshot: '2026-12-11', source: 'test', rows }), {}, 'asked twice, or never missed, does not qualify');
  rows[1][1] = 3;
  const result = wrongTurns(lessons, { snapshot: '2026-12-11', source: 'test', rows });
  assert.deepEqual(Object.keys(result), ['manet']);
  assert.deepEqual(result.manet.map(item => [item.qid, item.asked, item.missed]), [[a.qid, 3, 2]]);
});

test('without data/item-analysis.json the section is simply omitted', () => {
  const empty = mkdtempSync(join(tmpdir(), 'wrong-turns-'));
  try {
    assert.equal(existsSync(join(empty, 'data', 'item-analysis.json')), false);
    assert.equal(loadItemAnalysis(empty), null);
  } finally { rmSync(empty, { recursive: true, force: true }); }
  assert.deepEqual(wrongTurns(lessons, null), {});
  assert.equal(renderWrongTurns(undefined, undefined, escapeHtml), '');
  assert.equal(renderWrongTurns([], '2026-12-11', escapeHtml), '');
});

test('class totals only: no names, no external URLs, and bank text is escaped', () => {
  assert.ok(!/name/i.test(raw), 'the snapshot has no name field');
  assert.ok(snapshot.rows.every(row => row.slice(1).every(Number.isInteger)), 'a row is an item id and two counts');
  const names = [];
  (function walk(value, key) {
    if (typeof value === 'string') { if (key === 'name' && value.trim().length > 3) names.push(value.trim()); }
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, Array.isArray(value) ? key : k);
  })(json(join(ROOT, 'data', 'class.json')).leadership ? Object.fromEntries(Object.entries(json(join(ROOT, 'data', 'class.json'))).filter(([k]) => k !== 'name')) : {}, '');
  assert.ok(names.length > 10, 'the roster was read');
  for (const key of Object.keys(expected)) {
    const section = sectionOf(page(key));
    assert.ok(section, key);
    for (const name of names) assert.ok(!section.includes(escapeHtml(name)) && !raw.includes(name), key + ' names a person');
    assert.ok(!/https?:|\/\/|\bhref=|\bsrc=|<script|<a\b|<img\b|\bon\w+=/i.test(section), key + ' has a link, script or URL');
    // Only the section's own markup; everything authored is text.
    assert.deepEqual([...new Set(section.match(/<[^>]*>/g).map(tag => tag.replace(/ data-qid="[a-z0-9-]+"/, '')))].sort(), [
      '</h2>', '</li>', '</ol>', '</p>', '</section>', '</span>', '</strong>', '<h2 id="wrong-turns-title">', '<li>', '<ol class="wrong-turns-list">',
      '<p class="wrong-turns-a">', '<p class="wrong-turns-count">', '<p class="wrong-turns-note">', '<p class="wrong-turns-q">', '<p class="wrong-turns-why">',
      '<section class="wrong-turns" aria-labelledby="wrong-turns-title">', '<span class="focus-label">', '<strong>',
    ], key);
  }
  const hostile = renderWrongTurns([{ qid: 'x-e-01', prompt: '<script>alert("1")</script> & <b>', answer: 'a < b "quoted"', explanation: '</p><img src=x>', asked: 4, missed: 3 }], '2026-12-11', escapeHtml);
  assert.ok(!/<script|<b>|<img|alert\("1"\)/.test(hostile));
  assert.ok(hostile.includes('&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt; &amp; &lt;b&gt;') && hostile.includes('a &lt; b &quot;quoted&quot;') && hostile.includes('&lt;/p&gt;&lt;img src=x&gt;'));
  assert.ok(hostile.includes('Missed in <strong>3</strong> of <strong>4</strong> attempts (75%)'));
});

test('the section is styled with shared tokens and prints', () => {
  const css = readFileSync(join(ROOT, 'assets', 'reviewer-focus.css'), 'utf8');
  const rules = css.slice(css.indexOf('/* Where SOAC 52 went wrong'));
  assert.ok(rules.includes('.wrong-turns {') && rules.includes('border-radius:var(--radius)') && rules.includes('var(--color-signal)') && rules.includes('var(--color-olive-dark)'));
  const screen = rules.slice(0, rules.indexOf('@media print'));
  assert.ok(!/#[0-9a-f]{3,8}\b|https?:|url\(/i.test(screen), 'tokens only, no literal colours or URLs');
  assert.match(rules, /@media print\s*\{[\s\S]*\.wrong-turns-list > li \{[^}]*break-inside:avoid/);
});
