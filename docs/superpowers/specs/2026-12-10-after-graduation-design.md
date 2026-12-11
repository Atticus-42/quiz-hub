# The site after graduation (design, 10 December 2026)

## Intent
SOAC 52-2026 ends on 16 December 2026. The site stays the class's own (the Bandwidth Brothers), maintained by one officer with AI help. It is not opened to other classes. It must keep doing three jobs for years:

1. **Reference for others.** Later SOAC classes and other signal officers arrive cold and use the lessons, quizzes, reviewers, library, atlas, how-tos, LOS Radios and cipher desk. They must see at once that this is SOAC 52's work.
2. **The class's own review over time.** A graduate returns months or years later, before a career course, a promotion exam or a staff job, and must get back up to speed fast.
3. **Memories.** Crest editions, class page, gallery, schedules and menus, the playlist and MAJ WINTERS.

Everything keeps running: score history, item analysis, the playlist, the Telegram bot. After 16 December MAJ WINTERS posts only the nightly Daily Stoic Reflection.

## Goals, non-goals, anti-goals
- Goals: each of the three jobs is excellent; the site ages with dignity (no stale "today", no dead "this week"); nothing needs the class to keep working.
- Non-goals: accounts, other classes' content, a CMS, paid services.
- Anti-goals: a visitor's practice polluting SOAC 52's class history; a page that looks abandoned in 2030; restricted material or equipment tables appearing anywhere; gallery photos blurred.

## Constraints
Static GitHub Pages; free services only; no external requests on page load except the score-history endpoint; one maintainer; the field-manual visual identity stays.

## How the ideas were gathered
Three independent sources, briefed identically (`D:\Antigravity\work\quiz-hub-review\brief-ideas.md`):
- Claude Fable (learning science, memorial design, writing): `fable-result.md`.
- Gemini via Antigravity (visual and UX; no working browser in its run, so its page observations are inferred from source): `gemini-ideas.md`.
- Codex (engineering for longevity): pending, quota reset 10 December 16:05.

## Approaches considered
- **A. Freeze into an archive** after 16 December. Simplest, but drops the "everything keeps running" requirement.
- **B. Rebrand as a course portal.** Rejected by the owner: the site stays SOAC 52's.
- **C. Date-aware pages (chosen).** Every time-bound page switches itself on 17 December without a rebuild, so the site is correct even if nobody touches it; live parts (bot, history, playlist) continue.

## Done (10 December 2026)
| Item | Source |
|---|---|
| MAJ WINTERS posts only the Daily Stoic after the course (site side; Worker change written and tested, waiting for Cloudflare access) | owner |
| 366 reflections, quotes checked word for word against public-domain texts | Fable (#8), owner |
| Home "Today" panel shows last night's reflection after the course | Fable (#8, harm 1), Gemini (harm 1) |
| Schedule pages become "Training log" after the course, no Now/Next, landing stops redirecting | Gemini (#7, harm 1), Fable (harm 1) |
| Confidence taps (Sure / Unsure / Guess) on every quiz; "sure but wrong" listed first in results | Fable (#4) |
| Rust check refresher (`refresher/`): 10/30/60 minutes across every module, weighted to class misses, held/faded map, never posts | Fable (#2), Gemini (#2); built by Claude Sonnet while Codex was out of quota |
| Home: three ways in (reference, refresher, class archive) and who built the site; the class letter still needs a human author | Fable (#6), Gemini (#1, harm 2) |
| Visitors practise off the class record after the course | Gemini (#8) |
| Crest specimen drawer: the ribbon's edition label opens all 13 editions | Gemini (#6) |
| Gallery: move between photos in the viewer (chapters wait for captions) | Gemini (#5) |
| Unit Organization: finder across every collection; stack view on phones; tap a box to read its symbol part by part | Gemini (#3) |
| Class playlist snapshot: all 447 song names on the class page (LOS Radios release already kept in the page source) | Fable (harm 2) |
| Sixty-second cards (`reviewer/cards/`): one answer-first card per lesson, each prints on one A4 page | Fable (#5), Gemini (#8); built by Claude Sonnet |
| One visual system: the 43 lesson drawings on the base palette with 2px corners; `ui-polish.css` carries the field-manual values, the `html`-prefixed overrides in `study.css` are gone (11 December) | Gemini (#4) |
| Where SOAC 52 went wrong: 17 reviewer pages list up to five most-missed questions (correct answer, explanation, "missed in M of A") from `data/item-analysis.json`, snapshot 11 December; refresh it after 16 December. Chosen wrong answers were never recorded, so none are shown | Fable (#3); built by Claude Fable |
| MAJ WINTERS after-course Worker deployed (version `c3572740`, 11 December) | owner |

## Roadmap, ranked
1. **Three doors and a colophon** (S). Home opens with "Built by SOAC 52-2026" and three entries: reference, refresher, class archive; a colophon says who built it, from which sources, as taught in 2026. The class letter itself needs a human author. Sources: Fable #6, Gemini #1 and harm 2.
2. **Visitor practice that does not touch the class record** (S–M). After the course a visitor can practise without a name and nothing is posted; Bandwidth Brothers can still record. Source: Gemini #8.
3. **Rust check** (M). 10/30/60-minute refresher drawn across modules, weighted to the class's most-missed items, ending in a decay map and links to the reviewers. Sources: Fable #2, Gemini #2.
4. **Where SOAC 52 went wrong** (M). After 16 December, freeze item analysis into the repository; each lesson opens with the five most-missed questions and the tempting wrong answer. Class totals only. Source: Fable #3.
5. **Course chronicle / Same week, every year** (M–L). Week-by-week story from schedules, menus, lessons and gallery; each year it replays the matching week with five questions from that week's lesson. Needs the timetables after 22 November and gallery captions. Sources: Fable signature, Gemini signature.
6. **Atlas finder and phone stack view** (M). Search across all 181 formations; a vertical card view on phones; tap a symbol to decode it. Source: Gemini #3.
7. **Gallery chapters and swipe** (S–M). Chapters, contact-sheet view, swipe in the lightbox. Source: Gemini #5.
8. **Confidence taps** (S). Sure / unsure / guess before the answer; "confident and wrong" first in results. Source: Fable #4.
9. **Sixty-second cards** (M). Answer-first page per lesson, printable on one A4. Sources: Fable #5, Gemini #8.
10. **Crest specimen drawer** (S). The 13 crest editions as an openable sheet. Source: Gemini #6.
11. **Snapshot outside dependencies** (S). Playlist track names, LOS Radios release metadata. Source: Fable harm 2.
12. **One visual system** (M). Fold `ui-polish.css` into the base tokens; reviewer diagrams in the plate palette. Source: Gemini #4.

## Needs the owner
- Timetables after 22 November 2026 (only the owner holds the files).
- Gallery captions: names and dates.
- The class letter for the home page (human author).
- After 16 December: refresh `data/item-analysis.json` from the score sheet (`?action=items&lesson=all`) and rebuild.
