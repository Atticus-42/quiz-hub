// The Rust check refresher (refresher/index.html + refresher/questions.json): the question file, the sampling and
// weighting, the held / faded thresholds, the quiz flow, and the rule that it only ever reads (never posts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadLessons, MODES } from '../build.mjs';
import { runPage, findAll, hasClass, withEndpoint, fakeFetch, TEST_ENDPOINT, FakeStorage, plain, seededRandom, withoutFontPreloads } from './harness.mjs';

const html = readFileSync(join(ROOT, 'refresher', 'index.html'), 'utf8');
const questionsText = readFileSync(join(ROOT, 'refresher', 'questions.json'), 'utf8');
const data = JSON.parse(questionsText);
const graded = JSON.parse(readFileSync(join(ROOT, 'refresher', 'graded.json'), 'utf8'));
const { lessons } = loadLessons();
const publicLessons = lessons.filter(lesson => !lesson.pool && !(lesson.prominent && lesson.order === 0));
const MODULE_IDS = ['module-1', 'module-2', 'module-3', 'module-4', 'module-5', 'module-6', 'module-7', 'module-8', 'supplemental'];
const itemKey = question => `${question.l}:${{ e: 'easy', m: 'medium', h: 'hard' }[question.q.split('-')[1]]}:${question.q}`;

// Loads the page with the real question file; items is the class item analysis body (or a function / 'fail' / null for none).
function load({ items = null, endpoint = TEST_ENDPOINT, globals = {}, setup } = {}) {
  const fetch = fakeFetch(call => {
    if (call.url === 'questions.json') return { body: data };
    if (call.url === 'graded.json') return { body: graded };
    if (items === 'fail') throw new Error('offline');
    return { body: typeof items === 'function' ? items(call) : items ?? { ok: false, error: 'unknown lesson' } };
  });
  const page = runPage(withEndpoint(html, endpoint), { fetch, globals, setup });
  const api = page.window.__rust;
  assert.ok(api, 'the page exposes globalThis.__rust');
  const byId = id => page.document.getElementById(id);
  const text = id => byId(id).textContent;
  return { ...page, api, fetch, byId, text };
}
const rows = list => ({ ok: true, kind: 'items', version: 10, rows: list });
const radios = page => findAll(page.document.root, node => node.localName === 'input');

// Answers every question: wrong[i] true answers question i wrongly (the next option), otherwise correctly.
function playThrough(page, wrong = () => false) {
  const { attempt } = page.api.getState();
  attempt.questions.forEach((question, i) => {
    const choice = wrong(i) ? (question.a + 1) % question.o.length : question.a;
    radios(page)[choice].click();
    page.byId('check').click();
    assert.ok(page.byId('feedback'), `feedback after question ${i + 1}`);
    page.byId('next').click();
  });
}

test('questions.json: only public lesson-bank questions, complete, unique, modules and lessons consistent', () => {
  assert.deepEqual(plain(data.modules.map(module => module.id)), MODULE_IDS, 'all eight modules and the supporting lessons');
  const expected = publicLessons.reduce((sum, lesson) => sum + MODES.reduce((inner, mode) => inner + lesson.banks[mode].length, 0), 0);
  assert.equal(data.questions.length, expected, 'every easy/medium/hard question of every non-pool lesson');
  assert.equal(new Set(data.questions.map(question => question.q)).size, data.questions.length, 'qids are unique');
  const lessonKeys = new Set(data.modules.flatMap(module => module.lessons.map(lesson => lesson.key)));
  assert.deepEqual([...lessonKeys].sort(), publicLessons.map(lesson => lesson.key).sort());
  for (const lesson of lessons.filter(item => item.pool || (item.prominent && item.order === 0))) assert.ok(!lessonKeys.has(lesson.key), `${lesson.key} (an exam bank) is not a source`);
  for (const question of data.questions) {
    assert.deepEqual(Object.keys(question), ['q', 'l', 's', 'o', 'a', 'e', 'c']);
    assert.ok(lessonKeys.has(question.l));
    assert.ok(Array.isArray(question.o) && question.o.length >= 2 && Number.isInteger(question.a) && question.a >= 0 && question.a < question.o.length, question.q);
    assert.ok(question.s && question.e, `${question.q} has a stem and an explanation`);
  }
  for (const module of data.modules) for (const lesson of module.lessons) {
    assert.ok(data.questions.some(question => question.l === lesson.key), `${lesson.key} has questions`);
    assert.ok(statSync(join(ROOT, lesson.slug, 'index.html')).isFile() && statSync(join(ROOT, 'reviewer', lesson.key, 'index.html')).isFile(), `${lesson.key} quiz and reviewer pages exist`);
  }
});

test('first page load stays small and reaches nothing but the history endpoint', () => {
  assert.ok(Buffer.byteLength(html) < 300 * 1024, `page is ${Buffer.byteLength(html)} bytes`);
  const external = [...withoutFontPreloads(html).matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'<>)]*/gi)].map(match => match[0]);
  assert.deepEqual(external.filter(url => !url.startsWith('https://script.google.com/macros/s/') && !url.startsWith('https://atticus-42.github.io/quiz-hub/')), [], 'no CDN, font or script hosts (only the endpoint and the page share address)');
  assert.deepEqual([...html.matchAll(/<script\b[^>]*\bsrc="([^"]*)"/g)].map(match => match[1]), ['../assets/identity.js'], 'no external scripts');
  assert.ok(!/@import|<iframe|<video|<audio/i.test(html));
});

test('never writes: no POST, beacon or XHR in the page; every request is a credential-free GET', async () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(!/POST|sendBeacon|XMLHttpRequest|FormData|navigator\./.test(script), 'no way to send data');
  assert.equal((script.match(/fetchFn\(/g) || []).length, 1, 'one request call site');
  const page = load({ items: rows([]) });
  await page.api.whenSettled();
  page.byId('start').click();
  await page.api.whenSettled();
  playThrough(page);
  assert.deepEqual(page.fetch.calls.map(call => call.url), ['questions.json', `${TEST_ENDPOINT}?action=items&lesson=all`]);
  for (const call of page.fetch.calls) { assert.equal(call.method, 'GET'); assert.equal(call.init.credentials, 'omit'); assert.equal(call.body, undefined); }
  const quiet = load({ endpoint: '' });
  await quiet.api.whenSettled();
  assert.deepEqual(quiet.fetch.calls.map(call => call.url), ['questions.json'], 'with the history switched off only the same-origin file is read');
  assert.equal(quiet.api.getState().itemsStatus, 'off');
});

test('sampling: every module is represented, no question repeats, exact length, for 10, 25 and 45 questions', async () => {
  const page = load();
  await page.api.whenSettled();
  const bank = page.api.getState().data;
  for (const [count, runs] of [[10, 150], [25, 150], [45, 150]]) {
    const random = seededRandom(count);
    for (let run = 0; run < runs; run++) {
      const picked = page.api.sample(bank, count, null, random);
      assert.equal(picked.length, count);
      assert.equal(new Set(picked.map(question => question.q)).size, count, 'no repeats');
      const owners = new Set(picked.map(question => bank.modules.find(module => module.lessons.some(lesson => lesson.key === question.l)).id));
      assert.deepEqual([...owners].sort(), MODULE_IDS, `${count} questions cover every module (run ${run})`);
    }
  }
  const quotas = page.api.quotas(25, bank.modules.map(module => ({ id: module.id, lessons: module.lessons.length, available: 100 })), seededRandom(5));
  assert.equal(Object.values(quotas).reduce((a, b) => a + b, 0), 25);
  assert.ok(quotas['module-1'] > quotas['module-3'], 'modules with more lessons get more questions');
  assert.equal(page.api.sample(bank, 100000, null, seededRandom(1)).length, bank.questions.length, 'asking for more than exists returns each question once');
  const spread = page.api.sample(bank, 45, null, seededRandom(3));
  const module1 = spread.filter(question => bank.modules[0].lessons.some(lesson => lesson.key === question.l));
  assert.ok(new Set(module1.map(question => question.l)).size >= Math.min(module1.length, 3), 'a module draws across its lessons');
});

test('weighting: without item data every question counts the same; with it the most-missed are drawn far more often', async () => {
  const page = load();
  await page.api.whenSettled();
  const lesson = data.modules[1].lessons[0];
  const pool = data.questions.filter(question => question.l === lesson.key).slice(0, 30);
  const small = { modules: [{ id: 'module-2', lessons: [lesson] }], questions: pool };
  const heavy = pool[7];
  assert.equal(page.api.buildWeights([]), null, 'no rows means no weights');
  assert.equal(page.api.buildWeights(page.api.parseItemsResponse({ ok: false, error: 'unknown lesson' }).rows), null);
  assert.equal(page.api.weightOf(heavy, null), 1);
  const every = pool.map(question => ({ qid: itemKey(question), asked: 40, missed: question === heavy ? 40 : 0 }));
  const weights = page.api.buildWeights(every);
  assert.ok(page.api.weightOf(heavy, weights) > 5 && page.api.weightOf(pool[0], weights) < 1.6, 'a question every attempt missed weighs about seven times one nobody missed');
  const unknown = page.api.weightOf({ q: 'armor-e-99', l: 'armor' }, weights);
  assert.ok(unknown >= 1 && unknown < page.api.weightOf(heavy, weights), 'a question with no data sits near the class average');
  const count = (list, random) => { let hits = 0; for (let run = 0; run < 800; run++) if (page.api.sample(small, 3, list, random).includes(heavy)) hits++; return hits / 800; };
  const unweighted = count(null, seededRandom(11));
  const weighted = count(weights, seededRandom(11));
  assert.ok(unweighted > 0.05 && unweighted < 0.16, `uniform draw picks 3 of 30: ${unweighted}`);
  assert.ok(weighted > unweighted * 3, `weighted draw ${weighted} vs uniform ${unweighted}`);
  // The same answer ends to end: the page uses the rows from the history endpoint.
  const live = load({ items: rows(every.slice(0, 5)) });
  await live.api.whenSettled();
  assert.equal(live.api.getState().itemsStatus, 'ready');
  assert.ok(live.api.getState().weights);
  for (const body of ['fail', { ok: false, error: 'unknown lesson' }, rows([]), { ok: true, kind: 'items', rows: [{ qid: 'bad', asked: 1, missed: 1 }] }, 'nonsense']) {
    const fallback = load({ items: body });
    await fallback.api.whenSettled();
    assert.equal(fallback.api.getState().weights, null, `falls back to an even draw (${JSON.stringify(body)})`);
    assert.equal(fallback.api.getState().itemsStatus, 'none');
    assert.equal(fallback.byId('start').disabled, false, 'the check can still start');
    fallback.byId('start').click();
    await fallback.api.whenSettled();
    assert.equal(fallback.api.getState().attempt.questions.length, 25);
  }
});

test('item rows are untrusted: bad qids, counts and shapes are dropped', async () => {
  const page = load();
  const clean = page.api.parseItemsResponse(rows([
    { qid: 'armor:easy:armor-e-01', asked: 10, missed: 4 },
    { qid: 'armor:easy:armor-e-02', asked: '8', missed: 30 },
    { qid: 'armor:hard:armor-e-02', asked: 1, missed: 1 },
    { qid: '<img>', asked: 1, missed: 1 }, { qid: 'armor:easy:armor-e-03', asked: -1, missed: 0 }, null, 'x',
  ]));
  assert.deepEqual(plain(clean.rows), [{ qid: 'armor:easy:armor-e-01', asked: 10, missed: 4 }, { qid: 'armor:easy:armor-e-02', asked: 8, missed: 8 }]);
});

test('held / faded thresholds and the per-module map', async () => {
  const page = load();
  await page.api.whenSettled();
  const { isHeld } = page.api;
  assert.equal(isHeld(7, 10), true, '70% is held');
  assert.equal(isHeld(6, 10), false);
  assert.equal(isHeld(14, 20), true);
  assert.equal(isHeld(2, 3), false, '67% is faded');
  assert.equal(isHeld(3, 4), true);
  assert.equal(isHeld(1, 1), true);
  assert.equal(isHeld(0, 1), false);
  assert.equal(isHeld(0, 0), false);
  const bank = page.api.getState().data;
  const first = bank.questions.find(question => question.l === bank.modules[0].lessons[0].key);
  const other = bank.questions.find(question => question.l === bank.modules[1].lessons[0].key);
  const map = page.api.moduleResults(bank, [{ question: first, selected: first.a }, { question: other, selected: (other.a + 1) % 4 }]);
  assert.deepEqual(plain(map.map(entry => [entry.id, entry.correct, entry.total, entry.percent, entry.held])), [['module-1', 1, 1, 100, true], ['module-2', 0, 1, 0, false]]);
  assert.deepEqual(plain(map[1].lessons.map(lesson => [lesson.key, lesson.slug, lesson.missed])), [[bank.modules[1].lessons[0].key, bank.modules[1].lessons[0].slug, 1]]);
});

test('the quiz flow: one question at a time, answer then explanation, then a held / faded map with reviewer and quiz links', async () => {
  const storage = new FakeStorage();
  const page = load({ items: rows([]), globals: { localStorage: storage, __RUST_NOW: '2027-03-04' } });
  await page.api.whenSettled();
  assert.equal(page.byId('start').disabled, false);
  page.byId('length-10').click();
  assert.equal(page.byId('length-10').getAttribute('aria-pressed'), 'true');
  assert.equal(page.byId('length-30').getAttribute('aria-pressed'), 'false');
  page.byId('start').click();
  await page.api.whenSettled();
  const { attempt } = page.api.getState();
  assert.equal(attempt.questions.length, 10);
  assert.equal(page.byId('view-quiz').hidden, false);
  assert.equal(page.byId('view-setup').hidden, true);
  assert.equal(radios(page).length, 4, 'one question at a time, four choices');
  assert.match(page.text('question-heading'), /^Question 1 of 10$/);
  assert.equal(page.document.activeElement, page.byId('question-heading'), 'focus moves to the question heading');
  // Checking with nothing chosen asks for an answer and does not reveal anything.
  page.byId('check').click();
  assert.equal(page.byId('validation').hidden, false);
  assert.equal(page.byId('feedback'), null, 'no feedback before an answer');
  // Wrong answer: marked, correct answer shown with its explanation, choices locked.
  const first = attempt.questions[0];
  radios(page)[(first.a + 1) % 4].click();
  page.byId('check').click();
  const feedback = page.byId('feedback');
  assert.ok(feedback && hasClass(feedback, 'feedback-incorrect'));
  assert.equal(page.document.activeElement, feedback, 'focus moves to the feedback for screen readers');
  assert.ok(feedback.textContent.includes(first.e) && feedback.textContent.includes(first.o[first.a]));
  assert.ok(radios(page).every(input => input.disabled), 'choices lock after checking');
  assert.equal(page.byId('check').hidden, true);
  assert.equal(page.byId('next').hidden, false);
  page.byId('next').click();
  assert.match(page.text('question-heading'), /^Question 2 of 10$/);
  assert.equal(page.byId('feedback'), null);
  // Finish: first three wrong.
  radios(page)[attempt.questions[1].a].click();
  page.byId('check').click();
  page.byId('next').click();
  for (let i = 2; i < 10; i++) {
    const question = attempt.questions[i];
    radios(page)[i < 4 ? (question.a + 1) % 4 : question.a].click();
    page.byId('check').click();
    assert.equal(page.byId('next').textContent, i === 9 ? 'See results' : 'Next question');
    page.byId('next').click();
  }
  assert.equal(page.byId('view-results').hidden, false);
  assert.equal(page.text('score-line'), '7 / 10');
  const mapRows = page.byId('map-body').children;
  assert.equal(mapRows.length, 9, 'every module appears in the map');
  const faded = mapRows.filter(row => row.textContent.includes('Faded'));
  const held = mapRows.filter(row => row.textContent.includes('Held'));
  assert.equal(faded.length + held.length, 9);
  assert.ok(faded.length >= 1);
  assert.equal(page.byId('review-block').hidden, false);
  const reviewLinks = findAll(page.byId('review-list'), node => node.localName === 'a').map(node => node.getAttribute('href'));
  assert.ok(reviewLinks.length >= 2 && reviewLinks.length % 2 === 0);
  for (let i = 0; i < reviewLinks.length; i += 2) {
    const key = reviewLinks[i].match(/^\.\.\/reviewer\/([a-z0-9]+)\/$/)[1];
    const lesson = data.modules.flatMap(module => module.lessons).find(item => item.key === key);
    assert.ok(lesson, `${reviewLinks[i]} names a real lesson`);
    assert.equal(reviewLinks[i + 1], `../${lesson.slug}/`);
  }
  const missed = page.byId('missed-list').children;
  assert.equal(missed.length, 3);
  assert.ok(missed.every((item, i) => item.textContent.includes(attempt.questions[[0, 2, 3][i]].e)), 'missed questions are shown with their explanations');
  // One small record on this device.
  assert.deepEqual(Object.keys(storage.entries()), ['rust-check:history']);
  const saved = JSON.parse(storage.getItem('rust-check:history'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].d, '2027-03-04');
  assert.equal(saved[0].n, 10);
  assert.equal(saved[0].c, 7);
  assert.deepEqual(Object.keys(saved[0].m).sort(), MODULE_IDS);
  assert.ok(storage.getItem('rust-check:history').length < 400, 'a small record');
  // Another check shows the trend.
  page.byId('again').click();
  assert.equal(page.byId('view-setup').hidden, false);
  assert.equal(page.byId('past').hidden, false);
  assert.match(page.byId('past-body').textContent, /2027-03-04/);
  page.byId('forget').click();
  assert.equal(storage.getItem('rust-check:history'), null);
  assert.equal(page.byId('past').hidden, true);
});

test('storage is guarded: broken, corrupted, absent or capped records never stop a check', async () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.equal(script.match(/localStorage/g)?.length, 1, 'device storage is reached in exactly one place');
  assert.match(script, /function deviceStorage\(\) \{\s*try \{\s*var storage = window\.localStorage;/, 'that place is guarded by try/catch');
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const cases = {
    'no storage': {},
    'getter throws': { setup: sandbox => Object.defineProperty(sandbox, 'localStorage', { get() { throw new Error('SecurityError'); } }) },
    'every call throws': { globals: { localStorage: throwing } },
    'corrupted': { globals: { localStorage: new FakeStorage({ 'rust-check:history': '{not json' }) } },
    'wrong shapes': { globals: { localStorage: new FakeStorage({ 'rust-check:history': JSON.stringify([{ d: '<img>', n: 5, c: 1, m: {} }, { d: '2027-01-01', n: 5, c: 9, m: { 'module-1': [1, 2] } }, { d: '2027-01-01', n: 5, c: 1, m: { '<b>': [1, 2] } }, 'x', null, { d: '2027-01-01', n: 5, c: 1, m: { 'module-1': [3, 2] } }]) }) } },
    'object not array': { globals: { localStorage: new FakeStorage({ 'rust-check:history': '{"a":1}' }) } },
  };
  for (const [name, options] of Object.entries(cases)) {
    const page = load({ ...options });
    await page.api.whenSettled();
    page.byId('start').click();
    await page.api.whenSettled();
    playThrough(page, i => i % 2 === 0);
    assert.equal(page.byId('view-results').hidden, false, `${name}: results still shown`);
    assert.equal(page.text('score-line'), '12 / 25', `${name}: score`);
    assert.equal(page.consoleErrors.length, 0, name);
    if (options.globals?.localStorage instanceof FakeStorage) {
      const stored = JSON.parse(options.globals.localStorage.getItem('rust-check:history'));
      assert.equal(stored.length, 1, `${name}: bad records were not kept`);
    }
    if (name === 'every call throws' || name === 'no storage' || name === 'getter throws') assert.match(page.text('saved-note'), /would not keep a record/);
  }
  // Only the most recent twelve checks are kept, and only well-formed entries are read back.
  const old = Array.from({ length: 20 }, (_, i) => ({ d: `2026-12-${String(i + 1).padStart(2, '0')}`, n: 10, c: 5, m: { 'module-1': [1, 2] } }));
  const storage = new FakeStorage({ 'rust-check:history': JSON.stringify(old) });
  const page = load({ globals: { localStorage: storage } });
  await page.api.whenSettled();
  assert.equal(page.api.readHistory().length, 12);
  page.byId('start').click();
  await page.api.whenSettled();
  playThrough(page);
  const stored = JSON.parse(storage.getItem('rust-check:history'));
  assert.equal(stored.length, 12);
  assert.equal(stored.at(-1).c, 25);
  assert.deepEqual(Object.keys(storage.entries()), ['rust-check:history'], 'no other key is ever written');
});

test('a failed question file is explained and the check cannot start', async () => {
  const page = runPage(withEndpoint(html, ''), { fetch: fakeFetch(() => { throw new Error('offline'); }) });
  await page.window.__rust.whenSettled();
  assert.equal(page.document.getElementById('start').disabled, true);
  assert.match(page.document.getElementById('status').textContent, /could not be loaded/);
});

test('accessible structure: labelled controls, live status, one h1, headings in order', () => {
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.match(html, /<p id="status" class="status" role="status" aria-live="polite">/);
  assert.match(html, /<p id="validation" class="validation-message" role="alert" hidden>/);
  assert.match(html, /<fieldset class="control-group" id="length-group">\s*<legend class="control-label">/);
  assert.match(html, /<table id="map-table">\s*<caption>/);
  assert.match(html, /name="viewport" content="width=device-width, initial-scale=1"/);
  assert.match(html, /<h2 class="question-heading" id="question-heading" tabindex="-1">/);
});

test('graded.json: every graded exam, each repeated question once, with an exam page to go to', () => {
  const exams = JSON.parse(readFileSync(join(ROOT, 'data', 'actual-exams.json'), 'utf8')).exams;
  const listed = graded.modules.flatMap(module => module.lessons);
  assert.deepEqual(listed.map(exam => exam.key).sort(), exams.map(exam => exam.key).sort());
  for (const exam of listed) assert.ok(statSync(join(ROOT, exam.slug, 'index.html')).isFile(), exam.slug);
  assert.equal(new Set(graded.questions.map(question => question.q)).size, graded.questions.length);
  assert.equal(new Set(graded.questions.map(question => (question.s + '|' + question.o[question.a]).toLowerCase())).size, graded.questions.length, 'no question is asked twice');
  const source = new Map(exams.flatMap(exam => exam.questions.map(question => [exam.key + '-a-' + String(question.n).padStart(2, '0'), question])));
  for (const question of graded.questions) {
    assert.equal(question.o[question.a], source.get(question.q).key, question.q + ' keeps the exam key');
    assert.equal(question.s, source.get(question.q).stem);
    assert.ok(question.e && listed.some(exam => exam.key === question.l), question.q);
  }
});

test('past exam questions: read only when chosen, even draw, exam links, and compared only with past exam checks', async () => {
  const page = load({ items: rows([{ qid: 'armyops:easy:armyops-e-01', asked: 9, missed: 9 }]), globals: { localStorage: new FakeStorage() } });
  await page.api.whenSettled();
  assert.ok(!page.fetch.calls.some(call => call.url === 'graded.json'), 'not read before it is chosen');
  page.api.start(10, seededRandom(1)); playThrough(page); page.byId('again').click();
  page.byId('source-graded').click();
  assert.equal(page.byId('start').disabled, true, 'the start waits for the exam file');
  await page.api.whenSettled();
  assert.equal(page.byId('source-graded').getAttribute('aria-pressed'), 'true');
  assert.equal(page.byId('source-lessons').getAttribute('aria-pressed'), 'false');
  assert.match(page.text('status'), new RegExp('^25 of ' + graded.questions.length + ' past exam questions|^10 of ' + graded.questions.length));
  for (const minutes of [10, 30, 60]) {
    page.api.start(minutes, seededRandom(minutes));
    const asked = page.api.getState().attempt.questions;
    assert.equal(asked.length, { 10: 10, 30: 25, 60: 45 }[minutes]);
    assert.ok(asked.every(question => /^graded[a-z0-9]+-a-\d+$/.test(question.q)), 'only past exam questions');
    assert.equal(new Set(asked.map(question => question.q)).size, asked.length);
    const groups = new Set(asked.map(question => graded.modules.find(module => module.lessons.some(exam => exam.key === question.l)).id));
    assert.equal(groups.size, graded.modules.length, 'every examined module is represented');
  }
  playThrough(page, () => true);
  assert.doesNotMatch(page.text('score-sub'), /Last time/, 'a lesson check is not its yardstick');
  const links = findAll(page.byId('review-list'), node => node.localName === 'a').map(node => node.getAttribute('href'));
  assert.ok(links.length && links.every(href => /^\.\.\/comprehensive-reviewer\/[a-z0-9-]+\/$/.test(href)), links.join(' '));
  assert.deepEqual(plain(page.api.readHistory().map(entry => entry.s || 'lessons')), ['lessons', 'graded']);
  page.api.start(10, seededRandom(2)); playThrough(page);
  assert.match(page.text('score-sub'), /Last time: 0 of 45/);
  page.byId('again').click();
  assert.match(page.text('past-body'), /45 past exam/);
  page.byId('source-lessons').click();
  await page.api.whenSettled();
  assert.equal(page.fetch.calls.filter(call => call.url === 'questions.json').length, 1, 'a file already read is not read again');
  assert.ok(page.fetch.calls.every(call => ['questions.json', 'graded.json', TEST_ENDPOINT + '?action=items&lesson=all'].includes(call.url)), 'nothing is sent');
});
