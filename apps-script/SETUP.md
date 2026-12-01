# Class score history and question analysis: setup

One Google Sheet serves every quiz on this site. Each finished attempt adds a row to its lesson's tab: name, difficulty, score, total, percentage, mastery band, finish time and the codes of the questions missed. The 'Item Analysis' tab counts how often each question was asked and missed, and the instructor page (`/quiz-hub/instructor/`) reads those counts. The answers students chose are never sent, and practice retries send nothing.

`Code.gs` in this folder is the one copy of the script (version 10). The live web app is already deployed. Its URL is `HISTORY_ENDPOINT` in `scripts/build.mjs`.

## Updating the deployed script (after Code.gs changes, for example to version 9)

1. Open the class history spreadsheet and choose **Extensions > Apps Script**.
2. Replace the whole contents of `Code.gs` with this folder's `Code.gs`, then save (Ctrl+S).
3. Choose **Deploy > Manage deployments**, click the pencil icon on the existing web-app deployment, set **Version** to **New version**, and click **Deploy**.
   Editing the existing deployment keeps the same `/exec` URL. A *new* deployment would get a new URL, and then every page would need rebuilding with that URL.
4. Quick check: open `<exec URL>?action=items&lesson=all` in a browser. It should show `{"ok":true,"kind":"items","version":10,"rows":[]}` (the rows fill as attempts arrive).

Version 9 (what changed): the Comprehensive Exam Reviewer's Mixed set and Topic coverage set send mode `actual` attempts whose `asked`/`missed` lists also hold exam-style ids (`<lessonKey>:exam:<lessonKey>-x-NN`, for example `armor:exam:armor-x-07`). Version 8 rejected those ids, so the whole attempt was stored without item counts. Version 9 accepts them, only inside an `actual` attempt and only when the qid starts with its own lesson key. They are counted in Item Analysis with mode `exam`, and `?action=items` returns them with `mode: "exam"`. The instructor page shows them under a new Exam-style mode chip. All easy/medium/hard and Actual Exam rules are unchanged and no lesson keys were added.

Version 9 was deployed on 26 November 2026 as deployment version 18 of the existing web app (same `/exec` URL). Before the update, the live code matched the committed version 8 exactly. The quick check now shows `"version":9`, and the history reads still work. Attempts recorded before this date from those two sets have no item counts; that cannot be recovered.

Version 10 was deployed on 1 December 2026 as deployment version 19 (same `/exec` URL). Names such as ` =1+1` can no longer reach the sheet as a formula, and a failed question analysis no longer reports a stored score as unsaved, which made a retry add a second row. The quick check shows `"version":10`.

Version 7 is backward compatible:
- pages that send no `asked`/`missed` (or no `total`) are stored as before;
- existing history tabs get a `Missed` header added once, and their rows are untouched.

## First-time setup (a new spreadsheet)

1. Create a blank Google Sheet. The script creates its tabs and headers itself.
2. **Extensions > Apps Script**: paste `Code.gs` and save.
3. **Deploy > New deployment > Web app**:
   - **Execute as**: Me.
   - **Who has access**: Anyone.
   Authorise the script when asked. On the "Google hasn't verified this app" screen, choose **Advanced > Go to ... (unsafe)**: it is your own script.
4. Copy the `/exec` URL into `HISTORY_ENDPOINT` in `scripts/build.mjs`, then run `node scripts/build.mjs && node scripts/verify.mjs`, commit and push.

## Adding a lesson

The tab names live in `LESSONS` at the top of `Code.gs`. A new lesson's key must be added there, followed by an updated deployment (above), before its attempts are accepted. Revision 10 was deployed on 26 October 2026 with seven additive keys: `manet`, `sensors`, `weapons`, `nist`, `zerotrust`, `gsomia`, `cyberrisk`. The public URL, permissions and version-7 payload protocol are unchanged. Read-only item-analysis requests verified all seven keys; no synthetic attempts were added to the live sheet.

The POI display realignment does not rename any history tab. In particular, `modulethree` keeps `Module 3 Exam History` while displaying Module 4 on the site; `sigint` and `rdf` now appear in Module 6, and `intcycle` in Supporting Lessons. The server still accepts older attempt totals so previously open quiz pages can save normally.

Revision 11 was deployed on 27 October 2026 with two additive keys: `modulefive` → `Module 5 Exam History` and `moduleseven` → `Module 7 Exam History`. Read-only item-analysis requests returned `ok:true`, version 7 and zero existing rows for both new keys. The endpoint, permissions and earlier tabs were preserved; no synthetic attempts were written.

Deployment version 12 (5 November 2026) added 13 lesson keys and two module exam keys (`moduleone` and `modulesix`), plus `elint` and `eccm` from the 3 November update. The existing URL and version-7 payload protocol are retained.

## Privacy and housekeeping

- The web app is public: anyone with the `/exec` URL (visible in the page source) can read recent names and scores, and could add rows. Ask students to use a first name or a class username.
- To remove entries, delete rows in a tab. To reset the question analysis, delete the rows below the header of 'Item Analysis'.
- To switch the class history off, build with an empty endpoint (`HISTORY_ENDPOINT = ''` in `scripts/build.mjs`), or archive the deployment.
