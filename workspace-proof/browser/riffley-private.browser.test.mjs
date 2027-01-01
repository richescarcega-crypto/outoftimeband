// PRIVATE-WORDS: words said for Personal, for a blackout or before any form was chosen never reach the AI, whatever is tapped
// next; that is a promise on the Privacy page. Riffley's real page, schema, reader and forms, in a real browser. Named
// shortcuts: the app around it is a stand-in (band, role, the filled form and its closing), and every request to the AI
// is caught and refused, so what would have been sent is read from the request itself.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
// Weekdays a few days off: said on that very day, the app rightly asks first whether it's today or next week.
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-US', { weekday: 'long' }); };
const W = `Elks Lodge ${day(2)} at 8 pm`, P = `zebra hearing with Marla ${day(4)} at 3 pm`;
let br; before(async () => { br = await chromium.launch(); }); after(async () => { await br?.close(); });
async function run(steps){const p=await br.newPage({viewport:{width:412,height:900}});
 p.setDefaultTimeout(8000);const sent=[],errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>{const u=r.request().url();if(u.includes('/assist')){sent.push(JSON.parse(r.request().postData()).action+': '+JSON.parse(r.request().postData()).text);return r.abort();}
  return u==='http://x.test/'?r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}):r.abort();});
 await p.goto('http://x.test/');
 await p.evaluate(()=>{Object.assign(window,{OOT_STAGING:true,OOT_ASSIST_URL:'http://x.test',OOT_ASSIST_CONFIRM:true,OOT_BRAND:{name:'App',assistant:'Riffley'},members:[{id:1,name:'Sam Lee'}],ME:9,events:[],_ootBandIdNow:()=>window.B||'b1',_ootIsBandMode:()=>true,_ootBandName:()=>'Band',firebase:{auth:()=>({currentUser:null})}});});
 await p.addScriptTag({content:fs.readFileSync(new URL('../../js/oot-assist.js', import.meta.url),'utf8')});   // its real switch and mark; the forms it opens are stood in for
 await p.evaluate(()=>{const real=OOT_ASSIST;window.OOT_ASSIST={on:real.on,ICON:real.ICON,role:()=>'owner',get:()=>true,register(){},open(a){window.opened=a;return true},fill(){},fromAssistant(s){window.said=s}};});
 for(const f of ['schema','parse','forms','talk','ui'])await p.addScriptTag({content:fs.readFileSync(new URL('../../js/oot-assist'+(f?'-'+f:'')+'.js', import.meta.url),'utf8')});
 const o='#oot-assist ';
 const A={open:()=>p.evaluate(()=>OOT_ASSIST_UI.open()),x:()=>p.click(o+'.as-close'),
  bar:t=>p.fill(o+'.as-find',t),all:()=>p.evaluate(()=>document.querySelector('.as-all').onclick()),
  pick:a=>p.click(o+`.as-task[data-a="${a}"]`),type:t=>p.fill(o+'.as-text',t),change:()=>p.click(o+'.as-task-chip'),
  go:()=>p.click(o+'.as-go'),card:a=>p.click(o+`.as-results [data-a="${a}"]:is(button)`),
  form:async()=>{ // confirm card -> form
    for(let i=0;i<4;i++){await p.waitForTimeout(350);if(await p.isVisible(o+'.as-open-form').catch(()=>0)){await p.click(o+'.as-open-form');await p.waitForTimeout(350);return;}if(await p.isVisible(o+'.as-opt').catch(()=>0))await p.locator(o+'.as-opt').first().click();}
    throw Error('no confirm card')},
  shut:()=>p.evaluate(()=>{said.gone(true)}),
  none:async()=>{await p.waitForTimeout(400);await p.click(o+'.as-notquite');await p.locator(o+'.as-opt',{hasText:'None of these'}).click();await p.waitForTimeout(400)},
  list:()=>p.click(o+'.as-to-list'),mark:()=>{sent.push('---')},moreDraft:async()=>{await p.evaluate(()=>{const F=OOT_ASSIST_FORMS;F.find=()=>({action:'gig',name:'Gig',host:document.body});said.more()});await p.waitForTimeout(200);await p.fill(o+'.as-text',W+', load in at 5');await p.click(o+'.as-close')},band:b=>p.evaluate(b=>{window.B=b},b)};
 try{for(const [k,a] of steps){await A[k](a);await p.waitForTimeout(k==='bar'?300:180);}}catch(e){errs.push('STEP '+e.message.split('\n').slice(0,4).join(' '));}
 const safe=await p.evaluate(()=>document.querySelector('.as-safe')?.textContent);
 await p.close();return {sent,safe:(safe||'').slice(0,40),errs};}

const used = [['open'], ['all'], ['pick', 'gig'], ['type', W], ['go'], ['form'], ['shut'], ['mark'], ['open']], list = (a) => [['all'], ['pick', a]];
const check = async (cases, want) => { for (const [name, steps] of Object.entries(cases)) { const r = await run(steps); assert.deepEqual(r.errs, [], name); const n = r.sent.lastIndexOf('---'); assert.deepEqual(r.sent.slice(n + 1), want, name); } };

test('PW1 words said for Personal or a blackout stay on the phone, however the next form is reached', { timeout: 240000 }, async () => {
  for (const own of ['personal', 'busy']) await check({
    [own + ': none of these, the button, the gig card']: [['open'], ...list(own), ['type', P], ['go'], ['none'], ['go'], ['card', 'gig']],
    [own + ': none of these, the list, gig']: [['open'], ...list(own), ['type', P], ['go'], ['none'], ['list'], ['pick', 'gig'], ['go']],
    [own + ': none of these, closed, opened again, gig from the list']: [['open'], ...list(own), ['type', P], ['go'], ['none'], ['x'], ['open'], ...list('gig'), ['go']],
    [own + ': change, gig']: [['open'], ...list(own), ['type', P], ['change'], ['pick', 'gig'], ['go']],
    [own + ': the form filled and closed, then gig']: [['open'], ...list(own), ['type', P], ['go'], ['form'], ['shut'], ['open'], ...list('gig'), ['go']],
    [own + ', with a closed gig\u2019s words, none of these, gig']: [...used, ...list(own), ['go'], ['none'], ['list'], ['pick', 'gig'], ['go']],
  }, []);
});
test('PW2 words said before any form was chosen stay on the phone, even the same words as a gig before them', { timeout: 120000 }, async () => {
  await check({
    'the same words said afresh': [...used, ['bar', ''], ['bar', W], ...list('gig'), ['go']],
    'new words after a closed gig': [...used, ['bar', ''], ['bar', P], ...list('gig'), ['go']],
    'a word added': [...used, ['bar', W + ' zebra'], ...list('rehearsal'), ['go']],
    'another band': [...used, ['x'], ['band', 'b2'], ['open'], ['bar', W], ...list('gig'), ['go']],
    'said, gig from the list, closed, rehearsal': [['open'], ['bar', P], ...list('gig'), ['go'], ['form'], ['shut'], ['open'], ...list('rehearsal'), ['go']],
  }, []);
});
test('PW3 a band form\u2019s own words still reach the AI for the next band form', { timeout: 120000 }, async () => {
  await check({ 'a closed gig, then a rehearsal': [...used, ...list('rehearsal'), ['go']] }, ['rehearsal: ' + W]);
  await check({ 'none of these, then a rehearsal': [['open'], ...list('gig'), ['type', W], ['go'], ['none'], ['mark'], ['list'], ['pick', 'rehearsal'], ['go']] }, ['rehearsal: ' + W]);
  await check({ 'Personal, then an emptied box and a gig': [['open'], ...list('personal'), ['type', P], ['go'], ['none'], ['list'], ['pick', 'gig'], ['type', ''], ['type', W], ['go']] }, ['gig: ' + W]);
});
