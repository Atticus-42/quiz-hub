// The support page sends money to one person, so its InstaPay code and Ko-fi address are pinned here: a changed one fails
// until a person checks it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const read = path => readFileSync(join(root, path), 'utf8');

test('the InstaPay code is the image that was checked', () => {
  assert.equal(createHash('sha256').update(readFileSync(join(root, 'assets', 'support-qr.png'))).digest('hex'), '3d1dceb8adce15722b007af071a37ee4d8523b24890c6f37c029dff94406b0bd');
});

test('the support page shows the code, how to use it on one phone, and one Ko-fi link, with no name or number', () => {
  const html = read('support/index.html');
  const main = html.match(/<main[\s\S]*?<\/main>/)[0];
  assert.deepEqual([...main.matchAll(/\b(?:href|src|action)="([^"]*)"/g)].map(match => match[1]), ['../assets/support-qr.png', '../assets/support-qr.png', 'https://ko-fi.com/atticus2022']);
  assert.match(main, /<img src="\.\.\/assets\/support-qr\.png" width="486" height="486" alt="InstaPay QR code/);
  assert.match(main, /download="support-qr\.png">Save the QR picture</);
  assert.match(main, /free and stays free/);
  assert.doesNotMatch(main, /intoy|\beric\b|<script|<iframe|\+63|\b09\d{2}/i);
  assert.doesNotMatch(html, /class="support-link"/, 'it does not link to itself');
});

test('app pages give the support link a section, other pages one line, and only the support page leaves the site', () => {
  for (const [path, open] of [['los-radios/index.html', true], ['codes-ciphers/index.html', true], ['index.html', false], ['how-to/index.html', false], ['library/index.html', false], ['reviewer/tlp/index.html', false], ['module-3-exam/index.html', false], ['class/index.html', false]]) {
    const html = read(path);
    const up = '../'.repeat(path.split('/').length - 1);
    assert.equal(html.split('class="support-link" href="' + up + 'support/"').length, 2, path + ' links once');
    assert.match(html, open ? /<section class="support is-open"/ : /<p class="support">/, path);
    assert.doesNotMatch(html, /ko-fi\.com|support-qr/, path);
  }
});
