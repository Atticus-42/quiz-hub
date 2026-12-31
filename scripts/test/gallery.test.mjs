import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { galleryMonths } from '../build.mjs';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const read = path => readFileSync(join(root, path), 'utf8');
const data = JSON.parse(read('data/gallery.json'));
const html = read('gallery/index.html');
const ordered = galleryMonths(data.photos).flatMap(month => month.photos);
const file = src => join(root, src.split('?')[0]);

test('gallery data lists photos with files, alt, caption and real sizes', () => {
  assert.ok(data.photos.length >= 3);
  const ids = new Set();
  for (const photo of data.photos.filter(item => item.type !== 'video')) {
    assert.ok(!ids.has(photo.id), photo.id + ' is unique'); ids.add(photo.id);
    for (const key of ['src800', 'src1600']) assert.ok(existsSync(file(photo[key])), `${photo.id}: ${photo[key]} exists`);
    assert.ok(photo.alt.trim() && photo.caption.trim(), photo.id + ' alt and caption');
    assert.ok(Number.isInteger(photo.width) && Number.isInteger(photo.height) && photo.width > 0 && photo.height > 0, photo.id + ' size');
    const jpg = readFileSync(file(photo.src1600));
    let i = 2, size;
    while (i < jpg.length) { const m = jpg[i + 1]; if (m >= 0xc0 && m <= 0xc2) { size = [jpg.readUInt16BE(i + 7), jpg.readUInt16BE(i + 5)]; break; } i += 2 + jpg.readUInt16BE(i + 2); }
    assert.deepEqual(size, [photo.width, photo.height], photo.id + ' recorded size matches the 1600 file');
    assert.ok(!jpg.includes(Buffer.from('Exif\0\0')), photo.id + ' has no EXIF/GPS metadata');
  }
  const first = data.photos.map(photo => photo.id);
  assert.deepEqual(first.slice(0, 3), ['krav-maga', 'pft-1', 'class-photo']);
});

test('gallery page renders every photo as a lazy, sized, srcset image linking to the 1600 file', () => {
  const photos = ordered.filter(item => item.type !== 'video');
  const imgs = [...html.matchAll(/<a class="gallery-open" href="([^"]+)"[^>]*>\s*<img ([^>]+)>/g)];
  assert.equal(imgs.length, photos.length);
  imgs.forEach(([, href, attrs], index) => {
    const photo = photos[index];
    assert.equal(href, '../' + photo.src1600);
    assert.match(attrs, /srcset="[^"]+ 800w, [^"]+ 1600w"/);
    assert.match(attrs, new RegExp(`width="${photo.width}" height="${photo.height}"`));
    assert.match(attrs, /loading="lazy"/);
    assert.match(attrs, /sizes="/);
    assert.match(attrs, /alt="[^"]+"/);
  });
  assert.match(html, /<h1[^>]*>Gallery<\/h1>/);
  assert.match(html, /<title>Gallery/);
  assert.match(html, /property="og:url" content="https:\/\/atticus-42\.github\.io\/quiz-hub\/gallery\/"/);
  assert.match(html, /<dialog class="lightbox"/);
  assert.match(html, /id="lightbox-prev"[^>]*>‹ Previous</, 'the viewer moves to the previous photo');
  assert.match(html, /id="lightbox-next"[^>]*>Next ›</, 'and to the next one');
  assert.match(html, /ArrowLeft[\s\S]*ArrowRight[\s\S]*pointerup/, 'arrow keys and a swipe work too');
});

test('gallery videos are listed with files, posters and muted inline controls', () => {
  const videos = ordered.filter(item => item.type === 'video');
  assert.ok(videos.length >= 1);
  const tags = [...html.matchAll(/<video ([^>]+)>/g)];
  assert.equal(tags.length, videos.length);
  videos.forEach((video, index) => {
    assert.ok(existsSync(file(video.src)), video.id + ': ' + video.src + ' exists');
    assert.ok(existsSync(file(video.poster)), video.id + ': ' + video.poster + ' exists');
    assert.ok(video.alt.trim() && video.caption.trim(), video.id + ' alt and caption');
    assert.ok(Number.isInteger(video.width) && Number.isInteger(video.height), video.id + ' size');
    assert.ok(readFileSync(file(video.src)).length < 20 * 1024 * 1024, video.id + ' is under 20 MB');
    const attrs = tags[index][1];
    assert.match(attrs, /(?:^| )controls(?: |$)/);
    assert.match(attrs, /preload="none"/);
    assert.match(attrs, /(?:^| )playsinline(?: |$)/);
    assert.ok(attrs.includes(`poster="../${video.poster}"`), video.id + ' poster attribute');
    if (video.loop) assert.match(attrs, /(?:^| )loop(?: |$)/);
    assert.match(attrs, /(?:^| )muted(?: |$)/);
    assert.ok(html.includes(`<source src="../${video.src}" type="video/mp4">`), video.id + ' source');
  });
});

test('Gallery is in the main navigation, the site index and the quick finder; the class page links to it', () => {
  for (const path of ['index.html', 'reviewer/index.html', 'library/index.html', 'how-to/index.html', 'los-radios/index.html', 'codes-ciphers/index.html', 'class/index.html']) {
    const page = read(path);
    assert.match(page, /<a href="(?:\.\.\/)*gallery\/">(?:<span>)?Gallery|href="(?:\.\.\/)*gallery\/"[^>]*>Gallery/, path + ' links to the Gallery');
  }
  assert.match(read('index.html'), /<a href="gallery\/">Gallery<\/a>/);
  assert.match(read('index.html'), /"u":"gallery\/"/);
  assert.match(read('class/index.html'), /<a href="\.\.\/gallery\/">See the Gallery/);
  assert.ok(!read('class/index.html').includes('class-gallery'));
  assert.match(read('class/index.html'), /id="pft-1"/);
});

test('no stray originals: gallery assets are only processed jpg pairs, mp4 videos and posters', () => {
  const files = readdirSync(join(root, 'assets', 'gallery'));
  assert.ok(files.every(name => /-(800|1600)\.jpg$|-poster\.jpg$|\.mp4$/.test(name)), files.join(', '));
});

test('the gallery displays full photo frames at thumbnail size', () => {
  const valid = /^(\d{1,3}(?:\.\d)?)% (\d{1,3}(?:\.\d)?)%$/;
  for (const item of data.photos) {
    const m = valid.exec(item.focus || '');
    assert.ok(m && Number(m[1]) <= 100 && Number(m[2]) <= 100, `${item.id}: focus "${item.focus}" must be "X% Y%" within 0-100`);
  }
  assert.match(html, /\.gallery-open img \{[^}]*width: 100%; height: auto;[^}]*object-fit: contain/);
});

test('the gallery keeps one stable order: by date under month headings, undated last, nothing dropped', () => {
  const months = galleryMonths(data.photos);
  assert.deepEqual(months.map(month => month.title), ['September 2026', 'October 2026', 'November 2026', 'Undated', 'Paying respects']);
  assert.deepEqual([...ordered].map(item => item.id).sort(), data.photos.map(item => item.id).sort());
  const dates = months.filter(month => /^\d/.test(month.id)).flatMap(month => month.photos).map(item => item.id.slice(0, 8));
  assert.deepEqual(dates, [...dates].sort());
  assert.deepEqual([...html.matchAll(/<h2 id="month-[^"]+">([^<]+) <small>/g)].map(match => match[1]), months.map(month => month.title));
  assert.doesNotMatch(html, /Math\.random/, 'no shuffle');
});

test('gallery videos play only when tapped, and captions do not repeat the class name', () => {
  const script = html.slice(html.indexOf('var grid = document.getElementById'), html.indexOf('</script>', html.indexOf('var grid = document.getElementById')));
  assert.doesNotMatch(script, /IntersectionObserver|\.play\(/);
  assert.doesNotMatch(html, /<figcaption>SOAC 52 - 2026 · /);
  assert.match(html, /@media screen \{ \.gallery-grid:not\(\.gallery-videos, \.memory-grid\) figcaption \{[^}]*opacity: 0/, 'wall captions wait for hover or focus on screen only, never in print');
  assert.match(html, /\.gallery-open:focus-visible \+ figcaption \{ opacity: 1/, 'and the keyboard shows them too');
});

test('the wall keeps each photograph\'s own shape, and the month links reach their sections', () => {
  const ratios = [...html.matchAll(/<li class="gallery-item" style="--r: ([\d.]+)">/g)].map(match => Number(match[1]));
  assert.equal(ratios.length, ordered.length);
  const shown = [...html.matchAll(/id="photo-([a-z0-9-]+)"/g)].map(match => match[1]);
  shown.forEach((id, index) => { const photo = data.photos.find(item => item.id === id); assert.ok(Math.abs(ratios[index] - photo.width / photo.height) < 0.001, id); });
  assert.match(html, /\.gallery-item \{ flex: var\(--r\) 1 calc\(var\(--r\) \* var\(--row\)\)/);
  const links = [...html.match(/<nav class="when"[^>]*>(.*?)<\/nav>/)[1].matchAll(/<a href="#([^"]+)">([^<]+)<\/a>/g)];
  assert.deepEqual(links.map(match => match[2]), ['September', 'October', 'November', 'Undated', 'Paying respects']);
  for (const [, id] of links) assert.ok(html.includes(`id="${id}" aria-labelledby`), id);
});

test('the wake photographs sit apart from the wall and the viewer never runs into them', () => {
  const memory = data.photos.filter(photo => photo.section === 'in-memory').map(photo => photo.id);
  assert.deepEqual(memory.sort(), ['20261004-respects', '20261004-respects-2']);
  const section = html.slice(html.indexOf('id="in-memory"'), html.indexOf('</section>', html.indexOf('id="in-memory"')));
  for (const id of memory) { assert.ok(section.includes('id="photo-' + id + '"'), id); assert.equal(html.split('id="photo-' + id + '"').length, 2, id + ' appears once'); }
  assert.match(html, /photos = memory\.indexOf\(link\) < 0 \? wall : memory;/);
});

test('captions say what the picture shows: dated ones agree with their day, and bare labels are gone', () => {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const { photos } = JSON.parse(readFileSync(join(root, 'data', 'gallery.json'), 'utf8'));
  for (const photo of photos) {
    const day = photo.date || (/^(\d{4})(\d{2})(\d{2})-/.exec(photo.id) || []).slice(1).join('-');
    const printed = /^SOAC 52 - 2026 · (?:(\d{2}) ([A-Z]{3}) (\d{4}) · )?(.+)$/.exec(photo.caption);
    assert.ok(printed, photo.id);
    assert.equal(printed[1] ? `${printed[3]}-${String(months.indexOf(printed[2]) + 1).padStart(2, '0')}-${printed[1]}` : '', day, photo.id + ' date');
    if (photo.section !== 'in-memory') assert.notEqual(printed[4], printed[4].toUpperCase(), photo.id + ' needs a real caption');
    if (/^edited /i.test(photo.alt)) assert.match(printed[4], /\(edited(?: clip)?\)$/, photo.id + ' is labelled as edited');
  }
});

