// library/blue-book/: the student regulations handbook as a rule lookup. Every row is our own short wording of one rule
// with the handbook's printed page number (data/blue-book.json). The handbook itself is not published.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = /^\d{1,2}-\d{1,2}(?:(?:, | to )\d{1,2}-\d{1,2})*$/;
const text = value => typeof value === 'string' && value.trim() !== '';

export function loadBlueBook(root) {
  const path = join(root, 'data', 'blue-book.json');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const fail = message => { throw new Error(`${path}: ${message}`); };
  if (!text(data.title) || !/^\d{4}$/.test(data.edition || '') || !Array.isArray(data.sections) || !data.sections.length) fail('title, edition (year) and sections are required');
  const ids = new Set();
  for (const section of data.sections) {
    if (!/^[a-z]+$/.test(section.id || '') || ids.has(section.id) || !text(section.title) || !Array.isArray(section.rows) || !section.rows.length) fail('every section needs a unique id, a title and rows');
    ids.add(section.id);
    for (const row of section.rows) if (!Array.isArray(row) || row.length !== 3 || !row.every(text) || !PAGE.test(row[2])) fail(`${section.id}: every row must be [topic, rule, page such as 4-3]`);
    const table = section.table;
    if (table && (!text(table.caption) || !Array.isArray(table.head) || !PAGE.test(table.page || '') || !table.rows.every(row => row.length === table.head.length && row.every(text)))) fail(`${section.id}: the table needs a caption, a head, a page and full rows`);
  }
  return data;
}

export function blueBookBody(data, e) {
  const page = value => `<span class="bb-page">p. ${e(value)}</span>`;
  const table = section => section.table ? `<div class="bb-table"><table><caption>${e(section.table.caption)} ${page(section.table.page)}</caption><thead><tr>${section.table.head.map(cell => `<th scope="col">${e(cell)}</th>`).join('')}</tr></thead><tbody>${
    section.table.rows.map(row => `<tr>${row.map((cell, i) => i ? `<td data-label="${e(section.table.head[i])}">${e(cell)}</td>` : `<th scope="row">${e(cell)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
  return `<p class="bb-note"><strong>These are the ${e(data.edition)} rules.</strong> The book was written for the Training and Doctrine Command (TRADOC), before the school came under the Education and Training Command. Numbers, offices and awards may have changed: our own course was <a href="../../class/#grading-heading">graded differently</a>. Ask the school for the rules in force before you rely on one.</p>
<nav class="bb-nav" aria-label="Sections of the Blue Book"><ul>${data.sections.map(section => `<li><a href="#${section.id}">${e(section.title)}</a></li>`).join('')}</ul></nav>
${data.sections.map(section => `<section class="bb-section" id="${section.id}" aria-labelledby="${section.id}-title"><h2 id="${section.id}-title">${e(section.title)}</h2>
<dl>${section.rows.map(([topic, rule, at]) => `<div><dt>${e(topic)}</dt><dd>${e(rule)} ${page(at)}</dd></div>`).join('')}</dl>${table(section)}</section>`).join('\n')}
<p class="bb-source">Source: TRADOC Student Regulations Handbook (“Blue Book”), Philippine Army. The book prints no edition date; its last revision was settled on 11 January 2008 and its list of commanders runs to February 2009. It is summarized in our own words with its printed page numbers. Left out: the blank forms, and rules on pregnancy and relationships that contradict each other or are too old to rely on. Part of the Honor Committee’s procedure is missing from our copy.</p>`;
}

export const BLUE_BOOK_CSS = `
.bb-note { max-width: 46rem; margin: 0 0 var(--space-5); padding: var(--space-4); background: var(--color-sunken); }
.bb-nav ul { display: flex; flex-wrap: wrap; gap: 0 var(--space-5); margin: 0; padding: 0 0 var(--space-3); list-style: none; }
.bb-nav a { display: inline-flex; align-items: center; min-height: 44px; }
.bb-section { padding-block: var(--space-6) var(--space-4); border-top: 1px solid var(--color-text); scroll-margin-top: var(--space-6); }
.bb-section h2 { margin: 0 0 var(--space-4); font-size: var(--text-h3); }
.bb-section dl { margin: 0; }
.bb-section dl > div { display: grid; grid-template-columns: minmax(0, 15rem) minmax(0, 42rem); gap: var(--space-1) var(--space-5); padding: var(--space-3) 0; border-top: 1px solid var(--color-hairline); break-inside: avoid; }
.bb-section dt { font-weight: 600; }
.bb-section dd { margin: 0; line-height: 1.55; }
.bb-page { display: inline-block; margin-left: 0.35em; font-family: var(--font-mono); font-size: 0.8125rem; font-weight: 400; color: var(--color-muted); white-space: nowrap; }
.bb-table { margin-top: var(--space-5); }
.bb-table table { width: 100%; border-collapse: collapse; font-size: var(--text-meta); }
.bb-table caption { padding-bottom: var(--space-2); font-weight: 600; text-align: left; }
.bb-table th, .bb-table td { padding: var(--space-2) var(--space-3) var(--space-2) 0; border-top: 1px solid var(--color-hairline); text-align: left; vertical-align: top; }
.bb-source { max-width: 46rem; margin-top: var(--space-5); font-size: var(--text-meta); color: var(--color-muted); }
@media (max-width: 700px) {
  .bb-section dl > div { grid-template-columns: 1fr; }
  .bb-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .bb-table tr { display: block; padding: var(--space-3) 0; border-top: 1px solid var(--color-hairline); }
  .bb-table th, .bb-table td { display: block; padding: 0.125rem 0; border: 0; }
  .bb-table td::before { content: attr(data-label) ": "; color: var(--color-muted); }
}
`;
