// Daily Stoic Reflection for nights without an uploaded schedule (data/stoic.json).
// The Cloudflare Worker that owns the automatic 19:00 post reads the finished blocks for each date from
// schedule/no-timetable.json, which the build writes. The entry for a date is
// entries[(days from 2026-01-01 to the post's target date) mod entries.length].
import { existsSync, readFileSync } from 'node:fs';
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

// Dated entries of the website's Upcoming activities list that cover this date.
export function activitiesOn(activities, date) {
  return activities.filter(entry => entry.start && entry.start <= date && (entry.end ?? entry.start) >= date);
}
export function loadActivities(root) {
  const path = join(root, 'data', 'schedule-activities.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
}
export const NO_TIMETABLE = 'Tomorrow’s schedule has not been uploaded yet. Please check with the Training Directorate.';
export const NO_TIMETABLE_KNOWN = 'Tomorrow’s detailed timetable has not been uploaded yet. These activities are listed on the website; please confirm with the Training Directorate.';

// Everything after the post's header on a night without a timetable. The first block must stay plain text:
// the sender treats an array there as a timetable it may split.
export function noTimetableBlocks(bank, activities, date) {
  const known = activitiesOn(activities, date);
  return [
    { type: 'paragraph', text: known.length ? NO_TIMETABLE_KNOWN : NO_TIMETABLE },
    ...known.map(entry => ({ type: 'paragraph', text: [{ type: 'bold', text: entry.title }, '\n', { type: 'italic', text: entry.detail ? `${entry.when} · ${entry.detail}` : entry.when }] })),
    { type: 'divider' },
    ...stoicBlocks(bank, date),
    { type: 'divider' },
    { type: 'footer', text: { type: 'italic', text: stoicCredit(bank) } },
  ];
}

// { date: blocks } for every date after the last published timetable day, through the last listed activity.
export function noTimetableFeed(bank, activities, lastTimetableDay) {
  const end = activities.reduce((last, entry) => ((entry.end ?? entry.start ?? '') > last ? entry.end ?? entry.start : last), lastTimetableDay);
  const feed = {};
  for (let day = Date.parse(lastTimetableDay + 'T00:00:00Z') + 86400000; day <= Date.parse(end + 'T00:00:00Z'); day += 86400000) {
    const date = new Date(day).toISOString().slice(0, 10);
    feed[date] = noTimetableBlocks(bank, activities, date);
  }
  return feed;
}
