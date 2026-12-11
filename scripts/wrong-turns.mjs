// "Where SOAC 52 went wrong": on each lesson's reviewer page, the questions the class missed most often.
//
// data/item-analysis.json is a frozen snapshot of the class score sheet's Item Analysis tab (class totals only:
// how often each question was asked and missed, never who answered). Shape:
//   { "snapshot": "YYYY-MM-DD", "source": "...", "rows": [[itemId, asked, missed], ...] }
// itemId is <lessonKey>:<mode>:<bankQid>, rows are sorted by itemId and every row has asked > 0.
// Without the file the section is left out. The sheet never recorded which wrong answer was chosen.
//
// A row counts for a lesson only when its question is in that lesson's own bank:
//   - a lesson quiz row: the qid is in the lesson's bank;
//   - a pool exam row: the pooled question's lessonKey names the bank it was copied from;
//   - a hybrid module exam row (lessons/<key>/coverage.json): only a "foundation" question with one support
//     qid whose stem and correct answer are the same as that bank question. Scenario questions are new
//     questions, not bank questions, so they are left out;
//   - a graded-exam row (graded*, mode "actual"): the graded questions name no lesson, so they are left out.
// Counts for the same bank question are added together.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const WRONG_TURNS_MIN_ASKED = 3;
export const WRONG_TURNS_MAX = 5;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function validateItemAnalysis(data) {
  const fail = message => { throw new Error('data/item-analysis.json: ' + message); };
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).sort().join() !== 'rows,snapshot,source') fail('expected snapshot, source and rows');
  const time = typeof data.snapshot === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.snapshot) ? Date.parse(data.snapshot + 'T00:00:00Z') : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== data.snapshot) fail('snapshot must be a YYYY-MM-DD date');
  if (typeof data.source !== 'string' || !data.source.trim()) fail('source must be nonempty');
  if (!Array.isArray(data.rows)) fail('rows must be a list');
  let previous = '';
  for (const row of data.rows) {
    if (!Array.isArray(row) || row.length !== 3) fail('each row must be [itemId, asked, missed]');
    const [id, asked, missed] = row;
    if (typeof id !== 'string' || !/^[a-z0-9]+:[a-z]+:[a-z0-9]+-[a-z]-\d{2,4}$/.test(id)) fail('invalid item id: ' + JSON.stringify(id));
    if (!Number.isInteger(asked) || !Number.isInteger(missed) || asked < 1 || missed < 0 || missed > asked) fail(id + ': asked and missed must be whole numbers with asked >= missed >= 0 and asked > 0');
    if (!(id > previous)) fail(id + ': rows must be sorted by item id, each id once');
    previous = id;
  }
  return data;
}

export function loadItemAnalysis(root) {
  const path = join(root, 'data', 'item-analysis.json');
  return existsSync(path) ? validateItemAnalysis(JSON.parse(readFileSync(path, 'utf8'))) : null;
}

// { lessonKey: [{ qid, prompt, answer, explanation, asked, missed }] }, at most WRONG_TURNS_MAX per lesson, most missed first.
export function wrongTurns(lessons, analysis) {
  if (!analysis) return {};
  const byKey = new Map(lessons.map(lesson => [lesson.key, lesson]));
  const coverage = new Map();
  const hybrid = lesson => {
    if (!coverage.has(lesson.key)) {
      const path = join(lesson.dir, 'coverage.json');
      coverage.set(lesson.key, !lesson.pool && lesson.prominent && lesson.order === 0 && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
    }
    return coverage.get(lesson.key);
  };
  // Every lesson quiz's own bank questions, by qid.
  const bank = new Map();
  for (const lesson of lessons) {
    if (lesson.pool || hybrid(lesson)) continue;
    for (const questions of Object.values(lesson.banks)) for (const question of questions) bank.set(question.qid, { lessonKey: lesson.key, question });
  }
  const correct = question => question.options[question.answer];
  const trace = (owner, mode, qid) => {
    const lesson = byKey.get(owner);
    const asked = lesson?.banks?.[mode]?.find(question => question.qid === qid);
    if (!asked) return null;
    if (lesson.pool) return bank.get(qid)?.lessonKey === asked.lessonKey ? qid : null;
    const map = hybrid(lesson);
    if (map) {
      const row = (map[mode] ?? []).find(item => item.qid === qid);
      if (!row || row.kind !== 'foundation' || row.supportQids?.length !== 1) return null;
      const source = bank.get(row.supportQids[0]);
      return source && source.question.prompt === asked.prompt && correct(source.question) === correct(asked) ? row.supportQids[0] : null;
    }
    return bank.get(qid)?.lessonKey === owner ? qid : null;
  };
  const totals = new Map();
  for (const [id, asked, missed] of analysis.rows) {
    const [owner, mode, qid] = id.split(':');
    const traced = trace(owner, mode, qid);
    if (!traced) continue;
    const total = totals.get(traced) ?? { asked: 0, missed: 0 };
    total.asked += asked;
    total.missed += missed;
    totals.set(traced, total);
  }
  const result = {};
  for (const [qid, { asked, missed }] of totals) {
    if (asked < WRONG_TURNS_MIN_ASKED || missed < 1) continue;
    const { lessonKey, question } = bank.get(qid);
    (result[lessonKey] ??= []).push({ qid, prompt: question.prompt, answer: correct(question), explanation: (question.explanation ?? '').trim(), asked, missed });
  }
  for (const key of Object.keys(result)) {
    result[key] = result[key].sort((a, b) => b.missed * a.asked - a.missed * b.asked || b.missed - a.missed || (a.qid < b.qid ? -1 : 1)).slice(0, WRONG_TURNS_MAX);
  }
  return result;
}

export function renderWrongTurns(items, snapshot, e) {
  if (!items?.length) return '';
  const [year, month, day] = snapshot.split('-').map(Number);
  return '<section class="wrong-turns" aria-labelledby="wrong-turns-title"><h2 id="wrong-turns-title">Where SOAC 52 went wrong</h2>' +
    '<p class="wrong-turns-note">Counts from the class’s practice quizzes up to ' + day + ' ' + MONTHS[month - 1] + ' ' + year + '. Which wrong answer was chosen was never recorded.</p><ol class="wrong-turns-list">' +
    items.map(item => '<li data-qid="' + e(item.qid) + '"><p class="wrong-turns-q">' + e(item.prompt) + '</p><p class="wrong-turns-a"><span class="focus-label">Correct answer</span> ' + e(item.answer) + '</p>' +
      (item.explanation ? '<p class="wrong-turns-why">' + e(item.explanation) + '</p>' : '') +
      '<p class="wrong-turns-count">Missed in <strong>' + item.missed + '</strong> of <strong>' + item.asked + '</strong> attempts (' + Math.round(100 * item.missed / item.asked) + '%)</p></li>').join('') +
    '</ol></section>';
}
