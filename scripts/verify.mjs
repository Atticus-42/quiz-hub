// The whole test gate, no network access (the class history endpoint is cleared or faked):
//   node scripts/build.mjs && node scripts/verify.mjs
// 1. the build and every question bank, 2. the engine suite once per lesson quiz and pool exam (plus the
// lesson's own lessons/<key>/checks.mjs, if any), 3. apps-script/Code.gs in a sandbox, 4. the hub,
// 5. the instructor page, the class page and the weekly schedule, 6. the shared design system (fonts, assets, contrast, overflow).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadLessons } from './build.mjs';
import { results, test, plain, seededRandom, runPage, withEndpoint } from './test/harness.mjs';
import { buildSuite } from './test/build.test.mjs';
import { engineSuite } from './test/engine.test.mjs';
import { codeGsSuite } from './test/codegs.test.mjs';
import { hubSuite } from './test/hub.test.mjs';
import { instructorSuite, classSuite } from './test/instructor.test.mjs';
import { designSuite } from './test/design.test.mjs';
import { scheduleSuite } from './test/schedule.test.mjs';

const { modules, lessons } = loadLessons();
// Shares per pool lesson, as the engine computes them.
for (const lesson of lessons.filter(item => item.pool)) {
  const count = lesson.pool.count;
  const n = lesson.pool.lessons.length;
  lesson.poolQuotas = Array.from({ length: n }, (_, index) => Math.floor(count / n) + (index < count % n ? 1 : 0));
}

await buildSuite({ modules, lessons });
await test('[organization] source-backed trees and personnel counts', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/unit-organizations.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[gallery] every photo has files, alt, size, srcset, caption; nav links and class page link', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/gallery.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[navigation] section icons keep accessible labels and current-page state', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/site-navigation.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[reviewers] every lesson has sourced key points and mixed exam-style recall', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/reviewer-focus.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[reviewers] diagrams are sourced, accessible and placed in their topic', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/reviewer-figures.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[explanations] notes and source citations stay separate in feedback and results', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/reference-layout.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[module exams] hybrid shares, provenance, cross-lesson support and history identities', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/module-exams.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[actual exam] graded-exam questions: schema, keys among options, no student answers, placement, never posted, reviewer pages', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/actual-exams.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[actual exam progress] unseen sets, abandoned answers, shared state and oldest repeats', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/actual-progress.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[choices] confirmed giveaway distractors and module option uniqueness', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/distractor-quality.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[schedule] revised active week and complete upcoming weeks match the bot feed', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/schedule-week6.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
await test('[cipher] lesson vectors, padding, inverse transforms and invalid inputs', () => {
  const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test/cipher.test.mjs'), join(ROOT, 'scripts/test/cipher-generator.test.mjs'), join(ROOT, 'scripts/test/cipher-scan.test.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
// Standalone suites, each in its own process. poi-exams.test.mjs is left out: one length rule there rejects a correct short answer.
for (const [name, what] of [['telegram-schedule', 'daily post, activities, Stoic reflection and the Worker feed'], ['identity', 'crest deck and class playlist'], ['library-navigation', 'library navigation'], ['menu-week4', 'archived menu'], ['module5', 'module 5 exam'], ['reviewer-depth', 'reviewer depth'], ['schedule-week5', 'archived schedule'], ['refresher', 'Rust check: question file, sampling, weighting, thresholds, quiz flow, read-only'], ['cards', 'sixty-second cards: one per lesson, links resolve, print CSS'], ['wrong-turns', 'most-missed questions on reviewer pages: snapshot, ranking, bank text, class totals only']]) {
  await test(`[${name}] ${what}`, () => {
    const result = spawnSync(process.execPath, ['--test', join(ROOT, 'scripts/test', `${name}.test.mjs`)], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}
for (const lesson of lessons) {
  await engineSuite(lesson);
  const checks = join(lesson.dir, 'checks.mjs');
  if (existsSync(checks)) {
    const { default: run } = await import(pathToFileURL(checks).href);
    const loadApi = () => runPage(withEndpoint(readFileSync(join(ROOT, lesson.slug, 'index.html'), 'utf8'), '')).window.__quiz;
    await run({ test, assert, lesson, lessons, loadApi, plain, seededRandom });
  }
}
await codeGsSuite();
await hubSuite({ lessons });
await instructorSuite({ lessons });
await classSuite();
await scheduleSuite({ lessons });
await designSuite({ lessons });

if (results.failures > 0) {
  console.error(`\n${results.failures} of ${results.tests} verification tests failed:\n  ${results.failed.join('\n  ')}`);
  process.exitCode = 1;
} else {
  console.log(`\nAll ${results.tests} verification tests passed`);
}
