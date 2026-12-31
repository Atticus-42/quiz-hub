// The sixty-second cards (reviewer/cards/index.html): one card per reviewer lesson, answer first, every link
// resolves to a built page, and the print CSS gives one A4 page per card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutSupport } from './harness.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT } from '../build.mjs';
import { loadReviewerFocus } from '../reviewer-focus.mjs';

const html = readFileSync(join(ROOT, 'reviewer', 'cards', 'index.html'), 'utf8');
const index = readFileSync(join(ROOT, 'reviewer', 'index.html'), 'utf8');
const focus = loadReviewerFocus(ROOT);
const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const plain = text => text.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|#39);/g, m => entities[m]).replace(/\s+/g, ' ').trim();
const cards = [...html.matchAll(/<article class="sixty-card" id="card-([a-z0-9-]+)"[\s\S]*?<\/article>/g)].map(m => ({ key: m[1], html: m[0], text: plain(m[0]) }));
// Reviewer order = the order the reviewer index lists the lessons.
const reviewerOrder = [...index.matchAll(/<li class="reviewer-card">[\s\S]*?<a href="([a-z0-9-]+)\/">/g)].map(m => m[1]);

test('one card per reviewer-focus lesson, in reviewer order', () => {
  assert.equal(Object.keys(focus).length, reviewerOrder.length);
  assert.deepEqual(cards.map(card => card.key), reviewerOrder);
  assert.deepEqual([...cards.map(card => card.key)].sort(), Object.keys(focus).sort());
  assert.equal(new Set(cards.map(card => card.key)).size, cards.length, 'no duplicate cards');
});

test('each card shows the takeaway, every key point answer, the memory cue and the last check', () => {
  for (const card of cards) {
    const item = focus[card.key];
    assert.ok(card.text.includes(plain(item.takeaway)), card.key + ' takeaway');
    assert.ok(card.html.indexOf('card-takeaway') < card.html.indexOf('card-points'), card.key + ' lead sentence comes first');
    for (const point of item.keyPoints) {
      assert.ok(card.text.includes(plain(point.label)), card.key + ' label: ' + point.label);
      assert.ok(card.text.includes(plain(point.answer)), card.key + ' answer: ' + point.label);
      assert.ok(!card.text.includes(plain(point.why)), card.key + ' leaves out why');
    }
    assert.ok(card.text.includes(plain(item.memoryCue)), card.key + ' memory cue');
    for (const check of item.lastCheck) assert.ok(card.text.includes(plain(check)), card.key + ' last check');
    for (const dropped of [...item.distinctions.map(d => d.difference), ...item.examAngles.map(q => q.question)]) {
      assert.ok(!card.text.includes(plain(dropped)), card.key + ' leaves out distinctions and exam angles');
    }
    assert.match(card.html, /<h2 id="card-title-[^"]+">[^<]+<\/h2>/, card.key + ' title');
    assert.ok(card.html.includes('data-print-card'), card.key + ' has a print button');
  }
});

test('every card links to its reviewer page and its quiz page, and both are built', () => {
  const pageDir = join(ROOT, 'reviewer', 'cards');
  for (const card of cards) {
    const hrefs = Object.fromEntries([...card.html.matchAll(/<a href="([^"]+)">(Full reviewer|Take the quiz)<\/a>/g)].map(m => [m[2], m[1]]));
    assert.deepEqual(Object.keys(hrefs).sort(), ['Full reviewer', 'Take the quiz'], card.key + ' links');
    assert.equal(hrefs['Full reviewer'], '../' + card.key + '/');
    for (const href of Object.values(hrefs)) assert.ok(existsSync(join(resolve(pageDir, href), 'index.html')), card.key + ' link does not resolve: ' + href);
    // The quiz link is the one the reviewer page itself uses for the lesson's exam.
    const reviewer = readFileSync(join(ROOT, 'reviewer', card.key, 'index.html'), 'utf8');
    assert.ok(reviewer.includes('href="' + hrefs['Take the quiz'] + '"'), card.key + ' quiz link matches the reviewer page');
  }
});

test('the jump index links to every card, grouped by module', () => {
  const nav = html.match(/<nav class="cards-jump"[\s\S]*?<\/nav>/)[0];
  for (const card of cards) assert.ok(nav.includes('href="#card-' + card.key + '"'), card.key + ' in the jump index');
  assert.ok((nav.match(/<strong>/g) || []).length >= 2, 'grouped by module');
  assert.match(html, /Each card is one lesson’s essentials, answer first\. About a minute each; each prints on one A4 page\./);
  assert.ok(html.includes('data-print-all'));
});

test('the reviewer index links to the cards page', () => {
  assert.match(index, /<a href="cards\/">Sixty-second cards: every lesson on one page each/);
  assert.ok(index.indexOf('href="cards/"') < index.indexOf('<li class="reviewer-card">'), 'link sits above the lesson list');
});

test('print CSS: A4 page, one card per page, print-one hides the other cards', () => {
  assert.match(html, /@page\s*\{\s*size:\s*A4;\s*margin:\s*14mm/);
  assert.match(html, /\.sixty-card\s*\{[^}]*break-before:\s*page/);
  assert.match(html, /\.sixty-card\s*\{[^}]*break-inside:\s*avoid/);
  assert.match(html, /html\.print-one \.sixty-card\s*\{\s*display:none !important/);
  assert.match(html, /html\.print-one \.sixty-card\.print-target\s*\{\s*display:block !important/);
  for (const chrome of ['.site-tabs', '.bb-music', '.identity-ribbon', '.domain-seal']) assert.ok(/@media print\s*\{[\s\S]*$/.exec(html)[0].includes(chrome), chrome + ' hidden in print');
  // The buttons add the class to <html>, call print, and clear it afterwards.
  assert.match(html, /classList\.add\('print-one'\)/);
  assert.match(html, /window\.print\(\)/);
  assert.match(html, /addEventListener\('afterprint',clear\)/);
});

test('no external URLs and no network calls', () => {
  // The site-wide share metadata (og tags) names the public address; nothing else may.
  const body = withoutSupport(html).replace(/<meta\b[^>]*>/g, '');
  assert.deepEqual([...body.matchAll(/(?:https?:)?\/\/[^\s"'<>)]+/g)].map(m => m[0]).filter(url => !/^\/\/$/.test(url)), []);
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sendBeacon/.test(html.slice(html.indexOf('<main'))), 'page script makes no requests and keeps no storage');
});

test('the built reviewer folders all have a card (no lesson folder is missing)', () => {
  const folders = readdirSync(join(ROOT, 'reviewer'), { withFileTypes: true }).filter(entry => entry.isDirectory() && entry.name !== 'cards').map(entry => entry.name).sort();
  assert.deepEqual(folders, cards.map(card => card.key).sort());
});
