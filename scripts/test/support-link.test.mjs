// The thank-you link sends money to one account, so its address is pinned here: a changed one fails until a person checks it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const LINK = '<a class="support-link" href="https://buymeacoffee.com/jan2nt0y99a" target="_blank" rel="noopener noreferrer">Buy me a coffee</a>';

test('app pages give the thank-you link a section, other pages one line, with no name, QR or outside script', () => {
  for (const [path, open] of [['los-radios/index.html', true], ['codes-ciphers/index.html', true], ['index.html', false], ['how-to/index.html', false], ['library/index.html', false], ['reviewer/tlp/index.html', false], ['module-3-exam/index.html', false], ['class/index.html', false]]) {
    const html = readFileSync(join(root, path), 'utf8');
    assert.equal(html.split('buymeacoffee').length, 2, path + ' links once');
    const block = html.match(open ? /<section class="support is-open"[\s\S]*?<\/section>/ : /<p class="support">[\s\S]*?<\/p>/);
    assert.ok(block && block[0].includes(LINK), path);
    assert.doesNotMatch(block[0], /intoy|\beric\b|<img|<script|\+63/i, path);
    if (open) assert.match(block[0], /Entirely optional\. Everything here stays free\./, path);
  }
});

test('the old payment QR is gone', () => {
  assert.ok(!existsSync(join(root, 'assets', 'support-qr.png')));
  for (const name of readdirSync(root)) if (existsSync(join(root, name, 'index.html'))) assert.doesNotMatch(readFileSync(join(root, name, 'index.html'), 'utf8'), /support-qr|QR Ph/, name);
});
