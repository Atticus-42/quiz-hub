import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadOrganizations, loadOrganizationPages, renderOrganizations } from '../unit-organizations.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
// The atlas renders a hub plus one page per collection; collect every render call by path.
const renderedPages = esc => { const out = {}; renderOrganizations(root, (...args) => { out[args[0]] = args; }, esc); return out; };

test('atlas pages: hub links every collection, each formation sits on one page and chart links stay on their page', () => {
 const groups = loadOrganizations(root);
 const { pages, pageOf } = loadOrganizationPages(root);
 assert.equal(Object.keys(pageOf).length, groups.length);
 const rendered = renderedPages(s => String(s));
 const hub = rendered['library/unit-organization/index.html'][5];
 for (const page of pages) {
  assert.match(hub, new RegExp('href="' + page.key + '/"'));
  const html = rendered['library/unit-organization/' + page.key + '/index.html'][5];
  for (const id of page.groups) assert.match(html, new RegExp('id="' + id + '" aria-labelledby'));
  assert.doesNotMatch(html, /href="sources\//, page.key + ': excerpt links climb one folder');
 }
 // Each page stays light enough for a phone.
 for (const [path, args] of Object.entries(rendered)) assert.ok(args[5].length < 2_500_000, path + ' is under 2.5 MB');
});
test('organization evidence links resolve to available PDFs and exact pages', () => {
 const data=loadOrganizations(root);
 assert.ok(data.length>=3);
 for(const group of data){
  assert.ok(group.sources.length);
  for(const s of group.sources){
   if(s.toe){ assert.ok(['DND-approved PA TO 2019','PA TOE s-2025, 22 May 2025'].includes(s.edition),s.edition); assert.ok(s.label&&s.locator); assert.equal(s.file,undefined); continue; }
   assert.ok(existsSync(root+'library/files/'+s.file+'.pdf')); assert.ok(Number.isInteger(s.page)&&s.page>0);
  }
 }
});
test('documented nine-person squad counts existing marksman once',()=>{
 const data=loadOrganizations(root);
 const walk=n=>[n,...(n.children||[]).flatMap(walk)];
 const squad=data.flatMap(x=>walk(x.tree)).find(n=>n.id==='rifle-squad');
 assert.equal(squad.personnel,9);
 assert.equal(squad.children.reduce((n,c)=>n+c.personnel*(c.quantity||1),0),9);
 assert.equal(squad.officers,undefined);
 assert.equal(squad.children[1].title,'Fire Team A');
 assert.equal(squad.children[2].title,'Fire Team B');
 assert.equal(squad.children[2].children.at(-1).title,'Rifleman');
});
test('native trees preserve unknown counts, attachments and direct references',()=>{
 const pages=renderedPages(s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'));
 assert.ok(pages['library/unit-organization/index.html']);
 const output=pages['library/unit-organization/to-2019/index.html'];
 assert.equal(output[0],'library/unit-organization/to-2019/index.html');
 assert.match(output[5],/<details/);assert.match(output[5],/<summary/);
 assert.match(output[5],/Not specified/);assert.match(output[5],/Attached/);
 assert.match(output[5],/pam-3-0101-04.pdf#page=14/);
 assert.doesNotMatch(output[5],/iframe|<canvas/);
});

test('restricted sources cannot be introduced as organization downloads',()=>{
 const fixture=mkdtempSync(join(tmpdir(),'organization-test-'));
 try {
  mkdirSync(join(fixture,'data'));mkdirSync(join(fixture,'library/files'),{recursive:true});
  writeFileSync(join(fixture,'library/files/restricted.pdf'),'fixture');
  writeFileSync(join(fixture,'data/library.json'),JSON.stringify({manuals:[{file:'restricted',restricted:true}],lessonSources:{}}));
  writeFileSync(join(fixture,'data/unit-organizations.json'),JSON.stringify([{id:'example',sources:[{file:'restricted',page:1}],tree:{title:'Example'}}]));
  assert.throws(()=>loadOrganizations(fixture),/Unavailable organization source/);
 } finally { rmSync(fixture,{recursive:true,force:true}); }
});

test('EW provisional personnel exclude parenthesized dual designations and preserve conflicting HQ total',()=>{
 const ew=loadOrganizations(root).find(g=>g.id==='ew-company');
 assert.equal(ew.tree.personnel,undefined);
 const hq=ew.tree.children[0];assert.equal(hq.sourceTotal,4);assert.equal(hq.personnel,8);assert.equal(hq.officers,2);assert.equal(hq.ep,6);
 for(const platoon of ew.tree.children.slice(1)){
  assert.equal(platoon.personnel,11);assert.equal(platoon.officers,1);assert.equal(platoon.ep,10);
  assert.equal(platoon.children.reduce((n,x)=>n+x.personnel,0),11);
 }
 const walk=n=>[n,...(n.children||[]).flatMap(walk)];
 const dual=walk(ew.tree).filter(n=>n.dualDesignation);
 assert.equal(dual.length,32);assert.ok(dual.every(n=>n.personnel===undefined&&n.rawRequirement==='(1)'));
 assert.match(ew.notes.join(' '),/Neither is presented as a confirmed/);
});

test('every formation has a connected schematic and source-derived subunit labels',async()=>{
 const {renderOrganizationCharts}=await import('../organization-charts.mjs');
 for(const group of loadOrganizations(root)){
  const html=renderOrganizationCharts(group,x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;'));
  assert.match(html,/org-chart-parent/);assert.match(html,/org-chart-branches/);
  assert.match(html,/tabindex="0" role="region"/);
  for(const child of group.tree.children) assert.ok(html.includes(child.title.replaceAll('&','&amp;')));
  assert.match(html,/Schematic teaching graphic/);
 }
});

test('TOE groups (2019 and 2025): every counted parent equals its children and totals match the approved charts',()=>{
 const data=loadOrganizations(root);
 const walk=n=>[n,...(n.children||[]).flatMap(walk)];
 const toe=data.filter(g=>g.estimate==='toe');
 assert.ok(toe.length>=10);
 for(const g of toe){
  assert.ok(g.sources.some(s=>s.toe&&['DND-approved PA TO 2019','PA TOE s-2025, 22 May 2025'].includes(s.edition)),g.id);
  for(const n of walk(g.tree)){
   const kids=(n.children||[]).filter(c=>c.personnel!==undefined&&!c.relation);
   if(n.personnel===undefined||!kids.length||kids.length!==(n.children||[]).filter(c=>!c.relation).length) continue;
   assert.equal(kids.reduce((t,c)=>t+c.personnel*(c.quantity||1),0),n.personnel,g.id+' / '+n.title);
  }
 }
 const total=id=>{const t=data.find(g=>g.id===id).tree;return [t.officers,t.ep,t.civilians||0];};
 assert.deepEqual(total('signal'),[169,1713,55]);
 assert.deepEqual(total('infantry-division'),[516,6528,78]);
 assert.deepEqual(total('armor-division'),[384,4630,28]);
 assert.deepEqual(total('infantry-battalion'),[32,570,0]);
 assert.deepEqual(total('infantry'),[5,130,0]);
 assert.deepEqual(total('artillery-signal'),[17,199,0]);
 // TOE s-2025 (22 May 2025) recaps: division combat units = 3 brigade HHC + 9 battalions + 3 reconnaissance companies.
 assert.deepEqual(total('infantry-division-combat-units-2025'),[330,5415,0]);
 assert.deepEqual(total('infantry-brigade-hq-2025'),[15,81,0]);
 assert.deepEqual(total('infantry-battalion-2025'),[30,543,0]);
 assert.deepEqual(total('division-reconnaissance-company-2025'),[5,95,0]);
 // TOE s-2025 Signal Regiment recaps: HHC + TSS + CSBn + NETBn + 11 SBn + SIMBn + Cyber Battalion.
 assert.deepEqual(total('signal-2025'),[205,1842,69]);
 assert.deepEqual(total('command-signal-battalion-2025'),[9,110,14]);
 assert.deepEqual(total('network-enterprise-technology-battalion-2025'),[10,117,13]);
 assert.deepEqual(total('signal-battalion-2025'),[9,115,1]);
 assert.deepEqual(total('signal-installation-maintenance-battalion-2025'),[9,112,7]);
 assert.deepEqual(total('cyber-battalion-2025'),[25,120,14]);
});
test('TOE citations are text-only, carry no URL and no equipment quantities',()=>{
 const raw=readFileSync(root+'data/unit-organizations.json','utf8');
 assert.doesNotMatch(raw,/https?:\/\//);
 assert.doesNotMatch(raw,/Table of Equipment|TE S2019/i);
 let output;renderOrganizations(root,(...args)=>{output=args},s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'));
 assert.match(output[5],/DND-approved PA TO 2019/);
 assert.match(output[5],/class="org-source-ref"/);
 assert.doesNotMatch(output[5],/href="[^"]*TOE/i);
});

test('dual-designated elements show their parenthesized figures, cite a sheet and never add to totals',async()=>{
 const {renderOrganizationCharts}=await import('../organization-charts.mjs');
 const data=loadOrganizations(root);
 const walk=n=>[n,...(n.children||[]).flatMap(walk)];
 const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;');
 let dualCount=0;
 for(const g of data){
  const dual=walk(g.tree).filter(n=>n.dualPersonnel!==undefined);
  dualCount+=dual.length;
  for(const n of dual){
   assert.equal(n.personnel,0,'added strength stays 0: '+n.title);
   assert.ok(n.dualPersonnel===null||Number.isInteger(n.dualPersonnel),n.title);
   assert.match(n.dualSource,/sheet “[^”]+” · rows \d+–\d+|basic document(?: \([^)]+\))? · page \d+ · /i,'dual figures cite a sheet and rows: '+n.title);
  }
  const html=renderOrganizationCharts(g,esc);
  if(dual.length){
   assert.match(html,/dual-designated/);assert.match(html,/\(n\) · dual-designated, not added to totals/);assert.match(html,/org-chart-card is-dual/);
   assert.doesNotMatch(html,/\b0 personnel/,g.id+': no "0 personnel" for dual-designated elements');
   assert.doesNotMatch(html,/\b0 officers \/ 0 EP/,g.id);
  }
 }
 assert.ok(dualCount>=36,String(dualCount));
 const rear=walk(data.find(g=>g.id==='signal-battalion').tree).find(n=>n.title==='Message Center Team'&&n.dualPersonnel!==undefined);
 assert.deepEqual([rear.dualPersonnel,rear.dualOfficers,rear.dualEp],[6,0,6]);
 const html=renderOrganizationCharts(data.find(g=>g.id==='signal-battalion'),esc);
 assert.match(html,/\(6\) personnel · \(0\) officers \/ \(6\) EP · dual-designated/);
});

test('chart symbols follow the printed titles: branch, echelon and headquarters element',async()=>{
 const {symbolFor,symbolSprite}=await import('../military-symbols.mjs');
 const s=(title,above=[])=>{const x=symbolFor(title,above,'*');return x.plain?'plain':(x.headquarters?'HQ+':'')+(x.icon??'-')+'/'+(x.echelon??'-')+x.marks.map(m=>'+'+m).join('')};
 for(const [title,expected,above] of [
  ['Signal Battalion','signal/battalion'],['Signal Installation and Maintenance Company','signal/company'],['Infantry Battalion (Heavy)','inf/battalion'],
  ['Mechanized Infantry Battalion','mech/battalion'],['Tank Battalion','armour/battalion'],['Armor Maintenance Battalion','maint/battalion'],['Infantry Division','inf/division'],
  ['Brigade Combat Team','*/brigade'],['Training and Doctrine Command','TNG/command'],['Military Police Company (Reinforced)','MP/company+reinforced'],
  ['Special Forces Company (Airborne)','SF/company+airborne'],['Field Artillery Battalion (155mm Self-Propelled)','sparty/battalion'],['Rifle squad','inf/squad'],['Scout Platoon','recon/platoon'],
  ['Headquarters and Headquarters Company','HQ+signal/company',['Signal Battalion']],['Company headquarters','HQ+inf/-',['Rifle company']],
  ['Headquarters and Headquarters Company, Engineer Brigade','HQ+eng/company'],['Command Group','HQ+-/-'],['Transportation Squad 1','trans/squad'],
  // Offices, staffs and single positions are not units; an office called a division is not an XX.
  ['Branch staff','plain'],['Office of the Assistant Chief of Staff for Intelligence, G2','plain'],['Automatic rifleman','plain'],['Administrative Division','plain'],
  // Electronics and network elements are not electronic warfare or physical security.
  ['Electronics Squad','ELEC/squad'],['Network Security Squad','NET/squad'],['Electronic Warfare Platoon','EW/platoon'],
 ])assert.equal(s(title,above),expected,title);
 const ids=new Set([...symbolSprite().matchAll(/<g id="([^"]+)"/g)].map(m=>m[1]));
 for(const html of Object.values(renderedPages(x=>String(x))).map(args=>args.join('\n'))){
  for(const [,id] of html.matchAll(/<use href="#(ms-[^"]+)"/g))if(!ids.has(id))assert.fail('missing symbol '+id);
  if(html.includes('class="org-chart"'))assert.equal((html.match(/class="org-sprite"/g)||[]).length,1,'one sprite per page');
 }
});

test('unreadable dual figures render as (—), never 0, and every chart emblem has a label',async()=>{
 const {renderOrganizationCharts}=await import('../organization-charts.mjs');
 const group={id:'x',title:'X',tag:'t',estimate:'toe',tree:{title:'X',children:[{title:'Message Center Team',personnel:0,officers:0,ep:0,dualPersonnel:null,dualOfficers:null,dualEp:null,dualSource:'sheet “S” · rows 1–2'}]}};
 const html=renderOrganizationCharts(group,x=>x);
 assert.match(html,/\(—\) personnel · \(—\) officers \/ \(—\) EP · dual-designated/);
 assert.match(html,/>MSG</);
 for(const g of loadOrganizations(root)){
  const out=renderOrganizationCharts(g,x=>String(x));
  assert.doesNotMatch(out,/org-chart-emblem[^>]*aria-hidden="true"><\/span>/,g.id+': empty emblem');
 }
});

test('organization charts scroll inside their frame on small screens instead of clipping',()=>{
 const css=readFileSync(root+'assets/unit-organizations.css','utf8');
 assert.match(css,/\.org-chart-viewport\{[^}]*overflow-x:auto/);
 assert.match(css,/\.org-chart-branches\{justify-content:safe center\}/);
});

// ---- Excerpt source PDFs and the interactive layer ----
import { readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
const escHtml = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const pdfPages = buffer => (buffer.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
const pdfText = buffer => {
 const raw = buffer.toString('latin1');
 let text = raw;
 const re = /stream\r?\n/g; let m;
 while ((m = re.exec(raw))) {
  const end = raw.indexOf('endstream', m.index + 7); if (end < 0) break;
  try { text += inflateSync(Buffer.from(raw.slice(m.index + m[0].length, end), 'latin1')).toString('latin1'); } catch { /* not a Flate stream */ }
 }
 return text;
};

test('every TOE citation opens an excerpt PDF at a page inside the file', () => {
 const data = loadOrganizations(root);
 const cache = new Map();
 let checked = 0;
 for (const group of data) for (const source of group.sources.filter(s => s.toe)) {
  assert.equal(source.pdf, 'sources/' + group.id + '.pdf', group.id);
  assert.ok(Number.isInteger(source.pdfPage) && source.pdfPage >= 2, group.id + ': page 1 is the cover');
  if (!cache.has(source.pdf)) cache.set(source.pdf, readFileSync(root + 'library/unit-organization/' + source.pdf));
  assert.ok(source.pdfPage <= pdfPages(cache.get(source.pdf)), group.id + ': pdfPage within the page count');
  checked++;
 }
 assert.ok(checked >= 30);
});

test('excerpt PDFs: only the cited units, no equipment files, no metadata, cover states the omission', () => {
 const dir = root + 'library/unit-organization/sources/';
 const ids = new Set(loadOrganizations(root).map(g => g.id));
 const files = readdirSync(dir);
 assert.ok(files.length >= 10);
 for (const name of files) {
  assert.match(name, /^[a-z0-9-]+\.pdf$/);
  assert.ok(ids.has(name.slice(0, -4)), 'unexpected file ' + name);
  assert.doesNotMatch(name, /toe|table-of-equipment|equipment|\bte\b/i);
  const buffer = readFileSync(dir + name);
  assert.ok(buffer.length < 3 * 1024 * 1024, name + ' stays under 3 MB');
  assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
  assert.doesNotMatch(buffer.toString('latin1'), /\/(Author|Creator|Producer)\s*\([^)\s]/, name + ' carries no author or tool metadata');
  const text = pdfText(buffer);
  assert.match(text, /Equipment tables omitted/, name);
  assert.doesNotMatch(text, /APPROVED AFP TABLE OF EQUIPMENT/i, name);
 }
 // Every group that cites the TO has an excerpt, and every excerpt is cited.
 const cited = new Set(loadOrganizations(root).filter(g => g.sources.some(s => s.toe)).map(g => g.id + '.pdf'));
 assert.deepEqual([...cited].sort(), files.slice().sort());
});

test('excerpt PDFs are not listed in the Library', () => {
 for (const file of ['library/index.html', 'data/library.json', 'data/library-index.json']) {
  if (!existsSync(root + file)) continue;
  assert.doesNotMatch(readFileSync(root + file, 'utf8'), /unit-organization\/sources|sources\/[a-z0-9-]+\.pdf/, file);
 }
 const ids = new Set(loadOrganizations(root).map(g => g.id + '.pdf'));
 for (const name of readdirSync(root + 'library/files')) assert.ok(!ids.has(name), name + ' must not be in the Library');
});

test('chart page carries the detail panel, node paths, source links and drill-down trail', () => {
 const output = renderedPages(escHtml)['library/unit-organization/to-2019/index.html'];
 const html = output[5];
 assert.match(html, /id="org-panel" role="dialog"/);
 assert.match(html, /aria-labelledby="org-panel-title"/);
 assert.match(html, /id="org-panel-close"/);
 assert.match(output[6].scripts, /unit-organizations\.js/);
 assert.match(html, /data-node="r\.1"/);
 assert.match(html, /class="org-source-link" href="\.\.\/sources\/signal\.pdf#page=3"/);
 assert.match(html, /<a class="org-source-ref" href="\.\.\/sources\/command-signal-battalion\.pdf#page=2"/);
 const json = /<script type="application\/json" id="org-data">([^<]+)<\/script>/.exec(html);
 assert.ok(json);
 const panel = JSON.parse(json[1]);
 assert.equal(panel.parent['command-signal-battalion'], 'signal');
 assert.equal(panel.parent.infantry, 'infantry-battalion');
 assert.equal(panel.groups.signal.nodes.r.kids.length, 6);
 assert.ok(panel.groups.signal.sources.some(s => s.kind === 'excerpt' && /^\.\.\/sources\/signal\.pdf#page=\d+$/.test(s.href)));
 assert.ok(panel.groups.signal.sources.some(s => s.kind === 'library' && /^\.\.\/\.\.\/files\/pam-6-0102\.pdf#page=16$/.test(s.href)));
 // Static drill-down links and breadcrumbs work without JavaScript.
 assert.match(html, /<a class="org-chart-open" href="#command-signal-battalion">/);
 assert.match(html, /data-trail="infantry"[^>]*><ol><li><a href="#infantry-division">[^]*?<a href="#infantry-battalion">/);
});

test('every chart link points at an existing formation and every box has a node entry', () => {
 const groups = loadOrganizations(root);
 const ids = new Set(groups.map(g => g.id));
 const walk = n => [n, ...(n.children || []).flatMap(walk)];
 for (const g of groups) for (const n of walk(g.tree)) if (n.chart) assert.ok(ids.has(n.chart) && n.chart !== g.id, n.title);
 const rendered = renderedPages(escHtml);
 const { pageOf } = loadOrganizationPages(root);
 for (const g of groups) {
  const output = rendered['library/unit-organization/' + pageOf[g.id] + '/index.html'];
  const panel = JSON.parse(/id="org-data">([^<]+)</.exec(output[5])[1]);
  const nodes = panel.groups[g.id].nodes;
  const start = output[5].indexOf('id="' + g.id + '" aria-labelledby');
  const section = output[5].slice(start, output[5].indexOf('</section>', start));
  for (const [, path] of section.matchAll(/data-node="(r[0-9.]*)"/g)) assert.ok(nodes[path], g.id + ' ' + path);
 }
});

test('interactive script handles Escape, focus return, hash routes, expand state and reduced motion', () => {
 const js = readFileSync(root + 'assets/unit-organizations.js', 'utf8');
 const css = readFileSync(root + 'assets/unit-organizations.css', 'utf8');
 assert.match(js, /'Escape'/);
 assert.match(js, /aria-expanded/);
 assert.match(js, /prefers-reduced-motion: reduce/);
 assert.match(js, /lastTrigger/);
 assert.match(js, /hashchange/);
 assert.match(js, /aria-modal/);
 assert.match(css, /\.org-panel\{[^}]*position:fixed/);
 assert.match(css, /@media \(max-width:800px\)\{[^@]*\.org-panel\{top:auto/);
 assert.match(css, /prefers-reduced-motion:reduce/);
 assert.match(css, /\.org-chart-viewport\{[^}]*overflow-x:auto/);
});

test('the atlas finder indexes every formation and element, and every result opens an existing panel', () => {
 const index = JSON.parse(readFileSync(root + 'library/unit-organization/search.json', 'utf8'));
 const groups = loadOrganizations(root);
 assert.equal(index.formations.length, groups.length);
 const walkAll = n => [n, ...(n.children || []).flatMap(walkAll)];
 assert.equal(index.elements.length, groups.reduce((n, g) => n + walkAll(g.tree).length - 1, 0), 'every element below each formation');
 for (const [c, id] of index.formations) {
  const html = readFileSync(root + 'library/unit-organization/' + index.collections[c][0] + '/index.html', 'utf8');
  assert.ok(html.includes('id="' + id + '"'), id + ' is on its collection page');
 }
 for (const [title, f, path] of index.elements.slice(0, 400)) {
  const g = groups.find(x => x.id === index.formations[f][1]);
  const node = path.split('.').slice(1).reduce((n, i) => n.children[+i], g.tree);
  assert.equal(node.title, title, path);
 }
 const hub = readFileSync(root + 'library/unit-organization/index.html', 'utf8');
 assert.match(hub, /id="org-find"/);
 assert.match(hub, /assets\/org-finder\.js/);
});

test('reading the symbol: every drawn part has a meaning, each chart page carries the legend once, and phones get the stack view', async () => {
 const { symbolSprite, symbolLegend, symbolLegendScript } = await import('../military-symbols.mjs');
 const { parts, letters } = symbolLegend();
 for (const [, id] of symbolSprite().matchAll(/<g id="ms-([^"]+)"/g)) assert.ok(parts[id] && parts[id].every(text => typeof text === 'string' && text.length > 2), 'legend explains ms-' + id);
 assert.deepEqual(parts['e-battalion'], ['Two bars above the frame', 'Size: Battalion / squadron']);
 assert.equal(parts.signal[1], 'Signal');
 assert.equal(letters.MI, 'Military intelligence');
 assert.doesNotMatch(symbolLegendScript(), /<\/(?!script>$)/, 'the legend cannot close its script early');
 for (const html of Object.values(renderedPages(x => String(x))).map(args => args.join('\n'))) {
  if (html.includes('class="org-chart"')) assert.equal((html.match(/id="ms-legend"/g) || []).length, 1, 'one legend per chart page');
 }
 const js = readFileSync(root + 'assets/unit-organizations.js', 'utf8');
 const css = readFileSync(root + 'assets/unit-organizations.css', 'utf8');
 assert.match(js, /<h4>Reading the symbol<\/h4>/);
 assert.match(js, /symbolNote\(unit, path\) \+/, 'the panel shows the decoded symbol');
 assert.match(js, /'\[data-node="' \+ path \+ '"\] > \.org-chart-emblem svg'/, 'it decodes the tapped box\'s own symbol');
 const phone = css.slice(css.indexOf('@media (max-width:600px){'));
 assert.match(phone, /\.org-chart-branches\{display:block/);
 assert.match(phone, /\.org-chart-viewport\{overflow-x:visible/);
 assert.match(phone, /\.org-wide-hint\{display:none\}/, 'the "scroll sideways" hint is hidden where nothing scrolls');
});
