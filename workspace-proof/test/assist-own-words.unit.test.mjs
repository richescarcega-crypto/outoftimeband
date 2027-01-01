// Riffley's sheet, driven through its real handlers on a stand-in page (not a browser; RE9 does this in one): the newest
// words typed are the ones carried on, and words said for Personal or a blackout never reach the AI, even after the sheet is
// closed, opened again and another form is picked. That is a promise on the Privacy page.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = ['oot-assist.js', 'oot-assist-schema.js', 'oot-assist-parse.js', 'oot-assist-ui.js'].map((f) => fs.readFileSync(new URL('../../js/' + f, import.meta.url), 'utf8'));
/** `saved`: the phone has js/oot-assist.js from before an update (no `on`, no mark) or not at all, and the other files from after it. */
function run(steps, saved){
 const sent=[];
 const mkEl=(sel,attrs={})=>{const kids={};const e={sel,attrs,value:'',hidden:false,textContent:'',disabled:false,scrollHeight:20,offsetHeight:1,offsetWidth:1,style:{setProperty(){},removeProperty(){}},ls:{},classList:{s:new Set(),add(x){this.s.add(x)},remove(x){this.s.delete(x)},toggle(){},contains(x){return this.s.has(x)}},
  addEventListener(t,f){(e.ls[t]=e.ls[t]||[]).push(f)},fire(t){(e.ls[t]||[]).forEach(f=>f({key:'',preventDefault(){}}))},scrollIntoView(){},focus(){},blur(){},remove(){doc.ov=null},appendChild(){},closest(){return null},getAttribute(k){return attrs[k]==null?null:attrs[k]},setAttribute(k,v){attrs[k]=v},removeAttribute(k){delete attrs[k]},getBoundingClientRect(){return{top:0,bottom:0,height:0}},contains(){return false},
  querySelector(s){ if(/as-best|aria-pressed|as-goto|as-notquite/.test(s))return null; return kids[s]||(kids[s]=mkEl(s))},
  querySelectorAll(s){ if(s==='.as-task'){return kids.tasks||(kids.tasks=[...new Set([...(e._h||'').matchAll(/as-task" role="listitem" data-a="(\w+)"/g)].map(m=>m[1]))].map(a=>mkEl('.as-task',{'data-a':a})))}
    if(/as-rcard/.test(s)){const h=e._h||'';if(kids._ch!==h){kids._ch=h;kids.cards=[...h.matchAll(/class="(?:as-rcard|as-open)" data-a="(\w+)"/g)].map(m=>mkEl('.card',{'data-a':m[1]}))}return kids.cards} return []}};
  Object.defineProperty(e,'innerHTML',{get(){return e._h||''},set(v){e._h=v}});return e};
 const doc={ov:null,readyState:'complete',head:mkEl('head'),documentElement:mkEl('html'),activeElement:null,body:Object.assign(mkEl('body'),{appendChild(x){if(x.id==='oot-assist')doc.ov=x}}),createElement:t=>mkEl(t),getElementById:id=>id==='oot-assist'?doc.ov:id==='oot-as-style'?mkEl('st'):null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
 const store={};
 const w={document:doc,addEventListener(){},removeEventListener(){},OOT_STAGING:true,OOT_ASSIST_URL:'https://x.invalid',OOT_BRAND:{name:'App',assistant:'Riffley'},navigator:{userAgent:'x'},localStorage:{getItem:k=>store[k]||null,setItem(k,v){store[k]=v}},matchMedia:()=>({matches:true}),MutationObserver:class{observe(){}},members:[{id:1,name:'Sam Lee'}],ME:9,_ootBandIdNow:()=>'b1',_ootIsBandMode:()=>true,_ootBandName:()=>'Band',_ootLocalDateKey:()=>'2026-12-30',firebase:{auth:()=>({currentUser:null})},getComputedStyle:()=>({}),setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},Promise,console:{warn(){},log:console.log},AbortController,
  fetch(u,o){sent.push(JSON.parse(o.body).action+': '+JSON.parse(o.body).text);return new Promise(()=>{})}};
 w.window=w;w.requestAnimationFrame=f=>setTimeout(f,0);
 const ctx=vm.createContext(w);
 vm.runInContext(src[0],ctx);const real=w.OOT_ASSIST;   // the real switch and mark; the forms it opens are stood in for
 w.OOT_ASSIST=saved==='none'?undefined:{...(saved==='old'?{}:{on:real.on,ICON:real.ICON}),role:()=>'owner',get:()=>true,register(){},open(){return true}};
 for(const f of src.slice(1))vm.runInContext(f,ctx);
 const U=w.OOT_ASSIST_UI,q=s=>doc.ov.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const A={open:async()=>{U.open({});await wait(300)},bar:async t=>{q('.as-find').value=t;q('.as-find').fire('input');await wait(300)},all:async()=>{q('.as-all').onclick();},free:async()=>{q('.as-free').onclick();await wait(80)},type:async t=>{q('.as-text').value=t;q('.as-text').fire('input')},change:async()=>{q('.as-task-chip').onclick();await wait(300)},pick:async a=>{doc.ov.querySelectorAll('.as-task').find(x=>x.attrs['data-a']===a).onclick();await wait(200)},card:async a=>{const c=q('.as-results').querySelectorAll('.as-rcard');const x=c.find(x=>x.attrs['data-a']===a);if(!x)throw Error('no card '+a+' in '+c.map(x=>x.attrs['data-a']));x.onclick();await wait(100)},gigFrom:async()=>{if(!q('.as-step-find').hidden)q('.as-all').onclick();else if(q('.as-step-pick').hidden){q('.as-task-chip').onclick();await wait(300);if(!q('.as-step-find').hidden)q('.as-all').onclick();}await A.pick('gig')},go:async()=>{q('.as-go').onclick();await wait(80)},close:async()=>{U.close()}};
 if(saved)return Promise.resolve(A.open()).then(()=>({offered:U.offered(),shown:!!doc.ov,sent}));
 let kept=null,safe='';return (async()=>{for(const [k,v] of steps){if(k==='go'){kept=q('.as-text').value;safe=q('.as-safe').textContent;}await A[k](v);}return {kept,safeAt:safe,safe:doc.ov?q('.as-safe').textContent:'',box:doc.ov?q('.as-text').value:null,bar:doc.ov?q('.as-find').value:null,sent}})();
}
const own = 'zebra hearing with Marla', gig = 'Elks Lodge Saturday at 8 pm';

test('words typed after "Just tell me" are carried to the form picked by Change; older words from the bar don’t come back', async () => {
  for (const [name, steps] of Object.entries({
    'nothing in the bar': [['open'], ['all'], ['free'], ['type', gig], ['change'], ['pick', 'gig']],
    'older words in the bar': [['open'], ['bar', own], ['all'], ['free'], ['type', gig], ['change'], ['pick', 'gig']],
    'older words, then a form': [['open'], ['bar', own], ['all'], ['pick', 'rehearsal'], ['type', gig], ['change'], ['pick', 'gig']],
    'a form first': [['open'], ['all'], ['pick', 'rehearsal'], ['type', gig], ['change'], ['pick', 'gig']] })) assert.equal((await run(steps)).box, gig, name);
  assert.equal((await run([['open'], ['bar', gig], ['all'], ['free']])).box, gig, 'the bar’s words come along to "Just tell me"');
});

test('Personal and blackout words are never sent: Change, close, open again, pick a gig, Prepare', async () => {
  for (const form of ['personal', 'busy']) for (const [name, back] of Object.entries({
    'change, close, open': [['change'], ['close'], ['open']], 'close, open, change': [['close'], ['open'], ['change']], 'change only': [['change']], 'twice': [['change'], ['close'], ['open'], ['close'], ['open']] })) {
    const r = await run([['open'], ['all'], ['pick', form], ['type', own], ...back, ['gigFrom'], ['go']]);
    assert.equal(r.kept, own, form + ', ' + name + ': kept'); assert.deepEqual(r.sent, [], form + ', ' + name + ': not sent'); assert.match(r.safeAt, /aren’t sent to the AI/, form + ', ' + name);
  }
  // From the bar's own card, with more words added after.
  const r = await run([['open'], ['bar', 'Busy Friday or Sunday, ' + own], ['card', 'busy'], ['change'], ['close'], ['open'], ['bar', 'Busy Friday or Sunday, ' + own + ', gig Monday at 8'], ['card', 'gig']]); assert.deepEqual(r.sent, []);
});

test('an emptied box is a fresh start: what’s said next for a gig may be sent', async () => {
  const r = await run([['open'], ['all'], ['pick', 'personal'], ['type', own], ['change'], ['close'], ['open'], ['gigFrom'], ['type', ''], ['type', gig], ['go']]);
  assert.deepEqual(r.sent, ['gig: ' + gig]); assert.doesNotMatch(r.safeAt, /aren’t sent/);
});

test('a phone that has one file from before an update and one from after it: the Assistant is not offered, nothing fails, nothing is sent', async () => {
  for (const saved of ['old', 'none']) assert.deepEqual(await run([], saved), { offered: false, shown: false, sent: [] }, saved);
});
