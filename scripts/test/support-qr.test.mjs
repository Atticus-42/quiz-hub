// The thank-you QR sends money to one account, so its image is pinned: a changed file fails here until a person checks it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const page = path => readFileSync(join(root, path), 'utf8');
const block = html => html.match(/<(section|details) class="support[^"]*"[\s\S]*?<\/\1>/g) || [];

test('the thank-you QR is the image that was checked', () => {
  assert.equal(createHash('sha256').update(readFileSync(join(root, 'assets', 'support-qr.png'))).digest('hex'), '3d1dceb8adce15722b007af071a37ee4d8523b24890c6f37c029dff94406b0bd');
});

test('app pages show it open, other pages fold it, and no page names a person', () => {
  for (const [path, tag] of [['los-radios/index.html', 'section'], ['codes-ciphers/index.html', 'section'], ['index.html', 'details'], ['how-to/index.html', 'details'], ['library/index.html', 'details'], ['reviewer/tlp/index.html', 'details'], ['module-3-exam/index.html', 'details']]) {
    const found = block(page(path));
    assert.equal(found.length, 1, path);
    assert.ok(found[0].startsWith('<' + tag), path);
    assert.match(found[0], /width="486" height="486" alt="QR code/);
    assert.match(found[0], /download="thank-you-qr\.png">Save the QR</);
    const up = '../'.repeat(path.split('/').length - 1);
    assert.deepEqual([...found[0].matchAll(/\b(?:href|src|action)="([^"]*)"/g)].map(match => match[1]), [up + 'assets/support-qr.png', up + 'assets/support-qr.png'], path + ': nothing but the checked image');
    assert.match(found[0], /Entirely optional\. Everything here stays free\./);
    assert.doesNotMatch(found[0], /intoy|\beric\b|\*|\+63|\d{4}/i, path);
  }
});
