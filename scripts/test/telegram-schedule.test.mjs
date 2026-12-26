import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tomorrowInManila, formatSchedule, formatRichSchedule, splitMessage, postTomorrow as postCurrentTomorrow } from '../telegram-schedule.mjs';
import { loadSchedule as loadCurrentSchedule } from '../build.mjs';

// The original menu/date regression cases use their fixed archived week, not whichever week is active.
const loadSchedule = () => loadCurrentSchedule(undefined, join('data','schedules','2026-10-05_2026-10-11.json'));
const postTomorrow = options => postCurrentTomorrow({data:loadSchedule(), ...options});

test('the archived October 19 schedule formats in full without an unavailable notice', async () => {
  const data=loadCurrentSchedule(undefined,join('data','schedules','2026-10-19_2026-10-25.json'));
  const dir=mkdtempSync(join(tmpdir(),'telegram-week4-test-'));
  const calls=[];
  try {
    const result=await postCurrentTomorrow({now:new Date('2026-10-18T12:55:00Z'),data,
      token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async(url,init)=>{calls.push(JSON.parse(init.body));return {ok:true,status:200,json:async()=>({ok:true})};}});
    assert.equal(result.date,'2026-10-19');
    assert.equal(calls.length,1);
    const text=JSON.stringify(calls[0].rich_message);
    for(const block of data.days[0].blocks) assert.ok(text.includes(block.activity));
    assert.ok(text.includes('LOE3 GSOMIA'));
    assert.doesNotMatch(text,/not been uploaded/);
    assert.doesNotMatch(text,/Pork Tocino/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

const plainRich = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(plainRich).join('') : value?.text ? plainRich(value.text) : '';
const richText = message => message.blocks.map(block=>plainRich(block.text)).join('\n');

test('automatic posts are forbidden outside the 19:00 Philippine minute without touching delivery state', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-window-test-'));
  try {
    for(const iso of ['2026-10-05T10:59:59Z','2026-10-05T11:01:00Z','2026-10-05T13:00:00Z','2026-10-05T21:08:12Z']) {
      let calls=0;
      const statePath=join(dir,'sent.json');
      const result=await postTomorrow({scheduled:true,now:new Date(iso),sendClock:()=>new Date(iso),token:'123:fake_token',chatId:'-1001234',statePath,
        fetchFn:async()=>{calls++;return {ok:true,status:200,json:async()=>({ok:true})};}});
      assert.equal(result.reason,'outside-window');
      assert.equal(calls,0);
      assert.equal(existsSync(statePath),false);
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('automatic posts at 19:00 succeed once; crossing 19:01 before the network call skips delivery', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-window-test-'));
  try {
    let calls=0;
    const now=new Date('2026-10-06T11:00:59Z');
    const options={scheduled:true,now,sendClock:()=>now,token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async()=>{calls++;return {ok:true,status:200,json:async()=>({ok:true})};}};
    assert.equal((await postTomorrow(options)).skipped,false);
    assert.equal((await postTomorrow(options)).skipped,true);
    assert.equal(calls,1);
    const missed=await postTomorrow({...options,statePath:join(dir,'late.json'),sendClock:()=>new Date('2026-10-06T11:01:00Z')});
    assert.equal(missed.reason,'outside-window');
    assert.equal(calls,1);
    assert.equal(existsSync(join(dir,'late.json')),false);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('an explicitly requested manual send after 19:00 still posts tomorrow once', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-manual-window-test-'));
  try {
    const calls=[];
    const options={now:new Date('2026-10-06T12:00:00Z'),token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async(url,init)=>{calls.push(JSON.parse(init.body));return {ok:true,status:200,json:async()=>({ok:true})};}};
    assert.equal((await postTomorrow(options)).date,'2026-10-07');
    assert.match(richText(calls[0].rich_message),/Tomorrow’s Schedule/);
    assert.equal((await postTomorrow(options)).skipped,true);
    assert.equal(calls.length,1);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('menus appear at their mess periods with the source notice', () => {
  const data=loadSchedule();
  assert.equal(data.days.filter(day=>day.blocks.filter(block=>block.menu?.length).length===3).length,7);
  assert.deepEqual(data.days[0].blocks.find(block=>block.activity==='Morning Mess').menu,
    ['Pork Tocino','Tomato & Cucumber Salad','Non-Beef tapa','Coffee','Soup']);
  for(const day of data.days) {
    const text=richText(formatRichSchedule(data,day.date));
    for(const block of day.blocks) for(const item of block.menu || []) assert.ok(text.includes(item));
    assert.ok(text.includes(data.menuNotice));
  }
});

test('an explicit manual date posts today without changing the default tomorrow target', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-date-test-'));
  try {
    const calls=[];
    const options={now:new Date('2026-10-05T04:00:00Z'),date:'2026-10-05',token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'manual.json'),
      fetchFn:async(url,init)=>{calls.push(JSON.parse(init.body));return {ok:true,status:200,json:async()=>({ok:true})};}};
    const result=await postTomorrow(options);
    assert.equal(result.date,'2026-10-05');
    assert.match(richText(calls[0].rich_message),/Today’s Schedule/);
    assert.match(calls[0].reply_markup.inline_keyboard[0][0].url,/#day-2026-10-05$/);
    assert.equal((await postTomorrow(options)).skipped,true);
    assert.equal(tomorrowInManila(options.now),'2026-10-06');
    await assert.rejects(postTomorrow({...options,date:'2026-02-30'}),/valid.*date/i);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('tomorrow uses Philippine dates across midnight, month and year boundaries', () => {
  assert.equal(tomorrowInManila(new Date('2026-10-04T13:00:00Z')), '2026-10-05');
  assert.equal(tomorrowInManila(new Date('2026-10-04T16:00:00Z')), '2026-10-06');
  assert.equal(tomorrowInManila(new Date('2026-12-31T13:00:00Z')), '2027-01-01');
});
test('Telegram-directed group migration retries the same post once at the new group ID', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-migration-test-'));
  try {
    const calls=[];
    const options={now:new Date('2026-10-04T13:00:00Z'),token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async(url,init)=>{calls.push(JSON.parse(init.body));return calls.length===1
        ? {ok:false,status:400,json:async()=>({ok:false,description:'Bad Request: group chat was upgraded to a supergroup chat',parameters:{migrate_to_chat_id:-100999999}})}
        : {ok:true,status:200,json:async()=>({ok:true})};}};
    assert.equal((await postTomorrow(options)).skipped,false);
    assert.equal(calls.length,2);
    assert.equal(calls[1].chat_id,'-100999999');
    assert.deepEqual(calls[1].rich_message,calls[0].rich_message);
    assert.equal((await postTomorrow(options)).skipped,true);
    assert.doesNotMatch(readFileSync(options.statePath,'utf8'),/100999999|fake_token/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('every tomorrow block is included, and missing dates are never replaced with another week', () => {
  const data = loadSchedule(); const text = formatSchedule(data,'2026-10-05');
  for (const block of data.days[0].blocks) {
    assert.ok(text.includes(block.activity));assert.ok(text.includes(block.instructor));
    if(block.venue) assert.ok(text.includes(block.venue));
    if(block.uniform) assert.ok(text.includes(block.uniform));
  }
  assert.match(text, /#day-2026-10-05/);
  const missing = formatSchedule(data,'2026-10-12');
  assert.match(missing,/has not been uploaded/);assert.doesNotMatch(missing,/Reveille/);
  assert.ok(splitMessage(text).every(chunk=>chunk.length<=3900));
  assert.ok(splitMessage('x'.repeat(8200)).every(chunk=>chunk.length<=3900));
});
test('rich rendering retains every field for the entire week and handles missing dates explicitly', () => {
  const data=loadSchedule();
  for(const day of data.days) {
    const plain=richText(formatRichSchedule(data,day.date));
    for(const block of day.blocks) {
      for(const field of ['activity','instructor','venue','uniform','remarks']) {
        if(block[field]) assert.ok(plain.includes(block[field]),`${day.date}: missing ${field}`);
      }
    }
  }
  const missing=richText(formatRichSchedule(data,'2026-10-12'));
  assert.match(missing,/has not been uploaded/);assert.doesNotMatch(missing,/Reveille/);
});
test('successful posts use the group, optional topic and private credentials; repeat runs are skipped', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-test-'));const statePath=join(dir,'sent.json');
  try {
    const calls=[]; const options={now:new Date('2026-10-04T13:00:00Z'),token:'123:fake_token',chatId:'-1001234',topicId:'7',statePath,
      fetchFn:async(url,init)=>{calls.push({url,body:JSON.parse(init.body)});return {ok:true,status:200,json:async()=>({ok:true})};}};
    const result=await postTomorrow(options);assert.equal(result.skipped,false);
    assert.equal(calls[0].body.chat_id,'-1001234');assert.equal(calls[0].body.message_thread_id,7);
    assert.match(calls[0].url,/\/sendRichMessage$/);
    const rich=calls[0].body.rich_message;
    assert.ok(rich.blocks.some(block=>block.type==='heading' && block.text==='Tomorrow’s Schedule'));
    const entries=rich.blocks.find(block=>block.type==='paragraph' && Array.isArray(block.text) && block.text[0]?.type==='bold' && block.text[0].text.startsWith('0430'));
    assert.deepEqual(entries.text[0],{type:'bold',text:'0430 – 0530 · Reveille & Physical Conditioning'});
    assert.deepEqual(entries.text[2],{type:'italic',text:'Instructor: NAB Personnel'});
    assert.ok(entries.text.includes('\n\n'),'explicit blank line separates each activity');
    assert.deepEqual(rich.blocks.at(-1),{type:'footer',text:{type:'italic',text:'Training Directorate announcements take precedence.'}});
    assert.equal(calls.at(-1).body.reply_markup.inline_keyboard[0][0].text,'Full Schedule');
    assert.match(calls.at(-1).body.reply_markup.inline_keyboard[0][0].url,/#day-2026-10-05$/);
    assert.equal(calls.at(-1).body.reply_markup.inline_keyboard[0][1].url,'https://atticus-42.github.io/quiz-hub/');
    assert.deepEqual(calls.at(-1).body.reply_markup.inline_keyboard[1],[
      {text:'Training Directorate',url:'https://atticus-42.github.io/quiz-hub/class/#dir-heading'},
    ]);
    assert.equal((await postTomorrow(options)).skipped,true);
    assert.equal(calls.length,result.messages);
    assert.doesNotMatch(readFileSync(statePath,'utf8'),/fake_token|-1001234/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('rich schedule preserves chronological fields as literal text and scopes bold/italic explicitly', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-test-'));
  try {
    const calls=[];
    const blocks=[
      {time:'2130',activity:'Late <check>',instructor:'A & B',venue:'Hall <1>',uniform:'AU',remarks:'Bring "notes"'},
      {time:'0430-0530',activity:'Early event',instructor:'First instructor',venue:'Ground',uniform:'SGOU'},
      {time:'2130',activity:'Second late event',instructor:'Second instructor',venue:'',uniform:'AU'},
    ];
    await postTomorrow({now:new Date('2026-10-04T13:00:00Z'),data:{days:[{date:'2026-10-05',day:'Monday',blocks}]},
      token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async(url,init)=>{calls.push(JSON.parse(init.body));return {ok:true,status:200,json:async()=>({ok:true})};}});
    const rich=calls[0].rich_message;const plain=richText(rich);
    assert.ok(plain.indexOf('Early event')<plain.indexOf('Late <check>'));
    assert.ok(plain.indexOf('Late <check>')<plain.indexOf('Second late event'));
    assert.match(plain,/Instructor: A & B/);assert.match(plain,/Venue: Hall <1>/);
    assert.match(plain,/Uniform: AU/);assert.match(plain,/Bring "notes"/);
    const spans=rich.blocks.find(block=>block.type==='paragraph' && Array.isArray(block.text) && block.text[0]?.text?.startsWith('0430')).text;
    assert.ok(spans.some(span=>span.type==='bold' && span.text==='2130 · Late <check>'));
    assert.ok(spans.some(span=>span.type==='italic' && span.text==='Note: Bring "notes"'));
    assert.ok(spans.some(span=>span.type==='italic' && span.text==='Instructor: A & B'));
    assert.ok(spans.some(span=>span.type==='italic' && span.text==='Venue: Hall <1>'));
    assert.match(plain,/SGOU\n\n2130/);
    assert.equal(blocks[0].activity,'Late <check>');
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('long rich schedules split only between complete entries without losing activities', async () => {
  const dir=mkdtempSync(join(tmpdir(),'telegram-test-'));
  try {
    const calls=[];const blocks=Array.from({length:150},(_,i)=>({time:'0800-0900',activity:`Activity ${i}: ${'x'.repeat(250)}`,instructor:'Instructor',venue:'Hall',uniform:'AU'}));
    await postTomorrow({now:new Date('2026-10-04T13:00:00Z'),data:{days:[{date:'2026-10-05',day:'Monday',blocks}]},
      token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async(url,init)=>{calls.push(JSON.parse(init.body));return {ok:true,status:200,json:async()=>({ok:true})};}});
    assert.ok(calls.length>1);
    for(const call of calls) {
      const text=richText(call.rich_message);assert.ok(text.length<=26000);
      assert.ok(Array.isArray(call.rich_message.blocks));
    }
    const full=calls.map(call=>richText(call.rich_message)).join('\n');
    for(let i=0;i<150;i++) assert.equal(full.split(`Activity ${i}:`).length-1,1);
    assert.equal(calls[0].reply_markup,undefined);assert.ok(calls.at(-1).reply_markup);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('missing credentials and failed Telegram posts fail without leaking the token or saving success', async () => {
  await assert.rejects(postTomorrow({token:'',chatId:''}),/Configure/);
  const dir=mkdtempSync(join(tmpdir(),'telegram-test-'));
  try {
    await assert.rejects(postTomorrow({token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async()=>{throw Error('https://api.telegram.org/bot123:fake_token/sendMessage');}}),error=>!error.message.includes('fake_token'));
    await assert.rejects(postTomorrow({token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async()=>({ok:false,status:403,json:async()=>({ok:false})})}),/rejected/);
    await assert.rejects(postTomorrow({token:'123:fake_token',chatId:'-1001234',statePath:join(dir,'sent.json'),
      fetchFn:async()=>({ok:false,status:400,json:async()=>({ok:false,description:'Bad Request: chat not found 123:fake_token -1001234 https://secret.example'})})}),
      error=>error.message.includes('chat not found') && !/fake_token|1001234|secret.example/.test(error.message));
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('nights without a schedule carry the Daily Stoic Reflection for that date', async () => {
  const { loadStoic, stoicEntry, displayQuote } = await import('../stoic.mjs');
  const bank = loadStoic(join(import.meta.dirname, '..', '..'));
  assert.ok(bank.entries.length >= 30, 'at least a month of reflections');
  for (const entry of bank.entries) {
    for (const field of ['theme', 'author', 'ref', 'quote', 'discussion', 'tomorrow', 'question']) assert.ok(entry[field]?.trim(), `${entry.ref}: ${field}`);
    assert.ok(Object.hasOwn(bank.translations, entry.author), `${entry.ref}: translation named for ${entry.author}`);
    assert.match(entry.question, /\?$/, `${entry.ref}: the discussion prompt is a question`);
  }
  const dates = Array.from({ length: bank.entries.length }, (_, i) => new Date(Date.UTC(2026, 10, 29 + i)).toISOString().slice(0, 10));
  assert.equal(new Set(dates.map(date => stoicEntry(bank, date).ref + stoicEntry(bank, date).theme)).size, bank.entries.length, 'consecutive days use every entry once per cycle');
  const data = loadSchedule();
  const entry = stoicEntry(bank, '2026-10-12');
  const rich = richText(formatRichSchedule(data, '2026-10-12', undefined, bank));
  assert.match(rich, /has not been uploaded/);
  assert.ok(rich.includes('Daily Stoic Reflection') && rich.includes(displayQuote(entry.quote)) && rich.includes(entry.question), 'the reflection is in the rich post');
  assert.ok(formatSchedule(data, '2026-10-12').includes(entry.discussion), 'and in the plain-text post');
  assert.doesNotMatch(richText(formatRichSchedule(data, '2026-10-06', undefined, bank)), /Stoic/, 'schedule nights are unchanged');
});

test('nights without a timetable still list the website activities that cover the date', async () => {
  const { activitiesOn } = await import('../telegram-schedule.mjs');
  const activities = [
    { when: '30 Nov – 02 Dec 2026', title: 'Pre-CAPEX', start: '2026-11-30', end: '2026-12-02' },
    { when: '30 Nov 2026 · 1300–1600', title: 'Wargaming', detail: 'Brigade MDMP.', start: '2026-11-30' },
    { when: 'TBAL', title: 'Undated party' },
  ];
  assert.deepEqual(activitiesOn(activities, '2026-11-30').map(entry => entry.title), ['Pre-CAPEX', 'Wargaming']);
  assert.deepEqual(activitiesOn(activities, '2026-12-02').map(entry => entry.title), ['Pre-CAPEX']);
  assert.deepEqual(activitiesOn(activities, '2026-12-03'), []);
  const data = { days: [] };
  for (const text of [richText(formatRichSchedule(data, '2026-11-30', undefined, undefined, activities)), formatSchedule(data, '2026-11-30', activities)]) {
    assert.match(text, /detailed timetable has not been uploaded/);
    assert.ok(text.includes('Wargaming') && text.includes('30 Nov 2026 · 1300–1600') && text.includes('Brigade MDMP.'));
    assert.doesNotMatch(text, /Undated party/);
  }
  assert.match(formatSchedule(data, '2026-12-03', activities), /Tomorrow’s schedule has not been uploaded yet/);
});

test('the published no-timetable feed holds the same blocks the sender would post', async () => {
  const { loadStoic, loadActivities, noTimetableBlocks } = await import('../stoic.mjs');
  const root = join(import.meta.dirname, '..', '..');
  const text = readFileSync(join(root, 'schedule', 'no-timetable.json'), 'utf8');
  assert.ok(text.length < 131072, 'small enough for the Worker limit');
  const feed = JSON.parse(text);
  const lastDay = loadCurrentSchedule(undefined, undefined, { allDays: true }).days.at(-1).date;
  assert.ok(Object.keys(feed).length > 0);
  for (const [date, blocks] of Object.entries(feed)) {
    assert.ok(date > lastDay, date + ' has no timetable');
    assert.equal(typeof blocks[0].text, 'string', 'the first block is plain text, never split as a timetable');
    assert.deepEqual(blocks, noTimetableBlocks(loadStoic(root), loadActivities(root), date));
  }
});

test('after the course MAJ WINTERS posts only the Daily Stoic, and the Worker feed matches', async () => {
  const { loadStoic, stoicEntry, dailyStoicBlocks, afterCourse } = await import('../stoic.mjs');
  const root = join(import.meta.dirname, '..', '..');
  const bank = loadStoic(root);
  assert.equal(bank.courseEnd, '2026-12-16');
  assert.equal(afterCourse(bank, '2026-12-16'), false);
  assert.equal(afterCourse(bank, '2026-12-17'), true);
  for (const date of ['2026-12-17', '2027-03-01', '2031-08-15']) {
    const rich = formatRichSchedule({ days: [] }, date, undefined, bank, [{ when: 'x', title: 'Return To Unit', start: '2026-12-17', end: '2031-12-31' }]);
    const text = richText(rich);
    assert.equal(rich.blocks[1].text, 'Daily Stoic Reflection');
    // The target date is the day after the post; the group must see the day it is sent.
    assert.equal(rich.blocks[2].text[0], { '2026-12-17': '16 December 2026', '2027-03-01': '28 February 2027', '2031-08-15': '14 August 2031' }[date] + '\n');
    assert.doesNotMatch(text, /schedule|timetable|Training Directorate|Return To Unit/i, date + ': no schedule talk');
    assert.ok(text.includes(stoicEntry(bank, date).question));
    assert.equal(typeof rich.blocks[4].text, 'object', 'never an array, so the sender does not split it');
    assert.ok(!Array.isArray(rich.blocks[4].text));
  }
  const feed = JSON.parse(readFileSync(join(root, 'schedule', 'daily-stoic.json'), 'utf8'));
  assert.equal(feed.courseEnd, bank.courseEnd);
  // The live Worker reads at most 262,144 bytes; a larger feed made it post nothing from 16 to 23 December 2026.
  assert.ok(readFileSync(join(root, 'schedule', 'daily-stoic.json')).length < 262144, 'within the live Worker read limit');
  assert.ok(feed.entries.length >= 170, 'nearly six months of nights before the feed repeats');
  // The Worker picks entries[(days since epoch) mod n]; it must agree with stoicEntry on every night the feed holds.
  for (let night = 0; night < feed.entries.length; night++) {
    const date = new Date(Date.parse(feed.epoch + 'T00:00:00Z') + night * 864e5).toISOString().slice(0, 10);
    const n = feed.entries.length, days = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(feed.epoch + 'T00:00:00Z')) / 864e5);
    assert.deepEqual(feed.entries[((days % n) + n) % n], dailyStoicBlocks(bank, stoicEntry(bank, date)));
  }
  const nights = JSON.parse(readFileSync(join(root, 'schedule', 'no-timetable.json'), 'utf8'));
  assert.ok(Object.keys(nights).every(date => date <= bank.courseEnd), 'no schedule notice after the course');
});

test('the home page can load each night\'s reflection, and its date rule matches the bot', async () => {
  const { loadStoic, stoicEntry, stoicEntryFiles, displayQuote } = await import('../stoic.mjs');
  const root = join(import.meta.dirname, '..', '..');
  const bank = loadStoic(root);
  const files = stoicEntryFiles(bank);
  files.forEach((entry, i) => assert.deepEqual(JSON.parse(readFileSync(join(root, 'schedule', 'stoic', i + '.json'), 'utf8')), entry));
  for (const date of ['2026-12-17', '2027-04-02', '2030-11-30']) {
    const days = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse('2026-01-01T00:00:00Z')) / 864e5);
    assert.equal(files[((days % files.length) + files.length) % files.length].quote, displayQuote(stoicEntry(bank, date).quote), date);
  }
  const hub = readFileSync(join(root, 'index.html'), 'utf8');
  assert.match(hub, /"stoic":\{"end":"2026-12-16","epoch":"2026-01-01","n":366\}/);
  assert.match(hub, /fetch\('schedule\/stoic\/' \+ pick \+ '\.json'\)/);
});
