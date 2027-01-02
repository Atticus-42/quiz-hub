import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';

const script = readFileSync(new URL('../../assets/identity.js', import.meta.url), 'utf8');
const catalogue = JSON.parse(readFileSync(new URL('../../assets/crests/catalogue.json', import.meta.url), 'utf8'));
const memory = new Map();
function visit({ blocked = false, fail = false } = {}) {
  const images = [{ src: 'original.png', alt: 'Crest', dataset: {} }, { src: 'original.png', alt: '', dataset: {} }];
  const labels = [{}];
  const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) };
  const context = { URL, Math, sessionStorage: storage, Image: class {
    set src(url) { this.url = url; if (!fail) this.onload(); }
    get src() { return this.url; }
  }, document: { getElementById: () => null, currentScript: { src: 'https://example.test/quiz-hub/assets/identity.js' }, querySelectorAll: selector => selector === '[data-crest-label]' ? labels : images } };
  if (blocked) Object.defineProperty(context, 'sessionStorage', { get() { throw Error('disabled'); } });
  vm.runInNewContext(script, context);
  return { images, labels };
}
test('all 13 source editions exist, including original', () => {
  assert.equal(catalogue.length, 13);
  assert.ok(catalogue.some(item => item.file === 'colored.png'));
  for (const item of catalogue) assert.ok(existsSync(new URL('../../assets/crests/' + item.file, import.meta.url)));
});
test('all editions appear once per deck, with no consecutive repeat between decks', () => {
  let previous;
  for (let deck = 0; deck < 3; deck++) {
    const seen = new Set();
    for (let i = 0; i < 13; i++) {
      const { images } = visit();
      const edition = images[0].dataset.crestEdition;
      assert.notEqual(edition, previous);
      assert.equal(images[0].src, images[1].src);
      assert.equal(images[1].alt, '');
      assert.ok(images[0].src.startsWith('https://example.test/quiz-hub/assets/crests/'));
      seen.add(edition); previous = edition;
    }
    assert.equal(seen.size, 13);
  }
});
test('blocked or corrupted storage still displays a crest', () => {
  assert.ok(visit({ blocked: true }).images[0].dataset.crestEdition);
  memory.set('quiz-hub:crest-deck:v1', '{broken');
  assert.ok(visit().images[0].dataset.crestEdition);
});
test('failed image preserves original and does not advance the deck', () => {
  const before = memory.get('quiz-hub:crest-deck:v1');
  assert.equal(visit({ fail: true }).images[0].src, 'original.png');
  assert.equal(memory.get('quiz-hub:crest-deck:v1'), before);
});

test('class playlist: Spotify loads only when opened, shuffle is the default and the track list is complete', () => {
  const launcher = script.slice(script.indexOf('/* Class playlist'));
  const urls = [...script.matchAll(/https?:\/\/[^\s'"]+/g)].map(match => match[0]);
  assert.deepEqual([...new Set(urls)], ['https://open.spotify.com/embed/iframe-api/v1']);
  assert.ok(launcher.indexOf('document.head.appendChild(script)') > launcher.indexOf('const api = () =>'), 'the Spotify script is added only inside api()');
  assert.match(launcher, /if \(open\) start\(\);/, 'the player starts only when the visitor opens it');
  assert.match(launcher, /let shuffle = read\('localStorage', prefKey\) !== 'off';/, 'shuffle is on unless the visitor turned it off');
  assert.match(launcher, /const stop = \(\) => \{\s*run\+\+;/, 'stopping cancels a player that is still loading');
  assert.match(launcher, /if \(mine !== run\) \{ c\.destroy\(\); return; \}/);
  assert.match(launcher, /setTimeout\(unavailable, 10000\)/);
  assert.match(launcher, /class\/index\.html#playlist-tracks/);
  assert.match(launcher, /addListener\('ready',[\s\S]*?classList\.add\('is-loaded'\)/);
  const list = JSON.parse(readFileSync(new URL('../../assets/playlist.json', import.meta.url), 'utf8'));
  assert.equal(list.playlist, '6qFNGPhnQVge6pWv8zaKY8');
  assert.equal(list.tracks.length, 447);
  assert.equal(new Set(list.tracks).size, list.tracks.length, 'no track is listed twice');
  assert.ok(list.tracks.every(id => /^[A-Za-z0-9]{22}$/.test(id)), 'every entry is a Spotify track id');
  const popout = readFileSync(new URL('../../assets/playlist.html', import.meta.url), 'utf8');
  assert.match(popout, /<body data-playlist-popout>/);
  assert.doesNotMatch(popout, /https?:/, 'the pop-out page itself loads nothing from outside the site');
});

test('class playlist snapshot: every song name is kept on the class page, in playlist order', async () => {
  const { loadPlaylistTracks, renderPlaylistTracks } = await import('../build.mjs');
  const data = loadPlaylistTracks();
  const ids = JSON.parse(readFileSync(new URL('../../assets/playlist.json', import.meta.url), 'utf8')).tracks;
  assert.deepEqual(data.tracks.map(track => track.id), ids, 'the snapshot follows assets/playlist.json exactly');
  const html = renderPlaylistTracks(data);
  assert.equal((html.match(/<li>/g) || []).length, ids.length);
  assert.match(html, /<summary>All 447 songs<\/summary>/);
  assert.match(html, /copied from Spotify on 10 December 2026/);
  assert.match(html, /Strawberries &amp; Cigarettes/, 'song names are escaped');
  assert.doesNotMatch(html, /<(?:script|iframe|img)\b|https?:/, 'the list loads and links nothing outside the site');
  const page = readFileSync(new URL('../../class/index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('id="playlist-tracks"') && page.indexOf('id="playlist-heading"') < page.indexOf('id="pft-1"'), 'the built class page shows the list before the PT figure');
});
