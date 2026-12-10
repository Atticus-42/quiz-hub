// reviewer/cards/index.html: one short, printable card per lesson, built from data/reviewer-focus (answers only,
// no "why" text, page numbers, distinctions or exam angles). Rendered through the reviewer's page wrapper.

// Print buttons are hidden until this script runs, so the page works without JS.
export const CARDS_SCRIPT = `<script>(function(){var d=document,h=d.documentElement,t;function clear(){h.classList.remove('print-one');if(t)t.classList.remove('print-target');t=null}
d.querySelectorAll('[data-card-tools]').forEach(function(x){x.hidden=false});
d.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-print-card],[data-print-all]');if(!b)return;clear();
if(b.hasAttribute('data-print-card')){t=b.closest('.sixty-card');t.classList.add('print-target');h.classList.add('print-one')}window.print()});
window.addEventListener('afterprint',clear)})();</script>`;

export function renderCards(groups, focus, { e, render, groupName, css }) {
  const entries = groups.flatMap(group => group.entries.map(lesson => ({ group, lesson })));
  const label = group => group.id === 'supplemental' ? 'Course references' : group.title;
  const module = group => label(group) + (group.id === 'supplemental' ? '' : ' · ' + groupName(group));
  const jump = groups.map(group => '<li><strong>' + e(module(group)) + '</strong><ul>' +
    group.entries.map(lesson => '<li><a href="#card-' + lesson.key + '">' + e(lesson.name) + '</a></li>').join('') + '</ul></li>').join('');
  const cards = entries.map(({ group, lesson }) => {
    const item = focus[lesson.key];
    if (!item) throw new Error('No reviewer focus for card: ' + lesson.key);
    return '<article class="sixty-card" id="card-' + lesson.key + '" aria-labelledby="card-title-' + lesson.key + '">' +
      '<header><p class="study-eyebrow">' + e(module(group)) + '</p><h2 id="card-title-' + lesson.key + '">' + e(lesson.name) + '</h2></header>' +
      '<p class="card-takeaway">' + e(item.takeaway) + '</p>' +
      '<dl class="card-points">' + item.keyPoints.map(point => '<div><dt>' + e(point.label) + '</dt><dd>' + e(point.answer) + '</dd></div>').join('') + '</dl>' +
      '<p class="card-cue"><span class="focus-label">Memory cue</span> ' + e(item.memoryCue) + '</p>' +
      '<div class="card-check"><p class="focus-label">Last check: can you do this without looking?</p><ul>' + item.lastCheck.map(text => '<li>' + e(text) + '</li>').join('') + '</ul></div>' +
      '<p class="card-links"><a href="../' + lesson.key + '/">Full reviewer</a><a href="../../' + lesson.slug + '/">Take the quiz</a><span class="card-tools" data-card-tools hidden><button type="button" data-print-card>Print this card</button></span></p>' +
      '</article>';
  }).join('');
  const body = '<section class="cards-intro" aria-label="About the cards"><p>Each card is one lesson’s essentials, answer first. About a minute each; each prints on one A4 page.</p>' +
    '<p class="card-tools" data-card-tools hidden><button type="button" data-print-all>Print all cards</button></p></section>' +
    '<nav class="cards-jump" aria-label="Jump to a lesson card"><h2>Jump to a lesson</h2><ul>' + jump + '</ul></nav>' +
    '<div class="cards-list">' + cards + '</div>';
  render('reviewer/cards/index.html', 2, 'reviewer', 'Sixty-second cards', 'Every lesson’s essentials on one card, answer first.', body, {
    eyebrow: 'Reviewer · Quick review', heroClass: 'section-hero cards-hero', extraCss: '\n' + css, scripts: CARDS_SCRIPT,
    meta: '<p class="hero-stats"><span><strong>' + entries.length + '</strong> lesson cards</span><span><strong>1</strong> A4 page each</span></p>',
  });
}
