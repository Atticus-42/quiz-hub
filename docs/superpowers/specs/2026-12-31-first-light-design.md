# First Light: site redesign

Approved 31 December 2026. Claude, Codex and Antigravity each proposed a direction without seeing the others' and all three chose this one; the class lead saw mockups and said to continue.

## Why

The site was built for a class in session. The course ended on 16 December 2026, so its job is now to be the place the class comes back to, and the place the next signal officer studies from. The old look (olive strips, plate captions, boxes, small tracked capitals, a filtered banner) read as an issued manual. The class's own artwork, twenty-six figures against first light, is the strongest thing on the site and was being shown cropped and in grey.

## The idea

Colour, light and type come from the artwork.

- **Dark pages remember, light pages teach.** Home opening, class and gallery sit on the night ground of the artwork. Lessons, quizzes and reference pages are plain daylight paper.
- **Bandwidth is visible.** Display lettering uses Archivo's width axis. All 26 names fill the same measure, narrow or wide; module names widen under the pointer.

## Parts

| Part | Decision |
|---|---|
| Colour | night `#0d1320`, ground `#060707`, gold `#f0b35c`, ember `#b8681c`, paper `#f6f1e6`, ink `#14181f`, sky blue `#1f3b63` for links and buttons on paper, ochre `#8a5209` for small emphasis on paper. Gold only on dark. |
| Type | Archivo SemiBold (width 62 to 125) for display, IBM Plex Sans Condensed for text, Plex Mono for numbers and codes only. No tracked capitals as decoration. |
| Header | One bar on every page: crest, class name, Study, Reference, Our class, Contents. On phones: crest, name, Contents. Contents lists all 11 sections. |
| Home | Full artwork in its own colours, one horizon line that lights once, then a field photograph, the 26 names, the finder and eight modules as large rows, Daily Stoic on gold, class scores, class photograph. |
| Class | Dark. Portrait, roster, organization, directorate, leadership, playlist. |
| Gallery | Dark wall. Photographs at their own proportions in justified rows, month links, videos behind a play button. Wake photographs in their own quiet section at the end, without jokes beside them. |
| Lesson | Module line, title, cue, one main button, one text link, drawing, section links. |
| Quiz | Title, question count, difficulty rows, everything else after the main decision. Question progress as a line. |

## Must not change

Class score recording and its opt-in, question ids, section anchors, module hash routes, search, the playlist, the crest collection, printing, and use without JavaScript.

## Limits

44px targets; no sideways scrolling at 360px; text contrast 4.5:1 (body 7:1); finished frame at once under `prefers-reduced-motion` and without JavaScript; no framework, WebGL, third-party request, autoplay, preloader or scroll effects. Gallery photographs are shown unaltered. No figure in the artwork is matched to a person.

## Approaches considered

1. Refine the manual look: cheapest, but keeps the furniture that hides the artwork and photographs.
2. First Light: chosen.
3. A cinematic scroll piece: striking once, slow on class phones and hostile to study.
