// What MAJ WINTERS (the Telegram Worker) knows: plain text taken from the published study pages, so the bot always
// matches the site. mentor/index.json lists the pages and which words they use; mentor/<key>.json holds the text.
// Deliberately left out: the class roster, the gallery, scores, the graded-exam questions and Unit Organization.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CHUNK = 1500;
export const MENTOR_PAGE = /^(?:reviewer\/(?!cards\/)[a-z0-9]+|how-to\/[a-z0-9-]+|library\/blue-book|los-radios|codes-ciphers)\/index\.html$/;
const STOP = new Set('the a an of in to and or is are was were be been it its this that these those what which who how why when where explain during with for on from by as at not no can may must should will your you our we they their then than into out use used using one two three each all any only more most other same if but do does before after between lesson page pages'.split(' '));
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', rarr: '→', larr: '←', ndash: '–', mdash: '—', times: '×', deg: '°' };

export const words = text => [...new Set((text.toLowerCase().normalize('NFKD').match(/[a-z0-9]{2,}/g) || []).filter(word => !STOP.has(word)))];

function plain(html) {
  return html
    .replace(/<(script|style|svg|nav|template|button|select|textarea|form)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<p class="topic-count">[\s\S]*?<\/p>/g, ' ')
    .replace(/<li\b[^>]*>/g, '\n- ').replace(/<\/(?:p|li|h[1-6]|dt|dd|tr|summary|figcaption|div)>/g, '\n').replace(/<\/t[dh]>/g, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/g, (all, name) => ENTITIES[name] ?? all)
    .replace(/[ \t\r\f\v]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim();
}

function split(text) {
  const parts = [];
  let part = '';
  for (const line of text.split('\n')) for (let rest = line; rest; ) {
    if (part && part.length + rest.length + 1 > CHUNK) { parts.push(part); part = ''; }
    const at = rest.length <= CHUNK ? rest.length : (rest.lastIndexOf(' ', CHUNK) > 0 ? rest.lastIndexOf(' ', CHUNK) : CHUNK);
    part += (part ? '\n' : '') + rest.slice(0, at);
    rest = rest.slice(at).trimStart();
  }
  if (part) parts.push(part);
  return parts;
}

// One page as headed passages. The nearest id above a heading becomes the link.
export function mentorPage(path, html) {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const title = plain((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/\s+/g, ' ');
  const lead = html.slice(html.indexOf('</h1>') + 5, html.indexOf('<main') > html.indexOf('</h1>') ? html.indexOf('<main') : html.indexOf('</h1>') + 5);
  const passages = [];
  let anchor = '';
  const pieces = (lead + main).replace(/<(script|style|svg|nav|template)\b[\s\S]*?<\/\1>/g, ' ').split(/(?=<h[2-4]\b)/);
  for (const piece of pieces) {
    const own = (piece.match(/^<h[2-4]\b[^>]*\bid="([a-z0-9-]+)"/) || [])[1];
    // "topic-1-title" labels the section "topic-1", which is the better place to land on.
    if (own) anchor = html.includes(` id="${own.replace(/-title$/, '')}"`) ? own.replace(/-title$/, '') : own;
    const heading = piece.match(/^<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/);
    const head = heading ? plain(heading[1]).replace(/\s+/g, ' ') : title;
    for (const text of split(plain(heading ? piece.slice(heading[0].length) : piece))) if (text.length > 12) passages.push({ head, anchor, text });
    const ids = [...piece.matchAll(/<section\b[^>]*\bid="([a-z0-9-]+)"/g)];
    if (ids.length) anchor = ids.at(-1)[1];
  }
  const name = { 'los-radios/index.html': 'LOS Radios', 'codes-ciphers/index.html': 'Codes & Ciphers', 'library/blue-book/index.html': 'Blue Book, student regulations (2008 rules)' }[path] || title;
  return { key: path.replace(/\/index\.html$/, '').replace(/^(?:reviewer|library)\//, '').replace(/^how-to\//, '').replace(/^how-to-/, 'howto-'), title: name, path: path.replace(/index\.html$/, ''), passages };
}

export function mentorPages(root, pages) {
  const sources = Object.keys(pages).filter(path => MENTOR_PAGE.test(path)).sort().map(path => mentorPage(path, pages[path]));
  if (new Set(sources.map(source => source.key)).size !== sources.length) throw new Error('mentor: two pages share a key');
  // Extra notes the pages do not carry (data/mentor/<page key>.json: [{ head, text }]).
  const extra = join(root, 'data', 'mentor');
  if (existsSync(extra)) for (const file of readdirSync(extra).filter(name => name.endsWith('.json'))) {
    const target = sources.find(source => source.key === file.replace(/\.json$/, ''));
    if (!target) throw new Error('data/mentor/' + file + ' matches no page');
    for (const { head, text } of JSON.parse(readFileSync(join(extra, file), 'utf8'))) for (const part of split(text)) target.passages.push({ head, anchor: '', text: part });
  }
  // Lines that repeat across the lessons are page furniture ("Your marks stay on this device"), not content.
  const seen = new Map();
  for (const source of sources) for (const line of new Set(source.passages.flatMap(p => p.text.split('\n')))) seen.set(line, (seen.get(line) || 0) + 1);
  for (const source of sources) source.passages = source.passages
    .map(p => ({ ...p, text: p.text.split('\n').filter(line => seen.get(line) < 9 || line.startsWith('- ')).join('\n') })).filter(p => p.text.length > 12);
  const terms = {};
  sources.forEach((source, i) => {
    if (!source.title || !source.passages.length) throw new Error('mentor: nothing to read on ' + source.path);
    for (const word of words(source.title + ' ' + source.passages.map(p => p.head + ' ' + p.text).join(' '))) (Object.hasOwn(terms, word) ? terms[word] : terms[word] = []).push(i);
  });
  // A word on nearly every page says nothing about which page to read.
  for (const word of Object.keys(terms)) if (terms[word].length > sources.length * 0.7) delete terms[word];
  const out = { 'mentor/index.json': JSON.stringify({ version: 1, pages: sources.map(({ key, title, path }) => ({ key, title, path })), terms: Object.fromEntries(Object.entries(terms).sort(([a], [b]) => a < b ? -1 : 1)) }) + '\n' };
  for (const { key, title, path, passages } of sources) out[`mentor/${key}.json`] = JSON.stringify({ key, title, path, passages }) + '\n';
  return out;
}
