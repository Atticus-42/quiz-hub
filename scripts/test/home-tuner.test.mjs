// The home page dial (three stations) and the traces in the module index.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const tuner = html.match(/<section class="tuner night" id="ways"[\s\S]*?<\/section>/)[0];
const hub = JSON.parse(html.match(/id="hub-data">([\s\S]*?)<\/script>/)[1]);

test('three stations, each with a word, one main link and real destinations, readable without JavaScript', () => {
  const stations = tuner.match(/<li class="station[\s\S]*?<\/li>/g);
  assert.deepEqual(stations.map(s => s.match(/<h3[^>]*><span[^>]*>([^<]+)/)[1]), ['Study', 'Refresh', 'Remember']);
  for (const station of stations) {
    const links = [...station.matchAll(/href="([^"#?]*)(#[^"]*)?/g)];
    assert.equal(links.length, 3);
    for (const [, path, hash] of links) {
      if (path) assert.ok(existsSync(join(root, path, 'index.html')), `${path} exists`);
      else assert.ok(html.includes(`id="${hash.slice(1)}"`), `${hash} exists`);
    }
  }
  assert.match(html, /\.tuner:not\(\.is-live\) \.station \{[^}]*visibility: visible/);
  assert.match(html, /\.tuner:not\(\.is-live\) \.dial, [^{]*\{ display: none; \}/);
});

test('the dial works by keyboard and screen reader: one station a step, and one button for each', () => {
  assert.match(tuner, /<input type="range" min="0" max="2" step="1" value="0" aria-label="Tuning dial" aria-valuetext="Study, station 1 of 3">/);
  assert.equal((tuner.match(/<button type="button" aria-pressed="(?:true|false)">/g) || []).length, 3);
  assert.equal((tuner.match(/aria-pressed="true"/g) || []).length, 1);
  assert.equal((tuner.match(/<canvas[^>]*aria-hidden="true"/g) || []).length, 2, 'both drawings are decoration');
});

test('one picture at a time is shown and announced, and each is described', () => {
  const pictures = tuner.match(/<img[^>]*>/g);
  assert.equal(pictures.length, 3);
  assert.equal(pictures.filter(p => /class="is-on"/.test(p)).length, 1);
  for (const picture of pictures) {
    assert.match(picture, /alt="[^"]{20,}"/);
    assert.ok(existsSync(join(root, picture.match(/src="([^"?]+)/)[1])));
  }
  assert.match(html, /\.tuner-screen img \{ visibility: hidden; \}/);
});

test('motion is held back when the visitor asks for less', () => {
  const script = html.match(/<script data-hub="tuner">([\s\S]*?)<\/script>/)[1];
  assert.match(script, /prefers-reduced-motion: reduce/);
  assert.match(script, /var lost = still\.matches \? 0 : off;/);
  assert.match(script, /if \(still\.matches\) \{ show\(to\); return; \}/);
});

test('the module index draws one peak for every exam, taller for a larger question bank', () => {
  const height = path => Math.max(...[...path.matchAll(/v-([\d.]+)/g)].map(m => Number(m[1])));
  const size = exam => exam.b ? exam.b.reduce((a, b) => a + b, 0) : exam.pool.reduce((sum, key) => sum + size(hub.exams.find(e => e.k === key)), 0);
  const peaks = new Map([...html.matchAll(/<g data-trace="([a-z0-9]+)"><path d="([^"]+)"/g)].map(m => [m[1], height(m[2])]));
  assert.deepEqual([...peaks.keys()].sort(), hub.exams.map(e => e.k).sort());
  for (const a of hub.exams) for (const b of hub.exams) if (size(a) > size(b) * 1.6) assert.ok(peaks.get(a.k) > peaks.get(b.k), `${a.k} stands above ${b.k}`);
});

test('module exams are not counted as lessons', () => {
  const meta = id => html.match(new RegExp(`id="pick-meta-${id}">([^<]+)`))[1];
  assert.equal(meta('module-5'), '4 lessons + Module 5 Exam');
  assert.equal(meta('module-7'), '4 lessons + Module 7 Exam');
  for (const module of hub.modules) {
    const exams = hub.exams.filter(e => e.m === module.id), lessons = exams.filter(e => !/ Exam$/.test(e.t));
    assert.match(meta(module.id), new RegExp(`^${lessons.length} lessons?(?: \\+|$)`), module.id);
  }
});

test('a page scroll or pinch that starts on the dial does not change the station', () => {
  const script = html.match(/<script data-hub="tuner">([\s\S]*?)<\/script>/)[1];
  assert.match(html, /\.dial-band \{[^}]*touch-action: pan-y pinch-zoom;/);
  assert.match(script, /if \(e\.pointerType !== 'touch'\) \{ e\.preventDefault\(\); follow\(e\); \}/, 'a finger waits for a direction');
  assert.match(script, /'pointercancel', function \(e\) \{[^\n]*pick\(back\)/, 'a cancelled gesture goes back to the station before it');
});

test('the picture takes its own room on every screen, so the words cannot slide up over faces on short ones', () => {
  assert.match(html, /\.tuner-screen \{ position: relative; z-index: -1; height: max\(38vw, 100vh - 21rem\);/);
  assert.match(html, /\.stations \{ display: grid; margin: -5rem 0 0;/);
});
