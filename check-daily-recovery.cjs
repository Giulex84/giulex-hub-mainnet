const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const events=new Set();let state,streak=0;
const store={isStoreConfigured:()=>true,getDailyChallenge:async()=>state,recordDailyResult:async()=>({moves:6,score:100}),recordDailyCompletion:async()=>{streak=1},getDailyMeta:async()=>({streak:{count:streak}}),getReplayCredits:async()=>2};
const ctx={require:p=>p==='crypto'?require('crypto'):p.endsWith('/pi')?{arenaSessionFromRequest:()=>null,bearerFromRequest:()=> 'token',verifyAccessToken:async()=>({uid:'tester'})}:p.endsWith('/metrics')?{safeRecordMetric:async(uid,event,id)=>events.add(event+':'+id)}:store,Date,Math,Set};ctx.module={exports:{}};ctx.exports=ctx.module.exports;vm.createContext(ctx);vm.runInContext(fs.readFileSync('pages/api/game-state.ts','utf8').replace('export default async function handler','async function handler').replace('export default async function handler','async function handler'),ctx);
async function status(){const res={setHeader(){},status(n){this.code=n;return this},json(d){this.data=d;return this}};await ctx.handler({method:'POST',body:{action:'daily-status'}},res);assert.equal(res.code,200);return res.data}
(async()=>{state={day:'2026-10-07',status:'completed',deck:['a','a'],matched:[0,1],firstIndex:null,moves:6,score:100,startedAt:'2026-10-07T07:00:00Z',completedAt:'2026-10-07T07:01:00Z'};let d=await status();assert.equal(d.meta.streak.count,1);assert.equal(events.size,0,'Closed Daily measurement must not receive recovery events');await status();assert.equal(events.size,0,'Closed Daily measurement must not receive recovery events');state={...state,status:'failed'};await status();assert.equal(events.size,0,'Closed Daily measurement must not receive recovery events');state={...state,status:'active'};await status();assert.equal(events.size,0,'Closed Daily measurement must not receive recovery events');console.log('Daily recovery: reconciled streak, closed telemetry, completed/failed/active passed.');
for(const p of ['public/arena.html','public/admin.html'])new Function(fs.readFileSync(p,'utf8').match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
const html=fs.readFileSync('public/arena.html','utf8'),els=new Map();function el(id){if(!els.has(id))els.set(id,{style:{},textContent:'',classList:{add(){},remove(){},toggle(){}},appendChild(){},setAttribute(){}});return els.get(id)}
const ui={document:{getElementById:el,querySelectorAll:()=>[],createElement:()=>el(Math.random()),querySelector:()=>el('query')},URLSearchParams,location:{search:''},window:{},console,Pi:{init(){}},navigator:{},setTimeout,clearTimeout,AbortController};vm.createContext(ui);const script=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)].at(-1)[1];vm.runInContext(script+';globalThis.test={set:s=>{dailyState=s},spot:updateDailySpotlight};',ui);ui.test.set({status:'completed',score:100});ui.test.spot(1);assert.equal(el('openDaily').textContent,'PLAY CLASSIC');ui.test.set({status:'failed'});ui.test.spot();assert.match(el('dailySpotlightTitle').textContent,/limit/);ui.test.set({status:'active',matches:2});ui.test.spot();assert.equal(el('openDaily').textContent,'CONTINUE');console.log('Daily next actions passed.');

const realApi=ui.api;ui.test.set(null);vm.runInContext('api=async()=>{throw new Error("offline")};',ui);
await ui.restoreDailyAfterError(new Error('lost response'));
assert.equal(vm.runInContext('dailyNeedsSync',ui),true);
vm.runInContext('api=async(path,body)=>body.action==="daily-status"?{daily:null,meta:{}}:{leaders:[]};',ui);
await ui.restoreDailyAfterError(new Error('lost response'));
assert.equal(vm.runInContext('dailyNeedsSync',ui),false);
console.log('Uncertain response: failed recovery blocks moves; successful reload clears the block.');
// A real timeout uses AbortController; the transport must honour abort like fetch.
ui.fetch=async(path,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{const e=Error('aborted');e.name='AbortError';reject(e)}));ui.setTimeout=f=>setTimeout(f,0);
await assert.rejects(()=>realApi('/test',{}),e=>e.timedOut===true);ui.fetch=async(path,options)=>({ok:true,json:()=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{const e=Error('body aborted');e.name='AbortError';reject(e)}))});await assert.rejects(()=>realApi('/test',{}),e=>e.timedOut===true);ui.setTimeout=setTimeout;
const day=new Date().toISOString().slice(0,10),active={day,status:'active',moves:0,firstIndex:null,matched:[],matchedValues:{},matches:0,score:0};ui.test.set(active);
vm.runInContext('dailyNeedsSync=false;dailyLoading=false;dailyBusy=false;',ui);
let release,flips=0;ui.hold=()=>new Promise(r=>release=r);vm.runInContext('api=async(path,body)=>{if(body.action==="daily-flip")return hold();return {daily:null,meta:{},leaders:[]}};',ui);
const first=ui.dailyFlip(0);assert.equal(vm.runInContext('dailyBusy',ui),true);await ui.dailyFlip(1);release({daily:{...active,firstIndex:0,firstValue:'a'},reveal:{index:0,value:'a',pending:true}});await first;assert.equal(vm.runInContext('dailyState.firstIndex',ui),0);
// State from a resumed response must produce explicit, typed expectations.
ui.test.set({...active,moves:'1',firstIndex:undefined});ui.calls=[];
ui.response={daily:{...active,moves:1,firstIndex:2,firstValue:'a'},reveal:{index:2,value:'a',pending:true}};
vm.runInContext('api=async(path,body)=>{calls.push(JSON.parse(JSON.stringify(body)));return response};',ui);
await ui.dailyFlip(2);assert.equal(ui.calls[0].expectedMoves,1);assert.equal(ui.calls[0].expectedFirstIndex,null);
assert.equal(ui.dailyMoveExpectation({...active,firstIndex:'0'}).expectedFirstIndex,0);
for(const bad of [{moves:{}},{moves:null},{moves:-1},{firstIndex:{}},{firstIndex:''},{firstIndex:12}])assert.throws(()=>ui.dailyMoveExpectation({...active,...bad}),/Invalid saved Daily state/);
// The synchronization guard blocks both flips and paid reset until status succeeds.
ui.calls=[];vm.runInContext('dailyNeedsSync=true;replayCredits=2;api=async(path,body)=>{calls.push(body);return {}};',ui);await ui.dailyFlip(1);await el('useReplay').onclick();assert.equal(ui.calls.length,0);
// An obsolete status response cannot overwrite a newer response.
vm.runInContext('dailyNeedsSync=false;',ui);const pending=[];ui.statusHold=()=>new Promise(r=>pending.push(r));vm.runInContext('api=async(path,body)=>body.action==="daily-status"?statusHold():{leaders:[]};',ui);const old=ui.loadDaily(),fresh=ui.loadDaily();pending[1]({daily:{...active,moves:4},meta:{},replayCredits:3});await fresh;pending[0]({daily:{...active,moves:0},meta:{},replayCredits:1});await old;assert.equal(vm.runInContext('dailyState.moves',ui),4);assert.equal(vm.runInContext('replayCredits',ui),3);
// Crossing UTC midnight refreshes the board and never submits an old-board flip.
ui.test.set({...active,day:'2000-01-01'});ui.calls=[];vm.runInContext('api=async(path,body)=>{calls.push(body);return {daily:null,meta:{},leaders:[]}};',ui);await ui.dailyFlip(0);assert.equal(ui.calls[0].action,'daily-status');assert(!ui.calls.some(x=>x.action==='daily-flip'));
console.log('Daily UI: abort, double tap, sync guards, late status and UTC boundary passed.');

// Use the same Daily flip/render entry point with synthetic server-backed outcomes.
assert.match(html, /id="dailyPraise"[^>]+role="status"[^>]+aria-atomic="true"/);
ui.setTimeout=f=>setTimeout(f,0);
const before={...active,attemptId:'compliment-1',moves:7,firstIndex:10,matches:5};
const complete={...before,status:'completed',moves:8,firstIndex:null,matches:6,score:846};
const yesterday=new Date(day+'T00:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
const priorStreak={count:2,lastDay:yesterday.toISOString().slice(0,10)};
const reveal={index:11,value:'x',firstIndex:10,firstValue:'x',matched:true,pending:false};
async function praiseCase({prior={best:null},result=complete,meta={attempts:1},lastReveal=reveal}={}){
  ui.previous=before;ui.prior=prior;ui.finish={daily:result,meta,reveal:lastReveal};ui.calls=[];
  vm.runInContext('dailyState=previous;dailyMeta=prior;api=async(path,body)=>{calls.push(body.action);return body.action==="daily-flip"?finish:{leaders:[]};};',ui);
  await ui.dailyFlip(11);
  const expected=result.status==='completed'?['daily-flip','daily-weekly','daily-leaderboard']:['daily-flip'];
  assert.deepEqual(ui.calls,expected,'The compliment adds no gameplay network call');
  return el('dailyPraise').textContent;
}
assert.equal(await praiseCase(),'Nice work! You found all six pairs in 8 moves.');
assert.equal(await praiseCase({prior:{best:null,streak:priorStreak},meta:{attempts:1,streak:{count:3,lastDay:day}}}),'Nice streak! You’ve completed the Daily 3 days in a row.');
assert.equal(await praiseCase({prior:{best:{moves:10}},meta:{attempts:2,best:{moves:8,score:846}}}),'New Daily best! 8 moves, 2 fewer than your previous best today.');
assert.equal(await praiseCase({prior:{best:{moves:9}},meta:{attempts:2,best:{moves:8,score:846}}}),'New Daily best! 8 moves, one fewer than your previous best today.');
assert.equal(await praiseCase({prior:{best:{moves:8}},meta:{attempts:2,best:{moves:8,score:846}}}),'');
assert.equal(await praiseCase({prior:{best:{moves:10}},meta:{attempts:2,best:{moves:7,score:900}}}),'');
assert.equal(await praiseCase({result:{...complete,moves:6}}),'Perfect board! Six pairs in six moves.');
assert.equal(await praiseCase({result:{...complete,status:'failed',matches:5},lastReveal:{...reveal,matched:false}}),'');
assert.equal(await praiseCase({result:{...complete,attemptId:'stale'},lastReveal:undefined}),'');
assert.equal(await praiseCase({lastReveal:null}),'','A terminal state returned without the finishing flip is not a new celebration');
await praiseCase();
ui.test.set({...before,attemptId:'compliment-2'});ui.renderDaily();
assert.equal(el('dailyPraise').textContent,'','A fresh board clears the old compliment');
ui.test.set(complete);
vm.runInContext('dailyPraise=null;renderDaily();',ui);
assert.equal(el('dailyPraise').textContent,'','A restored completion is not a new celebration');
console.log('Daily compliments: completed, perfect, streak, improved/tied best, stale/failed/no reveal, fresh board, restored completion, no additional requests.');
})().catch(e=>{console.error(e);process.exitCode=1});

