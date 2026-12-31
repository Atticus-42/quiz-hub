// library/blue-book/: the 2008 student regulations as a rule lookup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadBlueBook } from '../blue-book.mjs';

const root = join(import.meta.dirname, '..', '..');
const html = readFileSync(join(root, 'library', 'blue-book', 'index.html'), 'utf8');
const data = loadBlueBook(root);
const rule = (section, topic) => data.sections.find(s => s.id === section).rows.find(row => row[0] === topic)[1];

test('every rule is on the page without a script, with its page number and a jump link to its section', () => {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>/g, '');
  for (const section of data.sections) {
    assert.ok(main.includes(`<a href="#${section.id}">`) && main.includes(` id="${section.id}"`), section.id);
    for (const [topic, , page] of section.rows) assert.ok(main.includes(`<dt>${topic}</dt>`) && main.includes(`p. ${page}</span>`), topic);
  }
});

test('the reader is told first that this is an old edition', () => {
  const note = html.indexOf('These are the 2008 rules');
  assert.ok(note > 0 && note < html.indexOf('<nav class="bb-nav"'));
  assert.match(html, /Ask the school for the rules in force/);
});

test('the numbers match the handbook', () => {
  assert.match(rule('passing', 'Passing mark'), /average of 70%.*70% in every critical/);
  assert.match(rule('passing', 'Points'), /1,000 in all: 850 academic and 150 non-academic. Conduct is 50, aptitude 30 and the physical fitness test 70/);
  assert.match(rule('exams', 'Reclama'), /within 24 hours.*48 more hours.*within 72 hours/);
  assert.equal(12 * 10 * 0.3, 36);
  assert.equal((100 - 24 * 30 / (14 * 10 * 0.3)).toFixed(2), '82.86');
  assert.match(rule('conduct', 'How many you can have'), /120 merits, so the limit is 36 demerits/);
  assert.match(rule('conduct', 'Your conduct grade'), /82\.86%/);
  assert.deepEqual(data.sections.find(s => s.id === 'conduct').table.rows.map(row => [row[2], row[3]]), [['Return to unit', 'Discharge'], ['10 demerits', 'The full limit'], ['5 demerits', '10 demerits'], ['1 demerit', '5 demerits']]);
});

test('a rule without a page number stops the build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'blue-book-'));
  try {
    mkdirSync(join(dir, 'data'));
    const write = row => writeFileSync(join(dir, 'data', 'blue-book.json'), JSON.stringify({ title: 'T', edition: '2008', sections: [{ id: 'a', title: 'A', rows: [row] }] }));
    write(['Topic', 'Rule', '4-3']);
    assert.doesNotThrow(() => loadBlueBook(dir));
    for (const row of [['Topic', 'Rule'], ['Topic', 'Rule', ''], ['Topic', 'Rule', 'page 4'], ['', 'Rule', '4-3']]) { write(row); assert.throws(() => loadBlueBook(dir), /blue-book\.json/); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
