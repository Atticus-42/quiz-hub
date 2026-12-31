import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mentorPage, mentorPages, words, MENTOR_PAGE } from '../mentor.mjs';
const root = join(import.meta.dirname, '..', '..');
const read = file => readFileSync(join(root, 'mentor', file), 'utf8');
const index = JSON.parse(read('index.json'));

test('the bot can read every reviewer lesson, How To guide, LOS Radios and the cipher desk', () => {
  const expected = readdirSync(join(root, 'reviewer'), { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'cards').map(d => d.name);
  for (const key of [...expected, 'los-radios', 'codes-ciphers', 'blue-book', 'howto-size-a-half-wave-dipole']) assert.ok(index.pages.some(page => page.key === key), key);
  for (const page of index.pages) {
    const file = JSON.parse(read(page.key + '.json'));
    assert.equal(file.path, page.path);
    assert.ok(file.passages.length > 3 && file.passages.every(p => p.text.length <= 1500), page.key);
    const html = readFileSync(join(root, page.path, 'index.html'), 'utf8');
    for (const { anchor } of file.passages) if (anchor) assert.ok(html.includes(`id="${anchor}"`), page.key + '#' + anchor);
  }
});

test('the Worker read limits hold with room to spare', () => {
  assert.ok(read('index.json').length < 200000);
  for (const page of index.pages) assert.ok(read(page.key + '.json').length < 60000, page.key);
});

test('people, scores, graded exams and unit organization never reach the bot', () => {
  for (const path of ['class/index.html', 'gallery/index.html', 'instructor/index.html', 'comprehensive-reviewer/index.html', 'library/unit-organization/index.html', 'reviewer/cards/index.html', 'index.html']) assert.ok(!MENTOR_PAGE.test(path), path);
  const all = index.pages.map(page => read(page.key + '.json')).join('\n');
  const roster = JSON.parse(readFileSync(join(root, 'data', 'class.json'), 'utf8'));
  const names = JSON.stringify(roster).match(/"name":"([^"]+)"/g).map(n => n.slice(8, -1));
  names.splice(names.indexOf(roster.name), 1); // the class's own name is fine
  assert.ok(names.length > 20);
  for (const name of names) assert.ok(!all.includes(name), 'a class member is named in the bot text');
});

test('two pages can never write the same file', () => {
  const html = '<h1>T</h1><main><p>Some lesson text here.</p></main>';
  assert.throws(() => mentorPages(root, { 'reviewer/demo/index.html': html, 'how-to/demo/index.html': html }), /share a key/);
});

test('page text is plain: no tags, no entities, no page furniture', () => {
  const page = mentorPage('reviewer/x/index.html', '<h1>T &amp; U</h1><main><section id="a"><h2>One</h2><p>Fire &lt; manoeuvre and shock, in a sentence long enough.</p><script>var no=1</script></section></main>');
  assert.equal(page.title, 'T & U');
  assert.deepEqual(page.passages, [{ head: 'One', anchor: 'a', text: 'Fire < manoeuvre and shock, in a sentence long enough.' }]);
  assert.deepEqual(mentorPage('reviewer/x/index.html', '<h1>D</h1><main><h2 id="antenna">Antenna</h2><p>Stop transmitting.</p></main>').passages, [{ head: 'Antenna', anchor: 'antenna', text: 'Stop transmitting.' }]);
  assert.deepEqual(words('The radio, and the RADIO horizon'), ['radio', 'horizon']);
  assert.doesNotMatch(read('armor.json'), /Your marks stay on this device|<\/?(?:p|div|a|span)\b|&(?:amp|nbsp|middot);/);
});
