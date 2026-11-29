// Daily Stoic Reflection for nights without an uploaded schedule (data/stoic.json).
// The Cloudflare Worker that owns the automatic 19:00 post uses the same selection rule:
// entries[(days from 2026-01-01 to the post's target date) mod entries.length].
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const STOIC_EPOCH = '2026-01-01';

export function loadStoic(root) {
  return JSON.parse(readFileSync(join(root, 'data', 'stoic.json'), 'utf8'));
}

export function stoicEntry(bank, date) {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${STOIC_EPOCH}T00:00:00Z`)) / 86400000);
  const n = bank.entries.length;
  return bank.entries[((days % n) + n) % n];
}

// A quote that starts mid-sentence is shown with a leading ellipsis; the translator's "--" prints as a dash.
export const displayQuote = quote => (/^[a-z]/.test(quote) ? '…' : '') + quote.replace(/--/g, ' — ');

// Rich blocks that follow the schedule post's header and divider.
export function stoicBlocks(bank, date) {
  const entry = stoicEntry(bank, date);
  return [
    { type: 'paragraph', text: [{ type: 'bold', text: 'Daily Stoic Reflection' }, '\n', { type: 'italic', text: entry.theme }] },
    { type: 'paragraph', text: [{ type: 'italic', text: `“${displayQuote(entry.quote)}”` }, '\n', `— ${entry.author}, ${entry.ref}`] },
    { type: 'paragraph', text: entry.discussion },
    { type: 'paragraph', text: [{ type: 'bold', text: 'For tomorrow: ' }, entry.tomorrow] },
    { type: 'paragraph', text: [{ type: 'bold', text: 'Discuss: ' }, entry.question] },
  ];
}

export function stoicText(bank, date) {
  const entry = stoicEntry(bank, date);
  return [
    `Daily Stoic Reflection · ${entry.theme}`, '',
    `“${displayQuote(entry.quote)}”`, `— ${entry.author}, ${entry.ref}`, '',
    entry.discussion, '',
    `For tomorrow: ${entry.tomorrow}`,
    `Discuss: ${entry.question}`,
  ].join('\n');
}

export const stoicCredit = bank => `Quotations: ${Object.values(bank.translations).join('; ')}. Public-domain translations; the reflections are the class site's own.`;
