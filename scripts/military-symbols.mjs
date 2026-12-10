// APP-6 / MIL-STD-2525 style symbols for the unit organization charts: friendly land-unit frame, branch icon, echelon mark.
// Icon, modifier and echelon geometry follows milsymbol (https://github.com/spatialillusions/milsymbol),
// The MIT License, Copyright (c) 2017 Måns Beckman. The frame is the 150 x 100 rectangle from (25,50) to (175,150).
// Everything is read from the printed element title. A branch or echelon that the title does not state is never added.

// Drawn icons. f = path filled with the line colour, d = outline path, c = [cx, cy, r, filled].
const ICONS = {
  inf: { name: 'Infantry', d: 'M25,50L175,150M25,150L175,50' },
  mech: { name: 'Mechanized infantry', d: 'M25,50L175,150M25,150L175,50M125,80C150,80 150,120 125,120L75,120C50,120 50,80 75,80Z' },
  armour: { name: 'Armor', d: 'M125,80C150,80 150,120 125,120L75,120C50,120 50,80 75,80Z' },
  recon: { name: 'Reconnaissance / cavalry / scout', d: 'M25,150L175,50' },
  arty: { name: 'Field artillery', c: [[100, 100, 15, true]] },
  sparty: { name: 'Self-propelled field artillery', d: 'M125,80C150,80 150,120 125,120L75,120C50,120 50,80 75,80Z', c: [[100, 100, 15, true]] },
  mlrs: { name: 'Multiple rocket launcher artillery', d: 'M85,75l15,-15 15,15M85,67l15,-15 15,15', c: [[100, 100, 15, true]] },
  missile: { name: 'Missile', d: 'M100,82.6V120M90,120V90c0,-10 20,-10 20,0v30' },
  ad: { name: 'Air defense', d: 'M25,150C25,110 175,110 175,150' },
  mortar: { name: 'Mortar', d: 'M100,111l0,-30M90,90l10,-10 10,10', c: [[100, 115, 5, false]] },
  at: { name: 'Anti-armor', d: 'M25,150L100,52 175,150' },
  signal: { name: 'Signal', d: 'M25,50 100,110 100,90 175,150' },
  eng: { name: 'Engineer', d: 'M60,118V83h80v35M100,83V110' },
  med: { name: 'Medical', d: 'M100,50V150M25,100H175' },
  mtf: { name: 'Medical treatment facility', d: 'M100,50V150M25,100H175M70,90v20M130,90v20' },
  supply: { name: 'Supply', d: 'M25,120H175' },
  maint: { name: 'Maintenance', d: 'M70,90c10,0 10,20 0,20m10,-10l40,0m10,-10c-10,0 -10,20 0,20' },
  trans: { name: 'Transportation', d: 'M119,100A18.5,18.3 0 0 1 99.4,118 18.5,18.3 0 0 1 81.2,100 18.5,18.3 0 0 1 99.4,81.8 18.5,18.3 0 0 1 119,100ZM100,81.9V118M82.9,91.2 117,108M82.9,108 117,91.2' },
  ammo: { name: 'Ammunition', d: 'm90,117 0,-25c0,-15 20,-15 20,0l0,25m-25,0 30,0' },
  qm: { name: 'Quartermaster', d: 'm115,95c0,15 15,15 15,0 0,-15 -15,-15 -15,0zm0,0 -45,0 0,10 10,0 0,-10' },
  finance: { name: 'Finance', d: 'm80,95 10,-10 20,0 10,10m-40,0 0,20 40,0 0,-20z' },
  mortuary: { name: 'Mortuary affairs', d: 'm70,85h60v30H70Zm40,5v20M74.8,100H125' },
  pol: { name: 'Petroleum, oil and lubricants', d: 'm100,119 0,-24m0,0C99,95 85,81 85,81l30,0z' },
  sniper: { name: 'Sniper', d: 'M60,85H90M110,85H140M100,90V115' },
  cimic: { name: 'Civil-military cooperation', d: 'm65,85h69v15c0,20 -69,20 -69,0z' },
  psyop: { name: 'Psychological operations', d: 'M70,85l40,0 10,-10 0,50 -10,-10 -40,0zM120,85l10,0M120,95l10,0M120,105l10,0M120,115l10,0' },
  uas: { name: 'Unmanned systems', f: 'm60,84 40,20 40,-20 0,8 -40,25 -40,-25z' },
  radar: { name: 'Radar', d: 'M72,95l30,-25 0,25 30,-25M70,70c0,35 15,50 50,50' },
  cbrn: { name: 'CBRN', d: 'm74,120c0,-15 13.2,-32.9 65,-36m-13,36C126,105 113,87.1 61.5,84', c: [[65, 90, 6, true], [135, 90, 6, true]] },
};
// Letters that are themselves the standard icon.
const LETTERS = {
  MI: 'Military intelligence', MP: 'Military police', EW: 'Electronic warfare', CYB: 'Cyber', EOD: 'Explosive ordnance disposal',
  SF: 'Special forces', RGR: 'Ranger', SOF: 'Special operations forces', CI: 'Counterintelligence', DOG: 'Military working dog',
  CSS: 'Combat service support', JAG: 'Judge advocate', REL: 'Religious support', PA: 'Public affairs', ADM: 'Administrative',
  SEC: 'Security', LO: 'Liaison', BAND: 'Band', PS: 'Personnel services',
};
// First match wins, on the element's own title. Values: a drawn icon, or letters.
const FUNCTIONS = [
  [/^s[1-9](\/s?[1-9])?\b/i, m => m[0].toUpperCase()],
  [/message center/i, 'MSG'], [/fire direction/i, 'FDC'], [/fire support/i, 'FS'], [/signals? intel/i, 'SIGINT'], [/machine ?gun/i, 'MG'],
  [/electronic warfare|\bEW\b|electronic support measures/i, 'EW'], [/cyber/i, 'CYB'],
  [/air defen[cs]e|manpads/i, 'ad'], [/multiple launch rocket|\bMLRS\b/i, 'mlrs'], [/missile/i, 'missile'],
  [/artillery|howitzer|firing battery|saluting battery/i, (m, t) => /self[- ]propelled/i.test(t) ? 'sparty' : 'arty'],
  [/mortar/i, 'mortar'], [/anti-?\s?(armou?r|tank)/i, 'at'],
  [/signal|communications?\b|\bcommo\b/i, 'signal'],
  [/electronics/i, 'ELEC'], [/console/i, 'CONS'], [/information (system|technology)|\bICT\b/i, 'IT'], [/\bnetwork\b/i, 'NET'],
  [/explosive ordnance|\bEOD\b/i, 'EOD'], [/military police|\bMP\b/i, 'MP'], [/k-?9\b|working dog/i, 'DOG'],
  [/psychological|psyop/i, 'psyop'], [/civil[- ]military|civil affairs|\bCMO\b/i, 'cimic'],
  [/special forces|\bSFR\b|\bSFBn\b/i, 'SF'], [/ranger/i, 'RGR'], [/sniper/i, 'sniper'], [/light reaction|special operations|\bLRR\b/i, 'SOF'],
  [/\bCBRN\b|chemical/i, 'cbrn'], [/unmanned|\bUAS\b|\bUAV\b|drone/i, 'uas'], [/radar/i, 'radar'],
  [/counter-?\s?intelligence/i, 'CI'], [/intelligence|\bintel\b/i, 'MI'],
  [/graves|mortuary/i, 'mortuary'],
  [/hospital|dispensary|clinic|infirmary/i, 'mtf'], [/medic|ambulance|treatment|dental/i, 'med'],
  [/engineer/i, 'eng'],
  [/ammunition/i, 'ammo'], [/petroleum|fuel|\bPOL\b/i, 'pol'],
  [/transportation|motor pool|truck/i, 'trans'], [/maintenance|^(?!.*backup).*recovery|repair/i, 'maint'],
  [/quartermaster/i, 'qm'], [/supply/i, 'supply'], [/finance|fiscal/i, 'finance'],
  [/mechani[sz]ed/i, 'mech'], [/cavalry|reconnaissance|\brecon\b|scout/i, 'recon'],
  [/\btank\b|armou?r(ed)?\b/i, 'armour'], [/infantry|rifle|fire team/i, 'inf'],
  [/chaplain|religious/i, 'REL'], [/judge advocate|legal/i, 'JAG'], [/public affairs/i, 'PA'],
  [/^(?!.*(data|system|analysis|access)).*security/i, 'SEC'], [/liaison/i, 'LO'], [/\bband\b/i, 'BAND'], [/aviation/i, 'AVN'],
  [/service support/i, 'CSS'], [/personnel|adjutant/i, 'PS'], [/logistics?/i, 'LOG'], [/\badmin/i, 'ADM'],
  [/operations/i, 'OPS'], [/mess\b|food service/i, 'MESS'], [/weapons/i, 'WPN'],
  [/training|school/i, 'TNG'], [/support/i, 'SPT'],
];
const ECHELONS = {
  team: ['Team / crew', { d: 'M80,40L120,20', c: [[100, 30, 15, false]] }],
  squad: ['Squad', { c: [[100, 30, 7.5, true]] }],
  section: ['Section', { c: [[85, 30, 7.5, true], [115, 30, 7.5, true]] }],
  platoon: ['Platoon / detachment', { c: [[70, 30, 7.5, true], [100, 30, 7.5, true], [130, 30, 7.5, true]] }],
  company: ['Company / battery / troop', { d: 'M100,40v-25' }],
  battalion: ['Battalion / squadron', { d: 'M90,40v-25M110,40v-25' }],
  regiment: ['Regiment / group', { d: 'M80,40v-25M100,40v-25M120,40v-25' }],
  brigade: ['Brigade', { d: 'M87.5,40l25,-25m0,25l-25,-25' }],
  division: ['Division', { d: 'M70,40l25,-25m0,25l-25,-25M105,40l25,-25m0,25l-25,-25' }],
  command: ['Command', { d: 'M70,27.5h25m-12.5,12.5v-25M105,27.5h25m-12.5,12.5v-25' }],
};
const WORD = { team: 'team', crew: 'team', squad: 'squad', section: 'section', platoon: 'platoon', detachment: 'platoon', company: 'company', battery: 'company', troop: 'company', battalion: 'battalion', squadron: 'battalion', regiment: 'regiment', group: 'regiment', brigade: 'brigade', division: 'division', command: 'command' };

// The element's own name: no bracketed notes, and nothing after a comma, a dot separator or "and its …".
const core = title => title.replace(/\([^)]*\)/g, ' ').split(/,| · | and its | - /)[0].replace(/\s+/g, ' ').trim();
// "Transportation Squad 1", "Fire Team A", "Medical Team x 3": the running number is not part of the name.
const unnumbered = name => name.replace(/ (x )?\d+$| [A-D]$/, '');
const isPlain = name => /\boffices?\b|^combat (service support )?units?\b/i.test(name) || /\b(staff|positions?|branch|department|directorate|committee|leader|officer|commander|deputy|chief|advis[eo]rs?|aides?|sergeant major|driver|clerk|rifleman|loader|bearer|gunner|nco|aid-?man|medic)$/i.test(name);
const isHeadquarters = name => /\b(headquarters|hq|HHC|HHB|HHSC|HHSB)\b|\bcommand (section|group|post)$/i.test(name) && !/headquarters support group/i.test(name);

export function echelonOf(title) {
  const name = unnumbered(core(title));
  if (isPlain(name) || /^command group$/i.test(name)) return null;
  if (/^(HHC|HHSC)$/.test(name)) return 'company';
  if (/^brigade combat team$/i.test(name)) return 'brigade';
  // "Company headquarters" is the headquarters element inside the company, not the company.
  if (/\b(headquarters|hq)$/i.test(name)) return null;
  const word = name.match(/\b([A-Za-z]+)$/)?.[1].toLowerCase();
  const echelon = Object.hasOwn(WORD, word ?? '') ? WORD[word] : null;
  if (!echelon) return null;
  // "Division" and "Command" are also office names, so only field formations get the mark.
  if (echelon === 'division' && !/^(infantry|armou?r|mountain|mechani[sz]ed)( infantry)? division$/i.test(name)) return null;
  if (echelon === 'command' && !/\b(doctrine|support|reserve|management|operations) command$/i.test(name)) return null;
  return echelon;
}
export function functionOf(title) {
  const name = core(title);
  for (const [pattern, value] of FUNCTIONS) {
    const match = name.match(pattern);
    if (match) return typeof value === 'function' ? value(match, title) : value;
  }
  return null;
}
// Branches a headquarters element takes from the unit it belongs to.
const BRANCH = new Set([...Object.keys(ICONS), 'MI', 'MP', 'EW', 'CYB', 'EOD', 'SF', 'RGR', 'SOF', 'DOG', 'CSS']);

// above: titles of the units over this element, nearest first.
export function symbolFor(title, above = [], fallback = '') {
  const name = core(title);
  const headquarters = isHeadquarters(name);
  const echelon = echelonOf(title);
  let icon = functionOf(title);
  if (headquarters && (!icon || !BRANCH.has(icon))) {
    icon = null;
    for (const source of [title, ...above].flatMap((text, i) => [i ? text : '', text.split(',').slice(1).join(' ')])) {
      const found = source ? functionOf(source) : null;
      if (found && BRANCH.has(found)) { icon = found; break; }
    }
  }
  const plain = isPlain(name) || (!echelon && !headquarters && !/\b(schools?|hospital|dispensary|clinic|center|unit)\b/i.test(name));
  if (plain) return { plain: true, icon: icon && !Object.hasOwn(ICONS, icon) ? icon : fallback, echelon: null, headquarters: false, marks: [] };
  const marks = [];
  if (/\bairborne\b|\(A\)/i.test(title) && icon === 'SF') marks.push('airborne');
  if (/\(reinforced\)/i.test(title)) marks.push('reinforced');
  return { plain: false, icon: icon ?? (headquarters ? null : fallback), echelon, headquarters, marks };
}

const shapes = ({ d, f, c } = {}) => (d ? `<path d="${d}"/>` : '') + (f ? `<path fill="#1d231a" d="${f}"/>` : '') + (c || []).map(([x, y, r, fill]) => `<circle${fill ? ' fill="#1d231a"' : ''} cx="${x}" cy="${y}" r="${r}"/>`).join('');
// One hidden sprite per page; every chart box refers to it, so a symbol costs a few bytes.
export function symbolSprite() {
  const part = (id, body) => `<g id="ms-${id}">${body}</g>`;
  return '<svg class="org-sprite" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
    + part('frame', '<rect fill="#80e0ff" x="25" y="50" width="150" height="100"/>')
    + part('plain', '<rect fill="#fffdf5" stroke="#8a8470" stroke-width="3" x="25" y="60" width="150" height="80" rx="22"/>')
    + part('hq', shapes({ d: 'M25,80H175' }))
    + part('airborne', shapes({ d: 'M75,140C75,125 100,125 100,140C100,125 125,125 125,140' }))
    + Object.entries(ICONS).map(([id, icon]) => part(id, shapes(icon))).join('')
    + Object.entries(ECHELONS).map(([id, [, body]]) => part('e-' + id, shapes(body))).join('') + '</defs></svg>';
}
const textSize = text => [0, 45, 42, 35, 32, 28, 25][Math.min(text.length, 6)];
export function symbolSvg(symbol, e) {
  const use = id => `<use href="#ms-${id}"/>`;
  const drawn = symbol.icon && Object.hasOwn(ICONS, symbol.icon);
  const letters = symbol.icon && !drawn ? `<text x="100" y="${symbol.headquarters ? 118 : 112}" font-size="${textSize(symbol.icon)}">${e(symbol.icon)}</text>` : '';
  return `<svg class="org-sym" viewBox="17 6 166 152" aria-hidden="true" focusable="false">${use(symbol.plain ? 'plain' : 'frame')}${drawn && !symbol.plain ? use(symbol.icon) : letters}${symbol.headquarters ? use('hq') : ''}${symbol.marks.includes('airborne') ? use('airborne') : ''}${symbol.echelon ? use('e-' + symbol.echelon) : ''}${symbol.marks.includes('reinforced') ? '<text x="150" y="40" font-size="24">(+)</text>' : ''}</svg>`;
}
// What each drawn part means, for "Reading the symbol" in the detail panel (assets/unit-organizations.js reads it
// from the page and decodes the parts of the tapped box's own symbol). Shapes are named only where the drawing is plain.
const SHAPES = { inf: 'Crossed diagonals', mech: 'Crossed diagonals and an oval', armour: 'Oval, a vehicle track', recon: 'One diagonal', arty: 'Solid dot', sparty: 'Dot inside an oval', ad: 'Dome along the bottom', at: 'Upside-down V', signal: 'Zigzag, a lightning flash', med: 'Cross', mtf: 'Cross with two short bars', supply: 'Bar across the lower part' };
const MARKS = { team: 'Circle with a stroke', squad: 'One dot', section: 'Two dots', platoon: 'Three dots', company: 'One bar', battalion: 'Two bars', regiment: 'Three bars', brigade: 'One X', division: 'Two Xs', command: 'Two crosses' };
export function symbolLegend() {
  const parts = {
    frame: ['Light-blue rectangle', 'A friendly land unit'],
    plain: ['Rounded box', 'An office, staff or position, not a unit symbol'],
    hq: ['Line across the top of the frame', 'Headquarters element'],
    airborne: ['Two arcs at the bottom', 'Airborne'],
  };
  for (const [id, icon] of Object.entries(ICONS)) parts[id] = [SHAPES[id] || 'Icon inside the frame', icon.name];
  for (const [id, [name]] of Object.entries(ECHELONS)) parts['e-' + id] = [MARKS[id] + ' above the frame', 'Size: ' + name];
  return { parts, letters: LETTERS };
}
export const symbolLegendScript = () => `<script type="application/json" id="ms-legend">${JSON.stringify(symbolLegend()).replace(/</g, '\\u003c')}</script>`;

// Key entries for the symbols one plate uses: [symbol, meaning].
export function symbolKey(symbols) {
  const key = new Map();
  const blank = { plain: false, icon: null, echelon: null, headquarters: false, marks: [] };
  for (const s of symbols) {
    if (!s.plain && s.icon && Object.hasOwn(ICONS, s.icon)) key.set('i' + s.icon, [{ ...blank, icon: s.icon }, ICONS[s.icon].name]);
    if (!s.plain && s.icon && Object.hasOwn(LETTERS, s.icon)) key.set('l' + s.icon, [{ ...blank, icon: s.icon }, LETTERS[s.icon]]);
    if (s.headquarters) key.set('hq', [{ ...blank, headquarters: true }, 'Headquarters element']);
    if (s.marks.includes('airborne')) key.set('airborne', [{ ...blank, marks: ['airborne'] }, 'Airborne']);
    if (s.marks.includes('reinforced')) key.set('reinforced', [{ ...blank, marks: ['reinforced'] }, 'Reinforced']);
  }
  for (const id of Object.keys(ECHELONS)) if (symbols.some(s => s.echelon === id)) key.set('e' + id, [{ ...blank, echelon: id }, ECHELONS[id][0]]);
  if (symbols.some(s => !s.plain && s.icon && !Object.hasOwn(ICONS, s.icon) && !Object.hasOwn(LETTERS, s.icon))) key.set('abbr', [{ ...blank, icon: 'ABC' }, 'Other letters · abbreviation of the printed title (no standard icon)']);
  if (symbols.some(s => s.plain)) key.set('plain', [{ ...blank, plain: true, icon: '' }, 'Rounded box · office, staff or position (not a unit symbol)']);
  return [...key.values()];
}
