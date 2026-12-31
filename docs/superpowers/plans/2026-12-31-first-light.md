# First Light Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the site's look on the class artwork without changing what any page does.

**Architecture:** Tokens and shared furniture change first in `src/shared/base.css`, `assets/identity.css` and `assets/ui-polish.css`, so every page moves together. Page templates follow, one publishable stage at a time. Display widths are computed at build time from the font, so the page needs no measuring script.

**Tech Stack:** Static HTML/CSS/JS from `scripts/build.mjs`; `node --test` and `scripts/verify.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-31-first-light-design.md`

## Global Constraints

- Everything under "Must not change" and "Limits" in the spec.
- Never commit AGENTS.md, .superpowers/, output/, tmp/ or reference-*.log; stage by explicit path.
- Token names describe the new colours: `--color-night`, `--color-sand` replace `--color-olive-dark`, `--color-khaki`.

## Review Focus

- A name longer than its row at 360px must shrink, not overflow (Task 2 test on computed widths).
- Browser without popover support must still show every section (Task 1 test).
- JavaScript off: artwork lit, modules listed, names readable (Task 2 test).
- Dark class page printed: black text on white (Task 3 test).
- Forced dark-page tokens must not leak into the crest sheet or playlist panel (Task 1 screenshots).

### Task 1: Tokens, font, header, contents sheet
- [ ] Update `design.test.mjs` pairs, palette and font list; add `site-navigation.test.mjs` assertions for the three header links and Contents at every width; see them fail.
- [ ] Add `assets/fonts/Archivo-Width-SemiBold-Latin1.woff2` and `OFL-Archivo.txt`; recolour source files with the map in the commit message; rename tokens.
- [ ] Header markup in `scripts/build.mjs` and `src/study/template.html`; popover sheet at all widths in `assets/ui-polish.css`.
- [ ] Build, run the gate, commit.

### Task 2: Home
- [ ] Tests: artwork unfiltered at 16:9, reduced-motion and no-JS finished frame, 26 names with build-time widths, page order.
- [ ] `src/hub/template.html`; `nameWidths()` in `scripts/build.mjs`.
- [ ] Build, gate, screenshots at 1440, 768, 390, 360; commit.

### Task 3: Class
- [ ] Tests: dark tokens scoped to the page, print black on white, roster and organization data unchanged.
- [ ] `src/class/template.html`; gate, screenshots, commit, publish stage 1.

### Task 4: Gallery
- [ ] Tests: every item once, wake items only in `#in-memory`, natural proportions, video loads on tap, month links.
- [ ] `src/gallery/template.html`, gallery functions in `scripts/build.mjs`, `section` field in `data/gallery.json`; gate, screenshots, commit, publish.

### Task 5: Lessons and quizzes
- [ ] Tests: anchors unchanged, one primary action, storage and score calls unchanged.
- [ ] `src/study/*`, `src/engine/template.html` (presentation only); gate, screenshots, print, commit, publish.

### Task 6: Remaining pages
- [ ] Library, how-to, LOS radios, ciphers, atlas, refresher, training log, cards, instructor; gate, screenshots, commit, publish.
